package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.agenda.application.AgendaEntries;
import com.serbaros.traveler.agenda.application.Experiences;
import com.serbaros.traveler.agenda.application.port.AgendaStore;
import com.serbaros.traveler.agenda.infrastructure.persistence.JooqAgenda;
import com.serbaros.traveler.audit.application.SecurityAudit;
import com.serbaros.traveler.bookings.application.BookingApproval;
import com.serbaros.traveler.bookings.application.BookingGates;
import com.serbaros.traveler.bookings.application.Bookings;
import com.serbaros.traveler.bookings.application.TripExpenses;
import com.serbaros.traveler.bookings.application.port.BookingEvents;
import com.serbaros.traveler.bookings.application.port.BookingStore;
import com.serbaros.traveler.bookings.application.port.BookingTrip;
import com.serbaros.traveler.bookings.application.port.GateStore;
import com.serbaros.traveler.bookings.infrastructure.AuditedBookingEvents;
import com.serbaros.traveler.bookings.infrastructure.CatalogBookingTrip;
import com.serbaros.traveler.bookings.infrastructure.StoredTripExpenses;
import com.serbaros.traveler.bookings.infrastructure.persistence.JooqBookings;
import com.serbaros.traveler.finance.application.Balances;
import com.serbaros.traveler.finance.application.CommonFunds;
import com.serbaros.traveler.finance.application.Payments;
import com.serbaros.traveler.finance.application.TripExchangeRates;
import com.serbaros.traveler.finance.application.port.FinanceEvents;
import com.serbaros.traveler.finance.application.port.FinanceTrip;
import com.serbaros.traveler.finance.application.port.FundStore;
import com.serbaros.traveler.finance.application.port.PaymentStore;
import com.serbaros.traveler.finance.application.port.RateStore;
import com.serbaros.traveler.finance.infrastructure.AuditedFinanceEvents;
import com.serbaros.traveler.finance.infrastructure.CatalogFinanceTrip;
import com.serbaros.traveler.finance.infrastructure.StoredTripRates;
import com.serbaros.traveler.finance.infrastructure.persistence.JooqFunds;
import com.serbaros.traveler.finance.infrastructure.persistence.JooqPayments;
import com.serbaros.traveler.finance.infrastructure.persistence.JooqRates;
import com.serbaros.traveler.planning.application.AgendaRoutes;
import com.serbaros.traveler.planning.application.PlanCatalog;
import com.serbaros.traveler.planning.application.port.PlanStore;
import com.serbaros.traveler.planning.infrastructure.EstimatedAgendaRoutes;
import com.serbaros.traveler.shared.application.port.ActivityLog;
import com.serbaros.traveler.shared.application.port.Attachments;
import com.serbaros.traveler.shared.application.port.IdempotencyKeys;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.shared.application.port.TripRates;
import com.serbaros.traveler.trips.application.TripRoster;
import com.serbaros.traveler.trips.application.port.TripStore;
import com.serbaros.traveler.trips.infrastructure.StoredTripRoster;
import java.time.InstantSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

/**
 * Reservas, finanzas y agenda. {@code finance} depende de {@code bookings}, pero este necesita las tasas del
 * viaje: se las da el puerto {@link TripRates}, que se conecta aquí.
 */
@Configuration(proxyBeanMethods = false)
@Import({JooqBookings.class, JooqRates.class, JooqPayments.class, JooqFunds.class, JooqAgenda.class})
class MoneyConfiguration {

  @Bean
  TripRates tripRates(RateStore rates) {
    return new StoredTripRates(rates);
  }

  @Bean
  TripRoster tripRoster(TripStore trips) {
    return new StoredTripRoster(trips);
  }

  @Bean
  AgendaRoutes agendaRoutes(PlanStore plans) {
    return new EstimatedAgendaRoutes(plans);
  }

  @Bean
  BookingTrip bookingTrip(TripRoster trips, AgendaRoutes routes, PlanCatalog plans) {
    return new CatalogBookingTrip(trips, routes, plans);
  }

  @Bean
  BookingEvents bookingEvents(SecurityAudit audit) {
    return new AuditedBookingEvents(audit);
  }

  @Bean
  Bookings bookings(BookingStore bookings, BookingTrip trip, Attachments attachments, TripRates rates,
      TripAccess access, TripLock lock, IdempotencyKeys keys, ActivityLog activity, TransactionRunner transactions,
      InstantSource clock) {
    return new Bookings(bookings, trip, attachments, rates, access, lock, keys, activity, transactions, clock);
  }

  @Bean
  BookingApproval bookingApproval(GateStore gates, BookingStore bookings, BookingTrip trip, TripAccess access,
      TripLock lock, IdempotencyKeys keys, ActivityLog activity, BookingEvents events, TransactionRunner transactions,
      InstantSource clock) {
    return new BookingApproval(gates, bookings, trip, access, lock, keys, activity, events, transactions, clock);
  }

  @Bean
  TripExpenses tripExpenses(BookingStore bookings, BookingTrip trip) {
    return new StoredTripExpenses(bookings, trip);
  }

  @Bean
  FinanceTrip financeTrip(TripRoster trips, BookingGates gates, TripExpenses expenses, AgendaRoutes plans) {
    return new CatalogFinanceTrip(trips, gates, expenses, plans);
  }

  @Bean
  FinanceEvents financeEvents(SecurityAudit audit) {
    return new AuditedFinanceEvents(audit);
  }

  @Bean
  Balances balances(FinanceTrip trip, PaymentStore payments, FundStore funds, TripRates rates, TripAccess access,
      TripLock lock, TransactionRunner transactions) {
    return new Balances(trip, payments, funds, rates, access, lock, transactions);
  }

  @Bean
  Payments payments(PaymentStore payments, FundStore funds, FinanceTrip trip, Attachments attachments,
      TripRates rates, TripAccess access, TripLock lock, IdempotencyKeys keys, ActivityLog activity,
      FinanceEvents events, TransactionRunner transactions, InstantSource clock) {
    return new Payments(payments, funds, trip, attachments, rates, access, lock, keys, activity, events,
        transactions, clock);
  }

  @Bean
  CommonFunds commonFunds(FundStore funds, PaymentStore payments, FinanceTrip trip, TripRates rates,
      TripAccess access, TripLock lock, IdempotencyKeys keys, ActivityLog activity, FinanceEvents events,
      TransactionRunner transactions, InstantSource clock) {
    return new CommonFunds(funds, payments, trip, rates, access, lock, keys, activity, events, transactions, clock);
  }

  @Bean
  TripExchangeRates tripExchangeRates(RateStore rates, TripAccess access, TripLock lock, ActivityLog activity,
      FinanceEvents events, TransactionRunner transactions, InstantSource clock) {
    return new TripExchangeRates(rates, access, lock, activity, events, transactions, clock);
  }

  @Bean
  AgendaEntries agendaEntries(AgendaStore agenda, Attachments attachments, TripAccess access, TripLock lock,
      IdempotencyKeys keys, TransactionRunner transactions, InstantSource clock) {
    return new AgendaEntries(agenda, attachments, access, lock, keys, transactions, clock);
  }

  @Bean
  Experiences experiences(AgendaStore agenda, Attachments attachments, TripAccess access, TripLock lock,
      TransactionRunner transactions, InstantSource clock) {
    return new Experiences(agenda, attachments, access, lock, transactions, clock);
  }
}
