import {
  DocumentAttachment,
  DocumentPdf,
  Image,
  Inspection as InspectionIcon,
  ListChecked,
  OverflowMenuVertical,
  RainDrop,
  Save,
  Tools,
  View,
} from '@carbon/icons-react';
import {
  Button,
  Column,
  Grid,
  InlineNotification,
  OverflowMenu,
  OverflowMenuItem,
  SkeletonText,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
} from '@carbon/react';
import { useRef, useState } from 'react';
import { useParams } from 'react-router-dom';

import DestructiveModal from '@/components/core/DestructiveModal';
import PageTitle from '@/components/core/PageTitle';
import DocumentsTab from '@/pages/StructureDetail/DocumentsTab';
import MonitoringTab from '@/pages/StructureDetail/MonitoringTab';
import RepairsTab from '@/pages/StructureDetail/RepairsTab';
import TabCount from '@/pages/StructureDetail/TabCount';

import AcceptanceModal from './AcceptanceModal';
import ConditionView from './ConditionView';
import HazardsTab from './HazardsTab';
import { DELETED, LOCKING_STATUSES } from './inspectionEditRules';
import InspectionTab from './InspectionTab';
import { StatusTag } from './InspectionViews';
import PhotoPanel from './PhotoPanel';
import { RECORD_TAB_LABELS, saveErrorMessage, tabOf, todayBox, type RecordTab } from './recordForm';
import { useHeaderOverflow, type MovableAction } from './useHeaderOverflow';
import { useInspectionRecord } from './useInspectionRecord';

import type { InspectionDetailResponse } from './inspectionDetail';
import type { UnsavedChangesWording } from '@/context/unsavedChanges/UnsavedChangesContext';
import type { StructureDetailResponse } from '@/pages/StructureDetail/structureResponse';
import type { CarbonIconType } from '@carbon/icons-react';
import type { FC } from 'react';

import { inspectionDeleteEnabled } from '@/config/features';
import { useAuthorization } from '@/hooks/useAuthorization';
import { useDeleteInspection, useInspection, useInspectionForm } from '@/hooks/useInspectionSearch';
import { useStructure } from '@/hooks/useStructureSearch';
import { useUnsavedChangesPrompt } from '@/hooks/useUnsavedChangesPrompt';
import API from '@/services/APIs';
import { apiErrorMessage } from '@/utils/apiError';
import { formatShortDate } from '@/utils/date';

import '@/pages/StructureDetail/structureDetail.scss';
import './inspectionDetail.scss';

/** The page's tabs, in order. */
type TabKey = RecordTab | 'documents' | 'repairs' | 'monitoring';

const TABS: { key: TabKey; label: string; icon: CarbonIconType }[] = [
  { key: 'inspection', label: 'Inspection', icon: InspectionIcon },
  { key: 'condition', label: 'Condition', icon: ListChecked },
  { key: 'hazards', label: 'Hydraulic hazards', icon: RainDrop },
  { key: 'documents', label: 'Documents and photos', icon: DocumentAttachment },
  { key: 'repairs', label: 'Repairs', icon: Tools },
  { key: 'monitoring', label: 'Monitoring', icon: View },
];

/** Reviewed, Accepted or Rejected: its repairs and monitoring items are no longer changed here. */
const FOLLOW_UP_LOCKING = new Set(['RVD', 'ACC', 'REJ', DELETED]);

/** Leaving the record with unsaved changes (INS-05). */
const LEAVE_WORDING: UnsavedChangesWording = {
  title: 'Discard unsaved changes?',
  message: 'You have unsaved changes to this inspection. If you leave, they will be lost.',
  confirm: 'Discard changes',
  cancel: 'Keep editing',
};

const isRecordTab = (key: TabKey): key is RecordTab =>
  key === 'inspection' || key === 'condition' || key === 'hazards';

/** The page's title: `Inspection 2025/08/30 · G9-999_K` — a middle dot, as structure ids have hyphens. */
const titleOf = (inspection: InspectionDetailResponse | undefined, inspectionId: string) => {
  if (!inspection) return `Inspection ${inspectionId}`;
  const date = formatShortDate(inspection.inspectionDate) || 'No date yet';
  return inspection.structureName
    ? `Inspection ${date} · ${inspection.structureName}`
    : `Inspection ${date}`;
};

/** Opens the inspection's report PDF in a new browser tab, opened at the click so it is no pop-up. */
const openReport = async (inspectionId: string) => {
  const tab = window.open('', '_blank');
  try {
    const blob = await API.inspectionSearch.getInspectionReport(inspectionId);
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab?.close();
    throw error;
  }
};

/**
 * One inspection's record (INS-01 to INS-13): every field open on every tab while it may be edited,
 * saved together by Save inspection in the header, or thrown away by Cancel. Repairs, monitoring
 * items and files keep their own saves. Read only once Reviewed — until Change status — and for
 * users who do not edit inspections.
 */
const InspectionDetailPage: FC = () => {
  const { inspectionId = '' } = useParams<{ inspectionId: string }>();
  const loaded = useInspection(inspectionId);
  const inspection = loaded.data;
  const structureId = inspection?.structureId ?? undefined;
  const structure = useStructure(structureId);
  const form = useInspectionForm(structureId ?? null);
  const notFound = (loaded.error as { status?: number } | null)?.status === 404;

  return (
    <Grid fullWidth className="default-grid structure-detail inspection-detail">
      {!inspection && (
        <PageTitle
          title={titleOf(undefined, inspectionId)}
          breadCrumbs={[
            { name: 'Inspection', path: '/inspection' },
            { name: 'Inspection Search', path: '/inspection/inspection-search' },
          ]}
        />
      )}

      {loaded.isError && (
        <Column sm={4} md={8} lg={16}>
          <InlineNotification
            kind={notFound ? 'warning' : 'error'}
            lowContrast
            hideCloseButton
            title={notFound ? 'Inspection not found' : 'This inspection could not be loaded'}
            subtitle={
              notFound
                ? `No inspection exists for id ${inspectionId}. It may have been deleted.`
                : apiErrorMessage(loaded.error, 'Try again, or go back to Inspection Search.')
            }
            data-testid="inspection-detail-error"
          />
        </Column>
      )}

      {loaded.isPending && (
        <Column sm={4} md={8} lg={16}>
          <div data-testid="inspection-detail-loading">
            <SkeletonText paragraph lineCount={10} />
          </div>
        </Column>
      )}

      {inspection && (
        // Keyed on the inspection: another inspection is another form.
        <InspectionRecord
          key={inspection.id}
          inspection={inspection}
          structure={structure.data}
          form={form.data}
          formLoading={form.isLoading}
        />
      )}
    </Grid>
  );
};

const InspectionRecord: FC<{
  inspection: InspectionDetailResponse;
  structure: StructureDetailResponse | undefined;
  form: ReturnType<typeof useInspectionForm>['data'];
  formLoading: boolean;
}> = ({ inspection, structure, form, formLoading }) => {
  const { canWriteInspection, isPeng } = useAuthorization();
  const record = useInspectionRecord({ inspection, structure, form });
  const [selectedTab, setSelectedTab] = useState(0);
  /** The tabs opened so far: a tab with data of its own loads it when first opened, and keeps it. */
  const [openedTabs, setOpenedTabs] = useState<ReadonlySet<TabKey>>(new Set(['inspection']));
  const [photosOpen, setPhotosOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  /** Change status, on a Reviewed inspection. */
  const [reopening, setReopening] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  /** Delete inspection's confirmation, and how it went. */
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteOutcome, setDeleteOutcome] = useState<{
    kind: 'success' | 'error';
    title: string;
    subtitle?: string;
  } | null>(null);
  const deleteInspection = useDeleteInspection();
  const saveButton = useRef<HTMLButtonElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);

  const status = inspection.status.code ?? '';
  const structureId = inspection.structureId ?? undefined;
  /** Reviewed or Accepted: read only, for every user, until the status is changed back. */
  const reviewed = LOCKING_STATUSES.has(status);
  /** Deleted: read only for good — no Change status (INS-13). */
  const deleted = status === DELETED;
  /** Read only, either way: what the tabs, the files and the follow-ups go by. */
  const locked = reviewed || deleted;
  const editable = canWriteInspection && !locked;
  /** Delete inspection, in the ⋯: a P.Eng's, on an inspection not Deleted already. */
  const canDeleteInspection = inspectionDeleteEnabled() && isPeng && !deleted;
  const showSave = editable || reopening;
  const followUpsLocked = FOLLOW_UP_LOCKING.has(status);
  /** On Documents and photos the viewer shows no thumbnail strip; on any other tab it does. */
  const onDocuments = TABS[selectedTab].key === 'documents';

  useUnsavedChangesPrompt(record.dirty, LEAVE_WORDING);

  // Header actions that do not fit beside the title move into the ⋯ by priority; View report is
  // already there while the photo panel is open (INS-01b, INS-10d/e, INS-12e, INS-09b).
  const headerActions: MovableAction[] = showSave
    ? ['report', 'photos', 'cancel']
    : ['report', 'photos'];
  const header = useHeaderOverflow({
    present: headerActions,
    forced: photosOpen ? ['report'] : [],
    saveRef: saveButton,
    menuAlways: canDeleteInspection,
  });
  const photosButton = header.actionRefs.photos;
  const inMenu = header.moved;

  /** After a refused save: the first field in error, when every error is in the current tab. */
  const focusFirstError = () => {
    requestAnimationFrame(() => {
      const current = TABS[selectedTab].key;
      const tabs = new Set(
        Object.entries(record.errors)
          .filter(([, message]) => message)
          .map(([field]) => tabOf(field)),
      );
      if (tabs.size === 1 && tabs.has(current as RecordTab)) {
        // The first field in error, as the user meets it: an input, or a dropdown's button.
        const target = [
          ...(panels.current[selectedTab]?.querySelectorAll<HTMLElement>(
            'input[aria-invalid="true"], textarea[aria-invalid="true"], [data-invalid="true"] input, [data-invalid="true"] textarea, [data-invalid="true"] button',
          ) ?? []),
        ].find((element) => !element.hasAttribute('disabled'));
        if (target) {
          target.focus();
          return;
        }
      }
      saveButton.current?.focus();
    });
  };

  const onSave = () => {
    if (reopening) {
      record.saveReopened(() => setReopening(false));
      return;
    }
    if (record.submit() === 'invalid') focusFirstError();
  };

  /** Opens the inspection report PDF in a new browser tab, as legacy. */
  const viewReport = () => {
    setReportError(null);
    openReport(inspection.id).catch((error: unknown) =>
      setReportError(apiErrorMessage(error, 'Try again in a moment.')),
    );
  };

  const onCancel = () => {
    if (reopening && !record.dirty) {
      setReopening(false);
      return;
    }
    if (record.dirty) setConfirmCancel(true);
  };

  const counts = record.counts;
  const total = counts.inspection + counts.condition + counts.hazards;
  const date = { id: inspection.id, date: inspection.inspectionDate };

  return (
    <>
      <PageTitle
        title={titleOf(inspection, inspection.id)}
        breadCrumbs={[
          { name: 'Inspection', path: '/inspection' },
          { name: 'Inspection Search', path: '/inspection/inspection-search' },
        ]}
        actions={
          <>
            <span ref={header.anchorRef} hidden />
            {!inMenu.has('report') && (
              <Button
                ref={header.actionRefs.report}
                kind="ghost"
                size="sm"
                renderIcon={DocumentPdf}
                data-testid="inspection-view-report"
                onClick={viewReport}
              >
                View report
              </Button>
            )}
            {!inMenu.has('photos') && (
              <Button
                ref={photosButton}
                kind="ghost"
                size="sm"
                renderIcon={Image}
                aria-expanded={photosOpen}
                data-testid="inspection-view-photos"
                onClick={() => setPhotosOpen((open) => !open)}
              >
                {photosOpen ? 'Hide photos' : 'View photos'}
              </Button>
            )}
            {showSave && (
              <>
                {!inMenu.has('cancel') && (
                  <Button
                    ref={header.actionRefs.cancel}
                    kind="tertiary"
                    size="sm"
                    data-testid="inspection-cancel"
                    // Nothing to throw away until there is an edit; while reopening, Cancel also
                    // backs out of the reopen, so it stays live there.
                    disabled={record.pending || (!record.dirty && !reopening)}
                    onClick={onCancel}
                  >
                    Cancel
                  </Button>
                )}
                <Button
                  ref={saveButton}
                  kind="primary"
                  size="sm"
                  renderIcon={Save}
                  data-testid="inspection-save"
                  disabled={record.pending}
                  onClick={onSave}
                >
                  {record.pending ? 'Saving…' : 'Save inspection'}
                </Button>
              </>
            )}
            {/* The ⋯, last in the header, while it has something in it: the actions that do not fit,
                and Delete inspection for a P.Eng (INS-13). */}
            {(inMenu.size > 0 || canDeleteInspection) && (
              <OverflowMenu
                size="sm"
                flipped
                renderIcon={OverflowMenuVertical}
                aria-label="More actions"
                menuOptionsClass="inspection-detail__more-menu"
                iconDescription="More actions"
                data-testid="inspection-more-actions"
              >
                {inMenu.has('report') && (
                  <OverflowMenuItem
                    itemText="View report"
                    data-testid="inspection-more-view-report"
                    onClick={viewReport}
                  />
                )}
                {inMenu.has('photos') && (
                  <OverflowMenuItem
                    itemText={photosOpen ? 'Hide photos' : 'View photos'}
                    data-testid="inspection-more-view-photos"
                    onClick={() => setPhotosOpen((open) => !open)}
                  />
                )}
                {showSave && inMenu.has('cancel') && (
                  <OverflowMenuItem
                    itemText="Cancel"
                    disabled={record.pending || (!record.dirty && !reopening)}
                    data-testid="inspection-more-cancel"
                    onClick={onCancel}
                  />
                )}
                {canDeleteInspection && (
                  <OverflowMenuItem
                    itemText="Delete inspection"
                    isDelete
                    hasDivider={inMenu.size > 0}
                    data-testid="inspection-more-delete"
                    onClick={() => {
                      setDeleteOutcome(null);
                      setConfirmDelete(true);
                    }}
                  />
                )}
              </OverflowMenu>
            )}
          </>
        }
      >
        <StatusTag status={inspection.status} testId="inspection-status" size="md" />
      </PageTitle>

      <Column sm={4} md={8} lg={16}>
        {record.failed && total > 0 && (
          <InlineNotification
            kind="error"
            lowContrast
            role="alert"
            hideCloseButton
            title="Cannot save yet."
            subtitle={saveErrorMessage(counts)}
            data-testid="inspection-save-errors"
          />
        )}
        {record.feedback && (
          <InlineNotification
            kind={record.feedback.kind}
            lowContrast
            role={record.feedback.kind === 'error' ? 'alert' : 'status'}
            title={record.feedback.title}
            subtitle={record.feedback.kind === 'error' ? record.feedback.subtitle : undefined}
            onClose={() => {
              record.clearFeedback();
              return true;
            }}
            data-testid="inspection-feedback"
          />
        )}
        {deleteOutcome && (
          <InlineNotification
            kind={deleteOutcome.kind}
            lowContrast
            role={deleteOutcome.kind === 'error' ? 'alert' : 'status'}
            title={deleteOutcome.title}
            subtitle={deleteOutcome.subtitle}
            onClose={() => {
              setDeleteOutcome(null);
              return true;
            }}
            data-testid="inspection-delete-outcome"
          />
        )}
        {reportError && (
          <InlineNotification
            kind="error"
            lowContrast
            role="alert"
            title="The report could not be opened"
            subtitle={reportError}
            onClose={() => {
              setReportError(null);
              return true;
            }}
            data-testid="inspection-report-error"
          />
        )}
      </Column>

      <Column sm={4} md={8} lg={16}>
        {/* A wrapper the grey pane is styled from, as the structure page's. */}
        <div className="structure-detail__tabs">
          <Tabs
            selectedIndex={selectedTab}
            onChange={({ selectedIndex }) => {
              setSelectedTab(selectedIndex);
              setOpenedTabs((opened) => new Set(opened).add(TABS[selectedIndex].key));
            }}
          >
            <TabList aria-label="Inspection sections" contained>
              {TABS.map(({ key, label, icon }) => (
                <Tab key={key} renderIcon={icon} data-testid={`inspection-tab-${key}`}>
                  {isRecordTab(key) && record.failed && counts[key] > 0 ? (
                    <span className="structure-detail__tab-label">
                      {label}
                      <TabCount
                        count={counts[key]}
                        section={RECORD_TAB_LABELS[key]}
                        kind="errors"
                        tone="error"
                      />
                    </span>
                  ) : (
                    label
                  )}
                </Tab>
              ))}
            </TabList>
            <TabPanels>
              <TabPanel>
                <div
                  ref={(node) => {
                    panels.current[0] = node;
                  }}
                  className="structure-detail__tab-panel"
                  data-testid="inspection-inspection"
                >
                  <InspectionTab
                    inspection={inspection}
                    structure={structure}
                    record={record}
                    editable={editable}
                    reopening={reopening}
                    onReopen={() => setReopening(true)}
                  />
                </div>
              </TabPanel>
              <TabPanel>
                <div
                  ref={(node) => {
                    panels.current[1] = node;
                  }}
                  className="structure-detail__tab-panel"
                  data-testid="inspection-condition"
                >
                  <ConditionView
                    form={form}
                    loading={formLoading}
                    items={inspection.items}
                    editable={editable}
                    record={record}
                  />
                </div>
              </TabPanel>
              <TabPanel>
                <div
                  ref={(node) => {
                    panels.current[2] = node;
                  }}
                  className="structure-detail__tab-panel"
                  data-testid="inspection-hazards"
                >
                  <HazardsTab inspection={inspection} editable={editable} record={record} />
                </div>
              </TabPanel>
              <TabPanel>
                {structureId && (
                  <DocumentsTab
                    structureId={structureId}
                    structureName={structure?.structureName ?? null}
                    opened={openedTabs.has('documents')}
                    inspection={date}
                    addLocked={locked}
                    showStrip={!onDocuments}
                  />
                )}
              </TabPanel>
              <TabPanel>
                {/* Keyed on locked: reviewing or deleting it here starts the tab again on its own
                    items. */}
                {structureId && (
                  <RepairsTab
                    key={String(locked)}
                    structureId={structureId}
                    opened={openedTabs.has('repairs')}
                    inspectionId={inspection.id}
                    locked={followUpsLocked}
                    reviewed={locked}
                  />
                )}
              </TabPanel>
              <TabPanel>
                {structureId && (
                  <MonitoringTab
                    key={String(locked)}
                    structureId={structureId}
                    opened={openedTabs.has('monitoring')}
                    inspectionId={inspection.id}
                    locked={followUpsLocked}
                    reviewed={locked}
                  />
                )}
              </TabPanel>
            </TabPanels>
          </Tabs>
        </div>
      </Column>

      {photosOpen && structureId && (
        <PhotoPanel
          structureId={structureId}
          inspection={date}
          launcherRef={photosButton}
          locked={locked}
          showStrip={!onDocuments}
          onClose={() => setPhotosOpen(false)}
        />
      )}

      {record.accepting && (
        <AcceptanceModal
          today={todayBox()}
          pending={record.pending}
          serverErrors={{
            checkLevelCode: record.fields.all.checkLevelCode,
            checkerInitials: record.fields.all.checkerInitials,
            checkDate: record.fields.all.checkDate,
          }}
          onAccept={record.accept}
          onCancel={record.closeAcceptance}
        />
      )}

      {/* INS-13: marks it Deleted — final, so "cannot be undone". Unsaved edits go with it. */}
      {confirmDelete && (
        <DestructiveModal
          open
          title={`Delete inspection ${formatShortDate(inspection.inspectionDate) || inspection.id}?`}
          message="This action cannot be undone."
          confirmButtonText="Delete"
          loading={deleteInspection.isPending}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() =>
            deleteInspection.mutate(inspection.id, {
              onSuccess: () => {
                setConfirmDelete(false);
                setReopening(false);
                record.discard();
                setDeleteOutcome({ kind: 'success', title: 'Inspection deleted.' });
              },
              onError: (error) => {
                setConfirmDelete(false);
                setDeleteOutcome({
                  kind: 'error',
                  title: 'The inspection was not deleted.',
                  subtitle: apiErrorMessage(error, 'Try again in a moment.'),
                });
              },
            })
          }
        />
      )}
      {confirmCancel && (
        <DestructiveModal
          open
          title="Discard unsaved changes?"
          message="You have unsaved changes to this inspection. If you continue, they will be lost."
          confirmButtonText="Discard changes"
          cancelButtonText="Keep editing"
          onConfirm={() => {
            setConfirmCancel(false);
            setReopening(false);
            record.discard();
          }}
          onCancel={() => setConfirmCancel(false)}
        />
      )}
    </>
  );
};

export default InspectionDetailPage;
