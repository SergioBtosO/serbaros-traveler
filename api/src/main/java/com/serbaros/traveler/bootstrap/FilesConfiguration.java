package com.serbaros.traveler.bootstrap;

import com.serbaros.traveler.files.application.AccountSpace;
import com.serbaros.traveler.files.application.FileCleanup;
import com.serbaros.traveler.files.application.FileReferences;
import com.serbaros.traveler.files.application.Uploads;
import com.serbaros.traveler.files.application.port.FileStorage;
import com.serbaros.traveler.files.application.port.FileStore;
import com.serbaros.traveler.files.application.port.MissingFiles;
import com.serbaros.traveler.files.infrastructure.NoFileStorage;
import com.serbaros.traveler.files.infrastructure.ScheduledFileCleanup;
import com.serbaros.traveler.files.infrastructure.persistence.JooqFiles;
import com.serbaros.traveler.files.infrastructure.s3.S3FileStorage;
import com.serbaros.traveler.shared.application.port.TransactionRunner;
import com.serbaros.traveler.shared.application.port.TripAccess;
import com.serbaros.traveler.shared.application.port.TripLock;
import com.serbaros.traveler.tripimport.application.ImportNotices;
import java.net.URI;
import java.time.InstantSource;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Los archivos. Quién los cita lo aporta cada módulo con su {@link FileReferences}. */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
@Import(JooqFiles.class)
class FilesConfiguration {

  @Bean
  FileStorage fileStorage(TravelerProperties properties) {
    var files = properties.files();
    return files.isConfigured() ? new S3FileStorage(new S3FileStorage.Settings(URI.create(files.endpoint()),
        URI.create(files.publicUrl()), files.region(), files.bucket(), files.accessKey(), files.secretKey()))
        : new NoFileStorage();
  }

  @Bean
  AccountSpace accountSpace(FileStore files, TravelerProperties properties) {
    return new AccountSpace(files, properties.files().accountSpace().toBytes());
  }

  @Bean
  Uploads uploads(FileStore files, FileStorage storage, List<FileReferences> references, AccountSpace space,
      TripAccess access, TripLock lock, TransactionRunner transactions, InstantSource clock) {
    return new Uploads(files, storage, references, space, access, lock, transactions, clock);
  }

  @Bean
  MissingFiles missingFiles(ImportNotices notices) {
    return notices::filesNotReceived;
  }

  @Bean
  FileCleanup fileCleanup(FileStore files, FileStorage storage, List<FileReferences> references,
      MissingFiles missing, TripLock lock, TransactionRunner transactions, InstantSource clock) {
    return new FileCleanup(files, storage, references, missing, lock, transactions, clock);
  }

  @Bean
  ScheduledFileCleanup scheduledFileCleanup(FileCleanup cleanup) {
    return new ScheduledFileCleanup(cleanup);
  }
}
