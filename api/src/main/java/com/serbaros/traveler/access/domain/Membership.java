package com.serbaros.traveler.access.domain;

import com.serbaros.traveler.shared.domain.ProblemCode;
import com.serbaros.traveler.shared.domain.ProblemException;
import java.time.Instant;
import java.util.UUID;

/**
 * El acceso de una cuenta a un viaje. Su ficha está sin vincular, pendiente de que un {@code owner} la
 * confirme o vinculada, y nunca dos cosas a la vez (07, §5).
 *
 * @param memberId integrante vinculado, o {@code null}
 * @param proposedMemberId integrante propuesto, o {@code null}. No da ningún acceso a la ficha
 */
public record Membership(UUID tripId, UUID userId, int version, Role role, UUID memberId,
    UUID proposedMemberId, Instant createdAt) {

  public boolean isOwner() {
    return role == Role.OWNER;
  }

  public boolean isLinkPending() {
    return proposedMemberId != null;
  }

  public Membership withRole(Role newRole) {
    return new Membership(tripId, userId, version, newRole, memberId, proposedMemberId, createdAt);
  }

  /** Sustituye a otra propuesta, pero no a un vínculo. */
  public Membership propose(UUID member) {
    requireLinkState(memberId == null);
    return withLink(null, member);
  }

  /** @param seen la ficha que vio el {@code owner}: puede haber cambiado */
  public Membership confirm(UUID seen) {
    requireLinkState(seen.equals(proposedMemberId));
    return withLink(seen, null);
  }

  public Membership reject(UUID seen) {
    requireLinkState(seen.equals(proposedMemberId));
    return withLink(null, null);
  }

  /** En un solo paso: solo para la cuenta de quien lo pide. */
  public Membership linkTo(UUID member) {
    requireLinkState(memberId == null);
    return withLink(member, null);
  }

  public Membership unlink() {
    return withLink(null, proposedMemberId);
  }

  private Membership withLink(UUID linked, UUID proposed) {
    return new Membership(tripId, userId, version, role, linked, proposed, createdAt);
  }

  private static void requireLinkState(boolean expected) {
    if (!expected) {
      throw new ProblemException(ProblemCode.MEMBER_LINK_CHANGED);
    }
  }
}
