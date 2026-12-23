package com.serbaros.traveler.shared.presentation;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Texto del contrato. Cuenta caracteres Unicode, como PostgreSQL; {@code @Size} cuenta unidades UTF-16
 * y rechazaría emojis válidos. Tampoco deja pasar lo que PostgreSQL no puede guardar: el
 * carácter nulo y medios caracteres.
 *
 * <p>{@code null} es válido: lo decide {@code @NotNull}. El mensaje es el código del error.
 */
@Target({ElementType.FIELD, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = Text.Validator.class)
public @interface Text {

  int max();

  /** Si admite un texto vacío o de espacios. Si no, hace falta algo más, y los extremos no cuentan. */
  boolean blank() default false;

  String message() default "INVALID_VALUE";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};

  final class Validator implements ConstraintValidator<Text, String> {

    private int max;
    private boolean blank;

    @Override
    public void initialize(Text text) {
      max = text.max();
      blank = text.blank();
    }

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
      if (value == null) {
        return true;
      }
      String text = blank ? value : value.strip();
      String problem = text.isEmpty() && !blank ? "REQUIRED"
          : text.codePointCount(0, text.length()) > max ? "TOO_LONG"
          : text.codePoints().anyMatch(Validator::cannotBeStored) ? "INVALID_VALUE" : null;
      if (problem == null) {
        return true;
      }
      context.disableDefaultConstraintViolation();
      context.buildConstraintViolationWithTemplate(problem).addConstraintViolation();
      return false;
    }

    private static boolean cannotBeStored(int point) {
      return point == 0 || point >= Character.MIN_SURROGATE && point <= Character.MAX_SURROGATE;
    }
  }
}
