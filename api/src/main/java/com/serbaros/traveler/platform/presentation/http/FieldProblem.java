package com.serbaros.traveler.platform.presentation.http;

/** Un campo no válido: JSON Pointer y código. Nunca el valor recibido. */
public record FieldProblem(String pointer, String code) {}
