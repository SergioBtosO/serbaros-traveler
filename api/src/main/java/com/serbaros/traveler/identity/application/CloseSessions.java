package com.serbaros.traveler.identity.application;

import com.serbaros.traveler.identity.application.port.IdentityVerifier;
import com.serbaros.traveler.identity.application.port.SecurityEvents;
import com.serbaros.traveler.identity.application.port.SessionStore;
import com.serbaros.traveler.shared.application.Secrets;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.net.URI;
import java.time.InstantSource;
import java.util.UUID;

/** Salir y revocar (07, §4). Una sesión revocada deja de servir en la siguiente petición. */
public final class CloseSessions {

  private final SessionStore sessions;
  private final IdentityVerifier identities;
  private final SecurityEvents events;
  private final TransactionRunner transactions;
  private final InstantSource clock;

  public CloseSessions(SessionStore sessions, IdentityVerifier identities, SecurityEvents events,
      TransactionRunner transactions, InstantSource clock) {
    this.sessions = sessions;
    this.identities = identities;
    this.events = events;
    this.transactions = transactions;
    this.clock = clock;
  }

  /** Sin una sesión vigente no hace nada y responde lo mismo. Devuelve dónde cerrar la del proveedor. */
  public URI signOut(String sessionToken) {
    if (Secrets.isWellFormed(sessionToken)) {
      sessions.revoke(Secrets.hash(sessionToken), clock.instant());
    }
    return identities.logoutUrl();
  }

  public URI signOutEverywhere(UUID userId) {
    transactions.inTransaction(() -> {
      sessions.revokeAll(userId, clock.instant());
      events.allSessionsClosed(userId);
      return null;
    });
    return identities.logoutUrl();
  }

  /** Aviso del proveedor. Repetirlo no tiene efecto. */
  public void closedByProvider(String logoutToken) {
    IdentityVerifier.LogoutNotice notice;
    try {
      notice = identities.verifyLogout(logoutToken);
    } catch (IdentityVerifier.RejectedException rejection) {
      throw new ProblemException(ProblemCode.LOGOUT_TOKEN_INVALID);
    } catch (IdentityVerifier.UnavailableException outage) {
      throw new ProblemException(ProblemCode.SERVICE_UNAVAILABLE);
    }
    transactions.inTransaction(() -> {
      sessions.revokeByProvider(notice, clock.instant()).forEach(events::sessionsClosedByProvider);
      return null;
    });
  }
}
