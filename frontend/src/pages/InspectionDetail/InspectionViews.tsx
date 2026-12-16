import {
  Modal,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
} from '@carbon/react';

import { requiredFirst } from '@/pages/StructureDetail/documents/requiredFirst';

import { historyTime } from './recordForm';

import type { InspectionDetailResponse } from './inspectionDetail';
import type { CodeValue } from '@/pages/StructureDetail/structureResponse';
import type { CarbonIconType } from '@carbon/icons-react';
import type { FC, ReactNode } from 'react';

import { inspectionStatusLabel, inspectionStatusTagType } from '@/utils/inspectionStatus';

/** An inspection status as the app shows one: a coloured pill, or nothing when none is stored. */
export const StatusTag: FC<{ status: CodeValue; testId?: string; size?: 'sm' | 'md' }> = ({
  status,
  testId,
  size = 'md',
}) =>
  status.code || status.description ? (
    <Tag type={inspectionStatusTagType(status.code)} size={size} data-testid={testId}>
      {inspectionStatusLabel(status.code, status.description)}
    </Tag>
  ) : null;

/**
 * One section of a tab's card: its title (20px, with an icon), an optional action at the right,
 * and a divider above every section but the first.
 */
export const Section: FC<{
  title: string;
  icon: CarbonIconType;
  testId: string;
  action?: ReactNode;
  /** List-like content under column headers sits closer to its title (16px, not 24px). */
  listLike?: boolean;
  children: ReactNode;
}> = ({ title, icon: Icon, testId, action, listLike, children }) => (
  <section
    className={`inspection-record__section${listLike ? ' inspection-record__section--list' : ''}`}
    data-testid={testId}
  >
    <header className="inspection-record__section-header">
      <h2 className="inspection-record__section-title">
        <Icon size={20} aria-hidden="true" />
        <span>{title}</span>
      </h2>
      {action}
    </header>
    {children}
  </section>
);

/** The card of a tab: white, on the tab's grey pane. */
export const RecordCard: FC<{ testId: string; className?: string; children: ReactNode }> = ({
  testId,
  className,
  children,
}) => (
  <div
    className={['structure-detail__card', 'inspection-record__card', className]
      .filter(Boolean)
      .join(' ')}
    data-testid={testId}
  >
    {children}
  </div>
);

/** "* Required fields", first in a card with required fields while it is edited. */
export const RequiredLegend: FC = () => (
  <p className="inspection-record__legend">{requiredFirst('Required fields', true)}</p>
);

/** A row of fields: each keeps its width and wraps to the next row when space runs out. */
export const FieldRow: FC<{ children: ReactNode; testId?: string }> = ({ children, testId }) => (
  <div className="inspection-record__row" data-testid={testId}>
    {children}
  </div>
);

/** A field's box: a column (324px), or half of one (154px). */
export const FieldBox: FC<{ half?: boolean; wide?: boolean; children: ReactNode }> = ({
  half,
  wide,
  children,
}) => (
  <div
    className={`inspection-record__field${half ? ' inspection-record__field--half' : ''}${
      wide ? ' inspection-record__field--wide' : ''
    }`}
  >
    {children}
  </div>
);

/** One column holding two half-width fields, 16px apart — e.g. Structure # and Site #. */
export const FieldPair: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="inspection-record__field inspection-record__pair">{children}</div>
);

/** A read-only field: label bold 14, value 16, 8px apart; "—" when empty. */
export const ReadOnly: FC<{
  label: string;
  value: ReactNode;
  half?: boolean;
  wide?: boolean;
  testId?: string;
}> = ({ label, value, half, wide, testId }) => {
  const empty = value === null || value === undefined || value === '';
  return (
    <FieldBox half={half} wide={wide}>
      <div className="inspection-record__read-only" data-testid={testId}>
        <span className="inspection-record__read-only-label">{label}</span>
        <span className="inspection-record__read-only-value">
          {empty ? <Empty hidden="No value" /> : value}
        </span>
      </div>
    </FieldBox>
  );
};

/** "—" for an empty value, with words for a screen reader. */
export const Empty: FC<{ hidden: string }> = ({ hidden }) => (
  <>
    <span aria-hidden="true">—</span>
    <span className="cds--visually-hidden">{hidden}</span>
  </>
);

/** Every status the inspection has had, newest first — legacy's View History. */
export const StatusHistoryModal: FC<{
  inspection: InspectionDetailResponse;
  onClose: () => void;
}> = ({ inspection, onClose }) => (
  <Modal
    open
    passiveModal
    size="sm"
    modalHeading="Status history"
    onRequestClose={onClose}
    data-testid="status-history-dialog"
  >
    {inspection.statusHistory.length === 0 ? (
      <p>No status has been recorded.</p>
    ) : (
      <TableContainer className="inspection-record__history">
        <Table size="sm" aria-label="Status history">
          <TableHead>
            <TableRow>
              <TableHeader>Status</TableHeader>
              <TableHeader>Changed by</TableHeader>
              <TableHeader>Date</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {inspection.statusHistory.map((change, index) => (
              <TableRow
                // Newest first; a status may recur, so its place keeps the row's key unique.
                key={`${index}-${change.status.code}`}
                data-testid={`status-history-${index}`}
              >
                <TableCell>
                  <StatusTag status={change.status} size="sm" />
                </TableCell>
                <TableCell>{change.changedBy}</TableCell>
                <TableCell>{historyTime(change.changedAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    )}
  </Modal>
);
