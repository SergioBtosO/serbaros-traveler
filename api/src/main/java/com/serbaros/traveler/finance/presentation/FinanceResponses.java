package com.serbaros.traveler.finance.presentation;

import com.serbaros.traveler.finance.application.Balances;
import com.serbaros.traveler.finance.application.CommonFunds;
import com.serbaros.traveler.finance.application.Payments;
import com.serbaros.traveler.finance.domain.Contribution;
import com.serbaros.traveler.finance.domain.ExchangeRates;
import com.serbaros.traveler.finance.domain.Payment;
import com.serbaros.traveler.finance.domain.Settlement;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.presentation.AppliedRateResponse;
import com.serbaros.traveler.shared.presentation.ReplyHeaders;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Respuestas de finanzas. Los importes calculados van en EUR. */
final class FinanceResponses {

  private FinanceResponses() {}

  record MemberBalance(UUID memberId, Money paid, Money imputedContribution, Money share, Money sent, Money received,
      Money net) {}

  record TransferResponse(UUID from, UUID to, Money amount, Money alreadyPaid) {}

  record CategoryTotal(String category, Money amount, int percent) {}

  record FundBalance(Money contributed, Money spent, Money available, Money unallocatedDeficit, boolean closed) {}

  record TripBalance(String balanceRevision, Currency calculationCurrency, Currency displayCurrency,
      List<MemberBalance> balances, List<TransferResponse> simplified, List<TransferResponse> pairwise, Money pending,
      boolean settled, Money actualTotal, Money plannedTotal, Money refundsTotal, List<CategoryTotal> categories,
      FundBalance fund, boolean routeApproved, boolean canRegisterPayment) {}

  record PaymentResponse(UUID id, int version, UUID from, UUID to, Money amount, Payment.Type type, LocalDate date,
      Payment.Method method, String notes, AppliedRateResponse appliedRate, FileRef receipt, String receiptName,
      boolean recordedByMe, Instant createdAt) {}

  record PaymentPage(List<PaymentResponse> items, String nextCursor) {}

  record FundPosition(UUID memberId, Money contributed, Money pending, Money refundShare, Money imputed) {}

  record ContributionResponse(UUID id, UUID memberId, Money amount, LocalDate date, String method, String notes,
      Money amountEur, AppliedRateResponse appliedRate, Contribution.Status status, Contribution.Origin origin,
      boolean recordedByMe) {}

  /** @param version {@code null} si aún no existe */
  record CommonFundResponse(Integer version, boolean closed, Money contributed, Money pending, Money spent,
      Money balance, Money unallocatedDeficit, List<FundPosition> positions,
      List<ContributionResponse> contributions) {}

  /** @param version {@code null} si nunca ha tenido tasas propias */
  record ExchangeRatesResponse(Integer version, String tableVersion, Map<Currency, String> overrides,
      Map<Currency, String> effective) {}

  static TripBalance body(Balances.View view) {
    var settlement = view.settlement();
    var totals = view.totals();
    var fund = view.fund();
    return new TripBalance(view.revision(), Currency.EUR, view.displayCurrency(),
        settlement.balances().stream().map(balance -> new MemberBalance(balance.memberId(), eur(balance.paid()),
            eur(balance.imputed()), eur(balance.share()), eur(balance.sent()), eur(balance.received()),
            eur(balance.net()))).toList(),
        transfers(settlement.simplified()), transfers(settlement.pairwise()), eur(settlement.pending()),
        settlement.settled(), eur(totals.actual()), eur(totals.planned()), eur(totals.refunds()),
        totals.categories().stream()
            .map(total -> new CategoryTotal(total.category(), eur(total.amount()), total.percent())).toList(),
        new FundBalance(eur(fund.contributed()), eur(fund.spent()), eur(fund.balance()),
            eur(fund.unallocatedDeficit()), view.fundClosed()),
        view.routeApproved(), view.canRegisterPayment());
  }

  static PaymentResponse body(Payments.View view, CurrentUser user) {
    Payment payment = view.payment();
    return new PaymentResponse(payment.id(), payment.version(), payment.from(), payment.to(), payment.amount(),
        payment.type(), payment.date(), payment.method(), payment.notes(),
        AppliedRateResponse.of(payment.appliedRate()), view.receipt(), payment.receiptName(),
        user.userId().equals(payment.recordedBy()), payment.createdAt());
  }

  static CommonFundResponse body(CommonFunds.View view, CurrentUser user, boolean replayed,
      HttpServletResponse response) {
    ReplyHeaders.set(response, view.fund().version(), replayed);
    return body(view, user);
  }

  static CommonFundResponse body(CommonFunds.View view, CurrentUser user) {
    var fund = view.fund();
    var statement = view.statement();
    return new CommonFundResponse(fund.version() == 0 ? null : fund.version(), fund.closed(),
        eur(statement.contributed()), eur(statement.pending()), eur(statement.spent()), eur(statement.balance()),
        eur(statement.unallocatedDeficit()), statement.positions().stream()
            .map(position -> new FundPosition(position.memberId(), eur(position.contributed()),
                eur(position.pending()), eur(position.refundShare()), eur(position.imputed()))).toList(),
        fund.contributions().stream().map(contribution -> new ContributionResponse(contribution.id(),
            contribution.memberId(), contribution.amount(), contribution.date(), contribution.method(),
            contribution.notes(), eur(contribution.eurMinor()), AppliedRateResponse.of(contribution.appliedRate()),
            contribution.status(), contribution.origin(),
            user.userId().equals(contribution.recordedBy()))).toList());
  }

  static ExchangeRatesResponse body(ExchangeRates rates, HttpServletResponse response) {
    ReplyHeaders.set(response, rates.version(), false);
    return body(rates);
  }

  static ExchangeRatesResponse body(ExchangeRates rates) {
    Map<Currency, String> overrides = new EnumMap<>(Currency.class);
    rates.overrides().forEach((currency, rate) -> overrides.put(currency, rate.toString()));
    Map<Currency, String> effective = new EnumMap<>(Currency.class);
    for (Currency currency : Currency.values()) {
      if (currency != Currency.EUR) {
        effective.put(currency, rates.table().rate(currency).toString());
      }
    }
    return new ExchangeRatesResponse(
        rates.version() == 0 ? null : rates.version(), rates.table().version(), overrides, effective);
  }

  private static List<TransferResponse> transfers(List<Settlement.Transfer> transfers) {
    return transfers.stream().map(transfer -> new TransferResponse(transfer.from(), transfer.to(),
        eur(transfer.amount()), eur(transfer.alreadyPaid()))).toList();
  }

  private static Money eur(long minor) {
    return new Money(minor, Currency.EUR);
  }
}
