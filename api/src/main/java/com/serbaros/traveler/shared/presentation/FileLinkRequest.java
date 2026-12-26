package com.serbaros.traveler.shared.presentation;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.UUID;

/** Enlaza un archivo ya subido. {@code null} lo quita. */
public record FileLinkRequest(@JsonProperty(required = true) UUID fileId) {}
