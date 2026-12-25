package com.serbaros.traveler.finance.presentation;

import com.serbaros.traveler.finance.application.CommonFunds;
import com.serbaros.traveler.finance.presentation.FinanceRequests.ContributeRequest;
import com.serbaros.traveler.finance.presentation.FinanceRequests.SetFundClosedRequest;
import com.serbaros.traveler.finance.presentation.FinanceRequests.SettleDeficitRequest;
import com.serbaros.traveler.finance.presentation.FinanceResponses.CommonFundResponse;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.shared.presentation.TripParts;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips/{tripId}/common-fund")
public class CommonFundController implements TripParts {

  private final CommonFunds funds;

  public CommonFundController(CommonFunds funds) {
    this.funds = funds;
  }

  @Override
  public Map<String, Object> read(CurrentUser user, UUID tripId) {
    return Map.of("commonFund", FinanceResponses.body(funds.get(user, tripId), user));
  }

  @GetMapping
  CommonFundResponse getCommonFund(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      HttpServletResponse response) {
    return FinanceResponses.body(funds.get(user, tripId), user, false, response);
  }

  @PostMapping("/contributions")
  @ResponseStatus(HttpStatus.CREATED)
  CommonFundResponse contribute(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody ContributeRequest request, HttpServletResponse response) {
    var created = funds.contribute(user, tripId, EntityVersion.orNew(ifMatch, ifNoneMatch),
        IdempotencyKey.required(key), request.toContribution());
    return FinanceResponses.body(created.view(), user, created.replayed(), response);
  }

  @PostMapping("/contributions/{contributionId}/confirm")
  CommonFundResponse confirmContribution(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID contributionId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return FinanceResponses.body(
        funds.confirm(user, tripId, EntityVersion.required(ifMatch), contributionId), user, false, response);
  }

  @DeleteMapping("/contributions/{contributionId}")
  CommonFundResponse deleteContribution(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID contributionId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return FinanceResponses.body(funds.deleteContribution(
        user, tripId, EntityVersion.required(ifMatch), contributionId), user, false, response);
  }

  @PutMapping("/closed")
  CommonFundResponse setFundClosed(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch,
      @Valid @RequestBody SetFundClosedRequest request, HttpServletResponse response) {
    return FinanceResponses.body(funds.setClosed(
        user, tripId, EntityVersion.orNew(ifMatch, ifNoneMatch), request.closed()), user, false, response);
  }

  @PostMapping("/settle-deficit")
  @ResponseStatus(HttpStatus.CREATED)
  CommonFundResponse settleFundDeficit(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody SettleDeficitRequest request, HttpServletResponse response) {
    var created = funds.settleDeficit(user, tripId, EntityVersion.orNew(ifMatch, ifNoneMatch),
        IdempotencyKey.required(key), request.balanceRevision(), request.mode().advancedBy(), request.date());
    return FinanceResponses.body(created.view(), user, created.replayed(), response);
  }
}
