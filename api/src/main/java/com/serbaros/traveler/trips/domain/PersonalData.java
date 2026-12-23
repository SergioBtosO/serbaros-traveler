package com.serbaros.traveler.trips.domain;

import java.time.LocalDate;

/** PII de un integrante. Un dato en blanco es que no hay dato: {@code null}. */
public record PersonalData(LocalDate birthDate, String document, String city, String country, String phone,
    String email) {

  public static final PersonalData EMPTY = new PersonalData(null, null, null, null, null, null);

  public PersonalData {
    document = clean(document);
    city = clean(city);
    country = clean(country);
    phone = clean(phone);
    email = clean(email);
  }

  private static String clean(String value) {
    return value == null || value.isBlank() ? null : value.strip();
  }

  /** Para que nunca acabe en un registro ni en el mensaje de un error. */
  @Override
  public String toString() {
    return "PersonalData[…]";
  }
}
