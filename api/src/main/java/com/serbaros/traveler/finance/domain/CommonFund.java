package com.serbaros.traveler.finance.domain;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Stream;

/**
 * El fondo común, uno por viaje. Cerrarlo no bloquea movimientos: solo enseña la devolución (RN-62).
 *
 * @param version 0 si aún no se ha guardado
 * @param contributions en orden de alta
 */
public record CommonFund(UUID tripId, int version, boolean closed, List<Contribution> contributions) {

  public static final int MAX_CONTRIBUTIONS = 2000;

  public CommonFund {
    contributions = List.copyOf(contributions);
  }

  public static CommonFund empty(UUID tripId) {
    return new CommonFund(tripId, 0, false, List.of());
  }

  public Optional<Contribution> contribution(UUID id) {
    return contributions.stream().filter(contribution -> contribution.id().equals(id)).findFirst();
  }

  public CommonFund closed(boolean value) {
    return new CommonFund(tripId, version, value, contributions);
  }

  public CommonFund with(List<Contribution> added) {
    if (contributions.size() + added.size() > MAX_CONTRIBUTIONS) {
      throw new ProblemException(ProblemCode.COLLECTION_LIMIT_REACHED);
    }
    return with(Stream.concat(contributions.stream(), added.stream()));
  }

  public CommonFund without(UUID id) {
    return with(contributions.stream().filter(contribution -> !contribution.id().equals(id)));
  }

  /** Ya puso la parte que tenía pendiente ({@code D-51}). */
  public CommonFund confirm(UUID id) {
    if (contribution(id).orElseThrow().status() != Contribution.Status.PENDING) {
      throw new ProblemException(ProblemCode.CONTRIBUTION_NOT_PENDING);
    }
    return with(contributions.stream()
        .map(contribution -> contribution.id().equals(id) ? contribution.paid() : contribution));
  }

  /**
   * Registra cómo se cubrió el déficit ({@code D-51}): un aporte pendiente por persona, según lo que puso cada
   * una, o uno ya pagado de quien lo adelantó. Los saldos no cambian: ya lo contaban.
   *
   * @param advancedBy {@code null} para repartirlo entre quienes aportaron
   */
  public CommonFund settleDeficit(FundStatement statement, UUID advancedBy, LocalDate date, UUID recordedBy,
      Supplier<UUID> ids) {
    long deficit = -statement.balance();
    if (deficit <= 0) {
      throw new ProblemException(ProblemCode.FUND_NO_DEFICIT);
    }
    if (advancedBy != null) {
      return with(List.of(Contribution.deficit(
          ids.get(), advancedBy, deficit, date, Contribution.Origin.DEFICIT_ADVANCE, recordedBy)));
    }
    List<Contribution> shares = statement.positions().stream().filter(position -> position.refundShare() < 0)
        .map(position -> Contribution.deficit(ids.get(), position.memberId(), -position.refundShare(), date,
            Contribution.Origin.DEFICIT_SHARE, recordedBy)).toList();
    if (shares.isEmpty()) {
      throw new ProblemException(ProblemCode.FUND_DEFICIT_NO_CONTRIBUTORS);
    }
    return with(shares);
  }

  private CommonFund with(Stream<Contribution> changed) {
    return new CommonFund(tripId, version, closed, changed.toList());
  }
}
