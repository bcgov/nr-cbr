import { Select, SelectItem } from '@carbon/react';

import ClientCombo from '@/components/core/ClientCombo';

import { SpanTwo } from './index';

import type { ClientSuggestion } from '@/types/client';
import type { FC } from 'react';

import { useClientLocations } from '@/hooks/useClientSearch';
import { clientLabel, locationLabel } from '@/utils/clientSearch';

/** The maintainer criteria Site and Structure search share. */
export type MaintainerField =
  'clientNumber' | 'clientLocationCode' | 'maintainerLabel' | 'primaryUserName';

type Props = {
  /** The id and test id prefix: `site-search`. */
  prefix: string;
  clientNumber: string;
  clientLocationCode: string;
  /** The picked maintainer's label — display state, kept with the criteria so Clear all empties it. */
  maintainerLabel: string;
  /**
   * Whether typed text that is not a pick still searches, by name — Site search, as before the
   * lookup existed. Elsewhere it is "Select a maintainer from the list".
   */
  searchByName: boolean;
  /** Bumped by Clear all: the lookup is remounted, emptying the text Carbon keeps itself. */
  resetToken: number;
  onChange: (field: MaintainerField, value: string) => void;
};

/**
 * Designated maintainer (two columns) and Maintainer location. A pick names one client; Location
 * is its own filter, unavailable — and saying why — until a maintainer is picked, listing only the
 * locations that maintain a site. A pick replaces any typed name, and clears the location: a
 * location code alone would filter every client's office 01 at once.
 */
const MaintainerRow: FC<Props> = ({
  prefix,
  clientNumber,
  clientLocationCode,
  maintainerLabel,
  searchByName,
  resetToken,
  onChange,
}) => {
  // Asks nothing until a client is chosen, so it never runs while a name is being typed.
  const locations = useClientLocations(clientNumber);
  const noMaintainer = clientNumber === '';

  const select = (client: ClientSuggestion | null) => {
    onChange('clientNumber', client?.clientNumber ?? '');
    onChange('maintainerLabel', client ? clientLabel(client) : '');
    onChange('primaryUserName', '');
    onChange('clientLocationCode', '');
  };

  const type = (term: string) => {
    onChange('primaryUserName', searchByName ? term : '');
    onChange('clientNumber', '');
    onChange('clientLocationCode', '');
    onChange('maintainerLabel', '');
  };

  return (
    <>
      <SpanTwo>
        <ClientCombo
          key={resetToken}
          id={`${prefix}-maintainer`}
          titleText="Designated maintainer"
          size="sm"
          requirePick={!searchByName}
          selectedLabel={maintainerLabel}
          onSelect={select}
          onTermChange={type}
        />
      </SpanTwo>
      <Select
        id={`${prefix}-clientLocationCode`}
        data-testid={`${prefix}-clientLocationCode`}
        labelText="Maintainer location"
        size="sm"
        className={noMaintainer ? 'search-criteria__unavailable' : undefined}
        readOnly={noMaintainer}
        aria-disabled={noMaintainer || undefined}
        helperText={noMaintainer ? 'Select a designated maintainer first' : undefined}
        disabled={!noMaintainer && locations.isFetching}
        value={clientLocationCode}
        onChange={(event) => onChange('clientLocationCode', event.target.value)}
      >
        <SelectItem value="" text="All" />
        {(locations.data ?? []).map((location) => (
          <SelectItem
            key={location.clientLocnCode}
            value={location.clientLocnCode ?? ''}
            text={locationLabel(location)}
          />
        ))}
      </Select>
    </>
  );
};

export default MaintainerRow;
