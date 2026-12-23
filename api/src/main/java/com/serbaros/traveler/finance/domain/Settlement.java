package com.serbaros.traveler.finance.domain;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

/**
 * Saldos y transferencias pendientes, en céntimos de EUR. Es el {@code SettlementCalculator} de la Beta:
 * solo cuenta el gasto real; saldo = pagado + aporte imputado − cuota + enviado − recibido. Quien está de baja
 * conserva el suyo ({@code D-16}).
 *
 * @param pending suma de {@code simplified}: lo que falta por liquidar
 * @param fundSpent gasto real que pagó el fondo
 */
public record Settlement(List<Balance> balances, List<Transfer> simplified, List<Transfer> pairwise, long pending,
    boolean settled, long fundSpent) {

  /** Por debajo de 0,50 € no se pide a nadie que pague ({@code D-13}). */
  static final long TOLERANCE = 50;

  /** @param net positivo: le deben */
  public record Balance(UUID memberId, long paid, long imputed, long share, long sent, long received, long net) {}

  public record Transfer(UUID from, UUID to, long amount, long alreadyPaid) {}

  /** Un pago entre dos integrantes, ya en EUR. */
  public record Flow(UUID from, UUID to, long eurMinor) {}

  /**
   * @param members en orden de alta, con los de baja
   * @param imputed lo que cuenta de los aportes de cada integrante ({@code D-15})
   */
  public static Settlement of(List<UUID> members, List<Expense> expenses, List<Flow> payments,
      Map<UUID, Long> imputed) {
    var ledger = new Ledger(members);
    expenses.forEach(ledger::add);
    payments.forEach(ledger::add);
    List<Balance> balances = new ArrayList<>();
    for (int index = 0; index < members.size(); index++) {
      balances.add(ledger.balance(index, imputed.getOrDefault(members.get(index), 0L)));
    }
    List<Transfer> simplified = simplify(balances, ledger);
    List<Transfer> pairwise = simplified.isEmpty() ? List.of() : new PairwiseDebts(ledger, balances).transfers();
    return new Settlement(balances, simplified, pairwise, simplified.stream().mapToLong(Transfer::amount).sum(),
        simplified.isEmpty(), ledger.fundSpent);
  }

  /** Lo que ha pagado el fondo. No hace falta liquidar para saberlo. */
  public static long fundSpent(List<UUID> members, List<Expense> expenses) {
    var ledger = new Ledger(members);
    expenses.stream().filter(Expense::paidByFund).forEach(ledger::add);
    return ledger.fundSpent;
  }

  /** El que más debe paga al que más se le debe, hasta terminar; a igual importe, por orden de alta (RN-58). */
  private static List<Transfer> simplify(List<Balance> balances, Ledger ledger) {
    var debtors = new Queue(balances.stream().mapToLong(balance -> -balance.net()).toArray(), TOLERANCE);
    var creditors = new Queue(balances.stream().mapToLong(Balance::net).toArray(), TOLERANCE);
    List<Transfer> transfers = new ArrayList<>();
    while (!debtors.isEmpty() && !creditors.isEmpty()) {
      int from = debtors.member();
      int to = creditors.member();
      long amount = Math.min(debtors.left(), creditors.left());
      if (amount >= TOLERANCE) {
        transfers.add(ledger.transfer(from, to, amount));
      }
      debtors.take(amount, TOLERANCE);
      creditors.take(amount, TOLERANCE);
    }
    return transfers;
  }

  /** Integrantes con un importe por encima de un mínimo, de mayor a menor. */
  static final class Queue {

    private final long[] amounts;
    private final List<Integer> order;
    private int next;

    Queue(long[] amounts, long above) {
      this.amounts = amounts;
      this.order = IntStream.range(0, amounts.length).filter(index -> amounts[index] > above).boxed()
          .sorted(Comparator.comparing((Integer index) -> amounts[index]).reversed()).toList();
    }

    boolean isEmpty() {
      return next == order.size();
    }

    int member() {
      return order.get(next);
    }

    long left() {
      return amounts[member()];
    }

    /** Pasa al siguiente si lo que queda no llega a {@code minimum}. */
    void take(long amount, long minimum) {
      amounts[member()] -= amount;
      if (left() < minimum) {
        next++;
      }
    }
  }

  /** Sumas por integrante y por pareja. Los integrantes van por su posición, en orden de alta. */
  static final class Ledger {

    final List<UUID> members;
    /** {@code debts[a][b]}: lo que {@code a} debe a {@code b} por gastos que pagó {@code b}. */
    final long[][] debts;
    final long[][] sentTo;
    final long[] fundShare;
    private final Map<UUID, Integer> positions = new HashMap<>();
    private final long[] paid;
    private final long[] share;
    private long fundSpent;

    Ledger(List<UUID> members) {
      this.members = members;
      int size = members.size();
      for (int index = 0; index < size; index++) {
        positions.put(members.get(index), index);
      }
      debts = new long[size][size];
      sentTo = new long[size][size];
      fundShare = new long[size];
      paid = new long[size];
      share = new long[size];
    }

    void add(Expense expense) {
      Integer payer = positions.get(expense.payerId());
      List<UUID> participants = expense.participants().stream().distinct().filter(positions::containsKey)
          .sorted(Comparator.comparing(positions::get)).toList();
      if (!expense.actual() || expense.eurMinor() <= 0 || payer == null && !expense.paidByFund()
          || participants.isEmpty()) {
        return;
      }
      int sign = expense.income() ? -1 : 1;
      if (payer == null) {
        fundSpent += expense.signed();
      } else {
        paid[payer] += expense.signed();
      }
      long[] parts = expense.split().allocate(expense.eurMinor(), participants);
      for (int index = 0; index < parts.length; index++) {
        int member = positions.get(participants.get(index));
        share[member] += sign * parts[index];
        if (payer == null) {
          fundShare[member] += sign * parts[index];
        } else if (member != payer && sign > 0) {
          debts[member][payer] += parts[index];
        } else if (member != payer) {
          debts[payer][member] += parts[index];
        }
      }
    }

    void add(Flow payment) {
      sentTo[positions.get(payment.from())][positions.get(payment.to())] += payment.eurMinor();
    }

    Balance balance(int member, long imputed) {
      long sent = Arrays.stream(sentTo[member]).sum();
      long received = Arrays.stream(sentTo).mapToLong(row -> row[member]).sum();
      return new Balance(members.get(member), paid[member], imputed, share[member], sent, received,
          paid[member] + imputed - share[member] + sent - received);
    }

    Transfer transfer(int from, int to, long amount) {
      return new Transfer(members.get(from), members.get(to), amount, sentTo[from][to]);
    }
  }
}
