package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.access.application.TripAccounts;
import com.serbaros.traveler.activity.application.port.ActivityStore;
import com.serbaros.traveler.activity.infrastructure.BundledActivity;
import com.serbaros.traveler.agenda.application.port.AgendaStore;
import com.serbaros.traveler.agenda.infrastructure.BundledAgenda;
import com.serbaros.traveler.bookings.application.port.BookingStore;
import com.serbaros.traveler.bookings.application.port.GateStore;
import com.serbaros.traveler.bookings.infrastructure.BundledBookings;
import com.serbaros.traveler.files.application.AccountSpace;
import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.traveler.files.application.port.FileStore;
import com.serbaros.traveler.files.infrastructure.StoredBundleFiles;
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
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.tripimport.application.BundleFiles;
import com.serbaros.traveler.tripimport.application.BundlePart;
import com.serbaros.traveler.tripimport.application.BundledTrips;
import com.serbaros.traveler.tripimport.application.TripCopies;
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

/** Los viajes enteros: subirlos y duplicarlos. Aquí se decide el orden de las partes: una puede citar a la anterior. */
@Configuration(proxyBeanMethods = false)
@Import(JooqTripImports.class)
class ImportConfiguration {

  @Bean
  BundledFinance bundledFinance(RateStore rates, PaymentStore payments, FundStore funds, Balances balances) {
    return new BundledFinance(rates, payments, funds, balances);
  }

  @Bean
  BundledTrips bundledTrips(TripStore trips, PersonalDataStore sheets, TripEvents events) {
    return new StoredBundledTrips(trips, sheets, events);
  }

  @Bean
  BundleParts bundleParts(PlanStore plans, GateStore gates, BookingStore bookings, BundledFinance finance,
      AgendaStore agenda, ActivityStore activity) {
    return new BundleParts(List.of(new BundledPlan(plans), new BundledBookings(gates, bookings), finance,
        new BundledAgenda(agenda), new BundledActivity(activity)));
  }

  @Bean
  BundleFiles bundleFiles(FileStore files, FileStorage storage, AccountSpace space) {
    return new StoredBundleFiles(files, storage, space);
  }

  @Bean
  TripImports tripImports(TripImportStore imports, TripAccounts accounts, BundledTrips trips, BundleParts parts,
      BundleFiles files, BundledFinance finance, TripAccess access, IdempotencyKeys keys,
      TransactionRunner transactions, InstantSource clock) {
    return new TripImports(imports, new AccessTripMembers(accounts), trips, parts.inOrder(), files, finance, access,
        keys, transactions, clock);
  }

  @Bean
  TripCopies tripCopies(TripAccounts accounts, BundledTrips trips, BundleParts parts, BundleFiles files,
      TripAccess access, TripLock lock, IdempotencyKeys keys, TransactionRunner transactions, InstantSource clock) {
    return new TripCopies(new AccessTripMembers(accounts), trips, parts.inOrder(), files, access, lock, keys,
        transactions, clock);
  }

  record BundleParts(List<BundlePart> inOrder) {}
}
