package com.serbaros.traveler.identity.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.IdentityDeletion.IDENTITY_DELETION;
import static com.serbaros.travelerdb.tables.UserAccount.USER_ACCOUNT;
import static com.serbaros.travelerdb.tables.UserSeenNotification.USER_SEEN_NOTIFICATION;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.identity.application.port.UserAccounts;
import com.serbaros.traveler.identity.domain.UserAccount;
import com.serbaros.travelerdb.tables.records.UserAccountRecord;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqUserAccounts implements UserAccounts {

  private final DSLContext database;

  public JooqUserAccounts(DSLContext database) {
    this.database = database;
  }

  @Override
  public SignedIn signIn(String issuer, String subject, String email, Instant now) {
    Optional<UUID> created = database.insertInto(USER_ACCOUNT)
        .set(USER_ACCOUNT.ISSUER, issuer)
        .set(USER_ACCOUNT.SUBJECT, subject)
        .set(USER_ACCOUNT.EMAIL, email)
        .set(USER_ACCOUNT.CREATED_AT, now.atOffset(UTC))
        .set(USER_ACCOUNT.UPDATED_AT, now.atOffset(UTC))
        .onConflict(USER_ACCOUNT.ISSUER, USER_ACCOUNT.SUBJECT).doNothing()
        .returningResult(USER_ACCOUNT.ID)
        .fetchOptional(USER_ACCOUNT.ID);
    if (created.isPresent()) {
      return new SignedIn(created.get(), true);
    }
    database.update(USER_ACCOUNT)
        .set(USER_ACCOUNT.EMAIL, email)
        .set(USER_ACCOUNT.VERSION, USER_ACCOUNT.VERSION.plus(1))
        .set(USER_ACCOUNT.UPDATED_AT, now.atOffset(UTC))
        .where(USER_ACCOUNT.ISSUER.eq(issuer), USER_ACCOUNT.SUBJECT.eq(subject),
            USER_ACCOUNT.EMAIL.isDistinctFrom(email))
        .execute();
    return new SignedIn(findId(issuer, subject).orElseThrow(), false);
  }

  @Override
  public boolean isBeingDeleted(String issuer, String subject) {
    return database.fetchExists(IDENTITY_DELETION,
            IDENTITY_DELETION.ISSUER.eq(issuer), IDENTITY_DELETION.SUBJECT.eq(subject))
        || database.fetchExists(USER_ACCOUNT, USER_ACCOUNT.ISSUER.eq(issuer),
            USER_ACCOUNT.SUBJECT.eq(subject), USER_ACCOUNT.STATUS.eq("deleting"));
  }

  @Override
  public Optional<UUID> findId(String issuer, String subject) {
    return database.select(USER_ACCOUNT.ID).from(USER_ACCOUNT)
        .where(USER_ACCOUNT.ISSUER.eq(issuer), USER_ACCOUNT.SUBJECT.eq(subject))
        .fetchOptional(USER_ACCOUNT.ID);
  }

  @Override
  public Optional<UserAccount> find(UUID userId) {
    return database.fetchOptional(USER_ACCOUNT, USER_ACCOUNT.ID.eq(userId)).map(JooqUserAccounts::toDomain);
  }

  @Override
  public List<UserAccount> findAll(Collection<UUID> userIds) {
    return database.fetch(USER_ACCOUNT, USER_ACCOUNT.ID.in(userIds)).map(JooqUserAccounts::toDomain);
  }

  @Override
  public Optional<UserAccount> rename(UUID userId, int version, String displayName, Instant now) {
    return database.update(USER_ACCOUNT)
        .set(USER_ACCOUNT.DISPLAY_NAME, displayName)
        .set(USER_ACCOUNT.VERSION, USER_ACCOUNT.VERSION.plus(1))
        .set(USER_ACCOUNT.UPDATED_AT, now.atOffset(UTC))
        .where(USER_ACCOUNT.ID.eq(userId), USER_ACCOUNT.VERSION.eq(version))
        .returning()
        .fetchOptional(JooqUserAccounts::toDomain);
  }

  @Override
  public List<String> seenNotifications(UUID userId) {
    return database.select(USER_SEEN_NOTIFICATION.NOTIFICATION_KEY).from(USER_SEEN_NOTIFICATION)
        .where(USER_SEEN_NOTIFICATION.USER_ID.eq(userId))
        .orderBy(USER_SEEN_NOTIFICATION.SEEN_AT, USER_SEEN_NOTIFICATION.NOTIFICATION_KEY)
        .fetch(USER_SEEN_NOTIFICATION.NOTIFICATION_KEY);
  }

  /** Ordenadas: dos dispositivos que envían las mismas claves las bloquean en el mismo orden. */
  @Override
  public void addSeenNotifications(UUID userId, List<String> keys, Instant now) {
    var insert = database.insertInto(USER_SEEN_NOTIFICATION, USER_SEEN_NOTIFICATION.USER_ID,
        USER_SEEN_NOTIFICATION.NOTIFICATION_KEY, USER_SEEN_NOTIFICATION.SEEN_AT);
    for (String key : keys.stream().sorted().toList()) {
      insert = insert.values(userId, key, now.atOffset(UTC));
    }
    insert.onConflictDoNothing().execute();
  }

  @Override
  public void trimSeenNotifications(UUID userId, int max) {
    database.deleteFrom(USER_SEEN_NOTIFICATION)
        .where(USER_SEEN_NOTIFICATION.USER_ID.eq(userId), USER_SEEN_NOTIFICATION.NOTIFICATION_KEY.in(
            database.select(USER_SEEN_NOTIFICATION.NOTIFICATION_KEY).from(USER_SEEN_NOTIFICATION)
                .where(USER_SEEN_NOTIFICATION.USER_ID.eq(userId))
                .orderBy(USER_SEEN_NOTIFICATION.SEEN_AT.desc(), USER_SEEN_NOTIFICATION.NOTIFICATION_KEY.desc())
                .offset(max)))
        .execute();
  }

  private static UserAccount toDomain(UserAccountRecord row) {
    return new UserAccount(row.getId(), row.getVersion(), row.getDisplayName(), row.getEmail());
  }
}
