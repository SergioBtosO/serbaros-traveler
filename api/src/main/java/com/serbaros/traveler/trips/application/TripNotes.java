package com.serbaros.traveler.trips.application;

import static com.serbaros.traveler.shared.domain.ActivityNote.Category.MEMBER;
import static com.serbaros.traveler.shared.domain.ActivityNote.Category.ROUTE;
import static com.serbaros.traveler.shared.domain.ActivityNote.Category.TRIP;

import com.serbaros.traveler.shared.domain.ActivityNote;
import com.serbaros.traveler.trips.domain.Member;
import com.serbaros.traveler.trips.domain.Trip;
import java.util.UUID;

/** Textos de la bitácora: los de la app. Los grupos van sin nombre, que puede llevar datos personales. */
final class TripNotes {

  private TripNotes() {}

  static ActivityNote definitionUpdated(Trip trip) {
    return new ActivityNote(TRIP, "Se actualizó la definición del viaje \"" + trip.definition().title() + "\"");
  }

  static ActivityNote coverChanged(Trip trip) {
    return new ActivityNote(TRIP, trip.coverFileId() == null ? "Portada eliminada" : "Portada actualizada");
  }

  static ActivityNote memberAdded(UUID memberId) {
    return member("Nuevo integrante añadido: " + ActivityNote.member(memberId));
  }

  static ActivityNote memberUpdated(UUID memberId) {
    return member("Integrante actualizado: " + ActivityNote.member(memberId));
  }

  static ActivityNote memberStatus(UUID memberId, Member.Status status) {
    return member(ActivityNote.member(memberId) + switch (status) {
      case CONFIRMED -> " marcado como Confirmado";
      case PENDING -> " marcado como Pendiente";
      case INACTIVE -> " dado de baja";
    });
  }

  static ActivityNote memberRemoved() {
    return member("Integrante eliminado");
  }

  static ActivityNote fieldsConfigured() {
    return member("Se actualizó la configuración de datos solicitados a integrantes");
  }

  static ActivityNote groupSaved(Trip before, Trip.SavedGroup saved) {
    boolean isNew = before.groups().stream().noneMatch(group -> group.id().equals(saved.groupId()));
    int people = saved.trip().groups().stream().filter(group -> group.id().equals(saved.groupId()))
        .mapToInt(group -> group.memberIds().size()).sum();
    return member("Grupo " + (isNew ? "creado" : "actualizado") + " (" + people + " integrantes)");
  }

  static ActivityNote groupRemoved() {
    return member("Grupo eliminado");
  }

  static ActivityNote originAdded(String name) {
    return route("Origen añadido: " + name);
  }

  static ActivityNote originUpdated(Trip trip, UUID originId) {
    return route("Origen " + trip.origin(originId).orElseThrow().name() + " actualizado");
  }

  static ActivityNote originRemoved(Trip before, UUID originId) {
    return route("Origen eliminado: " + before.origin(originId).orElseThrow().name());
  }

  static ActivityNote residentsSet(int people) {
    return member("Residencia actualizada: " + people + (people == 1 ? " persona" : " personas"));
  }

  private static ActivityNote member(String text) {
    return new ActivityNote(MEMBER, text);
  }

  private static ActivityNote route(String text) {
    return new ActivityNote(ROUTE, text);
  }
}
