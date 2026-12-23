package com.serbaros.traveler.access.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.TripMembership.TRIP_MEMBERSHIP;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.noCondition;
import static org.jooq.impl.DSL.row;

import com.serbaros.traveler.access.application.port.MembershipStore;
import com.serbaros.traveler.access.domain.Membership;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.travelerdb.tables.records.TripMembershipRecord;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jooq.Condition;
import org.jooq.DSLContext;

public class JooqMemberships implements MembershipStore {

  private final DSLContext database;

  public JooqMemberships(DSLContext database) {
    this.database = database;
  }

  @Override
  public Optional<Membership> find(UUID tripId, UUID userId) {
    return database.fetchOptional(TRIP_MEMBERSHIP, is(tripId, userId)).map(JooqMemberships::toDomain);
  }

  @Override
  public List<Membership> listOf(UUID userId) {
    return database.selectFrom(TRIP_MEMBERSHIP).where(TRIP_MEMBERSHIP.USER_ID.eq(userId))
        .fetch(JooqMemberships::toDomain);
  }

  @Override
  public List<Membership> list(UUID tripId, Page.Position after, int max) {
    return database.selectFrom(TRIP_MEMBERSHIP)
        .where(TRIP_MEMBERSHIP.TRIP_ID.eq(tripId), after == null ? noCondition()
            : row(TRIP_MEMBERSHIP.CREATED_AT, TRIP_MEMBERSHIP.USER_ID)
                .gt(after.createdAt().atOffset(UTC), after.id()))
        .orderBy(TRIP_MEMBERSHIP.CREATED_AT, TRIP_MEMBERSHIP.USER_ID)
        .limit(max)
        .fetch(JooqMemberships::toDomain);
  }

  @Override
  public boolean hasOtherOwner(UUID tripId, UUID userId) {
    return database.fetchExists(TRIP_MEMBERSHIP, TRIP_MEMBERSHIP.TRIP_ID.eq(tripId),
        TRIP_MEMBERSHIP.USER_ID.ne(userId), TRIP_MEMBERSHIP.ROLE.eq(Role.OWNER.code()));
  }

  @Override
  public boolean isLinked(UUID tripId, UUID memberId) {
    return database.fetchExists(TRIP_MEMBERSHIP,
        TRIP_MEMBERSHIP.TRIP_ID.eq(tripId), TRIP_MEMBERSHIP.MEMBER_ID.eq(memberId));
  }

  @Override
  public Membership add(Membership membership) {
    var now = membership.createdAt().atOffset(UTC);
    return References.checked(() -> database.insertInto(TRIP_MEMBERSHIP)
        .set(TRIP_MEMBERSHIP.TRIP_ID, membership.tripId())
        .set(TRIP_MEMBERSHIP.USER_ID, membership.userId())
        .set(TRIP_MEMBERSHIP.ROLE, membership.role().code())
        .set(TRIP_MEMBERSHIP.MEMBER_ID, membership.memberId())
        .set(TRIP_MEMBERSHIP.PROPOSED_MEMBER_ID, membership.proposedMemberId())
        .set(TRIP_MEMBERSHIP.CREATED_AT, now)
        .set(TRIP_MEMBERSHIP.UPDATED_AT, now)
        .set(TRIP_MEMBERSHIP.CREATED_BY, membership.userId())
        .set(TRIP_MEMBERSHIP.UPDATED_BY, membership.userId())
        .returning().fetchSingle(JooqMemberships::toDomain));
  }

  @Override
  public Membership save(Membership membership, UUID changedBy, Instant now) {
    return References.checked(() -> database.update(TRIP_MEMBERSHIP)
        .set(TRIP_MEMBERSHIP.ROLE, membership.role().code())
        .set(TRIP_MEMBERSHIP.MEMBER_ID, membership.memberId())
        .set(TRIP_MEMBERSHIP.PROPOSED_MEMBER_ID, membership.proposedMemberId())
        .set(TRIP_MEMBERSHIP.VERSION, TRIP_MEMBERSHIP.VERSION.plus(1))
        .set(TRIP_MEMBERSHIP.UPDATED_AT, now.atOffset(UTC))
        .set(TRIP_MEMBERSHIP.UPDATED_BY, changedBy)
        .where(is(membership.tripId(), membership.userId()), TRIP_MEMBERSHIP.VERSION.eq(membership.version()))
        .returning().fetchOptional(JooqMemberships::toDomain))
        .orElseThrow(() -> conflict(membership));
  }

  @Override
  public void remove(Membership membership) {
    int removed = database.deleteFrom(TRIP_MEMBERSHIP)
        .where(is(membership.tripId(), membership.userId()), TRIP_MEMBERSHIP.VERSION.eq(membership.version()))
        .execute();
    if (removed == 0) {
      throw conflict(membership);
    }
  }

  @Override
  public void clearProposals(UUID tripId, UUID memberId, UUID changedBy, Instant now) {
    database.update(TRIP_MEMBERSHIP)
        .setNull(TRIP_MEMBERSHIP.PROPOSED_MEMBER_ID)
        .set(TRIP_MEMBERSHIP.VERSION, TRIP_MEMBERSHIP.VERSION.plus(1))
        .set(TRIP_MEMBERSHIP.UPDATED_AT, now.atOffset(UTC))
        .set(TRIP_MEMBERSHIP.UPDATED_BY, changedBy)
        .where(TRIP_MEMBERSHIP.TRIP_ID.eq(tripId), TRIP_MEMBERSHIP.PROPOSED_MEMBER_ID.eq(memberId))
        .execute();
  }

  @Override
  public Optional<UUID> clearLink(UUID tripId, UUID memberId, UUID changedBy, Instant now) {
    return database.update(TRIP_MEMBERSHIP)
        .setNull(TRIP_MEMBERSHIP.MEMBER_ID)
        .set(TRIP_MEMBERSHIP.VERSION, TRIP_MEMBERSHIP.VERSION.plus(1))
        .set(TRIP_MEMBERSHIP.UPDATED_AT, now.atOffset(UTC))
        .set(TRIP_MEMBERSHIP.UPDATED_BY, changedBy)
        .where(TRIP_MEMBERSHIP.TRIP_ID.eq(tripId), TRIP_MEMBERSHIP.MEMBER_ID.eq(memberId))
        .returning(TRIP_MEMBERSHIP.USER_ID).fetchOptional(TRIP_MEMBERSHIP.USER_ID);
  }

  private ProblemException conflict(Membership membership) {
    return ProblemException.versionConflict("TripMembership", membership.userId(),
        find(membership.tripId(), membership.userId()).map(Membership::version).orElse(null));
  }

  private static Condition is(UUID tripId, UUID userId) {
    return TRIP_MEMBERSHIP.TRIP_ID.eq(tripId).and(TRIP_MEMBERSHIP.USER_ID.eq(userId));
  }

  private static Membership toDomain(TripMembershipRecord row) {
    return new Membership(row.getTripId(), row.getUserId(), row.getVersion(), Role.of(row.getRole()),
        row.getMemberId(), row.getProposedMemberId(), row.getCreatedAt().toInstant());
  }
}
