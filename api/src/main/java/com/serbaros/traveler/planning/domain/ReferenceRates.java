package com.serbaros.traveler.planning.domain;

import com.serbaros.traveler.planning.domain.BudgetSettings.Tier;
import com.serbaros.traveler.shared.domain.Names;
import com.serbaros.traveler.shared.domain.TransportMode;
import java.util.Arrays;
import java.util.Map;
import java.util.stream.Collectors;

/** Tarifas de referencia {@code legacy-2026-11}, en euros enteros por persona. Las mismas que la app. */
final class ReferenceRates {

  /** Una noche con cada estilo: económico, medio y cómodo. Las claves, como {@link Names#key}. */
  private static final Map<String, int[]> CITIES = table("""
      medellin=16,36,75
      madrid=40,85,165
      bruselas=42,90,170
      amsterdam=55,118,225
      berlin=36,80,155
      varsovia=25,54,105
      cracovia=22,49,98
      praga=28,63,125
      munich=44,96,185
      zurich=62,132,250
      berna=56,120,225
      toledo=28,58,112
      segovia=28,56,110
      barcelona=45,96,185
      oporto=30,64,125
      braga=25,50,95
      lovaina=35,74,140
      lisboa=35,74,145
      """);

  private static final Map<String, int[]> COUNTRIES = table("""
      suiza=58,123,235
      paises bajos=52,108,205
      belgica=39,83,158
      alemania=39,84,160
      espana=36,75,145
      portugal=31,64,125
      chequia=28,60,115
      republica checa=28,60,115
      polonia=24,52,102
      colombia=15,35,72
      """);

  private static final int[] ELSEWHERE = {36, 77, 148};

  /** Trayectos conocidos, con el estilo medio. */
  private static final Map<String, int[]> LEGS = table("""
      medellin->madrid|plane=640
      madrid->bruselas|plane=78
      bruselas->amsterdam|train=48
      amsterdam->berlin|train=65
      berlin->varsovia|train=49
      varsovia->cracovia|train=32
      cracovia->praga|train=39
      praga->munich|car=58
      munich->zurich|plane=118
      zurich->berna|car=28
      berna->madrid|plane=112
      madrid->toledo|car=16
      toledo->segovia|car=26
      segovia->barcelona|plane=68
      barcelona->oporto|plane=62
      oporto->braga|car=14
      braga->lovaina|plane=88
      lovaina->lisboa|plane=92
      """);

  private ReferenceRates() {}

  /** La ciudad; si no está, su país; si tampoco, un valor general. */
  static int lodging(Place place, Tier tier) {
    int[] rates = CITIES.get(Names.key(place.name()));
    if (rates == null) {
      rates = COUNTRIES.get(Names.key(place.countryNameEs()));
    }
    if (rates == null) {
      rates = COUNTRIES.getOrDefault(Names.key(place.countryNameEn()), ELSEWHERE);
    }
    return rates[tier.ordinal()];
  }

  /** Un trayecto conocido o, si no, según el transporte y la distancia. */
  static long leg(Place from, Place to, TransportMode mode, Tier tier) {
    int[] known = LEGS.get(Names.key(from.name()) + "->" + Names.key(to.name()) + "|" + mode);
    double base = known != null ? known[0] : byDistance(mode, Math.round(from.point().kmTo(to.point())));
    return Math.round(base * switch (tier) {
      case BUDGET -> 0.78;
      case MID -> 1;
      case COMFORT -> 1.45;
    });
  }

  private static double byDistance(TransportMode mode, long km) {
    return switch (mode) {
      case PLANE -> km > 4000 ? 420 + km * 0.032 : km > 1200 ? 55 + km * 0.045 : 42 + km * 0.055;
      case TRAIN -> Math.max(15, 12 + km * 0.085);
      case BUS -> Math.max(9, 7 + km * 0.045);
      case CAR -> Math.max(10, 6 + km * 0.13);
      case MOTO -> Math.max(7, 4 + km * 0.075);
      case SHIP -> Math.max(25, 22 + km * 0.12);
      case WALK -> 0;
    };
  }

  private static Map<String, int[]> table(String rows) {
    return rows.lines().map(row -> row.split("=")).collect(Collectors.toUnmodifiableMap(row -> row[0],
        row -> Arrays.stream(row[1].split(",")).mapToInt(Integer::parseInt).toArray()));
  }
}
