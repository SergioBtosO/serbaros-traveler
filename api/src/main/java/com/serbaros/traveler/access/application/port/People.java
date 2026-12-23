package com.serbaros.traveler.access.application.port;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/** Quién hay detrás de cada cuenta. El correo solo sale con un vínculo pendiente y para un {@code owner}. */
public interface People {

  /** Los dos pueden ser {@code null}. */
  record Person(String displayName, String verifiedEmail) {}

  Map<UUID, Person> find(Collection<UUID> userIds);
}
