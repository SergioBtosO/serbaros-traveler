package com.serbaros.traveler.shared.presentation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.ReportAsSingleViolation;
import jakarta.validation.constraints.Pattern;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Color del contrato: {@code #rgb} o {@code #rrggbb}. */
@Target({ElementType.FIELD, ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = {})
@Pattern(regexp = "#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})")
@ReportAsSingleViolation
public @interface HexColor {

  String message() default "INVALID_VALUE";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
