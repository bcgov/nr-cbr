import { useCallback, useMemo, useRef, useState } from 'react';

import type { PickFields } from './context';

/**
 * A form's side of its lookup fields: provide `value` through `PickFieldsContext`, call `check()`
 * before searching or running — false, and every unpicked field shows its error, when one holds text
 * that is not a pick — and `reset()` on Clear all.
 */
export const usePickFields = () => {
  const unpicked = useRef(new Set<string>());
  const [attempted, setAttempted] = useState(false);
  const [resetToken, setResetToken] = useState(0);

  const report = useCallback((id: string, isUnpicked: boolean) => {
    if (isUnpicked) unpicked.current.add(id);
    else unpicked.current.delete(id);
  }, []);

  const check = useCallback((): boolean => {
    if (unpicked.current.size === 0) return true;
    setAttempted(true);
    return false;
  }, []);

  const reset = useCallback(() => {
    unpicked.current.clear();
    setAttempted(false);
    setResetToken((token) => token + 1);
  }, []);

  const value = useMemo<PickFields>(
    () => ({ report, attempted, resetToken }),
    [report, attempted, resetToken],
  );

  return { value, check, reset };
};
