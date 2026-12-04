package ca.bc.gov.nrs.cbr.struct.v1;

import java.time.LocalDate;
import java.util.List;

/**
 * The folders of a structure's Documents and photos tab —
 * {@code GET /api/v1/structures/{structureId}/documents/folders}: one for each inspection with files
 * to show, then the structure's own. Each folder's files come a page at a time from
 * {@code .../documents/folders/{folder}/files}.
 *
 * @param folders     each inspection's, newest first (undated ones, still being written, before
 *                    them), then the structure's own — only folders with files to show
 * @param hiddenCount files made before 1 January of the year the superstructure was installed —
 *                    those left out until asked for, counted whether shown or not
 */
public record DocumentFoldersResponse(List<Folder> folders, long hiddenCount) {

  /** The structure's own folder's key; an inspection's is its id. */
  public static final String STRUCTURE = "structure";

  /**
   * One folder's summary.
   *
   * @param key            {@value DocumentFoldersResponse#STRUCTURE}, or the inspection's id
   * @param inspectionId   the inspection, or null for the structure's own
   * @param inspectionDate that inspection's date
   * @param photos         its photos shown — JPG, JPEG, PNG and GIF files
   * @param documents      its other files shown
   * @param lastAdded      the latest day one of the files shown was added
   */
  public record Folder(
      String key,
      String inspectionId,
      LocalDate inspectionDate,
      int photos,
      int documents,
      LocalDate lastAdded) {}
}
