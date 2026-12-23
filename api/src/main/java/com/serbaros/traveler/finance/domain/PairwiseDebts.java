package com.serbaros.traveler.finance.domain;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.BitSet;
import java.util.List;
import java.util.stream.IntStream;
import java.util.stream.Stream;

/**
 * Transferencias uno a uno (RN-59): las deudas de cada pareja, con lo que toca por el fondo, menos lo que ya se
 * pagaron. Después cancela los ciclos y redirige los pagos de más, para que cuadre con los saldos.
 *
 * <p>El resultado depende del orden en que se recorren los integrantes: es el mismo que en la Beta.
 */
final class PairwiseDebts {

  private final Settlement.Ledger ledger;
  private final int size;
  private final long[] net;
  /** {@code expected[a][b]}: lo que {@code a} debe a {@code b} sin contar pagos. */
  private final long[][] expected;
  /** {@code edges[a][b]}: lo que {@code a} tiene que pagar a {@code b}. Nunca en los dos sentidos. */
  private final long[][] edges;
  /** Índices de {@code edges}, para no recorrerlo entero: a quién paga cada uno, quién le paga y dónde sobra. */
  private final BitSet[] payees;
  private final BitSet[] payers;
  private final BitSet[] overpaid;

  PairwiseDebts(Settlement.Ledger ledger, List<Settlement.Balance> balances) {
    this.ledger = ledger;
    this.size = balances.size();
    this.net = balances.stream().mapToLong(Settlement.Balance::net).toArray();
    this.expected = Arrays.stream(ledger.debts).map(long[]::clone).toArray(long[][]::new);
    this.edges = new long[size][size];
    this.payees = bitSets();
    this.payers = bitSets();
    this.overpaid = bitSets();
    addFundDebts(balances);
    for (int a = 0; a < size; a++) {
      for (int b = a + 1; b < size; b++) {
        long owed = expected[a][b] - ledger.sentTo[a][b] - (expected[b][a] - ledger.sentTo[b][a]);
        set(a, b, Math.max(0, owed));
        set(b, a, Math.max(0, -owed));
      }
    }
  }

  private BitSet[] bitSets() {
    return Stream.generate(BitSet::new).limit(size).toArray(BitSet[]::new);
  }

  private void set(int from, int to, long amount) {
    edges[from][to] = amount;
    payees[from].set(to, amount > 0);
    payers[to].set(from, amount > 0);
    overpaid[from].set(to, extra(from, to) > 0);
  }

  /** Lo que {@code from} pagaría a {@code to} por encima de lo que le debía. */
  private long extra(int from, int to) {
    return edges[from][to] - Math.max(0, expected[from][to] - expected[to][from]);
  }

  /** Quien consumió del fondo más de lo que puso se lo debe a quien puso de más. */
  private void addFundDebts(List<Settlement.Balance> balances) {
    long[] over = IntStream.range(0, size)
        .mapToLong(index -> balances.get(index).imputed() - ledger.fundShare[index]).toArray();
    var debtors = new Settlement.Queue(Arrays.stream(over).map(amount -> -amount).toArray(), 0);
    var creditors = new Settlement.Queue(over, 0);
    while (!debtors.isEmpty() && !creditors.isEmpty()) {
      long amount = Math.min(debtors.left(), creditors.left());
      expected[debtors.member()][creditors.member()] += amount;
      debtors.take(amount, 1);
      creditors.take(amount, 1);
    }
  }

  List<Settlement.Transfer> transfers() {
    cancelCycles();
    while (redirectOverpayment() || skipSettledMember()) {
      // Cada redirección deja el grafo sin ciclos.
    }
    List<Settlement.Transfer> transfers = new ArrayList<>();
    for (int a = 0; a < size; a++) {
      for (int b = a + 1; b < size; b++) {
        if (edges[a][b] >= Settlement.TOLERANCE) {
          transfers.add(ledger.transfer(a, b, edges[a][b]));
        } else if (edges[b][a] >= Settlement.TOLERANCE) {
          transfers.add(ledger.transfer(b, a, edges[b][a]));
        }
      }
    }
    return transfers;
  }

  /** Si {@code from} debe pagar a {@code via} más de lo que le debía, el resto va a quien cobra de {@code via}. */
  private boolean redirectOverpayment() {
    for (int from = 0; from < size; from++) {
      for (int via = overpaid[from].nextSetBit(0); via >= 0; via = overpaid[from].nextSetBit(via + 1)) {
        int to = payeeOf(via, from);
        if (to >= 0) {
          redirect(from, via, to, Math.min(extra(from, via), edges[via][to]));
          return true;
        }
      }
    }
    return false;
  }

  /** Quien ya está saldado no hace de intermediario. */
  private boolean skipSettledMember() {
    for (int via = 0; via < size; via++) {
      if (Math.abs(net[via]) >= Settlement.TOLERANCE) {
        continue;
      }
      int from = payers[via].nextSetBit(0);
      int to = from < 0 ? -1 : payeeOf(via, from);
      if (to >= 0) {
        redirect(from, via, to, Math.min(edges[from][via], edges[via][to]));
        return true;
      }
    }
    return false;
  }

  /** El primero a quien paga, o -1. */
  private int payeeOf(int member, int except) {
    int payee = payees[member].nextSetBit(0);
    return payee == except ? payees[member].nextSetBit(payee + 1) : payee;
  }

  private void redirect(int from, int via, int to, long amount) {
    set(from, via, edges[from][via] - amount);
    set(via, to, edges[via][to] - amount);
    long back = Math.min(edges[to][from], amount);
    boolean known = edges[from][to] > 0;
    set(to, from, edges[to][from] - back);
    set(from, to, edges[from][to] + amount - back);
    if (!known && amount > back) {
      cancelCycles(); // Solo una deuda nueva puede cerrar un ciclo.
    }
  }

  private void cancelCycles() {
    while (new CycleSearch().cancelOne()) {
      // Vuelve a empezar hasta que no quede ninguno.
    }
  }

  private final class CycleSearch {

    private final boolean[] onPath = new boolean[size];
    private final boolean[] done = new boolean[size];
    private final int[] path = new int[size + 1];

    boolean cancelOne() {
      for (int member = 0; member < size; member++) {
        if (!done[member] && visit(member, 0)) {
          return true;
        }
      }
      return false;
    }

    private boolean visit(int member, int depth) {
      onPath[member] = true;
      path[depth] = member;
      for (int next = payees[member].nextSetBit(0); next >= 0; next = payees[member].nextSetBit(next + 1)) {
        if (onPath[next]) {
          path[depth + 1] = next;
          cancel(depth + 1);
          return true;
        }
        if (!done[next] && visit(next, depth + 1)) {
          return true;
        }
      }
      onPath[member] = false;
      done[member] = true;
      return false;
    }

    /** El ciclo termina en {@code last} y empieza donde ese integrante apareció antes. */
    private void cancel(int last) {
      int start = 0;
      while (path[start] != path[last]) {
        start++;
      }
      long smallest = Long.MAX_VALUE;
      for (int step = start; step < last; step++) {
        smallest = Math.min(smallest, edges[path[step]][path[step + 1]]);
      }
      for (int step = start; step < last; step++) {
        set(path[step], path[step + 1], edges[path[step]][path[step + 1]] - smallest);
      }
    }
  }
}
