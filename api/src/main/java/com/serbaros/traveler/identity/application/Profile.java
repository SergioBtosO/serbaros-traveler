package com.serbaros.traveler.identity.application;

import com.serbaros.traveler.identity.application.port.UserAccounts;
import com.serbaros.traveler.identity.domain.AuthSession;
import com.serbaros.traveler.identity.domain.UserAccount;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.Instant;
import java.time.InstantSource;
import java.util.List;

/** La propia cuenta: leerla, cambiar el nombre visible y marcar notificaciones como vistas. */
public final class Profile {

  static final int MAX_SEEN_NOTIFICATIONS = 2_000;

  public record View(UserAccount account, List<String> seenNotifications, Instant reauthenticatedUntil) {}

  private final UserAccounts accounts;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public Profile(UserAccounts accounts, TransactionRunner transactions, InstantSource clock) {
    this.accounts = accounts;
    this.transactions = transactions;
    this.clock = clock;
  }

  public View get(CurrentUser user) {
    return view(user, accounts.find(user.userId()).orElseThrow(Profile::accountGone));
  }

  /** No renombra a los integrantes de los viajes ({@code D-100}). */
  public View rename(CurrentUser user, int version, String displayName) {
    return transactions.inTransaction(() -> view(user,
        accounts.rename(user.userId(), version, displayName.strip(), clock.instant())
            .orElseThrow(() -> ProblemException.versionConflict("UserAccount", user.userId(),
                accounts.find(user.userId()).orElseThrow(Profile::accountGone).version()))));
  }

  /** Solo añade. No cambia la versión de la cuenta. */
  public void markSeen(CurrentUser user, List<String> keys) {
    transactions.inTransaction(() -> {
      accounts.addSeenNotifications(user.userId(), keys, clock.instant());
      accounts.trimSeenNotifications(user.userId(), MAX_SEEN_NOTIFICATIONS);
      return null;
    });
  }

  private View view(CurrentUser user, UserAccount account) {
    return new View(account, accounts.seenNotifications(user.userId()),
        AuthSession.reauthenticatedUntil(user.reauthenticatedAt(), clock.instant()));
  }

  /** Se borró entre comprobar la sesión y leer la cuenta. */
  private static ProblemException accountGone() {
    return new ProblemException(ProblemCode.SESSION_REVOKED);
  }
}
