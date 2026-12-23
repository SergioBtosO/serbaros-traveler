package com.serbaros.traveler.trips.domain;

/** Los datos personales de un integrante, con versión propia: no chocan con los cambios del viaje. */
public record PersonalDataSheet(int version, PersonalData data) {}
