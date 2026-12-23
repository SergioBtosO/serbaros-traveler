package com.serbaros.traveler.finance.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.TripExchangeRate.TRIP_EXCHANGE_RATE;
import static com.serbaros.travelerdb.tables.TripExchangeRates.TRIP_EXCHANGE_RATES;
import static java.time.ZoneOffset.UTC;

import com.serbaros.traveler.finance.application.port.RateStore;
import com.serbaros.traveler.finance.domain.ExchangeRates;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.travelerdb.tables.records.TripExchangeRateRecord;
import java.time.Instant;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqRates implements RateStore {

  private final DSLContext database;

  public JooqRates(DSLContext database) {
    this.database = database;
  }

  @Override
  public ExchangeRates find(UUID tripId) {
    Integer version = version(tripId);
    return version == null ? ExchangeRates.none(tripId) : new ExchangeRates(tripId, version,
        database.selectFrom(TRIP_EXCHANGE_RATE).where(TRIP_EXCHANGE_RATE.TRIP_ID.eq(tripId))
            .fetchMap(rate -> Currency.valueOf(rate.getCurrency()),
                rate -> new RateFraction(rate.getRateNum(), rate.getRateDen())));
  }

  @Override
  public ExchangeRates save(ExchangeRates rates, UUID changedBy, Instant now) {
    UUID tripId = rates.tripId();
    int saved = rates.version() == 0
        ? database.insertInto(TRIP_EXCHANGE_RATES)
            .set(TRIP_EXCHANGE_RATES.TRIP_ID, tripId)
            .set(TRIP_EXCHANGE_RATES.CREATED_AT, now.atOffset(UTC))
            .set(TRIP_EXCHANGE_RATES.UPDATED_AT, now.atOffset(UTC))
            .set(TRIP_EXCHANGE_RATES.CREATED_BY, changedBy)
            .set(TRIP_EXCHANGE_RATES.UPDATED_BY, changedBy)
            .onConflictDoNothing().execute()
        : database.update(TRIP_EXCHANGE_RATES)
            .set(TRIP_EXCHANGE_RATES.VERSION, TRIP_EXCHANGE_RATES.VERSION.plus(1))
            .set(TRIP_EXCHANGE_RATES.UPDATED_AT, now.atOffset(UTC))
            .set(TRIP_EXCHANGE_RATES.UPDATED_BY, changedBy)
            .where(TRIP_EXCHANGE_RATES.TRIP_ID.eq(tripId), TRIP_EXCHANGE_RATES.VERSION.eq(rates.version()))
            .execute();
    if (saved == 0) {
      throw ProblemException.versionConflict("ExchangeRates", tripId, version(tripId));
    }
    database.deleteFrom(TRIP_EXCHANGE_RATE).where(TRIP_EXCHANGE_RATE.TRIP_ID.eq(tripId)).execute();
    if (!rates.overrides().isEmpty()) {
      database.insertInto(TRIP_EXCHANGE_RATE, TRIP_EXCHANGE_RATE.fields()).valuesOfRecords(
          rates.overrides().entrySet().stream().map(rate -> new TripExchangeRateRecord(tripId, rate.getKey().name(),
              rate.getValue().numerator(), rate.getValue().denominator())).toList()).execute();
    }
    return find(tripId);
  }

  private Integer version(UUID tripId) {
    return database.select(TRIP_EXCHANGE_RATES.VERSION).from(TRIP_EXCHANGE_RATES)
        .where(TRIP_EXCHANGE_RATES.TRIP_ID.eq(tripId)).fetchOne(TRIP_EXCHANGE_RATES.VERSION);
  }
}
