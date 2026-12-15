package ca.bc.gov.nrs.cbr.model.v1;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.ToString;
import org.hibernate.annotations.Immutable;

/**
 * {@code THE.REVIEW_CHECK_LEVEL_CODE} — how an inspection's review was checked: Level 1 self-check,
 * Level 2 with an independent check, Level 3 with an independent peer review. Picked in the review
 * acceptance dialog and kept on {@code STRUCTURE_INSPECTION.REVIEW_CHECK_LEVEL_CODE}.
 */
@Entity
@Immutable
@Table(name = "REVIEW_CHECK_LEVEL_CODE", schema = "THE")
@Getter
@ToString
@EqualsAndHashCode(of = "reviewCheckLevelCode")
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReviewCheckLevelCodeEntity {

  @Id
  @Column(name = "REVIEW_CHECK_LEVEL_CODE", length = 10)
  private String reviewCheckLevelCode;

  @Column(name = "DESCRIPTION", length = 120)
  private String description;

  @Column(name = "EFFECTIVE_DATE")
  private LocalDateTime effectiveDate;

  @Column(name = "EXPIRY_DATE")
  private LocalDateTime expiryDate;
}
