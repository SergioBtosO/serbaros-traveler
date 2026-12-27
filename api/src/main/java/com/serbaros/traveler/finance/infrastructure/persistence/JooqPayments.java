package com.serbaros.traveler.finance.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.Payment.PAYMENT;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.noCondition;
import static org.jooq.impl.DSL.row;

import com.serbaros.traveler.files.application.FileReferences;
import com.serbaros.traveler.finance.application.port.PaymentStore;
import com.serbaros.traveler.finance.domain.Payment;
import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.travelerdb.tables.records.PaymentRecord;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jooq.DSLContext;

public class JooqPayments implements PaymentStore, FileReferences {

  private final DSLContext database;

  public JooqPayments(DSLContext database) {
    this.database = database;
  }

  @Override
  public Optional<Payment> find(UUID tripId, UUID id) {
    return database.fetchOptional(PAYMENT, PAYMENT.TRIP_ID.eq(tripId), PAYMENT.ID.eq(id)).map(JooqPayments::toDomain);
  }

  @Override
  public List<Payment> list(UUID tripId) {
    return list(tripId, null, Integer.MAX_VALUE);
  }

  @Override
  public List<Payment> list(UUID tripId, Page.Position before, int max) {
    return database.selectFrom(PAYMENT)
        .where(PAYMENT.TRIP_ID.eq(tripId), before == null ? noCondition()
            : row(PAYMENT.CREATED_AT, PAYMENT.ID).lt(before.createdAt().atOffset(UTC), before.id()))
        .orderBy(PAYMENT.CREATED_AT.desc(), PAYMENT.ID.desc())
        .limit(max)
        .fetch(JooqPayments::toDomain);
  }

  @Override
  public Payment add(UUID tripId, Payment payment) {
    addAll(tripId, List.of(payment), payment.createdAt());
    return find(tripId, payment.id()).orElseThrow();
  }

  @Override
  public void addAll(UUID tripId, List<Payment> payments, Instant now) {
    database.batchInsert(payments.stream().map(payment -> toRecord(tripId, payment, now)).toList()).execute();
  }

  private static PaymentRecord toRecord(UUID tripId, Payment payment, Instant now) {
    var rate = payment.appliedRate();
    var row = new PaymentRecord();
    row.setTripId(tripId);
    row.setId(payment.id());
    row.setFromMemberId(payment.from());
    row.setToMemberId(payment.to());
    row.setAmountMinor(payment.amount().amountMinor());
    row.setAmountCurrency(payment.amount().currency().name());
    row.setRateTableVersion(rate.tableVersion());
    row.setRateFrom(rate.from().name());
    row.setRateTo(rate.to().name());
    row.setRateNum(rate.rate().numerator());
    row.setRateDen(rate.rate().denominator());
    row.setType(payment.type().toString());
    row.setDate(payment.date());
    row.setMethod(payment.method().toString());
    row.setNotes(payment.notes());
    row.setReceiptFileId(payment.receiptFileId());
    row.setReceiptName(payment.receiptName());
    row.setCreatedAt(payment.createdAt().atOffset(UTC));
    row.setUpdatedAt(now.atOffset(UTC));
    row.setCreatedBy(payment.recordedBy());
    row.setUpdatedBy(payment.recordedBy());
    return row;
  }

  @Override
  public FilePurpose purpose() {
    return FilePurpose.PAYMENT_RECEIPT;
  }

  @Override
  public void clear(UUID tripId, UUID fileId, Instant now) {
    database.update(PAYMENT)
        .setNull(PAYMENT.RECEIPT_FILE_ID)
        .set(PAYMENT.RECEIPT_NAME, "")
        .set(PAYMENT.VERSION, PAYMENT.VERSION.plus(1))
        .set(PAYMENT.UPDATED_AT, now.atOffset(UTC))
        .setNull(PAYMENT.UPDATED_BY)
        .where(PAYMENT.TRIP_ID.eq(tripId), PAYMENT.RECEIPT_FILE_ID.eq(fileId)).execute();
  }

  @Override
  public void delete(UUID tripId, UUID id) {
    database.deleteFrom(PAYMENT).where(PAYMENT.TRIP_ID.eq(tripId), PAYMENT.ID.eq(id)).execute();
  }

  private static Payment toDomain(PaymentRecord row) {
    return new Payment(row.getId(), row.getVersion(), row.getFromMemberId(), row.getToMemberId(),
        new Money(row.getAmountMinor(), Currency.valueOf(row.getAmountCurrency())),
        Codes.of(Payment.Type.class, row.getType()), row.getDate(), Codes.of(Payment.Method.class, row.getMethod()),
        row.getNotes(), new AppliedRate(row.getRateTableVersion(), Currency.valueOf(row.getRateFrom()),
            Currency.valueOf(row.getRateTo()), new RateFraction(row.getRateNum(), row.getRateDen())),
        row.getReceiptFileId(), row.getReceiptName(), row.getCreatedBy(), row.getCreatedAt().toInstant());
  }
}
