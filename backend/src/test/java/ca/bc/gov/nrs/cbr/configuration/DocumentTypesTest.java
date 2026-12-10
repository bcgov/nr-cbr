package ca.bc.gov.nrs.cbr.configuration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** The ATTACHMENT_ALLOWED_TYPES list, as the upload and its panel read it. */
class DocumentTypesTest {

  @Test
  @DisplayName("reads the list in any case and spacing, without dots or repeats, alphabetical")
  void parses() {
    DocumentTypes types = new DocumentTypes(" png, .jpg ,PDF,,JPG, zip ");

    assertThat(types.allowed()).containsExactly("JPG", "PDF", "PNG", "ZIP");
    assertThat(types.isAllowed("png")).isTrue();
    assertThat(types.isAllowed("PNG")).isTrue();
    assertThat(types.isAllowed("EXE")).isFalse();
    assertThat(types.isAllowed(null)).isFalse();
  }

  @Test
  @DisplayName("refuses to start without a list, naming the variable")
  void required() {
    for (String blank : new String[] {null, "", "  "}) {
      assertThatThrownBy(() -> new DocumentTypes(blank))
          .isInstanceOf(IllegalStateException.class)
          .hasMessageContaining("ATTACHMENT_ALLOWED_TYPES");
    }
    assertThatThrownBy(() -> new DocumentTypes(" , ,"))
        .isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("no usable entries");
  }

  @Test
  @DisplayName("refuses an extension too long for the ten-character columns")
  void tooLong() {
    assertThatThrownBy(() -> new DocumentTypes("PDF,ABCDEFGHIJK"))
        .isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("ABCDEFGHIJK");
  }
}
