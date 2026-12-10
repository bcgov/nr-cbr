package ca.bc.gov.nrs.cbr.configuration;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The file types a document or photo may be added as — {@code cbr.documents.allowed-types}, from
 * the {@code ATTACHMENT_ALLOWED_TYPES} environment variable, which the deployment fills from the
 * GitHub variable of the same name.
 *
 * <p>Configuration, not data: adding a format is a variable edit and a redeploy. CBR no longer
 * checks a file's type against {@code THE.FILE_MIME_TYPE_XREF}; the extension is stored as sent,
 * in both {@code EFILE_EXTENSION_CODE} and {@code FILE_MIME_TYPE_CODE}.
 *
 * <p>A comma-separated list of extensions, any case: {@code JPEG,JPG,PDF,PNG,ZIP}. There is no
 * in-code default — a blank value stops the app starting, naming the variable, rather than
 * accepting nothing or a list nobody remembers setting. The deployment template requires the
 * parameter too, so an unset variable fails before anything rolls out.
 */
@Component
public class DocumentTypes {

  private static final Logger log = LoggerFactory.getLogger(DocumentTypes.class);

  /** {@code EFILE_EXTENSION_CODE} and {@code FILE_MIME_TYPE_CODE}, both {@code VARCHAR2(10)}. */
  static final int MAX_EXTENSION_LENGTH = 10;

  private final List<String> allowed;

  public DocumentTypes(@Value("${cbr.documents.allowed-types:}") String configured) {
    if (configured == null || configured.isBlank()) {
      throw new IllegalStateException("cbr.documents.allowed-types is not set. The file types CBR "
          + "accepts have no in-code default: set the ATTACHMENT_ALLOWED_TYPES environment "
          + "variable (from the GitHub variable of the same name) to a comma-separated extension "
          + "list, e.g. JPEG,JPG,PDF,PNG,ZIP.");
    }
    List<String> parsed = Arrays.stream(configured.split(","))
        .map(String::trim)
        .filter(extension -> !extension.isEmpty())
        .map(extension -> extension.startsWith(".") ? extension.substring(1) : extension)
        .map(extension -> extension.toUpperCase(Locale.ROOT))
        .distinct()
        .sorted()
        .toList();
    if (parsed.isEmpty()) {
      throw new IllegalStateException(
          "cbr.documents.allowed-types has no usable entries: '" + configured + "'");
    }
    List<String> tooLong = parsed.stream()
        .filter(extension -> extension.length() > MAX_EXTENSION_LENGTH).toList();
    if (!tooLong.isEmpty()) {
      throw new IllegalStateException("cbr.documents.allowed-types has extensions longer than the "
          + MAX_EXTENSION_LENGTH + "-character columns they are stored in: " + tooLong);
    }
    this.allowed = parsed;
    log.info("Document types accepted: {}", String.join(", ", allowed));
  }

  /** The accepted extensions, upper case, alphabetical. */
  public List<String> allowed() {
    return allowed;
  }

  /** Whether a file of this extension, any case, may be added. */
  public boolean isAllowed(String extension) {
    return extension != null && allowed.contains(extension.toUpperCase(Locale.ROOT));
  }
}
