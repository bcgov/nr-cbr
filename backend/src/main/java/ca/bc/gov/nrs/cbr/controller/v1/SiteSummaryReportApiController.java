package ca.bc.gov.nrs.cbr.controller.v1;

import ca.bc.gov.nrs.cbr.endpoint.v1.SiteSummaryReportApiEndpoint;
import ca.bc.gov.nrs.cbr.service.v1.SiteSummaryService;
import ca.bc.gov.nrs.cbr.struct.v1.SiteSummaryCriteria;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/**
 * Site – Summary. Mappings and authorization are declared on {@link SiteSummaryReportApiEndpoint};
 * each file goes out as {@link ReportApiController}'s do.
 */
@RestController
public class SiteSummaryReportApiController implements SiteSummaryReportApiEndpoint {

  private final SiteSummaryService siteSummary;

  public SiteSummaryReportApiController(SiteSummaryService siteSummary) {
    this.siteSummary = siteSummary;
  }

  @Override
  public ResponseEntity<byte[]> siteSummary(
      SiteSummaryCriteria criteria, HttpServletResponse response) {
    return ReportApiController.streamed(
        response, target -> siteSummary.writeCsv(criteria, target));
  }

  @Override
  public ResponseEntity<byte[]> siteSummaryKmz(SiteSummaryCriteria criteria) {
    return ReportApiController.download(siteSummary.kmz(criteria));
  }
}
