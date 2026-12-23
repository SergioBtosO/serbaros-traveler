package com.serbaros.archfixture.alpha.application;

/** Incumple BR-1 dos veces: Spring y jakarta. */
@org.springframework.stereotype.Service
public class SpringUseCase {
  @jakarta.validation.constraints.NotNull String name;
}
