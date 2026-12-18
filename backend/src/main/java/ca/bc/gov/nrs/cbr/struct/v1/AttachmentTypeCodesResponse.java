package ca.bc.gov.nrs.cbr.struct.v1;

import java.util.List;

/**
 * The two lists a document or photo's type is chosen from, each in the business's order.
 *
 * @param photoViews    a photo's or a ZIP's "Photo view" — any file but a PDF
 * @param documentTypes a PDF's "Document type"
 */
public record AttachmentTypeCodesResponse(
    List<CodeOptionResponse> photoViews,
    List<CodeOptionResponse> documentTypes) {}
