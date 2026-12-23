package com.serbaros.traveler.agenda.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.serbaros.traveler.agenda.application.AgendaEntries;
import com.serbaros.traveler.agenda.domain.AgendaEntry;
import com.serbaros.traveler.shared.application.CurrentUser;
import com.serbaros.traveler.shared.presentation.CalendarDate;
import com.serbaros.traveler.shared.presentation.EntityVersion;
import com.serbaros.traveler.shared.presentation.IdempotencyKey;
import com.serbaros.traveler.shared.presentation.PageCursor;
import com.serbaros.traveler.shared.presentation.ReplyHeaders;
import com.serbaros.traveler.shared.presentation.Text;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips/{tripId}/agenda-entries")
public class AgendaController {

  private static final int TITLE_MAX = 200;
  private static final int LOCATION_MAX = 2000;
  private static final int NOTES_MAX = 10000;

  record AgendaEntryInput(@JsonProperty(required = true) @NotNull @CalendarDate LocalDate date,
      @JsonProperty(required = true) @Pattern(regexp = "([01][0-9]|2[0-3]):[0-5][0-9]") String time,
      @JsonProperty(required = true) @NotNull AgendaEntry.Type type,
      @JsonProperty(required = true) @NotNull @Text(max = TITLE_MAX) String title,
      @JsonProperty(required = true) @NotNull @Text(max = LOCATION_MAX, blank = true) String location,
      @JsonProperty(required = true) @NotNull @Text(max = NOTES_MAX, blank = true) String notes) {

    AgendaEntry.Details toDomain() {
      return new AgendaEntry.Details(
          date, time == null ? null : LocalTime.parse(time), type, title, location, notes);
    }
  }

  record CreateAgendaEntryRequest(@JsonProperty(required = true) @NotNull UUID id,
      @JsonProperty(required = true) @NotNull @Valid AgendaEntryInput entry) {}

  /** @param time {@code HH:mm} */
  record AgendaEntryResponse(UUID id, int version, LocalDate date, String time, AgendaEntry.Type type, String title,
      String location, String notes) {}

  record AgendaEntryPage(List<AgendaEntryResponse> items, String nextCursor) {}

  private final AgendaEntries entries;

  public AgendaController(AgendaEntries entries) {
    this.entries = entries;
  }

  @GetMapping
  AgendaEntryPage listAgendaEntries(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
    var page = entries.list(user, tripId, PageCursor.decode(cursor), limit);
    return new AgendaEntryPage(page.items().stream().map(AgendaController::body).toList(),
        PageCursor.encode(page.next()));
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  AgendaEntryResponse addAgendaEntry(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @RequestHeader(name = IdempotencyKey.HEADER, required = false) String key,
      @Valid @RequestBody CreateAgendaEntryRequest request, HttpServletResponse response) {
    var created = entries.add(
        user, tripId, IdempotencyKey.required(key), request.id(), request.entry().toDomain());
    return body(created.entry(), created.replayed(), response);
  }

  @GetMapping("/{agendaEntryId}")
  AgendaEntryResponse getAgendaEntry(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID agendaEntryId, HttpServletResponse response) {
    return body(entries.get(user, tripId, agendaEntryId), false, response);
  }

  @PutMapping("/{agendaEntryId}")
  AgendaEntryResponse updateAgendaEntry(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID agendaEntryId, @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch,
      @Valid @RequestBody AgendaEntryInput request, HttpServletResponse response) {
    return body(entries.update(
        user, tripId, agendaEntryId, EntityVersion.required(ifMatch), request.toDomain()), false, response);
  }

  @DeleteMapping("/{agendaEntryId}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void removeAgendaEntry(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID tripId,
      @PathVariable UUID agendaEntryId,
      @RequestHeader(name = HttpHeaders.IF_MATCH, required = false) String ifMatch) {
    entries.remove(user, tripId, agendaEntryId, EntityVersion.required(ifMatch));
  }

  private static AgendaEntryResponse body(AgendaEntry entry, boolean replayed, HttpServletResponse response) {
    ReplyHeaders.set(response, entry.version(), replayed);
    return body(entry);
  }

  private static AgendaEntryResponse body(AgendaEntry entry) {
    var details = entry.details();
    return new AgendaEntryResponse(entry.id(), entry.version(), details.date(),
        details.time() == null ? null : details.time().truncatedTo(ChronoUnit.MINUTES).toString(), details.type(),
        details.title(), details.location(), details.notes());
  }
}
