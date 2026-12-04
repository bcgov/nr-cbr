import DestructiveModal from '@/components/core/DestructiveModal';

import type { FC } from 'react';

type Props = {
  open: boolean;
  heading: string;
  message: string;
  /** The danger action — "Delete", "Discard changes". */
  confirmText: string;
  /** The safe one, which Esc and the close button also take — "Cancel", "Keep editing". */
  cancelText: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** While the danger action runs: both buttons wait. */
  loading?: boolean;
};

/**
 * Asks before something is lost: the app's destructive modal — the safe button (outlined) then the
 * danger one, at the bottom right, with a close button. Focus starts on the safe button, and Esc
 * takes it, so nothing is lost by reflex.
 */
const ConfirmModal: FC<Props> = ({
  open,
  heading,
  message,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
  loading = false,
}) => (
  <DestructiveModal
    open={open}
    title={heading}
    message={message}
    confirmButtonText={confirmText}
    cancelButtonText={cancelText}
    loading={loading}
    onConfirm={onConfirm}
    onCancel={() => {
      if (!loading) onCancel();
    }}
  />
);

export default ConfirmModal;
