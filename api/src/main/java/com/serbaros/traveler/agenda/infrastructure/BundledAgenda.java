package com.serbaros.traveler.agenda.infrastructure;

import com.serbaros.traveler.agenda.application.port.AgendaStore;
import com.serbaros.traveler.agenda.domain.AgendaEntry;
import com.serbaros.traveler.agenda.domain.Experience;
import com.serbaros.traveler.agenda.domain.ItemKey;
import com.serbaros.traveler.tripimport.application.BundleCodes;
import com.serbaros.traveler.tripimport.application.BundleDraft;
import com.serbaros.traveler.tripimport.application.BundlePart;
import com.serbaros.traveler.tripimport.application.TripBundle;
import java.time.Instant;
import java.util.UUID;
import java.util.stream.Collectors;

/** Las entradas y las experiencias de un viaje subido. */
public class BundledAgenda implements BundlePart {

  private final AgendaStore agenda;

  public BundledAgenda(AgendaStore agenda) {
    this.agenda = agenda;
  }

  @Override
  public void store(TripBundle bundle, UUID userId, Instant now) {
    UUID tripId = bundle.trip().id();
    agenda.addEntries(tripId, bundle.agendaEntries().stream().map(entry -> new AgendaEntry(entry.id(), 0,
        new AgendaEntry.Details(entry.date(), entry.time(), BundleCodes.of(AgendaEntry.Type.class, entry.type()),
            entry.title(), entry.location(), entry.notes()), entry.createdAt())).toList(), userId, now);
    agenda.addExperiences(tripId, bundle.experiences().stream().collect(Collectors.toMap(
        item -> new Experience(new ItemKey(item.key()), 0, item.done(), item.rating(), item.review().strip(),
            item.photoFileId()),
        TripBundle.Experience::createdAt)), userId, now);
  }

  @Override
  public void read(UUID tripId, UUID userId, BundleDraft into) {
    into.agenda(agenda.listEntries(tripId, null, AgendaEntry.MAX_PER_TRIP).stream().map(entry -> {
      var details = entry.details();
      return new TripBundle.AgendaEntry(entry.id(), entry.createdAt(), details.date(), details.time(),
          details.type().toString(), details.title(), details.location(), details.notes());
    }).toList(), agenda.listExperiences(tripId, null, Experience.MAX_PER_TRIP).stream()
        .map(item -> new TripBundle.Experience(item.key().value(), null, item.done(), item.rating(), item.review(),
            item.photoFileId())).toList());
  }
}
