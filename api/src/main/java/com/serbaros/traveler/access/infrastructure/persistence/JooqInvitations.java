package com.serbaros.traveler.access.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.TripInvitation.TRIP_INVITATION;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.noCondition;
import static org.jooq.impl.DSL.row;

import com.serbaros.traveler.access.application.port.InvitationStore;
import com.serbaros.traveler.access.domain.Invitation;
import com.serbaros.traveler.access.domain.Role;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.travelerdb.tables.records.TripInvitationRecord;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.jooq.Condition;
import org.jooq.DSLContext;

public class JooqInvitations implements InvitationStore {

  private static final Condition PENDING = TRIP_INVITATION.STATUS.eq("pending");

  private final DSLContext database;

  public JooqInvitations(DSLContext database) {
    this.database = database;
  }

  @Override
  public Optional<Invitation> find(UUID tripId, UUID id) {
    return database.fetchOptional(TRIP_INVITATION, is(tripId, id)).map(JooqInvitations::toDomain);
  }

  @Override
  public Optional<Invitation> findByToken(byte[] tokenHash) {
    return database.fetchOptional(TRIP_INVITATION, TRIP_INVITATION.TOKEN_HASH.eq(tokenHash))
        .map(JooqInvitations::toDomain);
  }

  @Override
  public List<Invitation> list(UUID tripId, Page.Position after, int max) {
    return database.selectFrom(TRIP_INVITATION)
        .where(TRIP_INVITATION.TRIP_ID.eq(tripId), after == null ? noCondition()
            : row(TRIP_INVITATION.CREATED_AT, TRIP_INVITATION.ID)
                .gt(after.createdAt().atOffset(UTC), after.id()))
        .orderBy(TRIP_INVITATION.CREATED_AT, TRIP_INVITATION.ID)
        .limit(max)
        .fetch(JooqInvitations::toDomain);
  }

  @Override
  public Invitation add(Invitation invitation, byte[] tokenHash) {
    var now = invitation.createdAt().atOffset(UTC);
    return References.checked(() -> database.insertInto(TRIP_INVITATION)
        .set(TRIP_INVITATION.TRIP_ID, invitation.tripId())
        .set(TRIP_INVITATION.ID, invitation.id())
        .set(TRIP_INVITATION.TOKEN_HASH, tokenHash)
        .set(TRIP_INVITATION.ROLE, invitation.role().code())
        .set(TRIP_INVITATION.MEMBER_ID, invitation.memberId())
        .set(TRIP_INVITATION.EXPIRES_AT, invitation.expiresAt().atOffset(UTC))
        .set(TRIP_INVITATION.CREATED_AT, now)
        .set(TRIP_INVITATION.UPDATED_AT, now)
        .set(TRIP_INVITATION.CREATED_BY, invitation.createdBy())
        .set(TRIP_INVITATION.UPDATED_BY, invitation.createdBy())
        .returning().fetchSingle(JooqInvitations::toDomain));
  }

  @Override
  public Optional<Invitation> accept(Invitation invitation, UUID userId, Instant now) {
    return database.update(TRIP_INVITATION)
        .set(TRIP_INVITATION.STATUS, "accepted")
        .set(TRIP_INVITATION.ACCEPTED_BY, userId)
        .set(TRIP_INVITATION.ACCEPTED_AT, now.atOffset(UTC))
        .set(TRIP_INVITATION.VERSION, TRIP_INVITATION.VERSION.plus(1))
        .set(TRIP_INVITATION.UPDATED_AT, now.atOffset(UTC))
        .set(TRIP_INVITATION.UPDATED_BY, userId)
        .where(is(invitation.tripId(), invitation.id()), PENDING,
            TRIP_INVITATION.EXPIRES_AT.gt(now.atOffset(UTC)))
        .returning().fetchOptional(JooqInvitations::toDomain);
  }

  @Override
  public void revoke(Invitation invitation, UUID revokedBy, Instant now) {
    revoke(is(invitation.tripId(), invitation.id()), revokedBy, now);
  }

  @Override
  public void revokePendingCreatedBy(UUID tripId, UUID creator, UUID revokedBy, Instant now) {
    revoke(TRIP_INVITATION.TRIP_ID.eq(tripId).and(TRIP_INVITATION.CREATED_BY.eq(creator)), revokedBy, now);
  }

  @Override
  public void clearMember(UUID tripId, UUID memberId, UUID changedBy, Instant now) {
    database.update(TRIP_INVITATION)
        .setNull(TRIP_INVITATION.MEMBER_ID)
        .set(TRIP_INVITATION.VERSION, TRIP_INVITATION.VERSION.plus(1))
        .set(TRIP_INVITATION.UPDATED_AT, now.atOffset(UTC))
        .set(TRIP_INVITATION.UPDATED_BY, changedBy)
        .where(TRIP_INVITATION.TRIP_ID.eq(tripId), TRIP_INVITATION.MEMBER_ID.eq(memberId))
        .execute();
  }

  private void revoke(Condition which, UUID revokedBy, Instant now) {
    database.update(TRIP_INVITATION)
        .set(TRIP_INVITATION.STATUS, "revoked")
        .set(TRIP_INVITATION.VERSION, TRIP_INVITATION.VERSION.plus(1))
        .set(TRIP_INVITATION.UPDATED_AT, now.atOffset(UTC))
        .set(TRIP_INVITATION.UPDATED_BY, revokedBy)
        .where(which, PENDING)
        .execute();
  }

  private static Condition is(UUID tripId, UUID id) {
    return TRIP_INVITATION.TRIP_ID.eq(tripId).and(TRIP_INVITATION.ID.eq(id));
  }

  private static Invitation toDomain(TripInvitationRecord row) {
    return new Invitation(row.getTripId(), row.getId(), row.getVersion(), Role.of(row.getRole()),
        row.getMemberId(), Invitation.State.valueOf(row.getStatus().toUpperCase(Locale.ROOT)),
        row.getCreatedBy(), row.getCreatedAt().toInstant(), row.getExpiresAt().toInstant());
  }
}
