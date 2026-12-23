package com.serbaros.traveler.planning.domain;

import java.util.Locale;

/** Aspecto de las líneas de ruta en el mapa. Solo visual. */
public record RouteStyle(Curve curveStyle, Dash dashStyle, double width, double curvature,
    ColorMode colorMode, String color, double opacity, boolean showArrows, boolean showRoutes) {

  public enum Curve {
    ARC, GEODESIC, STRAIGHT;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public enum Dash {
    ANIMATED, DASHED, DOTTED, SOLID;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public enum ColorMode {
    CUSTOM, TRANSPORT, TARGET;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public static final RouteStyle DEFAULT = new RouteStyle(
      Curve.ARC, Dash.ANIMATED, 2.2, 35, ColorMode.CUSTOM, "#38bdf8", 0.9, true, true);
}
