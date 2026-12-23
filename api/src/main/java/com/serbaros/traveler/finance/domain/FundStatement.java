package com.serbaros.traveler.finance.domain;

import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.LargestRemainder;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

/**
 * El fondo en céntimos de EUR, con lo que toca a cada persona, esté abierto o cerrado ({@code D-15}).
 *
 * @param balance positivo, sobrante; negativo, déficit
 * @param unallocatedDeficit déficit sin nadie que haya aportado
 * @param positions en orden de alta en el viaje
 */
public record FundStatement(long contributed, long pending, long spent, long balance, long unallocatedDeficit,
    List<Position> positions) {

  /**
   * @param refundShare lo que se le devuelve del sobrante o, en negativo, lo que cubre del déficit
   * @param imputed lo que cuenta en su saldo: {@code contributed - refundShare}
   */
  public record Position(UUID memberId, long contributed, long pending, long refundShare, long imputed) {}

  /** @param members en orden de alta, con los de baja */
  public static FundStatement of(CommonFund fund, long spent, List<UUID> members) {
    Map<UUID, List<Contribution>> byMember = fund.contributions().stream()
        .collect(Collectors.groupingBy(Contribution::memberId));
    List<UUID> contributors = members.stream().filter(byMember::containsKey).toList();
    long[] contributed = contributors.stream().mapToLong(id -> sum(byMember.get(id))).toArray();
    long[] pending = contributors.stream().mapToLong(id -> sum(byMember.get(id).stream()
        .filter(contribution -> contribution.status() == Contribution.Status.PENDING).toList())).toArray();
    long balance = Arrays.stream(contributed).sum() - spent;
    long[] shares = LargestRemainder.allocate(balance, contributed);
    return new FundStatement(Arrays.stream(contributed).sum(), Arrays.stream(pending).sum(), spent, balance,
        contributors.isEmpty() ? Math.max(0, -balance) : 0,
        IntStream.range(0, shares.length).mapToObj(index -> new Position(contributors.get(index), contributed[index],
            pending[index], shares[index], contributed[index] - shares[index])).toList());
  }

  public Map<UUID, Long> imputed() {
    return positions.stream().collect(Collectors.toMap(Position::memberId, Position::imputed));
  }

  /** Lo guardado puede venir de un viaje subido, sin el límite de {@link AppliedRate#toEurMinor}. */
  private static long sum(List<Contribution> contributions) {
    return contributions.stream()
        .mapToLong(contribution -> Math.min(contribution.eurMinor(), AppliedRate.MAX_EUR_MINOR)).sum();
  }
}
