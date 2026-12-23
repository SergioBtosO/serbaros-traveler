package com.serbaros.archfixture.alpha.infrastructure;

/** Incumple BR-3 (dominio ajeno) y toca presentation. */
public class Adapter {
  com.serbaros.archfixture.beta.domain.Entity foreign;
  com.serbaros.archfixture.alpha.presentation.Controller controller;
}
