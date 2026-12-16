import { RainDrop } from '@carbon/icons-react';
import { Checkbox, CheckboxGroup, TextArea, TextInput } from '@carbon/react';

import FieldWithCounter from '@/components/core/FieldWithCounter';

import { FieldBox, FieldRow, ReadOnly, RecordCard, Section } from './InspectionViews';
import { MEASUREMENTS, hazardWarningsOf } from './recordForm';

import type { InspectionDetailResponse } from './inspectionDetail';
import type { useInspectionRecord } from './useInspectionRecord';
import type { HazardValues } from '@/pages/NewInspection/inspectionRules';
import type { ChangeEvent, FC } from 'react';

import { TEXT_MAX } from '@/pages/NewInspection/inspectionRules';
import { number } from '@/pages/StructureDetail/format';
import { byteLength } from '@/utils/textLimits';

type RecordForm = ReturnType<typeof useInspectionRecord>;

const HAZARDS: {
  field: 'highWater' | 'debris' | 'scour' | 'ice' | 'aggradation';
  label: string;
}[] = [
  { field: 'highWater', label: 'High water' },
  { field: 'debris', label: 'Debris' },
  { field: 'scour', label: 'Scour' },
  { field: 'ice', label: 'Ice' },
  { field: 'aggradation', label: 'Aggradation' },
];

/**
 * The Hydraulic hazards tab: one card — the channel's three measurements, the hazards and their
 * comments — open while the inspection is edited and saved by Save inspection. A measurement above
 * legacy's limit warns as typed and never stops the save; a format error shows once the field is
 * left, and at Save. No field is required, so there is no required-fields legend.
 */
const HazardsTab: FC<{
  inspection: InspectionDetailResponse;
  editable: boolean;
  record: RecordForm;
}> = ({ inspection, editable, record }) => {
  if (!editable) {
    const { hazards } = inspection;
    const checked = HAZARDS.filter(({ field }) => hazards[field]).map(({ label }) => label);
    return (
      <RecordCard testId="inspection-hazards-card">
        <Section title="Hydraulic hazards" icon={RainDrop} testId="inspection-section-hazards">
          <FieldRow>
            {MEASUREMENTS.map(({ field, label }) => (
              <ReadOnly
                key={field}
                label={label}
                value={number(hazards[field as 'presentWaterDepth'])}
              />
            ))}
          </FieldRow>
          <FieldRow>
            <ReadOnly
              label="Hazards"
              value={checked.length > 0 ? checked.join(', ') : 'None'}
              testId="hazards-checked"
            />
          </FieldRow>
          <FieldRow>
            <ReadOnly label="Comments" value={hazards.comment} wide testId="hazard-comment" />
          </FieldRow>
        </Section>
      </RecordCard>
    );
  }

  const { draft, update, fields } = record;
  const { shown } = fields;
  const values = draft.hazards;
  const warnings = hazardWarningsOf(values);
  const set = <K extends keyof HazardValues>(field: K, value: HazardValues[K]) =>
    update((d) => ({ ...d, hazards: { ...d.hazards, [field]: value } }), field);

  return (
    <RecordCard testId="inspection-hazards-card">
      <Section title="Hydraulic hazards" icon={RainDrop} testId="inspection-section-hazards">
        <FieldRow>
          {MEASUREMENTS.map(({ field, label }) => (
            <FieldBox key={field}>
              <TextInput
                id={`hazard-${field}`}
                data-testid={`hazard-${field}`}
                size="sm"
                labelText={label}
                inputMode="decimal"
                maxLength={7}
                value={values[field] as string}
                // An error shows alone: a warning only where the value is well formed.
                invalid={Boolean(shown[field])}
                invalidText={shown[field]}
                warn={!shown[field] && Boolean(warnings[field])}
                warnText={warnings[field]}
                onChange={(event: ChangeEvent<HTMLInputElement>) => set(field, event.target.value)}
                onBlur={() => fields.leave(field)}
              />
            </FieldBox>
          ))}
        </FieldRow>
        <FieldRow>
          <FieldBox>
            <CheckboxGroup legendText="Hazards" className="inspection-record__hazards">
              {HAZARDS.map(({ field, label }) => (
                <Checkbox
                  key={field}
                  id={`hazard-${field}`}
                  data-testid={`hazard-${field}`}
                  labelText={label}
                  checked={values[field]}
                  onChange={(_, { checked }) => set(field, checked)}
                />
              ))}
            </CheckboxGroup>
          </FieldBox>
        </FieldRow>
        <FieldRow>
          <FieldBox wide>
            <FieldWithCounter used={byteLength(values.hazardComment)} limit={TEXT_MAX}>
              <TextArea
                id="hazard-comment"
                data-testid="hazard-comment"
                className="inspection-record__comment-box"
                labelText="Comments"
                rows={4}
                value={values.hazardComment}
                invalid={Boolean(shown.hazardComment)}
                invalidText={shown.hazardComment}
                onChange={(event) => set('hazardComment', event.target.value)}
                onBlur={() => fields.leave('hazardComment')}
              />
            </FieldWithCounter>
          </FieldBox>
        </FieldRow>
      </Section>
    </RecordCard>
  );
};

export default HazardsTab;
