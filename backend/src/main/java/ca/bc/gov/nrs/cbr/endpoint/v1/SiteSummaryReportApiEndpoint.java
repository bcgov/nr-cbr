package ca.bc.gov.nrs.cbr.endpoint.v1;

import ca.bc.gov.nrs.cbr.security.CbrAuthorities;
import ca.bc.gov.nrs.cbr.struct.v1.SiteSummaryCriteria;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestMapping;

/**
 * Site – Summary (new in CBR, business 2026-12-01): the sites Site Search would find, as a CSV or
 * a KMZ — no PDF. Mappings of its own, beside the other reports, so neither format is one every
 * other report would have to refuse. Implemented by
 * {@link ca.bc.gov.nrs.cbr.controller.v1.SiteSummaryReportApiController}.
 *
 * <p>Gated on {@link CbrAuthorities#READ}, as every report. Every criterion is optional, and none
 * is every site.
 */
@RequestMapping("/api/v1/reports")
public interface SiteSummaryReportApiEndpoint {

  /** The CSV: Site Search's columns and the site's latitude and longitude, a line per site. */
  @PreAuthorize(CbrAuthorities.READ)
  @GetMapping("/site-summary")
  ResponseEntity<byte[]> siteSummary(
      @ModelAttribute SiteSummaryCriteria criteria, HttpServletResponse response);

  /** The KMZ: a placemark per site with a latitude and longitude, for Google Earth or a GIS. */
  @PreAuthorize(CbrAuthorities.READ)
  @GetMapping("/site-summary/kmz")
  ResponseEntity<byte[]> siteSummaryKmz(@ModelAttribute SiteSummaryCriteria criteria);
}
