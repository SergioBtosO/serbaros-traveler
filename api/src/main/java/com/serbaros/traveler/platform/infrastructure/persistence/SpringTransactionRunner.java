package com.serbaros.traveler.platform.infrastructure.persistence;

import com.serbaros.traveler.shared.application.port.TransactionRunner;
import java.util.function.Supplier;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Los repositorios jOOQ usan esta transacción sin saberlo: Spring la asocia a la conexión. */
public class SpringTransactionRunner implements TransactionRunner {

  private final TransactionTemplate transaction;

  public SpringTransactionRunner(PlatformTransactionManager transactions) {
    this.transaction = new TransactionTemplate(transactions);
  }

  @Override
  public <T> T inTransaction(Supplier<T> work) {
    return transaction.execute(status -> work.get());
  }
}
