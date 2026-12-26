package com.serbaros.traveler.bookings.infrastructure.persistence;

import static com.serbaros.travelerdb.tables.BookingItem.BOOKING_ITEM;
import static com.serbaros.travelerdb.tables.BookingItemParticipant.BOOKING_ITEM_PARTICIPANT;
import static java.time.ZoneOffset.UTC;
import static org.jooq.impl.DSL.any;
import static org.jooq.impl.DSL.noCondition;
import static org.jooq.impl.DSL.row;

import com.serbaros.traveler.bookings.application.port.BookingStore;
import com.serbaros.traveler.bookings.domain.BookingCategory;
import com.serbaros.traveler.bookings.domain.BookingDetails;
import com.serbaros.traveler.bookings.domain.BookingDirection;
import com.serbaros.traveler.bookings.domain.BookingItem;
import com.serbaros.traveler.bookings.domain.BookingStatus;
import com.serbaros.traveler.bookings.domain.Participants;
import com.serbaros.traveler.bookings.domain.Payer;
import com.serbaros.traveler.files.application.FileReferences;
import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.FilePurpose;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.Page;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.travelerdb.tables.records.BookingItemParticipantRecord;
import com.serbaros.travelerdb.tables.records.BookingItemRecord;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jooq.Condition;
import org.jooq.DSLContext;

public class JooqBookings implements BookingStore, FileReferences {

  private final DSLContext database;

  public JooqBookings(DSLContext database) {
    this.database = database;
  }

  @Override
  public Optional<BookingItem> find(UUID tripId, UUID id) {
    return fetch(tripId, BOOKING_ITEM.ID.eq(id), 1).stream().findFirst();
  }

  @Override
  public List<BookingItem> list(UUID tripId) {
    return fetch(tripId, noCondition(), Integer.MAX_VALUE);
  }

  @Override
  public List<BookingItem> list(UUID tripId, Page.Position after, int max) {
    return fetch(tripId, after == null ? noCondition() : row(BOOKING_ITEM.CREATED_AT, BOOKING_ITEM.ID)
        .gt(after.createdAt().atOffset(UTC), after.id()), max);
  }

  @Override
  public int count(UUID tripId) {
    return database.fetchCount(BOOKING_ITEM, BOOKING_ITEM.TRIP_ID.eq(tripId));
  }

  @Override
  public BookingItem add(UUID tripId, BookingItem item, UUID createdBy) {
    addAll(tripId, List.of(item), createdBy, item.createdAt());
    return find(tripId, item.id()).orElseThrow();
  }

  @Override
  public void addAll(UUID tripId, List<BookingItem> items, UUID createdBy, Instant now) {
    database.batchInsert(items.stream().map(item -> {
      var row = columns(item);
      row.setTripId(tripId);
      row.setId(item.id());
      row.setCreatedAt(item.createdAt().atOffset(UTC));
      row.setUpdatedAt(now.atOffset(UTC));
      row.setCreatedBy(createdBy);
      row.setUpdatedBy(createdBy);
      return row;
    }).toList()).execute();
    database.batchInsert(items.stream().flatMap(item -> participants(tripId, item).stream()).toList()).execute();
  }

  @Override
  public BookingItem save(UUID tripId, BookingItem item, UUID changedBy, Instant now) {
    int updated = database.update(BOOKING_ITEM)
        .set(columns(item))
        .set(BOOKING_ITEM.VERSION, BOOKING_ITEM.VERSION.plus(1))
        .set(BOOKING_ITEM.UPDATED_AT, now.atOffset(UTC))
        .set(BOOKING_ITEM.UPDATED_BY, changedBy)
        .where(BOOKING_ITEM.TRIP_ID.eq(tripId), BOOKING_ITEM.ID.eq(item.id()),
            BOOKING_ITEM.VERSION.eq(item.version()))
        .execute();
    if (updated == 0) {
      throw ProblemException.versionConflict("BookingItem", item.id(), database.select(BOOKING_ITEM.VERSION)
          .from(BOOKING_ITEM).where(BOOKING_ITEM.TRIP_ID.eq(tripId), BOOKING_ITEM.ID.eq(item.id()))
          .fetchOne(BOOKING_ITEM.VERSION));
    }
    database.deleteFrom(BOOKING_ITEM_PARTICIPANT).where(BOOKING_ITEM_PARTICIPANT.TRIP_ID.eq(tripId),
        BOOKING_ITEM_PARTICIPANT.ITEM_ID.eq(item.id())).execute();
    database.batchInsert(participants(tripId, item)).execute();
    return find(tripId, item.id()).orElseThrow();
  }

  @Override
  public FilePurpose purpose() {
    return FilePurpose.BOOKING_RECEIPT;
  }

  @Override
  public void clear(UUID tripId, UUID fileId, Instant now) {
    database.update(BOOKING_ITEM)
        .setNull(BOOKING_ITEM.RECEIPT_FILE_ID)
        .set(BOOKING_ITEM.RECEIPT_NAME, "")
        .set(BOOKING_ITEM.VERSION, BOOKING_ITEM.VERSION.plus(1))
        .set(BOOKING_ITEM.UPDATED_AT, now.atOffset(UTC))
        .setNull(BOOKING_ITEM.UPDATED_BY)
        .where(BOOKING_ITEM.TRIP_ID.eq(tripId), BOOKING_ITEM.RECEIPT_FILE_ID.eq(fileId)).execute();
  }

  @Override
  public void delete(UUID tripId, UUID id) {
    database.deleteFrom(BOOKING_ITEM).where(BOOKING_ITEM.TRIP_ID.eq(tripId), BOOKING_ITEM.ID.eq(id)).execute();
  }

  private static List<BookingItemParticipantRecord> participants(UUID tripId, BookingItem item) {
    ExpenseSplit split = item.details().split();
    Map<UUID, Long> weights = split.entries().stream()
        .collect(Collectors.toMap(ExpenseSplit.Entry::memberId, ExpenseSplit.Entry::weight));
    List<BookingItemParticipantRecord> rows = new ArrayList<>();
    for (UUID member : item.details().participants().memberIds()) {
      Long weight = weights.get(member);
      rows.add(new BookingItemParticipantRecord(tripId, item.id(), member, rows.size(),
          split.kind() == ExpenseSplit.Kind.SHARES ? weight.intValue() : null,
          split.kind() == ExpenseSplit.Kind.EXACT ? weight : null));
    }
    return rows;
  }

  private static BookingItemRecord columns(BookingItem item) {
    BookingDetails details = item.details();
    var source = item.source();
    var rate = item.appliedRate();
    var row = new BookingItemRecord();
    row.setCategory(details.category().toString());
    row.setDirection(details.direction().toString());
    row.setTitle(details.title());
    row.setStatus(details.status().toString());
    row.setCostMinor(details.cost().amountMinor());
    row.setCostCurrency(details.cost().currency().name());
    row.setPayerKind(details.payer().kind().toString());
    row.setPayerMemberId(details.payer().memberId());
    row.setParticipantsMode(details.participants().mode().toString());
    row.setSplitKind(details.split().kind().toString());
    row.setStartDate(details.startDate());
    row.setEndDate(details.endDate());
    row.setLocation(details.location());
    row.setCode(details.code());
    row.setUrl(details.url());
    row.setNotes(details.notes());
    row.setSourceKey(item.sourceKey());
    row.setSourceKind(source == null ? null : source.kind().toString());
    row.setSourceRouteId(source == null ? null : source.routeId());
    row.setSourceStopId(source == null ? null : source.stopId());
    row.setSourceFromStopId(source == null ? null : source.fromStopId());
    row.setRouteStopRef(item.routeStopRef());
    row.setManuallyEdited(item.manuallyEdited());
    row.setRateTableVersion(rate == null ? null : rate.tableVersion());
    row.setRateFrom(rate == null ? null : rate.from().name());
    row.setRateTo(rate == null ? null : rate.to().name());
    row.setRateNum(rate == null ? null : rate.rate().numerator());
    row.setRateDen(rate == null ? null : rate.rate().denominator());
    row.setReceiptFileId(item.receiptFileId());
    row.setReceiptName(item.receiptName());
    return row;
  }

  /** Por orden de alta. */
  private List<BookingItem> fetch(UUID tripId, Condition which, int max) {
    var rows = database.selectFrom(BOOKING_ITEM).where(BOOKING_ITEM.TRIP_ID.eq(tripId), which)
        .orderBy(BOOKING_ITEM.CREATED_AT, BOOKING_ITEM.ID).limit(max).fetch();
    var people = database.selectFrom(BOOKING_ITEM_PARTICIPANT)
        .where(BOOKING_ITEM_PARTICIPANT.TRIP_ID.eq(tripId),
            BOOKING_ITEM_PARTICIPANT.ITEM_ID.eq(any(rows.getValues(BOOKING_ITEM.ID).toArray(UUID[]::new))))
        .orderBy(BOOKING_ITEM_PARTICIPANT.POSITION).fetchGroups(BOOKING_ITEM_PARTICIPANT.ITEM_ID);
    return rows.map(row -> toDomain(row, people.containsKey(row.getId()) ? people.get(row.getId()) : List.of()));
  }

  private static BookingItem toDomain(BookingItemRecord row, List<BookingItemParticipantRecord> people) {
    var split = Codes.of(ExpenseSplit.Kind.class, row.getSplitKind());
    var details = new BookingDetails(Codes.of(BookingCategory.class, row.getCategory()),
        Codes.of(BookingDirection.class, row.getDirection()), row.getTitle(),
        Codes.of(BookingStatus.class, row.getStatus()),
        new Money(row.getCostMinor(), Currency.valueOf(row.getCostCurrency())),
        new Payer(Codes.of(Payer.Kind.class, row.getPayerKind()), row.getPayerMemberId()),
        new Participants(Codes.of(Participants.Mode.class, row.getParticipantsMode()),
            people.stream().map(BookingItemParticipantRecord::getMemberId).toList()),
        split == ExpenseSplit.Kind.EQUAL ? ExpenseSplit.EQUAL : new ExpenseSplit(split, people.stream()
            .map(person -> new ExpenseSplit.Entry(person.getMemberId(), split == ExpenseSplit.Kind.SHARES
                ? person.getShareHundredths().longValue() : person.getExactMinor())).toList()),
        row.getStartDate(), row.getEndDate(), row.getLocation(), row.getCode(), row.getUrl(), row.getNotes());
    var source = row.getSourceKind() == null ? null : new BookingItem.Source(
        Codes.of(BookingItem.Source.Kind.class, row.getSourceKind()), row.getSourceRouteId(), row.getSourceStopId(),
        row.getSourceFromStopId());
    var rate = row.getRateFrom() == null ? null : new AppliedRate(row.getRateTableVersion(),
        Currency.valueOf(row.getRateFrom()), Currency.valueOf(row.getRateTo()),
        new RateFraction(row.getRateNum(), row.getRateDen()));
    return new BookingItem(row.getId(), row.getVersion(), details, row.getRouteStopRef(), row.getSourceKey(), source,
        row.getManuallyEdited(), rate, row.getReceiptFileId(), row.getReceiptName(), row.getCreatedAt().toInstant());
  }
}
