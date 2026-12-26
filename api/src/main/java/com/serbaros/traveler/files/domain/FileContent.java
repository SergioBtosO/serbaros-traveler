package com.serbaros.traveler.files.domain;

import com.serbaros.traveler.shared.domain.FileFormat;
import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.EOFException;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;

/**
 * Lo que un archivo es de verdad, leído de sus bytes sin guardarlos en memoria ni descomprimir la imagen.
 *
 * @param size si pasa del máximo, solo se sabe que lo pasa
 * @param sha256 en base64
 * @param format {@code null} si no es de los admitidos o su cabecera no se entiende
 * @param pixels 0 en un PDF
 */
public record FileContent(long size, String sha256, FileFormat format, long pixels) {

  /** Una imagen pequeña en bytes puede ocupar gigas al abrirla. */
  private static final long MAX_PIXELS = 50_000_000;

  private record Header(FileFormat format, long pixels) {}

  public boolean matches(FileFormat declared, int declaredSize) {
    return size == declaredSize && format == declared
        && (format == FileFormat.PDF || pixels > 0 && pixels <= MAX_PIXELS);
  }

  public static FileContent read(InputStream content, int maxSize) throws IOException {
    var counted = new Counted(content);
    var digest = newDigest();
    var data = new DataInputStream(new BufferedInputStream(new DigestInputStream(counted, digest)));
    Header header;
    try {
      header = header(data);
    } catch (EOFException truncated) {
      header = null;
    }
    byte[] buffer = new byte[8192];
    while (counted.total <= maxSize && data.read(buffer) >= 0) {
      // Solo hay que pasar por el resto: la huella y el tamaño se calculan al leer.
    }
    return new FileContent(counted.total, Base64.getEncoder().encodeToString(digest.digest()),
        header == null ? null : header.format(), header == null ? 0 : header.pixels());
  }

  private static Header header(DataInputStream data) throws IOException {
    int start = data.readInt();
    if (start == 0x89504E47) {
      return png(data);
    }
    if (start == 0x52494646) { // RIFF
      return webp(data);
    }
    if (start == 0x25504446) { // %PDF
      return data.readByte() == '-' ? new Header(FileFormat.PDF, 0) : null;
    }
    return start >>> 16 == 0xFFD8 ? jpeg(data, start & 0xFFFF) : null;
  }

  private static Header png(DataInputStream data) throws IOException {
    if (data.readInt() != 0x0D0A1A0A || data.readInt() != 13 || data.readInt() != 0x49484452) { // IHDR
      return null;
    }
    return image(FileFormat.PNG, data.readInt(), data.readInt());
  }

  private static Header webp(DataInputStream data) throws IOException {
    data.readInt();
    if (data.readInt() != 0x57454250) { // WEBP
      return null;
    }
    byte[] name = new byte[4];
    data.readFully(name);
    data.readInt();
    return switch (new String(name, StandardCharsets.ISO_8859_1)) {
      case "VP8X" -> {
        data.readInt();
        yield image(FileFormat.WEBP, littleEndian(data, 3) + 1, littleEndian(data, 3) + 1);
      }
      case "VP8L" -> {
        if (data.readUnsignedByte() != 0x2F) {
          yield null;
        }
        long bits = littleEndian(data, 4);
        yield image(FileFormat.WEBP, (bits & 0x3FFF) + 1, (bits >> 14 & 0x3FFF) + 1);
      }
      case "VP8 " -> {
        littleEndian(data, 3);
        yield littleEndian(data, 3) != 0x2A019D ? null
            : image(FileFormat.WEBP, littleEndian(data, 2) & 0x3FFF, littleEndian(data, 2) & 0x3FFF);
      }
      default -> null;
    };
  }

  /** Las dimensiones están en el segmento SOF, que puede ir detrás de un EXIF largo. */
  private static Header jpeg(DataInputStream data, int first) throws IOException {
    int marker = first;
    while (true) {
      if (marker >>> 8 != 0xFF) {
        return null;
      }
      int kind = marker & 0xFF;
      while (kind == 0xFF) { // Relleno.
        kind = data.readUnsignedByte();
      }
      if (kind == 0xD9 || kind == 0xDA || kind == 0) { // Fin, o empieza la imagen sin haber dicho su tamaño.
        return null;
      }
      if (kind != 0x01 && (kind < 0xD0 || kind > 0xD7)) {
        int length = data.readUnsignedShort();
        if (length < 2) {
          return null;
        }
        if (kind >= 0xC0 && kind <= 0xCF && kind != 0xC4 && kind != 0xC8 && kind != 0xCC) {
          data.readByte();
          return image(FileFormat.JPEG, data.readUnsignedShort(), data.readUnsignedShort());
        }
        data.skipNBytes(length - 2L);
      }
      marker = data.readUnsignedShort();
    }
  }

  private static Header image(FileFormat format, long width, long height) {
    return width <= 0 || height <= 0 ? null : new Header(format, width * height);
  }

  private static long littleEndian(DataInputStream data, int bytes) throws IOException {
    long value = 0;
    for (int i = 0; i < bytes; i++) {
      value |= (long) data.readUnsignedByte() << 8 * i;
    }
    return value;
  }

  private static MessageDigest newDigest() {
    try {
      return MessageDigest.getInstance("SHA-256");
    } catch (NoSuchAlgorithmException impossible) {
      throw new IllegalStateException(impossible); // Toda JVM lo incluye.
    }
  }

  private static final class Counted extends FilterInputStream {

    private long total;

    private Counted(InputStream content) {
      super(content);
    }

    @Override
    public int read() throws IOException {
      int value = super.read();
      total += value < 0 ? 0 : 1;
      return value;
    }

    @Override
    public int read(byte[] buffer, int offset, int length) throws IOException {
      int count = super.read(buffer, offset, length);
      total += Math.max(count, 0);
      return count;
    }
  }
}
