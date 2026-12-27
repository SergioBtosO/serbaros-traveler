package com.serbaros.traveler.files.infrastructure;

import com.serbaros.traveler.files.application.FileCleanup;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;

/** La limpieza, cada poco: si una falla, la siguiente sigue donde se quedó. */
public class ScheduledFileCleanup {

  private static final Logger LOG = LoggerFactory.getLogger(ScheduledFileCleanup.class);

  private final FileCleanup cleanup;

  public ScheduledFileCleanup(FileCleanup cleanup) {
    this.cleanup = cleanup;
  }

  @Scheduled(cron = "${traveler.files.cleanup}")
  void run() {
    var done = cleanup.run();
    if (done.files() > 0 || done.objects() > 0 || done.failed()) {
      LOG.info("Limpieza de archivos: {} sin usar, {} objetos borrados{}", done.files(), done.objects(),
          done.failed() ? "; el almacén no responde" : "");
    }
  }
}
