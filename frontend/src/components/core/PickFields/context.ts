import { createContext, useContext } from 'react';

/**
 * What a form tells its lookup fields (Forest service road, Designated maintainer), and what they
 * tell it back: whether one holds typed text that is not a pick from its list.
 */
export type PickFields = {
  /** A field holds text not picked from its list (`true`), or no longer does (`false`). */
  report: (id: string, unpicked: boolean) => void;
  /** A search or run was refused for such text: every field holding some shows its error. */
  attempted: boolean;
  /** Bumped by Clear all: the fields start again, typed text and all. */
  resetToken: number;
};

export const PickFieldsContext = createContext<PickFields | null>(null);

/** The enclosing form's, or none — a field outside one (a dialog) still shows its own error. */
export const usePickFieldsContext = (): PickFields | null => useContext(PickFieldsContext);
