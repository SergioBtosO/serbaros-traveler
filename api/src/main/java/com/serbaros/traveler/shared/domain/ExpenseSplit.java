package com.serbaros.traveler.shared.domain;

import java.math.BigInteger;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Cómo se reparte una partida entre sus participantes. Los pesos son centésimas de parte ({@code shares}) o
 * unidades menores ({@code exact}), en el orden en que llegaron; vacíos si es a partes iguales.
 */
public record ExpenseSplit(Kind kind, List<Entry> entries) {

  public enum Kind {
    EQUAL, SHARES, EXACT;

    @Override
    public String toString() {
      return name().toLowerCase(Locale.ROOT);
    }
  }

  public record Entry(UUID memberId, long weight) {}

  public static final ExpenseSplit EQUAL = new ExpenseSplit(Kind.EQUAL, List.of());

  public ExpenseSplit {
    entries = List.copyOf(entries);
  }

  /** @throws ProblemException {@code BOOKING_SPLIT_INVALID} si no cuadra con el importe y los participantes */
  public void check(long amountMinor, Collection<UUID> participants) {
    if (kind == Kind.EQUAL) {
      return;
    }
    var members = entries.stream().map(Entry::memberId).collect(Collectors.toSet());
    boolean valid = !entries.isEmpty() && members.size() == entries.size() && members.equals(Set.copyOf(participants))
        && entries.stream().allMatch(entry -> entry.weight() > 0);
    if (valid && kind == Kind.EXACT) {
      var sum = entries.stream().map(entry -> BigInteger.valueOf(entry.weight())).reduce(BigInteger.ZERO, BigInteger::add);
      valid = sum.equals(BigInteger.valueOf(amountMinor));
    }
    if (!valid) {
      throw new ProblemException(ProblemCode.BOOKING_SPLIT_INVALID);
    }
  }

  /** El mismo reparto, aunque cambie el orden. */
  public boolean sameAs(ExpenseSplit other) {
    return kind == other.kind && Set.copyOf(entries).equals(Set.copyOf(other.entries));
  }

  /**
   * Reparte sin perder céntimos. A partes iguales, los que sobran van uno a uno por orden de alta ({@code D-13});
   * si no, a los mayores restos y, a igual resto, por orden de alta.
   *
   * @param inOrder participantes en orden de alta
   */
  public long[] allocate(long amountMinor, List<UUID> inOrder) {
    Map<UUID, Long> weights = new HashMap<>();
    entries.forEach(entry -> weights.put(entry.memberId(), entry.weight()));
    long[] mine = inOrder.stream().mapToLong(id -> kind == Kind.EQUAL ? 1 : weights.getOrDefault(id, 0L)).toArray();
    if (kind != Kind.EQUAL && Arrays.stream(mine).allMatch(weight -> weight == 0)) {
      Arrays.fill(mine, 1);
    }
    return LargestRemainder.allocate(amountMinor, mine);
  }
}
