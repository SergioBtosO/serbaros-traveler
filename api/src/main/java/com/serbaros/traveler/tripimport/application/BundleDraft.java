package com.serbaros.traveler.tripimport.application;

import com.serbaros.traveler.tripimport.application.TripBundle.AgendaEntry;
import com.serbaros.traveler.tripimport.application.TripBundle.Experience;
import com.serbaros.traveler.tripimport.application.TripBundle.Fund;
import com.serbaros.traveler.tripimport.application.TripBundle.Gate;
import com.serbaros.traveler.tripimport.application.TripBundle.Item;
import com.serbaros.traveler.tripimport.application.TripBundle.Payment;
import com.serbaros.traveler.tripimport.application.TripBundle.PersonalData;
import com.serbaros.traveler.tripimport.application.TripBundle.Plan;
import com.serbaros.traveler.tripimport.application.TripBundle.Rates;
import com.serbaros.traveler.tripimport.application.TripBundle.TripData;
import java.util.List;

/** Un viaje guardado que se va leyendo por partes para duplicarlo. Las listas, de lo más antiguo a lo más nuevo. */
public final class BundleDraft {

  private Plan plan;
  private Gate gate;
  private List<Item> items = List.of();
  private List<AgendaEntry> agendaEntries = List.of();
  private List<Experience> experiences = List.of();
  private List<Payment> payments = List.of();
  private Fund fund;
  private Rates rates;

  public void plan(Plan read) {
    plan = read;
  }

  public void bookings(Gate readGate, List<Item> readItems) {
    gate = readGate;
    items = readItems;
  }

  public void agenda(List<AgendaEntry> readEntries, List<Experience> readExperiences) {
    agendaEntries = readEntries;
    experiences = readExperiences;
  }

  /** @param readFund {@code null} si nunca se ha usado; @param readRates {@code null} si no tiene propias */
  public void finance(List<Payment> readPayments, Fund readFund, Rates readRates) {
    payments = readPayments;
    fund = readFund;
    rates = readRates;
  }

  /** La bitácora no se copia: cuenta lo que pasó en el original. Los archivos van aparte. */
  TripBundle with(TripData trip, List<PersonalData> personalData) {
    return new TripBundle(trip, personalData, plan, gate, items, agendaEntries, experiences, payments, fund, rates,
        List.of(), List.of());
  }
}
