package com.serbaros.traveler.tripimport.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Lo que no se ve desde fuera: las referencias rotas y las claves de sincronización. */
class BundleCopyTest {

  private static final Instant NOW = Instant.parse("2027-01-01T00:00:00Z");
  private static final UUID ROUTE = UUID.randomUUID();
  private static final UUID STOP = UUID.randomUUID();
  private static final UUID GONE = UUID.randomUUID();
  private static final UUID ITEM = UUID.randomUUID();
  private static final TripBundle.Journey NOWHERE = new TripBundle.Journey(null, null, null, null);

  private static TripBundle.Item item(UUID id, UUID stop, UUID stopRef) {
    return new TripBundle.Item(id, NOW, "lodging", "expense", "Hotel", "pending", new Money(100, Currency.EUR),
        "equal", null, "auto", List.of(), new ExpenseSplit(ExpenseSplit.Kind.EQUAL, List.of()), null, null, "", "",
        "", "", stopRef, "lodging:" + ROUTE + ":" + stop, new TripBundle.Source("lodging", ROUTE, stop, null), false,
        null, "recibo.pdf", GONE);
  }

  private static TripBundle bundle() {
    var stop = new TripBundle.Stop(STOP, "Roma", null, "Italia", "Italy", null, 2, null, true, null, null, null, null);
    var trip = new TripBundle.TripData(UUID.randomUUID(), NOW, "Viaje", null, null, 1, 9, Currency.EUR, null, null, GONE,
        null, List.of(new TripBundle.Member(UUID.randomUUID(), "Ana", "traveler", "confirmed", "#123456", "none", null,
            new TripBundle.Journey(GONE, STOP, null, null), null)), List.of(), List.of());
    var plan = new TripBundle.Plan(ROUTE, ROUTE, List.of(new TripBundle.Route(ROUTE, "Ruta 1", NOW, List.of(stop))),
        List.of(), "mid", Currency.EUR, null);
    return new TripBundle(trip, List.of(), plan, null,
        List.of(item(ITEM, STOP, STOP), item(UUID.randomUUID(), GONE, GONE)), List.of(),
        List.of(new TripBundle.Experience("booking:" + ITEM, NOW, true, null, "", null),
            new TripBundle.Experience("booking:" + GONE, NOW, true, null, "", null)),
        List.of(), null, null, List.of(), List.of());
  }

  @Test
  void referencesFollowTheirTargetOrDisappear() {
    TripBundle copy = BundleCopy.of(bundle(), UUID.randomUUID(), "Copia", Map.of(), NOW);
    UUID route = copy.plan().routes().getFirst().id();
    UUID stop = copy.plan().routes().getFirst().stops().getFirst().id();
    assertThat(copy.trip().title()).isEqualTo("Copia");
    assertThat(copy.plan().agendaRouteId()).isEqualTo(route).isNotEqualTo(ROUTE);
    assertThat(copy.trip().members().getFirst().journey()).isEqualTo(new TripBundle.Journey(null, stop, null, null));

    var kept = copy.items().getFirst();
    assertThat(kept.routeStopRef()).isEqualTo(stop);
    assertThat(kept.sourceKey()).isEqualTo("lodging:" + route + ":" + stop);
    assertThat(kept.source()).isEqualTo(new TripBundle.Source("lodging", route, stop, null));
    // El hueco de una parada borrada sigue siendo uno, y el mismo en los dos sitios.
    var orphan = copy.items().getLast();
    assertThat(orphan.routeStopRef()).isNull();
    assertThat(orphan.source().stopId()).isNotNull().isNotEqualTo(GONE);
    assertThat(orphan.sourceKey()).isEqualTo("lodging:" + route + ":" + orphan.source().stopId());

    assertThat(copy.experiences()).singleElement()
        .satisfies(experience -> assertThat(experience.key()).isEqualTo("booking:" + kept.id()));
  }

  /** Un recibo sin copiar tampoco deja su nombre. */
  @Test
  void onlyCopiedFilesAreCited() {
    UUID copied = UUID.randomUUID();
    TripBundle without = BundleCopy.of(bundle(), UUID.randomUUID(), null, Map.of(), NOW);
    assertThat(without.trip().title()).isEqualTo("Viaje");
    assertThat(without.trip().coverFileId()).isNull();
    assertThat(without.items().getFirst().receiptFileId()).isNull();
    assertThat(without.items().getFirst().receiptName()).isEmpty();
    TripBundle with = BundleCopy.of(bundle(), UUID.randomUUID(), null, Map.of(GONE, copied), NOW);
    assertThat(with.items().getFirst().receiptFileId()).isEqualTo(copied);
    assertThat(with.items().getFirst().receiptName()).isEqualTo("recibo.pdf");
  }

  @Test
  void theOrderIsKept() {
    var items = BundleCopy.of(bundle(), UUID.randomUUID(), null, Map.of(), NOW).items();
    assertThat(items.getFirst().createdAt()).isBefore(items.getLast().createdAt());
  }
}
