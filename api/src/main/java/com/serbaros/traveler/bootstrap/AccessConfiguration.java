package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.access.application.Invitations;
import com.serbaros.traveler.access.application.MembershipAccess;
import com.serbaros.traveler.access.application.Memberships;
import com.serbaros.traveler.access.application.port.AccessEvents;
import com.serbaros.traveler.access.application.port.InvitationStore;
import com.serbaros.traveler.access.application.port.MembershipStore;
import com.serbaros.traveler.access.application.port.People;
import com.serbaros.traveler.access.infrastructure.AccountPeople;
import com.serbaros.traveler.access.infrastructure.AuditedAccessEvents;
import com.serbaros.traveler.access.infrastructure.persistence.JooqInvitations;
import com.serbaros.traveler.access.infrastructure.persistence.JooqMemberships;
import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.identity.application.AccountDirectory;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.RemovalLog;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.trips.application.TripTitles;
import com.serbaros.traveler.trips.infrastructure.persistence.JooqTrips;
import java.time.InstantSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** Los repositorios van en {@code @Import}: véase {@link IdentityConfiguration}. */
@Configuration(proxyBeanMethods = false)
@Import({JooqInvitations.class, JooqMemberships.class, JooqTrips.class})
class AccessConfiguration {

  @Bean
  TripAccess tripAccess(MembershipStore memberships) {
    return new MembershipAccess(memberships);
  }

  @Bean
  People people(AccountDirectory accounts) {
    return new AccountPeople(accounts);
  }

  @Bean
  AccessEvents accessEvents(SecurityAudit audit) {
    return new AuditedAccessEvents(audit);
  }

  @Bean
  Memberships memberships(MembershipStore memberships, InvitationStore invitations, People people,
      TripAccess access, TripLock trips, AccessEvents events, RemovalLog removals,
      TransactionRunner transactions, InstantSource clock) {
    return new Memberships(
        memberships, invitations, people, access, trips, events, removals, transactions, clock);
  }

  /** {@code trips} depende de {@code access}: el título llega por aquí para no crear un ciclo. */
  @Bean
  Invitations invitations(InvitationStore invitations, MembershipStore memberships, People people,
      TripTitles titles, TripAccess access, TripLock trips, IdempotencyKeys keys, AccessEvents events,
      TransactionRunner transactions, InstantSource clock) {
    return new Invitations(invitations, memberships, people, titles::title, access, trips, keys, events,
        transactions, clock);
  }
}
