package com.serbaros.traveler.finance.presentation;

import com.serbaros.traveler.finance.application.Balances;
import com.serbaros.traveler.finance.application.Payments;
import com.serbaros.traveler.finance.presentation.FinanceRequests.RegisterPaymentRequest;
import com.serbaros.traveler.finance.presentation.FinanceResponses.PaymentPage;
import com.serbaros.traveler.finance.presentation.FinanceResponses.PaymentResponse;
import com.serbaros.traveler.finance.presentation.FinanceResponses.TripBalance;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.shared.presentation.PageCursor;
import com.serbaros.traveler.shared.presentation.ReplyHeaders;
import com.serbaros.traveler.shared.presentation.TripParts;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** El balance y los pagos. */
@RestController
@RequestMapping("/api/v1/trips/{tripId}")
public class BalanceController implements TripParts {

  private final Balances balances;
  private final Payments payments;

  public BalanceController(Balances balances, Payments payments) {
    this.balances = balances;
    this.payments = payments;
  }

  @Override
  public Map<String, Object> read(CurrentUser user, UUID tripId) {
    return Map.of("payments", listPayments(user, tripId, null, PAGE));
  }

  @GetMapping("/balance")
  TripBalance getTripBalance(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId) {
    return FinanceResponses.body(balances.get(user, tripId));
  }

  @GetMapping("/payments")
  PaymentPage listPayments(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
    var page = payments.list(user, tripId, PageCursor.decode(cursor), limit);
    return new PaymentPage(page.items().stream().map(view -> FinanceResponses.body(view, user)).toList(),
        PageCursor.encode(page.next()));
  }

  @PostMapping("/payments")
  @ResponseStatus(HttpStatus.CREATED)
  PaymentResponse registerPayment(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody RegisterPaymentRequest request, HttpServletResponse response) {
    var created = payments.register(
        user, tripId, IdempotencyKey.required(key), request.balanceRevision(), request.toPayment());
    return body(created.view(), user, created.replayed(), response);
  }

  @GetMapping("/payments/{paymentId}")
  PaymentResponse getPayment(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID paymentId, HttpServletResponse response) {
    return body(payments.get(user, tripId, paymentId), user, false, response);
  }

  @DeleteMapping("/payments/{paymentId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void deletePayment(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID paymentId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch) {
    payments.delete(user, tripId, paymentId, EntityVersion.required(ifMatch));
  }

  private static PaymentResponse body(Payments.View view, CurrentUser user, boolean replayed,
      HttpServletResponse response) {
    ReplyHeaders.set(response, view.payment().version(), replayed);
    return FinanceResponses.body(view, user);
  }
}
