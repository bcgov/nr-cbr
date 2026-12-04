package ca.bc.gov.nrs.cbr.service.v1;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Optional;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import org.springframework.stereotype.Component;

/**
 * Makes a photo's thumbnail for its tile on the Documents and photos tab: a JPEG at most
 * {@value #MAX_WIDTH}×{@value #MAX_HEIGHT} — a 128×96 tile at twice its size, for sharp screens —
 * rather than the whole photo, up to 10 MB, for every tile.
 *
 * <p>Only the JDK's ImageIO: JPEG, PNG and GIF. The photo is read subsampled, so a 12-megapixel
 * JPEG is decoded at a fraction of its size rather than whole into memory, then scaled to fit.
 *
 * <p>EXIF orientation is not read: a phone photo stored on its side has a thumbnail on its side,
 * where the browser, showing the full photo, turns it upright.
 */
@Component
public class DocumentThumbnails {

  static final int MAX_WIDTH = 320;
  static final int MAX_HEIGHT = 240;
  private static final float QUALITY = 0.8f;

  /**
   * The thumbnail's JPEG bytes, or empty when the bytes are not an image ImageIO can read.
   */
  public Optional<byte[]> thumbnail(byte[] content) {
    try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(content))) {
      if (input == null) {
        return Optional.empty();
      }
      Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
      if (!readers.hasNext()) {
        return Optional.empty();
      }
      ImageReader reader = readers.next();
      try {
        reader.setInput(input, true, true);
        int width = reader.getWidth(0);
        int height = reader.getHeight(0);
        ImageReadParam param = reader.getDefaultReadParam();
        // Every nth pixel, keeping at least twice the thumbnail's size for a clean scale after.
        int step = Math.clamp(
            Math.min(width / (MAX_WIDTH * 2L), height / (MAX_HEIGHT * 2L)), 1, Integer.MAX_VALUE);
        param.setSourceSubsampling(step, step, 0, 0);
        return Optional.of(jpeg(scaled(reader.read(0, param))));
      } finally {
        reader.dispose();
      }
    } catch (IOException | RuntimeException unreadable) {
      return Optional.empty();
    }
  }

  /** Fitted within the maximum, its proportions kept; on white, as a JPEG has no transparency. */
  private static BufferedImage scaled(BufferedImage source) {
    double ratio = Math.clamp(Math.min(
        (double) MAX_WIDTH / source.getWidth(), (double) MAX_HEIGHT / source.getHeight()), 0.0, 1.0);
    int width = Math.clamp(Math.round(source.getWidth() * ratio), 1, MAX_WIDTH);
    int height = Math.clamp(Math.round(source.getHeight() * ratio), 1, MAX_HEIGHT);
    BufferedImage target = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
    Graphics2D graphics = target.createGraphics();
    try {
      graphics.setRenderingHint(
          RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
      graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
      graphics.setColor(java.awt.Color.WHITE);
      graphics.fillRect(0, 0, width, height);
      graphics.drawImage(source, 0, 0, width, height, null);
    } finally {
      graphics.dispose();
    }
    return target;
  }

  private static byte[] jpeg(BufferedImage image) throws IOException {
    ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
    try (ImageOutputStream output = ImageIO.createImageOutputStream(bytes)) {
      writer.setOutput(output);
      ImageWriteParam param = writer.getDefaultWriteParam();
      param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
      param.setCompressionQuality(QUALITY);
      writer.write(null, new IIOImage(image, null, null), param);
    } finally {
      writer.dispose();
    }
    return bytes.toByteArray();
  }
}
