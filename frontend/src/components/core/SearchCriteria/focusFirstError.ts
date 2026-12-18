/**
 * Focus to the first field in error, after a refused Search. Runs once the form has re-rendered,
 * so a field just revealed (Show more filters) can take it.
 */
export const focusFirstError = (form: HTMLFormElement | null) => {
  requestAnimationFrame(() => {
    form
      ?.querySelector<HTMLElement>(
        'input[aria-invalid="true"], input[data-invalid="true"], [data-invalid="true"] input',
      )
      ?.focus();
  });
};
