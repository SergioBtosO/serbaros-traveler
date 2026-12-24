package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.access.application.TripAccounts;
import com.serbaros.traveler.activity.application.port.ActivityStore;
import com.serbaros.traveler.activity.infrastructure.BundledActivity;
import com.serbaros.traveler.agenda.application.port.AgendaStore;
import com.serbaros.traveler.agenda.infrastructure.BundledAgenda;
import com.serbaros.traveler.bookings.application.port.BookingStore;
import com.serbaros.traveler.bookings.application.port.GateStore;
import com.serbaros.traveler.bookings.infrastructure.BundledBookings;
import com.serbaros.traveler.finance.application.Balances;
import com.serbaros.traveler.finance.application.port.FundStore;
import com.serbaros.traveler.finance.application.port.PaymentStore;
import com.serbaros.traveler.finance.application.port.RateStore;
import com.serbaros.traveler.finance.infrastructure.BundledFinance;
import com.serbaros.traveler.planning.application.port.PlanStore;
import com.serbaros.traveler.planning.infrastructure.BundledPlan;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.tripimport.application.TripImports;
import com.serbaros.traveler.tripimport.application.port.TripImportStore;
import com.serbaros.traveler.tripimport.infrastructure.AccessTripMembers;
import com.serbaros.traveler.tripimport.infrastructure.persistence.JooqTripImports;
import com.serbaros.traveler.trips.application.port.PersonalDataStore;
import com.serbaros.traveler.trips.application.port.TripEvents;
import com.serbaros.traveler.trips.application.port.TripStore;
import com.serbaros.traveler.trips.infrastructure.StoredBundledTrips;
import java.time.InstantSource;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/** La subida de un viaje. Cada módulo guarda su parte y aquí se decide el orden: una puede citar a la anterior. */
@Configuration(proxyBeanMethods = false)
@Import(JooqTripImports.class)
class ImportConfiguration {

  @Bean
  TripImports tripImports(TripImportStore imports, TripAccounts accounts, TripStore trips, PersonalDataStore sheets,
      TripEvents events, PlanStore plans, GateStore gates, BookingStore bookings, RateStore rates,
      PaymentStore payments, FundStore funds, Balances balances, AgendaStore agenda, ActivityStore activity,
      TripAccess access, IdempotencyKeys keys, TransactionRunner transactions, InstantSource clock) {
    var finance = new BundledFinance(rates, payments, funds, balances);
    return new TripImports(imports, new AccessTripMembers(accounts), new StoredBundledTrips(trips, sheets, events),
        List.of(new BundledPlan(plans), new BundledBookings(gates, bookings), finance, new BundledAgenda(agenda),
            new BundledActivity(activity)),
        finance, access, keys, transactions, clock);
  }
}
