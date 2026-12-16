import { createContext } from 'react';

/** A screen's own wording for the leave prompt, where the app's default does not fit it. */
export type UnsavedChangesWording = {
  title: string;
  message: string;
  /** The danger action — leaves and drops the work. */
  confirm: string;
  /** The safe one, which Esc also takes. */
  cancel: string;
};

export type UnsavedChangesContextType = {
  /** True while some screen is holding work that would be lost by navigating away. */
  isDirty: boolean;
  /** Set by the screen that owns the work — see `useUnsavedChangesPrompt`. */
  setDirty: (dirty: boolean) => void;
  /** The screen's own wording, if any — see `useUnsavedChangesPrompt`. */
  wording?: UnsavedChangesWording | null;
  setWording?: (wording: UnsavedChangesWording | null) => void;
};

export const UnsavedChangesContext = createContext<UnsavedChangesContextType | undefined>(
  undefined,
);
