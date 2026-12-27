package com.serbaros.traveler.tripimport.domain;

/** Aviso sin datos personales. No impide subir el viaje. @param amountEurMinor {@code null} si no es un importe */
public record ImportNotice(Code code, int count, Long amountEurMinor) {

  public enum Code {
    LEGACY_FUND_ORPHANS, STOP_REFERENCES_BROKEN, FILES_NOT_RECEIVED
  }
}
