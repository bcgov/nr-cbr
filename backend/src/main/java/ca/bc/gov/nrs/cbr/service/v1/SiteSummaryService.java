package ca.bc.gov.nrs.cbr.service.v1;

import static ca.bc.gov.nrs.cbr.service.v1.StructureInventoryReportSupport.filename;
import static ca.bc.gov.nrs.cbr.service.v1.StructureInventoryReportSupport.plain;

import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteEntity;
import ca.bc.gov.nrs.cbr.model.v1.CrossingSiteStatusCodeEntity;
import ca.bc.gov.nrs.cbr.model.v1.OrgUnitEntity;
import ca.bc.gov.nrs.cbr.repository.v1.CrossingSiteRepository;
import ca.bc.gov.nrs.cbr.specification.v1.SiteSummaryReportSpecifications;
import ca.bc.gov.nrs.cbr.struct.v1.ReportFormat;
import ca.bc.gov.nrs.cbr.struct.v1.RoadSectionKey;
import ca.bc.gov.nrs.cbr.struct.v1.SiteSummaryCriteria;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Site – Summary: the sites Site Search would find, a line each, as a CSV of Site Search's columns
 * with the site's latitude and longitude, or as a KMZ of a placemark per site (business,
 * 2026-12-01). New in CBR: legacy had no site report.
 *
 * <p>In Site Search's order. The road name is LRMOPS's, looked up for the sites listed.
 */
@Service
public class SiteSummaryService {

  private static final Logger log = LoggerFactory.getLogger(SiteSummaryService.class);

  static final String FILENAME = "SiteSummaryReport";

  private static final String SITE = "Site #";
  private static final String LATITUDE = "Latitude";
  private static final String LONGITUDE = "Longitude";

  /** Site Search's columns, then where the site is. */
  static final List<String> CSV_COLUMNS = List.of(SITE, "District Code", "Forest Service Road",
      "KM", "Crossing Name", "Project File ID#-Br.", "Status", LATITUDE, LONGITUDE);

  /** A placemark per site, named by its Site #, its pop-up the CSV's columns. */
  private static final StructureInventoryKmz.Layout KMZ = new StructureInventoryKmz.Layout(
      FILENAME, SITE, LONGITUDE, LATITUDE,
      List.of(CSV_COLUMNS.subList(0, CSV_COLUMNS.size() - 2), List.of(LATITUDE, LONGITUDE)));

  private final CrossingSiteRepository sites;
  private final RoadNameService roadNames;
  private final StructureInventoryReportSupport support;

  public SiteSummaryService(CrossingSiteRepository sites, RoadNameService roadNames,
      StructureInventoryReportSupport support) {
    this.sites = sites;
    this.roadNames = roadNames;
    this.support = support;
  }

  /** The CSV, written to {@code target} once the rows are ready. */
  @Transactional(readOnly = true)
  public void writeCsv(SiteSummaryCriteria criteria, ReportTarget target) {
    long started = System.nanoTime();
    List<List<String>> rows = rows(criteria);
    try (CsvStream csv = StructureInventoryReportSupport.csv(target,
        filename(FILENAME, support.today(), ReportFormat.CSV), CSV_COLUMNS)) {
      csv.rows(rows);
    }
    log.info("Site - Summary: {} sites as CSV, streamed, in {} ms",
        rows.size(), millisSince(started));
  }

  /** The KMZ: a placemark per site with a latitude and longitude; those without are left out. */
  @Transactional(readOnly = true)
  public ReportFile kmz(SiteSummaryCriteria criteria) {
    long started = System.nanoTime();
    String printed = support.today();
    byte[] content = StructureInventoryKmz.kmz(KMZ, CSV_COLUMNS, rows(criteria));
    log.info("Site - Summary: KMZ ({} bytes) in {} ms", content.length, millisSince(started));
    return new ReportFile(content, FILENAME + "_" + printed.replace('/', '-') + ".kmz",
        StructureInventoryDetailedService.KMZ);
  }

  /** The rows, in {@link #CSV_COLUMNS} order. */
  List<List<String>> rows(SiteSummaryCriteria criteria) {
    List<RoadSectionKey> roadSections =
        roadNames.sectionsNamed(criteria.forestServiceRoad()).orElse(null);
    List<CrossingSiteEntity> found =
        sites.findAll(SiteSummaryReportSpecifications.matching(criteria, roadSections));
    Function<CrossingSiteEntity, String> roadName = roadNames.namesFor(
        found, CrossingSiteEntity::getForestFileId, CrossingSiteEntity::getRoadSectionId);
    return found.stream().map(site -> row(site, roadName)).toList();
  }

  private static List<String> row(
      CrossingSiteEntity site, Function<CrossingSiteEntity, String> roadName) {
    return Stream.of(
            site.getCrossingSiteId(),
            from(site.getOrgUnit(), OrgUnitEntity::getOrgUnitCode),
            roadName.apply(site),
            plain(site.getPointOfCommencementDistance()),
            site.getCrossingName(),
            Stream.of(site.getForestFileId(), site.getRoadSectionId())
                .filter(part -> part != null && !part.isBlank())
                .collect(Collectors.joining("-")),
            from(site.getStatus(), CrossingSiteStatusCodeEntity::getDescription),
            plain(site.getLatitude()),
            plain(site.getLongitude()))
        .map(value -> value == null ? "" : value)
        .toList();
  }

  private static <T> String from(T association, Function<T, String> value) {
    return Optional.ofNullable(association).map(value).orElse(null);
  }

  private static long millisSince(long started) {
    return (System.nanoTime() - started) / 1_000_000;
  }
}
