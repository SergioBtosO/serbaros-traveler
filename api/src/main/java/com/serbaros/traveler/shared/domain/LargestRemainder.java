package com.serbaros.traveler.shared.domain;

import java.math.BigInteger;
import java.util.Arrays;
import java.util.Comparator;
import java.util.stream.IntStream;

/** Reparto proporcional en enteros, sin perder ni inventar céntimos ({@code D-13}). */
public final class LargestRemainder {

  private LargestRemainder() {}

  /**
   * Los céntimos que sobran van a los mayores restos y, a igual resto, al primero. Un total negativo se reparte
   * en valor absoluto. Todo a 0 si los pesos suman 0.
   */
  public static long[] allocate(long total, long[] weights) {
    long[] parts = new long[weights.length];
    BigInteger sum = Arrays.stream(weights).mapToObj(BigInteger::valueOf).reduce(BigInteger.ZERO, BigInteger::add);
    if (sum.signum() <= 0 || total == 0) {
      return parts;
    }
    BigInteger amount = BigInteger.valueOf(Math.abs(total));
    BigInteger[] remainders = new BigInteger[weights.length];
    long left = Math.abs(total);
    for (int index = 0; index < weights.length; index++) {
      BigInteger[] division = amount.multiply(BigInteger.valueOf(weights[index])).divideAndRemainder(sum);
      parts[index] = division[0].longValueExact();
      remainders[index] = division[1];
      left -= parts[index];
    }
    IntStream.range(0, weights.length).boxed()
        .sorted(Comparator.comparing((Integer index) -> remainders[index]).reversed())
        .limit(left).forEach(index -> parts[index]++);
    if (total < 0) {
      Arrays.setAll(parts, index -> -parts[index]);
    }
    return parts;
  }
}
