package com.serbaros.traveler.agenda.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.agenda.application.Experiences;
import com.serbaros.traveler.agenda.domain.Experience;
import com.serbaros.traveler.agenda.domain.ItemKey;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.domain.FileRef;
import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.PageCursor;
import com.serbaros.traveler.shared.presentation.PatchField;
import com.serbaros.traveler.shared.presentation.ReplyHeaders;
import com.serbaros.traveler.shared.presentation.Text;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Las experiencias. */
@RestController
@RequestMapping("/api/v1/trips/{tripId}/experiences")
public class ExperienceController {

  private static final int REVIEW_MAX = 10000;

  /** Solo cambia lo que llega. */
  record UpdateExperienceRequest(PatchField<@NotNull Boolean> done, PatchField<@Min(1) @Max(5) Integer> rating,
      PatchField<@NotNull @Text(max = REVIEW_MAX, blank = true) String> review) {

    Experience apply(Experience before) {
      return before.with(done.orElse(before.done()), rating.orElse(before.rating()),
          review.orElse(before.review()));
    }
  }

  /** Quitarla es otra operación. */
  record ExperiencePhotoRequest(@JsonProperty(required = true) @NotNull UUID fileId) {}

  /** @param version {@code null} si nadie la ha guardado */
  record ExperienceResponse(String itemKey, Integer version, boolean done, Integer rating, String review,
      FileRef photo) {}

  record ExperiencePage(List<ExperienceResponse> items, String nextCursor) {}

  private final Experiences experiences;

  public ExperienceController(Experiences experiences) {
    this.experiences = experiences;
  }

  @GetMapping
  ExperiencePage listExperiences(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
    String after = PageCursor.decodeText(cursor);
    var page = experiences.list(user, tripId, after == null ? null : key(after), limit);
    return new ExperiencePage(page.items().stream().map(ExperienceController::body).toList(),
        page.next() == null ? null : PageCursor.encodeText(page.next().value()));
  }

  @GetMapping("/{itemKey}")
  ExperienceResponse getExperience(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable String itemKey, HttpServletResponse response) {
    return body(experiences.get(user, tripId, key(itemKey)), response);
  }

  @PatchMapping("/{itemKey}")
  ExperienceResponse updateExperience(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable String itemKey, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch,
      @Valid @RequestBody UpdateExperienceRequest request, HttpServletResponse response) {
    return body(experiences.update(
        user, tripId, key(itemKey), EntityVersion.orNew(ifMatch, ifNoneMatch), request::apply), response);
  }

  @PutMapping("/{itemKey}/photo")
  ExperienceResponse setExperiencePhoto(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable String itemKey, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch,
      @Valid @RequestBody ExperiencePhotoRequest request, HttpServletResponse response) {
    return body(experiences.setPhoto(
        user, tripId, key(itemKey), EntityVersion.orNew(ifMatch, ifNoneMatch), request.fileId()), response);
  }

  @DeleteMapping("/{itemKey}/photo")
  ExperienceResponse removeExperiencePhoto(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable String itemKey, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      HttpServletResponse response) {
    return body(experiences.removePhoto(user, tripId, key(itemKey), EntityVersion.required(ifMatch)), response);
  }

  private static ItemKey key(String text) {
    try {
      return ItemKey.parse(text);
    } catch (IllegalArgumentException invalid) {
      throw new ProblemException(ProblemCode.REQUEST_INVALID);
    }
  }

  private static ExperienceResponse body(Experiences.View view, HttpServletResponse response) {
    ReplyHeaders.set(response, view.experience().version(), false);
    return body(view);
  }

  private static ExperienceResponse body(Experiences.View view) {
    var experience = view.experience();
    return new ExperienceResponse(experience.key().value(), experience.version() == 0 ? null : experience.version(),
        experience.done(), experience.rating(), experience.review(), view.photo());
  }
}
