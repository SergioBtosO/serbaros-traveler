package com.serbaros.traveler.shared.domain;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

/** Una página de una lista ordenada por fecha de alta e id. {@code next} es {@code null} en la última. */
public record Page<T>(List<T> items, Position next) {

  /** El último elemento entregado: la página siguiente empieza justo después. */
  public record Position(Instant createdAt, UUID id) {}

  /** @param found hasta {@code limit + 1} elementos: el que sobra solo indica que hay más */
  public static <T> Page<T> of(List<T> found, int limit, Function<T, Position> position) {
    if (found.size() <= limit) {
      return new Page<>(found, null);
    }
    List<T> items = found.subList(0, limit);
    return new Page<>(items, position.apply(items.getLast()));
  }

  /** Los mismos elementos, presentados de otra forma. */
  public <R> Page<R> with(List<R> converted) {
    return new Page<>(converted, next);
  }
}
