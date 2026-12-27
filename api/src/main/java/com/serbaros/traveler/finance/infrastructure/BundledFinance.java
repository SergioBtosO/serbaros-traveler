package com.serbaros.traveler.finance.infrastructure;

import com.serbaros.traveler.finance.application.Balances;
import com.serbaros.traveler.finance.application.port.FundStore;
import com.serbaros.traveler.finance.application.port.PaymentStore;
import com.serbaros.traveler.finance.application.port.RateStore;
import com.serbaros.traveler.finance.domain.CommonFund;
import com.serbaros.traveler.finance.domain.Contribution;
import com.serbaros.traveler.finance.domain.ExchangeRates;
import com.serbaros.traveler.finance.domain.Payment;
import com.serbaros.traveler.finance.domain.Settlement;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.tripimport.application.BundleBalances;
import com.serbaros.traveler.tripimport.application.BundleCodes;
import com.serbaros.traveler.tripimport.application.BundleDraft;
import com.serbaros.traveler.tripimport.application.BundlePart;
import com.serbaros.traveler.tripimport.application.TripBundle;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

/** Las tasas, los pagos y el fondo de un viaje subido, y los saldos que salen de lo guardado. */
public class BundledFinance implements BundlePart, BundleBalances {

  private static final Pattern TRIP_RATES = Pattern.compile("trip-([1-9][0-9]{0,8})");

  private final RateStore rates;
  private final PaymentStore payments;
  private final FundStore funds;
  private final Balances balances;

  public BundledFinance(RateStore rates, PaymentStore payments, FundStore funds, Balances balances) {
    this.rates = rates;
    this.payments = payments;
    this.funds = funds;
    this.balances = balances;
  }

  @Override
  public void store(TripBundle bundle, UUID userId, Instant now) {
    UUID tripId = bundle.trip().id();
    int version = ratesVersion(bundle);
    if (version > 0) {
      rates.add(new ExchangeRates(tripId, version,
          bundle.rates() == null ? Map.of() : bundle.rates().overrides()), userId, now);
    }
    payments.addAll(tripId, bundle.payments().stream().map(payment -> new Payment(payment.id(), 0, payment.from(),
        payment.to(), payment.amount(), BundleCodes.of(Payment.Type.class, payment.type()), payment.date(),
        BundleCodes.of(Payment.Method.class, payment.method()), payment.notes(), payment.appliedRate(),
        payment.receiptFileId(), payment.receiptName(), userId, payment.createdAt())).toList(), now);
    if (bundle.fund() != null) {
      funds.save(new CommonFund(tripId, 0, bundle.fund().closed(), bundle.fund().contributions().stream()
          .map(contribution -> toDomain(contribution, userId)).toList()), userId, now);
    }
  }

  @Override
  public void read(UUID tripId, UUID userId, BundleDraft into) {
    var fund = funds.find(tripId);
    var own = rates.find(tripId);
    into.finance(payments.list(tripId).reversed().stream().map(payment -> new TripBundle.Payment(payment.id(),
            payment.createdAt(), payment.from(), payment.to(), payment.amount(), payment.type().toString(),
            payment.date(), payment.method().toString(), payment.notes(), payment.appliedRate(),
            payment.receiptFileId(), payment.receiptName())).toList(),
        fund.version() == 0 ? null : new TripBundle.Fund(fund.closed(),
            fund.contributions().stream().map(BundledFinance::toBundle).toList(), null),
        own.version() == 0 ? null : new TripBundle.Rates(own.version(), own.overrides()));
  }

  private static TripBundle.Contribution toBundle(Contribution contribution) {
    return new TripBundle.Contribution(contribution.id(), contribution.memberId(), contribution.amount(),
        contribution.date(), contribution.method(), contribution.notes(),
        new Money(contribution.eurMinor(), Currency.EUR), contribution.appliedRate(),
        contribution.status().toString(), contribution.origin().toString());
  }

  @Override
  public Map<UUID, Long> of(CurrentUser user, UUID tripId) {
    return balances.get(user, tripId).settlement().balances().stream()
        .collect(Collectors.toMap(Settlement.Balance::memberId, Settlement.Balance::net));
  }

  /** La mayor que cite el viaje, aunque ya no tenga tasas propias: así ningún {@code trip-<n>} se repite (03, §3.1). */
  private static int ratesVersion(TripBundle bundle) {
    var applied = Stream.of(bundle.items().stream().map(TripBundle.Item::appliedRate),
        bundle.payments().stream().map(TripBundle.Payment::appliedRate),
        (bundle.fund() == null ? List.<TripBundle.Contribution>of() : bundle.fund().contributions()).stream()
            .map(TripBundle.Contribution::appliedRate)).flatMap(rates -> rates);
    return IntStream.concat(IntStream.of(bundle.rates() == null ? 0 : bundle.rates().localVersion()),
        applied.filter(Objects::nonNull).map(AppliedRate::tableVersion).map(TRIP_RATES::matcher)
            .filter(Matcher::matches).mapToInt(name -> Integer.parseInt(name.group(1))))
        .max().orElse(0);
  }

  private static Contribution toDomain(TripBundle.Contribution contribution, UUID userId) {
    return new Contribution(contribution.id(), contribution.memberId(), contribution.amount(),
        contribution.amountEur().amountMinor(), contribution.appliedRate(), contribution.date(),
        contribution.method(), contribution.notes(),
        BundleCodes.of(Contribution.Status.class, contribution.status()),
        BundleCodes.of(Contribution.Origin.class, contribution.origin()), userId);
  }
}
