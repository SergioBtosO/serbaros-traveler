package com.serbaros.traveler.finance.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Gasto real, previsto y devoluciones, en céntimos de EUR. Los ingresos restan. */
public record BalanceTotals(long actual, long planned, long refunds, List<Category> categories) {

  private static final List<String> CATEGORIES = List.of("lodging", "transport", "activities", "food", "other");

  /** @param percent entero, sobre la suma de las categorías positivas */
  public record Category(String category, long amount, int percent) {}

  public static BalanceTotals of(List<Expense> expenses) {
    List<Expense> actual = expenses.stream().filter(Expense::actual).toList();
    Map<String, Long> sums = actual.stream()
        .collect(Collectors.groupingBy(Expense::category, Collectors.summingLong(Expense::signed)));
    long positive = sums.values().stream().filter(sum -> sum > 0).mapToLong(Long::longValue).sum();
    return new BalanceTotals(
        actual.stream().mapToLong(Expense::signed).sum(),
        expenses.stream().filter(expense -> !expense.actual()).mapToLong(Expense::signed).sum(),
        actual.stream().filter(Expense::income).mapToLong(Expense::eurMinor).sum(),
        CATEGORIES.stream().map(category -> {
          long amount = sums.getOrDefault(category, 0L);
          return new Category(category, amount, percent(Math.max(0, amount), positive));
        }).toList());
  }

  /** La mitad, hacia arriba. */
  private static int percent(long amount, long total) {
    return total == 0 ? 0 : BigDecimal.valueOf(amount).movePointRight(2)
        .divide(BigDecimal.valueOf(total), 0, RoundingMode.HALF_UP).intValueExact();
  }
}
