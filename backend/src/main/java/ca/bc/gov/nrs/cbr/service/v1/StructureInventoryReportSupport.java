package ca.bc.gov.nrs.cbr.service.v1;

import ca.bc.gov.nrs.cbr.model.v1.InspectionReportStatusEntity;
import ca.bc.gov.nrs.cbr.repository.v1.InspectionReportStatusRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureInspectionRepository;
import ca.bc.gov.nrs.cbr.repository.v1.StructureValue;
import ca.bc.gov.nrs.cbr.security.LoggedUserHelper;
import ca.bc.gov.nrs.cbr.struct.v1.CodeOptionResponse;
import ca.bc.gov.nrs.cbr.struct.v1.OrgUnitResponse;
import ca.bc.gov.nrs.cbr.struct.v1.ReportFormat;
import ca.bc.gov.nrs.cbr.struct.v1.StructureInventoryCriteria;
import ca.bc.gov.nrs.cbr.util.CriteriaValues;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.function.ToLongFunction;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * What the reports share: legacy's report header — the ministry line, the logo,
 * the user, the database, the date and the criteria line — the file's name, and the batching and
 * formatting every report's rows need.
 */
@Component
public class StructureInventoryReportSupport {

  /**
   * The ministry line above every report's title — legacy's shared {@code CBR_HEADER}, word for
   * word.
   */
  static final String MINISTRY =
      "BC Ministry of Forests, Lands, and Natural Resource Operations";

  static final String LOGO = "reports/images/Fslogocl.jpg";

  /** Oracle's limit on the values in one {@code IN} list. */
  static final int BATCH = 1000;

  static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyyy/MM/dd");

  private static final ZoneId PACIFIC = ZoneId.of("America/Vancouver");

  private final ConfigurationService codes;
  private final LoggedUserHelper loggedUser;
  private final StructureInspectionRepository inspections;
  private final InspectionReportStatusRepository statusRows;
  private final String environment;

  public StructureInventoryReportSupport(
      ConfigurationService codes,
      LoggedUserHelper loggedUser,
      StructureInspectionRepository inspections,
      InspectionReportStatusRepository statusRows,
      @Value("${info.app.zone:local}") String environment) {
    this.codes = codes;
    this.loggedUser = loggedUser;
    this.inspections = inspections;
    this.statusRows = statusRows;
    this.environment = environment;
  }

  /** Today's date as the header prints it — in Pacific time; the server's clock is UTC. */
  String today() {
    return LocalDate.now(PACIFIC).format(DATE);
  }

  /**
   * "StructureInventorySummaryReport_2026-10-20.pdf": legacy's name for its reports' files —
   * {@code StructureInventoryDetailReport.csv} — dated, so runs on different days do not overwrite
   * each other.
   */
  static String filename(String report, String printed, ReportFormat format) {
    return report + "_" + printed.replace('/', '-') + "." + format.extension();
  }

  /** The header every Structure Inventory report's template takes, its criteria line included. */
  Map<String, Object> parameters(
      StructureInventoryCriteria criteria, String reportId, String printed) {
    Map<String, Object> parameters = parameters(reportId, printed);
    parameters.put("P_SELECTED_CRITERIA", selectedCriteria(criteria));
    return parameters;
  }

  /** The header every report's template takes. */
  Map<String, Object> parameters(String reportId, String printed) {
    Map<String, Object> parameters = new HashMap<>();
    parameters.put("P_USERID", loggedUser.getLoggedUserId());
    parameters.put("P_DATABASE", environment.toUpperCase(Locale.ROOT));
    parameters.put("P_DATE_PRINTED", printed);
    parameters.put("P_MINISTRY", MINISTRY);
    parameters.put("P_LOGO", LOGO);
    parameters.put("p_report_id", reportId);
    return parameters;
  }

  /**
   * The criteria line under the title — legacy's {@code getSelectedCriteria}, in its order and
   * wording, with codes shown as their descriptions; the construction filters where legacy's Summary
   * prints them; Forest Service Road, Incomplete Data? and Estimated Closure, which legacy's forms
   * lacked, beside their kin. A range with one end prints {@code >=} or {@code <=}, as the filter now
   * includes that end.
   */
  String selectedCriteria(StructureInventoryCriteria criteria) {
    List<String> parts = new ArrayList<>();
    orgUnit(codes.getForestDistricts(), criteria.orgUnit())
        .ifPresent(name -> parts.add("Forest District: " + name));
    orgUnit(codes.getBusinessAreas(), criteria.businessAreaOrgUnit())
        .ifPresent(name -> parts.add("Business Area: " + name));
    if (StringUtils.hasText(criteria.managementOrgUnit()) && StringUtils.hasText(criteria.orgUnit())) {
      orgUnit(codes.getManagementAreas(criteria.orgUnit()), criteria.managementOrgUnit())
          .ifPresent(name -> parts.add("Management Area: " + name));
    }
    text(criteria.forestServiceRoad())
        .ifPresent(value -> parts.add("Forest Service Road: " + value));
    text(criteria.forestFileId()).ifPresent(value -> parts.add("Project File ID: " + value));
    text(criteria.roadSectionId()).ifPresent(value -> parts.add("Br.: " + value));
    if (Boolean.TRUE.equals(criteria.downrated())) {
      parts.add("Downrated Structure: Yes");
    }
    range(criteria.kiloStart(), criteria.kiloEnd())
        .ifPresent(value -> parts.add("Kilometres: " + value));
    range(criteria.yearBuiltStart(), criteria.yearBuiltEnd())
        .ifPresent(value -> parts.add("Year Installed: " + value));
    code(codes.getSpecialAccessCodes(), criteria.specialAccessCode())
        .ifPresent(value -> parts.add("Special Access Requirements: " + value));
    code(codes.getPortableSuperstructureStatusCodes(), criteria.portableSuperstructureStatusCode())
        .ifPresent(value -> parts.add("Portable Superstructure Status: " + value));
    range(criteria.loadRestrictionYearStart(), criteria.loadRestrictionYearEnd())
        .ifPresent(value -> parts.add("Estimated Load Restriction Date: " + value));
    range(criteria.replacementYearStart(), criteria.replacementYearEnd())
        .ifPresent(value -> parts.add("Estimated Replacement Date: " + value));
    range(criteria.closureYearStart(), criteria.closureYearEnd())
        .ifPresent(value -> parts.add("Estimated Closure Date: " + value));
    text(criteria.clientNumber())
        .ifPresent(value -> parts.add("Primary User Client Number: " + value));
    text(criteria.clientLocationCode())
        .ifPresent(value -> parts.add("Client Location Code: " + value));
    constructionCriteria(criteria, parts);
    code(codes.getSiteStatusCodes(), criteria.siteStatusCode())
        .ifPresent(value -> parts.add("Site Status: " + value));
    if (Boolean.TRUE.equals(criteria.capitalRoad())) {
      parts.add("Capital Road: Yes");
    }
    if (Boolean.TRUE.equals(criteria.incomplete())) {
      parts.add("Incomplete Data: Yes");
    }
    code(codes.getSiteTypeCodes(), criteria.siteTypeCode())
        .ifPresent(value -> parts.add("Site Type: " + value));
    parts.add("Sort By: " + criteria.sortOrDefault().label());
    return String.join(" ", parts);
  }

  /** The construction filters, where legacy's Summary prints them. */
  private void constructionCriteria(StructureInventoryCriteria criteria, List<String> parts) {
    code(codes.getStructureTypeClassCodes(), criteria.structureTypeClassCode())
        .ifPresent(value -> parts.add("Type/Class: " + value));
    code(codes.getSuperstructureTypeCodes(), criteria.superstructureTypeCode())
        .ifPresent(value -> parts.add("Superstructure Type: " + value));
    code(codes.getDeckTypeCodes(), criteria.deckTypeCode())
        .ifPresent(value -> parts.add("Deck Type: " + value));
    code(codes.getCulvertTypeCodes(), criteria.culvertTypeCode())
        .ifPresent(value -> parts.add("Culvert Type: " + value));
    code(codes.getCulvertMaterialCodes(), criteria.culvertMaterialCode())
        .ifPresent(value -> parts.add("Culvert Material: " + value));
    range(criteria.openingWidthMin(), criteria.openingWidthMax())
        .ifPresent(value -> parts.add("Opening Width: " + value));
  }

  /**
   * One value per structure, looked up a batch at a time. Where a structure has more than one —
   * two bridge records — the first the query returns wins.
   */
  static <T> Map<Long, T> firstOf(
      List<Long> ids, Function<Collection<Long>, List<StructureValue<T>>> lookup) {
    return firstOf(ids, lookup, StructureValue::crossingStructureId, StructureValue::value);
  }

  /** The same, for a lookup returning its own row type. */
  static <R, T> Map<Long, T> firstOf(
      List<Long> ids,
      Function<Collection<Long>, List<R>> lookup,
      ToLongFunction<R> structureId,
      Function<R, T> value) {
    Map<Long, T> values = new HashMap<>();
    for (int from = 0; from < ids.size(); from += BATCH) {
      for (R found : lookup.apply(ids.subList(from, Math.min(ids.size(), from + BATCH)))) {
        values.putIfAbsent(structureId.applyAsLong(found), value.apply(found));
      }
    }
    return values;
  }

  /**
   * Each structure's latest routine inspection status code: the newest status row's id per
   * structure, then those rows' codes by their key — two plain lookups a batch at a time.
   */
  Map<Long, String> latestRoutineStatuses(List<Long> ids) {
    Map<Long, Long> newest = firstOf(ids, inspections::findLatestRoutineStatusIds);
    List<Long> statusIds = newest.values().stream().filter(Objects::nonNull).toList();
    Map<Long, String> codesById = new HashMap<>();
    for (int from = 0; from < statusIds.size(); from += BATCH) {
      for (InspectionReportStatusEntity row
          : statusRows.findAllById(statusIds.subList(from, Math.min(statusIds.size(), from + BATCH)))) {
        codesById.put(row.getInspectionReportStatusId(), row.getInspectionReportStatusCode());
      }
    }
    Map<Long, String> latest = new HashMap<>();
    newest.forEach((structureId, statusId) -> latest.put(structureId, codesById.get(statusId)));
    return latest;
  }

  /**
   * A CSV written to {@code target} as it is made: the target opened now, for a file of this name,
   * and the header written. Open it once the rows are ready to write, or are about to be — not
   * before what can fail on the criteria.
   */
  static CsvStream csv(ReportTarget target, String filename, List<String> header) {
    try {
      return CsvStream.open(target.open(filename, ReportFormat.CSV.mediaType()), header);
    } catch (IOException ex) {
      throw new UncheckedIOException(ex);
    }
  }

  /** "1234.6", "12.5": no grouping, no trailing zeros — what a spreadsheet reads as a number. */
  static String plain(BigDecimal value) {
    return value == null ? "" : value.stripTrailingZeros().toPlainString();
  }

  /** A whole number as a spreadsheet reads it, or blank. */
  static String plain(Long value) {
    return value == null ? "" : value.toString();
  }

  /** An indicator as the CSVs write it: Yes, No, or blank when there is none. */
  static String yesNo(String indicator) {
    if (indicator == null) {
      return "";
    }
    return "Y".equalsIgnoreCase(indicator) ? "Yes" : "No";
  }

  static long millisSince(long nanos) {
    return (System.nanoTime() - nanos) / 1_000_000;
  }

  static String blankIfNull(String value) {
    return value == null ? "" : value;
  }

  static String number(Integer value) {
    return value == null ? "" : value.toString();
  }

  /**
   * Legacy's template patterns, each compiled once into a formatter that is never used itself —
   * only copied.
   *
   * <p>{@link DecimalFormat} is not thread-safe, so it cannot be shared between requests; it was
   * made afresh for every number instead, which a province-wide report does hundreds of thousands
   * of times — each one compiling its pattern again. A copy of the compiled one skips that, and is
   * the caller's own. Nothing is kept per thread, so nothing outlives a request on a pooled thread.
   */
  private static final Map<String, DecimalFormat> FORMATS = new ConcurrentHashMap<>();

  /** A number in one of legacy's template patterns, or blank. */
  static String format(BigDecimal value, String pattern) {
    if (value == null) {
      return "";
    }
    return decimalFormat(pattern).format(value);
  }

  /** A formatter of the caller's own for a pattern: Canadian symbols, half-even rounding. */
  static DecimalFormat decimalFormat(String pattern) {
    return (DecimalFormat) FORMATS.computeIfAbsent(pattern, key -> {
      DecimalFormat format = new DecimalFormat(key, DecimalFormatSymbols.getInstance(Locale.CANADA));
      format.setRoundingMode(RoundingMode.HALF_EVEN);
      return format;
    }).clone();
  }

  /** A date as the reports print it, or blank. */
  static String formatDate(LocalDate value) {
    return value == null ? "" : value.format(DATE);
  }

  static Optional<String> text(String value) {
    return StringUtils.hasText(value) ? Optional.of(value.trim()) : Optional.empty();
  }

  static Optional<String> range(String from, String to) {
    boolean hasFrom = StringUtils.hasText(from);
    boolean hasTo = StringUtils.hasText(to);
    if (hasFrom && hasTo) {
      return Optional.of(from.trim() + " - " + to.trim());
    }
    if (hasFrom) {
      return Optional.of(">= " + from.trim());
    }
    return hasTo ? Optional.of("<= " + to.trim()) : Optional.empty();
  }

  /**
   * A code's description, or the code itself when the list does not hold it. Several codes — a
   * multi-select's, comma-separated — are each named, joined by {@code ", "}.
   */
  static Optional<String> code(List<CodeOptionResponse> options, String code) {
    return named(code, wanted -> options.stream()
        .filter(option -> wanted.equals(option.code()))
        .map(CodeOptionResponse::description));
  }

  /** How the criteria line names BCTS Business Area's "Is null" pick — as the form shows it. */
  static final String IS_NULL = "Is null";

  /**
   * An org unit's name, or its number when the list does not hold it; several as {@link #code}.
   * The "Is null" pick ({@link CriteriaValues#NONE}) reads as such.
   */
  static Optional<String> orgUnit(List<OrgUnitResponse> options, String orgUnitNo) {
    return named(orgUnitNo, wanted -> CriteriaValues.NONE.equals(wanted)
        ? Stream.of(IS_NULL)
        : options.stream()
            .filter(option -> wanted.equals(option.orgUnitNo()))
            .map(OrgUnitResponse::orgUnitName));
  }

  private static Optional<String> named(
      String values, Function<String, Stream<String>> names) {
    List<String> wanted = CriteriaValues.of(values);
    if (wanted.isEmpty()) {
      return Optional.empty();
    }
    return Optional.of(wanted.stream()
        .map(one -> names.apply(one).filter(StringUtils::hasText).findFirst().orElse(one))
        .collect(Collectors.joining(", ")));
  }
}
