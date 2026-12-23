package com.serbaros.traveler.finance.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.CommonFund.COMMON_FUND;
import static com.serbaros.travelerdb.tables.FundContribution.FUND_CONTRIBUTION;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.max;

import com.serbaros.traveler.finance.application.port.FundStore;
import com.serbaros.traveler.finance.domain.CommonFund;
import com.serbaros.traveler.finance.domain.Contribution;
import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.travelerdb.tables.records.FundContributionRecord;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jooq.DSLContext;

/** Las posiciones no se renumeran: así un aporte borrado no mueve a los demás. */
public class JooqFunds implements FundStore {

  private final DSLContext database;

  public JooqFunds(DSLContext database) {
    this.database = database;
  }

  @Override
  public CommonFund find(UUID tripId) {
    var fund = database.fetchOne(COMMON_FUND, COMMON_FUND.TRIP_ID.eq(tripId));
    return fund == null ? CommonFund.empty(tripId) : new CommonFund(tripId, fund.getVersion(), fund.getClosed(),
        database.selectFrom(FUND_CONTRIBUTION).where(FUND_CONTRIBUTION.TRIP_ID.eq(tripId))
            .orderBy(FUND_CONTRIBUTION.POSITION).fetch(JooqFunds::toDomain));
  }

  @Override
  public CommonFund save(CommonFund fund, UUID changedBy, Instant now) {
    UUID tripId = fund.tripId();
    int saved = fund.version() == 0
        ? database.insertInto(COMMON_FUND)
            .set(COMMON_FUND.TRIP_ID, tripId)
            .set(COMMON_FUND.CLOSED, fund.closed())
            .set(COMMON_FUND.CREATED_AT, now.atOffset(UTC))
            .set(COMMON_FUND.UPDATED_AT, now.atOffset(UTC))
            .set(COMMON_FUND.CREATED_BY, changedBy)
            .set(COMMON_FUND.UPDATED_BY, changedBy)
            .onConflictDoNothing().execute()
        : database.update(COMMON_FUND)
            .set(COMMON_FUND.CLOSED, fund.closed())
            .set(COMMON_FUND.VERSION, COMMON_FUND.VERSION.plus(1))
            .set(COMMON_FUND.UPDATED_AT, now.atOffset(UTC))
            .set(COMMON_FUND.UPDATED_BY, changedBy)
            .where(COMMON_FUND.TRIP_ID.eq(tripId), COMMON_FUND.VERSION.eq(fund.version()))
            .execute();
    CommonFund before = find(tripId);
    if (saved == 0) {
      throw ProblemException.versionConflict("CommonFund", tripId, before.version() == 0 ? null : before.version());
    }
    saveContributions(tripId, before.contributions(), fund.contributions());
    return find(tripId);
  }

  /** De un aporte guardado solo cambia el estado. */
  private void saveContributions(UUID tripId, List<Contribution> before, List<Contribution> after) {
    Map<UUID, Contribution> stored = before.stream().collect(Collectors.toMap(Contribution::id, Function.identity()));
    var kept = after.stream().map(Contribution::id).collect(Collectors.toSet());
    database.deleteFrom(FUND_CONTRIBUTION).where(FUND_CONTRIBUTION.TRIP_ID.eq(tripId),
        FUND_CONTRIBUTION.ID.in(stored.keySet().stream().filter(id -> !kept.contains(id)).toList())).execute();
    Integer last = database.select(max(FUND_CONTRIBUTION.POSITION)).from(FUND_CONTRIBUTION)
        .where(FUND_CONTRIBUTION.TRIP_ID.eq(tripId)).fetchSingle().value1();
    int next = last == null ? 0 : last + 1;
    List<FundContributionRecord> added = new ArrayList<>();
    for (Contribution contribution : after) {
      Contribution old = stored.get(contribution.id());
      if (old == null) {
        added.add(toRecord(tripId, contribution, next++));
      } else if (old.status() != contribution.status()) {
        database.update(FUND_CONTRIBUTION).set(FUND_CONTRIBUTION.STATUS, contribution.status().toString())
            .where(FUND_CONTRIBUTION.TRIP_ID.eq(tripId), FUND_CONTRIBUTION.ID.eq(contribution.id())).execute();
      }
    }
    if (!added.isEmpty()) {
      database.insertInto(FUND_CONTRIBUTION, FUND_CONTRIBUTION.fields()).valuesOfRecords(added).execute();
    }
  }

  private static FundContributionRecord toRecord(UUID tripId, Contribution contribution, int position) {
    var rate = contribution.appliedRate();
    var row = new FundContributionRecord();
    row.setTripId(tripId);
    row.setId(contribution.id());
    row.setPosition(position);
    row.setMemberId(contribution.memberId());
    row.setAmountMinor(contribution.amount().amountMinor());
    row.setAmountCurrency(contribution.amount().currency().name());
    row.setAmountEurMinor(contribution.eurMinor());
    row.setRateTableVersion(rate.tableVersion());
    row.setRateFrom(rate.from().name());
    row.setRateTo(rate.to().name());
    row.setRateNum(rate.rate().numerator());
    row.setRateDen(rate.rate().denominator());
    row.setDate(contribution.date());
    row.setMethod(contribution.method());
    row.setNotes(contribution.notes());
    row.setStatus(contribution.status().toString());
    row.setOrigin(contribution.origin().toString());
    row.setCreatedBy(contribution.recordedBy());
    return row;
  }

  private static Contribution toDomain(FundContributionRecord row) {
    return new Contribution(row.getId(), row.getMemberId(),
        new Money(row.getAmountMinor(), Currency.valueOf(row.getAmountCurrency())), row.getAmountEurMinor(),
        new AppliedRate(row.getRateTableVersion(), Currency.valueOf(row.getRateFrom()),
            Currency.valueOf(row.getRateTo()), new RateFraction(row.getRateNum(), row.getRateDen())),
        row.getDate(), row.getMethod(), row.getNotes(), Codes.of(Contribution.Status.class, row.getStatus()),
        Codes.of(Contribution.Origin.class, row.getOrigin()), row.getCreatedBy());
  }
}
