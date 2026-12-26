package com.serbaros.traveler.files;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import javax.imageio.ImageIO;

/** Archivos de prueba pequeños y válidos. */
public final class SampleFiles {

  private SampleFiles() {}

  public static byte[] png(int width, int height) {
    return image("png", width, height);
  }

  public static byte[] jpeg(int width, int height) {
    return image("jpg", width, height);
  }

  public static byte[] pdf(String text) {
    return ("%PDF-1.7\n" + text + "\n%%EOF").getBytes(StandardCharsets.UTF_8);
  }

  private static byte[] image(String format, int width, int height) {
    try {
      var bytes = new ByteArrayOutputStream();
      ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB), format, bytes);
      return bytes.toByteArray();
    } catch (IOException failure) {
      throw new UncheckedIOException(failure);
    }
  }
}
