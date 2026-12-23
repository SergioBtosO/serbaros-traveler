package com.serbaros.traveler.access.application.port;

import com.serbaros.traveler.access.domain.Membership;
import com.serbaros.traveler.shared.domain.Page;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Citar a un integrante que no es del viaje lanza {@code REFERENCE_INVALID}: lo comprueba la base de datos. */
public interface MembershipStore {

  Optional<Membership> find(UUID tripId, UUID userId);

  List<Membership> listOf(UUID userId);

  /** Por fecha de alta. {@code after} es {@code null} en la primera página. */
  List<Membership> list(UUID tripId, Page.Position after, int max);

  boolean hasOtherOwner(UUID tripId, UUID userId);

  boolean isLinked(UUID tripId, UUID memberId);

  Membership add(Membership membership);

  /** Guarda el rol y el vínculo, y sube la versión. Si ya no es la leída, {@code VERSION_CONFLICT}. */
  Membership save(Membership membership, UUID changedBy, Instant now);

  void remove(Membership membership);

  /** Retira las propuestas sobre una ficha que acaba de vincularse a otra cuenta. */
  void clearProposals(UUID tripId, UUID memberId, UUID changedBy, Instant now);

  /** Quita el vínculo con una ficha. Vacío si no era de nadie. */
  Optional<UUID> clearLink(UUID tripId, UUID memberId, UUID changedBy, Instant now);
}
