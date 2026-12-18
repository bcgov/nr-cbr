package ca.bc.gov.nrs.cbr.repository.v1;

import ca.bc.gov.nrs.cbr.model.v1.ReviewCheckLevelCodeEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

/** {@code THE.REVIEW_CHECK_LEVEL_CODE} — the review's levels of check. */
@Repository
public interface ReviewCheckLevelCodeRepository
    extends JpaRepository<ReviewCheckLevelCodeEntity, String> {

  /** The current levels, by code — Level 1 to Level 3. */
  @Query("""
      SELECT code
        FROM ReviewCheckLevelCodeEntity code
       WHERE CURRENT_TIMESTAMP BETWEEN code.effectiveDate AND code.expiryDate
       ORDER BY code.reviewCheckLevelCode
      """)
  List<ReviewCheckLevelCodeEntity> findAllCurrent();
}
