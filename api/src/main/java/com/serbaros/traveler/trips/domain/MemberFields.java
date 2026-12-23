package com.serbaros.traveler.trips.domain;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;

/** Datos personales que pide el viaje (RN-11). Se comprueba al escribir una ficha: no es retroactivo. */
public record MemberFields(FieldRequirement birthDate, FieldRequirement document, FieldRequirement city,
    FieldRequirement country, FieldRequirement phone, FieldRequirement email) {

  public static final MemberFields NONE_REQUIRED = new MemberFields(FieldRequirement.OPTIONAL,
      FieldRequirement.OPTIONAL, FieldRequirement.OPTIONAL, FieldRequirement.OPTIONAL,
      FieldRequirement.OPTIONAL, FieldRequirement.OPTIONAL);

  public void check(PersonalData data) {
    if (misses(birthDate, data.birthDate()) || misses(document, data.document()) || misses(city, data.city())
        || misses(country, data.country()) || misses(phone, data.phone()) || misses(email, data.email())) {
      throw new ProblemException(ProblemCode.MEMBER_FIELD_REQUIRED);
    }
  }

  private static boolean misses(FieldRequirement requirement, Object value) {
    return requirement == FieldRequirement.REQUIRED && value == null;
  }
}
