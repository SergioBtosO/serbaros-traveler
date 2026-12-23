package com.serbaros.traveler.finance;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.finance.domain.BalanceTotals;
import com.serbaros.traveler.finance.domain.CommonFund;
import com.serbaros.traveler.finance.domain.Contribution;
import com.serbaros.traveler.finance.domain.Expense;
import com.serbaros.traveler.finance.domain.FundStatement;
import com.serbaros.traveler.finance.domain.Settlement;
import com.serbaros.traveler.shared.domain.AppliedRate;
import com.serbaros.traveler.shared.domain.Codes;
import com.serbaros.traveler.shared.domain.Currency;
import com.serbaros.traveler.shared.domain.ExpenseSplit;
import com.serbaros.traveler.shared.domain.Money;
import com.serbaros.traveler.shared.domain.RateFraction;
import com.serbaros.traveler.shared.domain.RateTable;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Los casos financieros de {@code docs/testing}, compartidos con la app ({@code D-88}). Los esperados de S10 salen
 * del código de la Beta. Si uno no cuadra, no se cambia el caso: se avisa al PO.
 */
class FinancialCasesTest {

  private static final Path DOCS = Path.of("../docs/testing");

  record Case(String name, JsonNode input) {

    @Override
    public String toString() {
      return name;
    }
  }

  private static JsonNode read(String file) throws Exception {
    return JsonMapper.shared().readTree(Files.readString(DOCS.resolve(file)));
  }

  static List<Case> cases() throws Exception {
    List<Case> cases = new ArrayList<>();
    read("casos-financieros-S10.json").get("cases")
        .forEach(node -> cases.add(new Case(node.get("id").asString() + " " + node.get("description").asString(), node)));
    read("casos-financieros-S10-aleatorios.json").get("cases")
        .forEach(node -> cases.add(new Case("aleatorio " + cases.size(), node)));
    assertThat(cases).hasSizeGreaterThan(150);
    return cases;
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("cases")
  void sameAsTheBeta(Case shared) {
    JsonNode input = shared.input();
    RateTable table = input.get("rates").isNull() ? RateTable.LEGACY : table(input.get("rates"));
    List<UUID> members = members(input.get("members"));
    List<Expense> expenses = new ArrayList<>();
    input.get("expenses").forEach(node -> expenses.add(expense(node, table)));
    List<Settlement.Flow> payments = new ArrayList<>();
    input.get("payments").forEach(node -> {
      Money amount = money(node.get("amount"));
      payments.add(new Settlement.Flow(id(node.get("from")), id(node.get("to")),
          table.toEur(amount.currency()).toEurMinor(amount)));
    });
    var fund = new CommonFund(UUID.randomUUID(), 1, false, contributions(input.get("contributions"), table));

    long spent = Settlement.of(members, expenses, payments, Map.of()).fundSpent();
    FundStatement statement = FundStatement.of(fund, spent, members);
    Settlement settlement = Settlement.of(members, expenses, payments, statement.imputed());

    JsonNode expected = input.get("expected");
    assertThat(settlement.balances()).isEqualTo(list(expected.get("balances"), node -> new Settlement.Balance(
        id(node.get(0)), number(node, 1), number(node, 2), number(node, 3), number(node, 4), number(node, 5),
        number(node, 6))));
    assertThat(settlement.simplified()).isEqualTo(transfers(expected.get("simplified")));
    assertThat(settlement.pairwise()).isEqualTo(transfers(expected.get("pairwise")));
    assertThat(settlement.pending()).isEqualTo(expected.get("pending").asLong());
    assertThat(settlement.settled()).isEqualTo(expected.get("settled").asBoolean());
    assertThat(settlement.balances().stream().mapToLong(Settlement.Balance::net).sum())
        .isEqualTo(statement.imputed().values().stream().mapToLong(Long::longValue).sum() - spent);
    JsonNode known = expected.get("fund");
    assertThat(statement).isEqualTo(new FundStatement(known.get("contributed").asLong(),
        known.get("pending").asLong(), known.get("spent").asLong(), known.get("balance").asLong(),
        known.get("unallocatedDeficit").asLong(), list(known.get("positions"), node -> new FundStatement.Position(
            id(node.get(0)), number(node, 1), number(node, 2), number(node, 3), number(node, 4)))));
    assertThat(BalanceTotals.of(expenses)).isEqualTo(new BalanceTotals(expected.get("actual").asLong(),
        expected.get("planned").asLong(), expected.get("refunds").asLong(),
        list(expected.get("categories"), node -> new BalanceTotals.Category(
            node.get(0).asString(), number(node, 1), node.get(2).asInt()))));
  }

  static List<Case> approved() throws Exception {
    List<Case> cases = new ArrayList<>();
    for (JsonNode node : read("casos-financieros-S00.json").get("cases")) {
      String name = node.get("id").asString();
      if (name.matches("RES-01|BAL-0[13]|FON-0[1-4]|LIM-0[1-3]")) {
        cases.add(new Case(name, node));
      }
    }
    assertThat(cases).hasSize(10);
    return cases;
  }

  /** Los que aprobó el PO en S00: cuotas, saldos, devoluciones y transferencias. */
  @ParameterizedTest(name = "{0}")
  @MethodSource("approved")
  void approvedCases(Case shared) {
    JsonNode input = shared.input().get("input");
    List<UUID> members = new ArrayList<>();
    (input.has("travelers") ? input.get("travelers") : input.get("travelersBeforeDelete"))
        .forEach(node -> members.add(id(node.get("id"))));
    List<Expense> expenses = new ArrayList<>();
    input.get("items").forEach(node -> expenses.add(approvedExpense(node)));
    List<Contribution> contributions = new ArrayList<>();
    if (input.has("fund")) {
      input.get("fund").get("contributions").forEach(node -> contributions.add(contribution(
          id(node.get("memberId")), new Money(cents(node.get("amount")), Currency.EUR), RateTable.LEGACY, "paid")));
    }
    var fund = new CommonFund(UUID.randomUUID(), 1, true, contributions);
    long spent = Settlement.of(members, expenses, List.of(), Map.of()).fundSpent();
    FundStatement statement = FundStatement.of(fund, spent, members);
    Settlement settlement = Settlement.of(members, expenses, List.of(), statement.imputed());

    JsonNode expected = shared.input().get("v1Expected");
    expected.get("net").properties().forEach(entry -> assertThat(settlement.balances())
        .filteredOn(balance -> balance.memberId().equals(id(entry.getKey()))).singleElement()
        .returns(cents(entry.getValue()), Settlement.Balance::net));
    if (expected.has("simplifiedTransfers")) {
      assertThat(settlement.simplified()).isEqualTo(list(expected.get("simplifiedTransfers"), node ->
          new Settlement.Transfer(id(node.get("from")), id(node.get("to")), cents(node.get("amount")), 0)));
    }
    if (expected.has("refund")) {
      expected.get("refund").properties().forEach(entry -> assertThat(statement.positions())
          .filteredOn(position -> position.memberId().equals(id(entry.getKey()))).singleElement()
          .returns(cents(entry.getValue()), FundStatement.Position::refundShare));
    }
    if (expected.has("deficitShare")) {
      var settled = fund.settleDeficit(statement, null, LocalDate.of(2027, 4, 10), null, UUID::randomUUID);
      assertThat(settled.contributions()).filteredOn(added -> added.status() == Contribution.Status.PENDING)
          .extracting(Contribution::eurMinor).containsExactly(1800L, 1200L);
      var after = FundStatement.of(settled, spent, members);
      assertThat(after.balance()).isZero();
      assertThat(after.imputed()).isEqualTo(statement.imputed());
    }
  }

  private static Expense approvedExpense(JsonNode node) {
    String payer = node.get("payerId").asString();
    boolean actual = !payer.isEmpty() && !node.path("status").asString("").equals("pending");
    var amount = new Money(cents(node.get("cost")), Currency.valueOf(node.get("currency").asString()));
    return new Expense("other", actual, false, Expense.eurMinor(amount, null, actual, RateTable.LEGACY),
        payer.length() == 1 ? id(node.get("payerId")) : null, payer.equals("__fund__"),
        members(node.get("participantIds")), ExpenseSplit.EQUAL);
  }

  private static JsonNode approvedCase(String id) throws Exception {
    return list(read("casos-financieros-S00.json").get("cases"), node -> node).stream()
        .filter(node -> node.get("id").asString().equals(id)).findFirst().orElseThrow();
  }

  /** BAL-02 y BAL-03: pagar lo que falta deja las cuentas en cero, también en otra moneda. */
  @Test
  void payingWhatIsOwedSettlesTheApprovedCases() throws Exception {
    JsonNode thirds = approvedCase("BAL-02");
    List<UUID> members = list(thirds.get("input").get("travelers"), node -> id(node.get("id")));
    List<Expense> expenses = list(thirds.get("input").get("items"), FinancialCasesTest::approvedExpense);
    JsonNode expected = thirds.get("v1Expected");
    List<Settlement.Flow> payments = new ArrayList<>();
    for (String step : List.of("step1", "step2", "step3")) {
      if (!step.equals("step1")) {
        payments.add(new Settlement.Flow(
            id(step.equals("step2") ? "B" : "C"), id("A"), cents(expected.get(step).get("prefill"))));
      }
      Settlement settlement = Settlement.of(members, expenses, payments, Map.of());
      assertThat(settlement.balances()).as(step).extracting(Settlement.Balance::net).isEqualTo(
          members.stream().map(member -> cents(expected.get(step).get("net").get(letter(member)))).toList());
      assertThat(settlement.settled()).isEqualTo(step.equals("step3"));
    }

    JsonNode pesos = approvedCase("BAL-03");
    List<UUID> couple = list(pesos.get("input").get("travelers"), node -> id(node.get("id")));
    var paid = new Money(cents(pesos.get("v1Expected").get("paymentPrefill")), Currency.COP);
    Settlement after = Settlement.of(couple, list(pesos.get("input").get("items"),
        FinancialCasesTest::approvedExpense), List.of(new Settlement.Flow(
        id("B"), id("A"), RateTable.LEGACY.toEur(Currency.COP).toEurMinor(paid))), Map.of());
    assertThat(after.balances()).extracting(Settlement.Balance::net).containsExactly(0L, 0L);
    assertThat(after.settled()).isTrue();
  }

  private static String letter(UUID member) {
    return Stream.of("A", "B", "C").filter(letter -> id(letter).equals(member)).findFirst().orElseThrow();
  }

  private static Expense expense(JsonNode node, RateTable table) {
    Money amount = money(node.get("amount"));
    boolean actual = node.get("kind").asString().equals("actual");
    JsonNode rate = node.get("appliedRate");
    AppliedRate stored = rate.isNull() ? null : new AppliedRate(rate.get("tableVersion").asString(),
        Currency.valueOf(rate.get("from").asString()), Currency.EUR, RateFraction.parse(rate.get("rate").asString()));
    boolean fund = node.get("payer").asString("").equals("fund");
    JsonNode split = node.get("split");
    var kind = Codes.of(ExpenseSplit.Kind.class, split.get("kind").asString());
    return new Expense(node.get("category").asString(), actual, node.get("direction").asString().equals("income"),
        Expense.eurMinor(amount, stored, actual, table), fund || node.get("payer").isNull() ? null : id(node.get("payer")), fund,
        members(node.get("participants")), new ExpenseSplit(kind, kind == ExpenseSplit.Kind.EQUAL ? List.of()
            : list(split.get("entries"), entry -> new ExpenseSplit.Entry(id(entry.get("memberId")),
                kind == ExpenseSplit.Kind.SHARES ? cents(entry.get("shares")) : entry.get("amountMinor").asLong()))));
  }

  private static List<Contribution> contributions(JsonNode nodes, RateTable table) {
    return list(nodes, node -> contribution(
        id(node.get("memberId")), money(node.get("amount")), table, node.get("status").asString()));
  }

  private static Contribution contribution(UUID member, Money amount, RateTable table, String status) {
    AppliedRate rate = table.toEur(amount.currency());
    return new Contribution(UUID.randomUUID(), member, amount, rate.toEurMinor(amount), rate,
        LocalDate.of(2027, 4, 10), "Otro", "", Codes.of(Contribution.Status.class, status),
        Contribution.Origin.MANUAL, null);
  }

  private static RateTable table(JsonNode rates) {
    Map<Currency, RateFraction> overrides = new HashMap<>();
    rates.properties().forEach(entry -> overrides.put(
        Currency.valueOf(entry.getKey()), RateFraction.parse(entry.getValue().asString())));
    return new RateTable("trip-1", overrides);
  }

  private static List<Settlement.Transfer> transfers(JsonNode nodes) {
    return list(nodes, node -> new Settlement.Transfer(
        id(node.get(0)), id(node.get(1)), number(node, 2), number(node, 3)));
  }

  private static <T> List<T> list(JsonNode nodes, Function<JsonNode, T> read) {
    List<T> list = new ArrayList<>();
    nodes.forEach(node -> list.add(read.apply(node)));
    return list;
  }

  private static List<UUID> members(JsonNode nodes) {
    return list(nodes, FinancialCasesTest::id);
  }

  private static UUID id(JsonNode letter) {
    return id(letter.asString());
  }

  private static UUID id(String letter) {
    return UUID.nameUUIDFromBytes(letter.getBytes(java.nio.charset.StandardCharsets.UTF_8));
  }

  private static long number(JsonNode node, int index) {
    return node.get(index).asLong();
  }

  private static Money money(JsonNode node) {
    return new Money(node.get("amountMinor").asLong(), Currency.valueOf(node.get("currency").asString()));
  }

  /** «38.33 EUR», «-38.33» o 38.33. */
  private static long cents(JsonNode amount) {
    return new BigDecimal(amount.asString().split(" ")[0]).movePointRight(2).longValueExact();
  }

  /** Lo máximo que admite el contrato en cada límite no desborda nada. */
  @Test
  void hugeAmountsStayWithinTheContract() {
    List<UUID> members = List.of(id("A"), id("B"));
    Money huge = new Money(Money.MAX, Currency.USD);
    RateTable extreme = table(JsonMapper.shared().readTree("{\"USD\":\"1/999999999999999999\"}"));
    var expenses = Collections.nCopies(2000, new Expense("food", true, false,
        Expense.eurMinor(huge, null, true, extreme), id("A"), false, members, ExpenseSplit.EQUAL));
    var payments = Collections.nCopies(2000, new Settlement.Flow(id("A"), id("B"), extreme.toEur(Currency.USD).toEurMinor(huge)));
    Settlement settlement = Settlement.of(members, expenses, payments, Map.of(id("A"), AppliedRate.MAX_EUR_MINOR * 2000));
    assertThat(settlement.balances()).allSatisfy(balance -> assertThat(Math.abs(balance.net())).isLessThan(Money.MAX));
    assertThat(BalanceTotals.of(expenses).categories()).extracting(BalanceTotals.Category::percent).contains(100);
  }

  /** Con todos los integrantes que caben, el cálculo sigue siendo cosa de instantes. */
  @Test
  void aFullTripIsStillFast() {
    var random = new java.util.Random(7);
    List<UUID> members = Stream.generate(() -> new UUID(random.nextLong(), random.nextLong())).limit(500).toList();
    List<Expense> expenses = Stream.generate(() -> {
      var participants = members.stream().filter(member -> random.nextInt(10) == 0).toList();
      return new Expense("food", true, false, 1 + random.nextInt(900_000), members.get(random.nextInt(500)), false,
          participants, ExpenseSplit.EQUAL);
    }).limit(2000).toList();
    List<Settlement.Flow> payments = Stream.generate(() -> new Settlement.Flow(members.get(random.nextInt(250)),
        members.get(250 + random.nextInt(250)), 1 + random.nextInt(90_000))).limit(2000).toList();
    long start = System.nanoTime();
    Settlement.of(members, expenses, payments, Map.of());
    assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(5));
  }
}
