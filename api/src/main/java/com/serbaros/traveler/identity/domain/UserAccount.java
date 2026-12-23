package com.serbaros.traveler.identity.domain;

import java.util.UUID;

/**
 * Cuenta. La identifican {@code issuer} y {@code subject}, nunca el correo.
 *
 * @param displayName {@code null} hasta que la persona lo escribe (RN-65)
 * @param email solo si el proveedor lo da por verificado
 */
public record UserAccount(UUID id, int version, String displayName, String email) {}
