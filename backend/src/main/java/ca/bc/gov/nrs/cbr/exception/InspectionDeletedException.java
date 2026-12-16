package ca.bc.gov.nrs.cbr.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * The inspection is Deleted already — HTTP 409. Deleted is final: nothing on it changes again.
 *
 * <p>409 and not 400: the request is well formed and the caller entitled to make it; the
 * inspection's state is what refuses.
 */
public class InspectionDeletedException extends ResponseStatusException {

  public InspectionDeletedException(Long inspectionId) {
    super(HttpStatus.CONFLICT, "Inspection " + inspectionId + " is already deleted.");
  }
}
