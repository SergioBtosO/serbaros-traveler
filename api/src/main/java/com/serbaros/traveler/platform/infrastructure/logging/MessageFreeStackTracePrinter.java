package com.serbaros.traveler.platform.infrastructure.logging;

import java.io.IOException;
import org.springframework.boot.logging.StackTracePrinter;
import org.springframework.boot.logging.StandardStackTracePrinter;

/**
 * Trazas sin los mensajes de las excepciones: los de Jackson, validación o PostgreSQL incluyen los
 * valores recibidos ({@code 04}, §5). Se activa en {@code application.yml}.
 */
public final class MessageFreeStackTracePrinter implements StackTracePrinter {

  private final StandardStackTracePrinter printer;

  public MessageFreeStackTracePrinter(StandardStackTracePrinter printer) {
    this.printer = printer.withFormatter(throwable -> throwable.getClass().getName());
  }

  @Override
  public void printStackTrace(Throwable throwable, Appendable out) throws IOException {
    printer.printStackTrace(throwable, out);
  }
}
