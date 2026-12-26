package com.serbaros.traveler.files;

import static org.assertj.core.api.Assertions.assertThat;

import com.serbaros.traveler.files.domain.FileContent;
import com.serbaros.traveler.shared.domain.FileFormat;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import org.junit.jupiter.api.Test;

class FileContentTest {

  private static FileContent read(byte[] bytes) throws IOException {
    return FileContent.read(new ByteArrayInputStream(bytes), 1_000_000);
  }

  private static byte[] hex(String text) {
    return HexFormat.of().parseHex(text.replace(" ", ""));
  }

  @Test
  void recognizesEachFormatByItsBytes() throws Exception {
    byte[] png = SampleFiles.png(30, 20);
    FileContent content = read(png);
    assertThat(content).isEqualTo(new FileContent(png.length,
        Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(png)), FileFormat.PNG, 600));
    assertThat(content.matches(FileFormat.PNG, png.length)).isTrue();
    assertThat(content.matches(FileFormat.JPEG, png.length)).isFalse();
    assertThat(content.matches(FileFormat.PNG, png.length + 1)).isFalse();

    assertThat(read(SampleFiles.jpeg(30, 20))).extracting(FileContent::format, FileContent::pixels)
        .containsExactly(FileFormat.JPEG, 600L);
    assertThat(read(SampleFiles.pdf("x")).format()).isEqualTo(FileFormat.PDF);
  }

  @Test
  void readsTheThreeKindsOfWebp() throws Exception {
    // 30 × 20 en cada uno.
    for (String webp : List.of(
        "52494646 00000000 57454250 56503858 0A000000 00000000 1D0000 130000",
        "52494646 00000000 57454250 5650384C 0A000000 2F 1DC00400",
        "52494646 00000000 57454250 56503820 0A000000 000000 9D012A 1E00 1400")) {
      assertThat(read(hex(webp))).as(webp).extracting(FileContent::format, FileContent::pixels)
          .containsExactly(FileFormat.WEBP, 600L);
    }
  }

  @Test
  void aJpegCanHideItsSizeBehindALongExif() throws Exception {
    byte[] jpeg = SampleFiles.jpeg(30, 20);
    byte[] exif = new byte[60_002];
    exif[0] = (byte) 0xFF;
    exif[1] = (byte) 0xE1;
    exif[2] = (byte) (60_000 >> 8);
    exif[3] = (byte) (60_000 & 0xFF);
    byte[] whole = new byte[jpeg.length + exif.length];
    System.arraycopy(jpeg, 0, whole, 0, 2);
    System.arraycopy(exif, 0, whole, 2, exif.length);
    System.arraycopy(jpeg, 2, whole, 2 + exif.length, jpeg.length - 2);
    assertThat(read(whole).pixels()).isEqualTo(600);
  }

  @Test
  void rejectsWhatItDoesNotUnderstand() throws Exception {
    for (byte[] bytes : List.of(new byte[0], hex("FFD8"), hex("FFD8FFD9"), hex("89504E47"), "<html>".getBytes(),
        "GIF89a..........".getBytes(), Arrays.copyOf(SampleFiles.png(30, 20), 18), "%PDFx".getBytes())) {
      assertThat(read(bytes).format()).isNull();
      assertThat(read(bytes).size()).isEqualTo(bytes.length);
    }
  }

  /** Unos pocos bytes que al abrirlos ocuparían gigas. */
  @Test
  void rejectsAnImageBomb() throws Exception {
    byte[] png = SampleFiles.png(30, 20);
    System.arraycopy(hex("0000C350 0000C350"), 0, png, 16, 8); // 50.000 × 50.000
    assertThat(read(png).matches(FileFormat.PNG, png.length)).isFalse();
    System.arraycopy(hex("FFFFFFFF FFFFFFFF"), 0, png, 16, 8);
    assertThat(read(png).matches(FileFormat.PNG, png.length)).isFalse();
  }

  @Test
  void stopsReadingWhenItIsTooLarge() throws Exception {
    byte[] bytes = SampleFiles.pdf("x".repeat(500_000));
    FileContent content = FileContent.read(new ByteArrayInputStream(bytes), 1000);
    assertThat(content.size()).isGreaterThan(1000).isLessThan(50_000);
    assertThat(content.matches(FileFormat.PDF, 1000)).isFalse();
  }
}
