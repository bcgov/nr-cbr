/**
 * Switches for features built ahead of what they need elsewhere. Flip one to true once that is in
 * place in every environment the build goes to.
 */

/**
 * Deleting an inspection — marking it Deleted (`DELETED`): Delete inspection in the ⋯ on its page, and
 * Delete on an Offline row of Inspection Search. Off until the Deleted status code is in
 * `THE.INSPECTION_REPORT_STATUS_CODE` (nr-mof-db, feature/cbr-inspection-status): saving the status
 * fails on its foreign key until then. While off, neither is offered.
 */
export const INSPECTION_DELETE_ENABLED = false;

/** Whether inspection delete is offered — read at render, so a test can switch it per test. */
export const inspectionDeleteEnabled = (): boolean => INSPECTION_DELETE_ENABLED;
