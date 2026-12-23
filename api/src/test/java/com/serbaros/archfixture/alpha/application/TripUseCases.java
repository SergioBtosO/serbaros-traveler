package com.serbaros.archfixture.alpha.application;

import com.serbaros.archfixture.shared.application.port.TripAccess;
import com.serbaros.archfixture.shared.domain.Capability;
import java.util.UUID;

/** Tres métodos incumplen BR-6 y tres la cumplen: directo, dentro de una lambda y con un método propio. */
public class TripUseCases {

  public record Order(UUID tripId, String text) {}

  private TripAccess access;

  public void unchecked(UUID tripId) {}

  public void uncheckedOrder(Order order) {}

  public String onlyNamesIt(UUID tripId) {
    return Capability.SOMETHING.name();
  }

  public void checked(UUID tripId) {
    access.require(tripId, Capability.SOMETHING);
  }

  public Runnable checkedInLambda(UUID tripId) {
    return () -> access.require(tripId, Capability.SOMETHING);
  }

  public void checkedByHelper(Order order) {
    helper(order.tripId(), Capability.SOMETHING);
  }

  private void helper(UUID tripId, Capability capability) {
    access.require(tripId, capability);
  }
}
