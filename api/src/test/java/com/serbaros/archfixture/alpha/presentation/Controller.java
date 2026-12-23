package com.serbaros.archfixture.alpha.presentation;

/** Incumple BR-5, usa HttpSession y consulta la base de datos sin jOOQ. */
public class Controller {
  Object adapter = new com.serbaros.archfixture.alpha.infrastructure.Adapter();
  org.springframework.jdbc.core.simple.JdbcClient database;
  jakarta.servlet.http.HttpSession session;
}
