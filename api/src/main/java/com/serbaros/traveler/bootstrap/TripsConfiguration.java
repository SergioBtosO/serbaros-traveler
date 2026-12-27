package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.access.application.TripAccounts;
import com.serbaros.traveler.access.application.port.AccessEvents;
import com.serbaros.traveler.access.application.port.InvitationStore;
import com.serbaros.traveler.access.application.port.MembershipStore;
import com.serbaros.traveler.access.infrastructure.StoredTripAccounts;
import com.serbaros.traveler.activity.application.TripActivity;
import com.serbaros.traveler.activity.application.port.ActivityStore;
import com.serbaros.traveler.activity.infrastructure.persistence.JooqActivity;
import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.bookings.application.BookingGates;
import com.serbaros.traveler.bookings.infrastructure.persistence.JooqBookingGates;
import com.serbaros.traveler.files.application.FileCatalog;

import com.serbaros.traveler.planning.application.PlanCatalog;
import com.serbaros.traveler.planning.application.TripPlans;
import com.serbaros.traveler.planning.application.port.BookingGate;
import com.serbaros.traveler.planning.application.port.PlanEvents;
import com.serbaros.traveler.planning.application.port.PlanStore;
import com.serbaros.traveler.planning.domain.GateVersion;
import com.serbaros.traveler.planning.infrastructure.AuditedPlanEvents;
import com.serbaros.traveler.planning.infrastructure.persistence.JooqPlans;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.Attachments;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.RemovalLog;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.tripimport.application.TripCopies;
import com.serbaros.traveler.trips.application.PersonalDataSheets;
import com.serbaros.traveler.trips.application.Trips;
import com.serbaros.traveler.trips.application.port.Accounts;
import com.serbaros.traveler.trips.application.port.PersonalDataStore;
import com.serbaros.traveler.trips.application.port.TripEvents;
import com.serbaros.traveler.trips.application.port.TripFiles;
import com.serbaros.traveler.trips.application.port.TripParts;
import com.serbaros.traveler.trips.application.port.TripStore;
import com.serbaros.traveler.trips.infrastructure.AccessAccounts;
import com.serbaros.traveler.trips.infrastructure.AuditedTripEvents;
import com.serbaros.traveler.trips.infrastructure.CatalogTripFiles;
import com.serbaros.traveler.trips.infrastructure.persistence.JooqPersonalData;
import com.serbaros.traveler.trips.infrastructure.persistence.JooqTrips;
import java.time.Instant;
import java.time.InstantSource;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/**
 * Viajes, planes y lo que comparten. {@code bookings} depende de {@code planning} y este de {@code trips}: lo
 * que va en sentido contrario se conecta aquí para no crear un ciclo (01, §3).
 *
 * <p>Los repositorios van en {@code @Import}: véase {@link IdentityConfiguration}.
 */
@Configuration(proxyBeanMethods = false)
@Import({JooqTrips.class, JooqPersonalData.class, JooqPlans.class, JooqBookingGates.class, JooqActivity.class})
class TripsConfiguration {

  @Bean
  TripAccounts tripAccounts(MembershipStore memberships, InvitationStore invitations, AccessEvents events,
      RemovalLog removals) {
    return new StoredTripAccounts(memberships, invitations, events, removals);
  }

  @Bean
  Accounts accounts(TripAccounts accounts) {
    return new AccessAccounts(accounts);
  }

  @Bean
  TripFiles tripFiles(FileCatalog files) {
    return new CatalogTripFiles(files);
  }

  @Bean
  TripEvents tripEvents(SecurityAudit audit) {
    return new AuditedTripEvents(audit);
  }

  @Bean
  PlanEvents planEvents(SecurityAudit audit) {
    return new AuditedPlanEvents(audit);
  }

  @Bean
  TripParts tripParts(PlanCatalog plans, BookingGates gates) {
    return new TripParts() {
      @Override
      public void create(UUID tripId, UUID firstRouteId, Currency currency, UUID createdBy, Instant now) {
        plans.create(tripId, firstRouteId, currency, createdBy, now);
        gates.create(tripId, createdBy, now);
      }

      @Override
      public boolean haveStops(UUID tripId, Set<UUID> stopIds) {
        return plans.haveStops(tripId, stopIds);
      }
    };
  }

  @Bean
  BookingGate bookingGate(BookingGates gates) {
    return new BookingGate() {
      @Override
      public GateVersion current(UUID tripId) {
        return version(gates.current(tripId));
      }

      @Override
      public GateVersion agendaRouteChanged(UUID tripId, UUID changedBy, Instant now) {
        return version(gates.agendaRouteChanged(tripId, changedBy, now));
      }

      private GateVersion version(BookingGates.State state) {
        return new GateVersion(state.version(), state.routeApproved());
      }
    };
  }

  @Bean
  Trips trips(TripStore trips, PersonalDataStore sheets, Accounts accounts, TripFiles files,
      Attachments attachments, TripParts parts, TripCopies copies, TripAccess access, TripLock lock, IdempotencyKeys keys, ActivityLog activity, TripEvents events,
      RemovalLog removals, TransactionRunner transactions, InstantSource clock) {
    return new Trips(trips, sheets, accounts, files, attachments, parts,
        (user, tripId, key, newId, title, includePersonalData) ->
            copies.duplicate(user, tripId, key, new TripCopies.Copy(newId, title, includePersonalData)), access, lock, keys, activity, events, removals,
        transactions, clock);
  }

  @Bean
  PersonalDataSheets personalDataSheets(PersonalDataStore sheets, TripStore trips, Accounts accounts,
      TripAccess access, TripLock lock, TripEvents events, RemovalLog removals, TransactionRunner transactions,
      InstantSource clock) {
    return new PersonalDataSheets(sheets, trips, accounts, access, lock, events, removals, transactions, clock);
  }

  @Bean
  TripPlans tripPlans(PlanStore plans, BookingGate gate, TripAccess access, TripLock lock, IdempotencyKeys keys,
      ActivityLog activity, PlanEvents events, TransactionRunner transactions, InstantSource clock) {
    return new TripPlans(plans, gate, access, lock, keys, activity, events, transactions, clock);
  }

  @Bean
  TripActivity tripActivity(ActivityStore activity, TripAccess access, TripLock lock,
      TransactionRunner transactions) {
    return new TripActivity(activity, access, lock, transactions);
  }
}
