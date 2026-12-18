export const NO_RESULTS = {
  title: 'No results found',
  message: 'No records match your search criteria. Try adjusting your filters and searching again.',
};

/** What an action on the results said: shown above them until closed, or the next search. */
export type ResultsNoticeValue = { kind: 'success' | 'error'; title: string; subtitle?: string };

/** An empty cell shows "—": a value, or the dash. */
export const orDash = (value: string | number | null | undefined): string | number =>
  value === null || value === undefined || value === '' ? '—' : value;
