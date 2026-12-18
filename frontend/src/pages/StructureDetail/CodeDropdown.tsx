import { Dropdown } from '@carbon/react';

import type { FC, ReactNode } from 'react';

export type CodeItem = { code: string; description: string | null };

type Props = {
  id: string;
  label: ReactNode;
  /** Shown while nothing is chosen. */
  placeholder: string;
  items: CodeItem[];
  /** The chosen code, or '' for none. */
  value: string;
  invalidText?: string;
  onChange: (code: string) => void;
  /** When the field is left — for showing its error from then on. */
  onBlur?: () => void;
};

/**
 * A code list as a Carbon Dropdown, sm, chosen by code. The wrapper carries `data-testid={id}`;
 * the button inside it is what takes focus.
 */
const CodeDropdown: FC<Props> = ({
  id,
  label,
  placeholder,
  items,
  value,
  invalidText,
  onChange,
  onBlur,
}) => (
  <Dropdown<CodeItem>
    id={id}
    data-testid={id}
    titleText={label}
    label={placeholder}
    // The placeholder in grey while it shows — nothing chosen, or a value not offered.
    className={items.some((item) => item.code === value) ? undefined : 'dropdown--placeholder'}
    size="sm"
    items={items}
    itemToString={(item) => item?.description ?? item?.code ?? ''}
    // null, not undefined: undefined would leave the Dropdown uncontrolled, showing a stale choice.
    selectedItem={(items.find((item) => item.code === value) ?? null) as CodeItem}
    invalid={Boolean(invalidText)}
    invalidText={invalidText}
    onChange={({ selectedItem }) => onChange(selectedItem?.code ?? '')}
    onBlur={onBlur}
  />
);

export default CodeDropdown;
