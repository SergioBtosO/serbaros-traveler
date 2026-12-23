package com.serbaros.traveler.shared.presentation;

import tools.jackson.core.JsonParser;
import tools.jackson.databind.BeanProperty;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JavaType;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * Campo de un {@code PATCH}: distingue «no llega» (no se cambia) de «llega {@code null}» (se vacía).
 *
 * <p>En los demás cuerpos, un campo obligatorio se marca con {@code @JsonProperty(required = true)}:
 * si falta, es un 400; si llega {@code null}, decide la validación.
 */
@JsonDeserialize(using = PatchField.Deserializer.class)
public sealed interface PatchField<T> {

  record Absent<T>() implements PatchField<T> {}

  /** {@code value} es {@code null} si el cliente envió {@code null}. */
  record Present<T>(T value) implements PatchField<T> {}

  final class Deserializer extends ValueDeserializer<PatchField<?>> {

    private final JavaType valueType;

    /** Lo usa Jackson; el tipo real llega en {@link #createContextual}. */
    public Deserializer() {
      this(null);
    }

    private Deserializer(JavaType valueType) {
      this.valueType = valueType;
    }

    @Override
    public ValueDeserializer<?> createContextual(DeserializationContext context, BeanProperty property) {
      JavaType fieldType = property != null ? property.getType() : context.getContextualType();
      return new Deserializer(fieldType.containedTypeOrUnknown(0));
    }

    @Override
    public PatchField<?> deserialize(JsonParser parser, DeserializationContext context) {
      return new Present<>(context.<Object>readValue(parser, valueType));
    }

    @Override
    public Object getNullValue(DeserializationContext context) {
      return new Present<>(null);
    }

    @Override
    public Object getAbsentValue(DeserializationContext context) {
      return new Absent<>();
    }
  }
}
