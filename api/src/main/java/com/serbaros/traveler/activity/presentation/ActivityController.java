package com.serbaros.traveler.activity.presentation;

import com.serbaros.traveler.activity.application.TripActivity;
import com.serbaros.traveler.activity.domain.ActivityEntry;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.PageCursor;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips/{tripId}/activity")
public class ActivityController {

  public record ActivityEntryPage(List<ActivityEntry> items, String nextCursor) {}

  private final TripActivity activity;

  public ActivityController(TripActivity activity) {
    this.activity = activity;
  }

  @GetMapping
  public ActivityEntryPage listActivity(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
    var page = activity.list(user, tripId, PageCursor.decode(cursor), limit);
    return new ActivityEntryPage(page.items(), PageCursor.encode(page.next()));
  }

  @DeleteMapping
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void clearActivity(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId) {
    activity.clear(user, tripId);
  }
}
