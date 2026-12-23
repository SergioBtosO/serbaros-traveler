package com.serbaros.traveler.access.application.port;

import com.serbaros.traveler.access.domain.Invitation;
import com.serbaros.traveler.shared.domain.Page;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InvitationStore {

  Optional<Invitation> find(UUID tripId, UUID id);

  Optional<Invitation> findByToken(byte[] tokenHash);

  /** Por fecha de alta. {@code after} es {@code null} en la primera página. */
  List<Invitation> list(UUID tripId, Page.Position after, int max);

  /** Citar a un integrante que no es del viaje lanza {@code REFERENCE_INVALID}. */
  Invitation add(Invitation invitation, byte[] tokenHash);

  /** Vacío si ya no vale. De dos personas a la vez, solo una la recibe. */
  Optional<Invitation> accept(Invitation invitation, UUID userId, Instant now);

  void revoke(Invitation invitation, UUID revokedBy, Instant now);

  /** Las pendientes que creó una cuenta que deja de ser {@code owner} ({@code D-115}). */
  void revokePendingCreatedBy(UUID tripId, UUID creator, UUID revokedBy, Instant now);

  /** Dejan de citar a un integrante. Siguen valiendo, sin ficha. */
  void clearMember(UUID tripId, UUID memberId, UUID changedBy, Instant now);
}
