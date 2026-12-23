package com.serbaros.archfixture.alpha.presentation;

/** Incumple BR-5 y usa HttpSession. */
public class Controller {
  Object adapter = new com.serbaros.archfixture.alpha.infrastructure.Adapter();
  jakarta.servlet.http.HttpSession session;
}
