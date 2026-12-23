package com.serbaros.traveler.shared.application;

import java.time.Instant;
import java.util.UUID;

/**
 * Quién hace la petición, según su sesión. Los controladores lo reciben con
 * {@code @AuthenticationPrincipal}; los casos de uso no saben de cookies ni de OIDC (07, §8).
 *
 * @param reauthenticatedAt cuándo se identificó otra vez; {@code null} si no lo ha hecho
 */
public record CurrentUser(UUID userId, UUID sessionId, Instant reauthenticatedAt) {}
