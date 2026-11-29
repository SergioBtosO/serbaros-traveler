import Dexie, { type Table } from 'dexie';

/**
 * Binario del almacén de adjuntos (ADR-017): portada, foto de experiencia o recibo. Las entidades solo
 * guardan `FileRef` (`fileId`, MIME y tamaño). `tripId` permite borrar en cascada con el viaje
 * (`TripScopedDataEraser`). No lleva `version`: un fichero no se edita, se sustituye por otro.
 */
export interface FileRecord {
  readonly id: string;
  readonly tripId: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly blob: Blob;
  readonly createdAt: string;
}

/** Tabla de Dexie accesible desde el adaptador de `FileStorage` (`shared/infrastructure`, ADR-017). */
export abstract class FilesDbTables {
  abstract readonly files: Table<FileRecord, string>;
}

/**
 * Espera una promesa que no es de IndexedDB (leer la cabecera de un `Blob`, `navigator.storage`) sin
 * que se cierre la transacción de Dexie en curso, si la hay. Así `FileStorage.put` sigue pudiendo ir
 * dentro de `TransactionRunner.run` (hexagonal §7). Fuera de una transacción es la propia promesa.
 */
export function awaitOutsideIndexedDb<T>(work: Promise<T>): Promise<T> {
  return Dexie.currentTransaction ? Dexie.waitFor(work) : work;
}
