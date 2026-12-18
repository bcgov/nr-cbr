import { Loading } from '@carbon/react';

import type { FC, ReactNode } from 'react';

/** A lookup's label, with a small spinner beside it while it searches. */
const LookupLabel: FC<{ text: ReactNode; searching: boolean; description: string }> = ({
  text,
  searching,
  description,
}) => (
  <span className="client-combo__label">
    {text}
    {searching && (
      <Loading
        small
        withOverlay={false}
        description={description}
        className="client-combo__spinner"
      />
    )}
  </span>
);

export default LookupLabel;
