package com.serbaros.traveler.shared.application.port;

import java.util.function.Supplier;

/**
 * Ejecuta un caso de uso en una transacción. Se confirma al terminar y se deshace si lanza una
 * excepción. Dentro de otra transacción, se une a ella.
 *
 * <p>Nunca se llama a S3, Logto o Nominatim con la transacción abierta: retendría una de las diez
 * conexiones ({@code 01-modulos-y-ownership.md}, §4).
 */
public interface TransactionRunner {

  <T> T inTransaction(Supplier<T> work);
}
