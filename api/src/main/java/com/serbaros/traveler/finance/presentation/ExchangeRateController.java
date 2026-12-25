package com.serbaros.traveler.finance.presentation;

import com.serbaros.traveler.finance.application.TripExchangeRates;
import com.serbaros.traveler.finance.presentation.FinanceRequests.SetExchangeRatesRequest;
import com.serbaros.traveler.finance.presentation.FinanceResponses.ExchangeRatesResponse;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.TripParts;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips/{tripId}/exchange-rates")
public class ExchangeRateController implements TripParts {

  private final TripExchangeRates rates;

  public ExchangeRateController(TripExchangeRates rates) {
    this.rates = rates;
  }

  @Override
  public Map<String, Object> read(CurrentUser user, UUID tripId) {
    return Map.of("exchangeRates", FinanceResponses.body(rates.get(user, tripId)));
  }

  @GetMapping
  ExchangeRatesResponse getTripExchangeRates(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      HttpServletResponse response) {
    return FinanceResponses.body(rates.get(user, tripId), response);
  }

  @PutMapping
  ExchangeRatesResponse setTripExchangeRates(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch,
      @Valid @RequestBody SetExchangeRatesRequest request, HttpServletResponse response) {
    return FinanceResponses.body(
        rates.set(user, tripId, EntityVersion.orNew(ifMatch, ifNoneMatch), request.toDomain()), response);
  }

  @PostMapping("/reset")
  ExchangeRatesResponse resetTripExchangeRates(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch, HttpServletResponse response) {
    return FinanceResponses.body(rates.reset(user, tripId, EntityVersion.required(ifMatch)), response);
  }
}
