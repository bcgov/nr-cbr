import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page as browserPage } from 'vitest/browser';

import InspectionDetailPage from './index';

import type { InspectionDetailResponse } from './inspectionDetail';
import type { InspectionFormResponse } from '@/pages/NewInspection/inspectionForm';

/** Inspection delete, switched on for these tests; one turns it off. */
const features = vi.hoisted(() => ({ INSPECTION_DELETE_ENABLED: true }));
vi.mock('@/config/features', () => ({
  INSPECTION_DELETE_ENABLED: true,
  inspectionDeleteEnabled: () => features.INSPECTION_DELETE_ENABLED,
}));

const authorization = vi.hoisted(() => ({
  canWriteInspection: true,
  canEdit: true,
  canDelete: true,
  isPeng: true,
  isInspectionReviewer: true,
}));
/** What the page last told the leave prompt: whether it holds unsaved changes. */
const unsaved = vi.hoisted(() => ({ dirty: false }));
vi.mock('@/hooks/useUnsavedChangesPrompt', () => ({
  useUnsavedChangesPrompt: (isDirty: boolean) => {
    unsaved.dirty = isDirty;
  },
}));

vi.mock('@/hooks/useAuthorization', () => ({ useAuthorization: () => authorization }));
const display = vi.hoisted(() => vi.fn());
vi.mock('@/context/notification/useNotification', () => ({
  useNotification: () => ({ display }),
}));
vi.mock('@/context/pageTitle/usePageTitle', () => ({
  usePageTitle: () => ({ setPageTitle: vi.fn(), pageTitle: '' }),
}));

const inspectionApi = vi.hoisted(() => ({
  getInspection: vi.fn(),
  getInspectionForm: vi.fn(),
  addInspectionRepair: vi.fn(),
  deleteInspection: vi.fn(),
  deleteInspectionRepair: vi.fn(),
  deleteInspectionMonitor: vi.fn(),
  deleteInspectionDocument: vi.fn(),
  updateInspectionHazards: vi.fn(),
  updateInspection: vi.fn(),
  updateInspectionComment: vi.fn(),
  updateInspectionCondition: vi.fn(),
  reviewInspection: vi.fn(),
  updatePengComment: vi.fn(),
  saveInspectionRecord: vi.fn(),
  getReviewCheckLevels: vi.fn(),
  getInspectionReport: vi.fn(),
}));
const structureApi = vi.hoisted(() => ({
  getStructure: vi.fn(),
  getDocumentFolders: vi.fn(),
  getDocumentFolderFiles: vi.fn(),
  getDocumentThumbnail: vi.fn(),
  getStructureRepairs: vi.fn(),
  getStructureMonitors: vi.fn(),
  getInspectionSchedule: vi.fn(),
  getStructureRepairTypes: vi.fn(),
}));
const configurationApi = vi.hoisted(() => ({
  getInspectionReportStatusCodes: vi.fn(),
  getLoadRatingCodes: vi.fn(),
  getRepairStatusCodes: vi.fn(),
  getRepairPriorityCodes: vi.fn(),
  getRepairGroupCodes: vi.fn(),
}));
vi.mock('@/services/APIs', () => ({
  default: {
    inspectionSearch: inspectionApi,
    structureSearch: structureApi,
    configuration: configurationApi,
  },
}));

const inspection = (
  overrides: Partial<InspectionDetailResponse> = {},
): InspectionDetailResponse => ({
  id: '41',
  structureId: '7',
  structureName: 'B100',
  siteAtTimeOfInspection: '62-145',
  type: { code: 'ROUT', description: 'Routine' },
  status: { code: 'RVD', description: 'Reviewed' },
  statusHistory: [
    {
      status: { code: 'RVD', description: 'Reviewed' },
      changedBy: 'IDIR\\PAT',
      changedAt: '2024-06-02T09:00:00',
    },
    {
      status: { code: 'SUB', description: 'Submitted' },
      changedBy: 'IDIR\\JO',
      changedAt: '2024-05-20T09:00:00',
    },
  ],
  inspectionDate: '2024-05-01',
  inspectorName: 'Jo Smith',
  inspectorCompanyName: 'Bridges Ltd',
  cost: 1200,
  professionalInspectionRequired: true,
  inspectionComment: 'All sound.',
  review: {
    reviewedBy: 'Pat Engineer',
    reviewedDate: '2024-06-02',
    loadRating: 55,
    loadRatingReason: { code: 'SD', description: 'Structural deterioration' },
    loadRatingReasonComment: null,
    pengComment: 'Agreed.',
    checkLevel: { code: 'LVL2', description: 'Level 2: self-check and independent check' },
    checkerInitials: 'AB',
    checkDate: '2024-06-01',
  },
  hazards: {
    presentWaterDepth: 1.5,
    presentWaterWidth: null,
    highWaterClearance: 3,
    highWater: false,
    debris: true,
    scour: false,
    ice: false,
    aggradation: false,
    comment: 'Some debris at the pier.',
  },
  items: [
    {
      subsectionCode: 'APP',
      questionCode: 'APPQ',
      spanId: null,
      pierId: null,
      stringerNumber: null,
      answer: 'P',
      comment: 'Potholes',
    },
    {
      subsectionCode: 'STR',
      questionCode: 'PEEL',
      spanId: '702',
      pierId: null,
      stringerNumber: 3,
      answer: 'Yes',
      comment: null,
    },
    {
      subsectionCode: 'OLD',
      questionCode: 'GONE',
      spanId: null,
      pierId: null,
      stringerNumber: null,
      answer: 'G',
      comment: null,
    },
  ],
  entered: { userId: 'IDIR\\JO', date: '2024-05-01' },
  updated: null,
  offline: false,
  ...overrides,
});

const form: InspectionFormResponse = {
  structureId: '7',
  subsections: [
    {
      code: 'APP',
      description: 'Approaches',
      scope: 'STRUCTURE',
      questions: [
        {
          code: 'APPQ',
          description: 'Approach condition',
          perStringer: false,
          answers: [
            { code: 'G', description: 'Good' },
            { code: 'P', description: 'Poor' },
          ],
        },
        { code: 'GR', description: 'Guardrail', perStringer: false, answers: [] },
      ],
    },
    {
      code: 'STR',
      description: 'Stringers',
      scope: 'SPAN',
      questions: [{ code: 'PEEL', description: 'Peeled', perStringer: true, answers: [] }],
    },
  ],
  spans: [
    { id: '701', number: 1 },
    { id: '702', number: 2 },
  ],
  piers: [],
};

const page = (content: object[]) => ({
  page: { content, totalElements: content.length, totalPages: 1, pageNumber: 0, pageSize: 10 },
  beforeInstallCount: 0,
});

beforeEach(async () => {
  // A desktop window: the header has room for every action beside the title.
  await browserPage.viewport(1600, 900);
  display.mockClear();
  // The Repair Item dialog's lists.
  structureApi.getStructureRepairTypes.mockResolvedValue([
    { code: 'DECK', description: 'Deck planks', unit: 'm²', groupCode: 'STRU' },
    { code: '800A', description: 'Other', unit: null, groupCode: 'MISC' },
  ]);
  configurationApi.getRepairStatusCodes.mockResolvedValue([
    { code: 'REQ', description: 'Required' },
    { code: 'SUG', description: 'Suggested' },
  ]);
  configurationApi.getRepairPriorityCodes.mockResolvedValue([
    { code: 'P1', description: 'Urgent' },
    { code: 'H', description: 'High' },
  ]);
  configurationApi.getRepairGroupCodes.mockResolvedValue([
    { code: 'MISC', description: 'Miscellaneous' },
    { code: 'STRU', description: 'Superstructure' },
  ]);
  inspectionApi.addInspectionRepair.mockReset();
  inspectionApi.addInspectionRepair.mockResolvedValue({ id: '40', number: 4 });
  configurationApi.getInspectionReportStatusCodes.mockResolvedValue([
    { code: 'PRO', description: 'In Progress' },
    { code: 'REJ', description: 'Rejected' },
    { code: 'RVD', description: 'Reviewed' },
    { code: 'SUB', description: 'Submitted' },
  ]);
  inspectionApi.getInspection.mockReset();
  inspectionApi.getInspection.mockResolvedValue(inspection());
  inspectionApi.getInspectionForm.mockResolvedValue(form);
  structureApi.getStructure.mockResolvedValue({
    id: '7',
    structureName: 'B100',
    typeClass: { code: 'PB', description: 'Durable Bridge' },
    details: { yearBuilt: 2000, endOfDesignLifeYear: 2020 },
    site: null,
    loadRating: {
      currentRating: 50,
      history: [],
      reviewRequired: true,
      designVehicle: { code: 'L75', description: 'L-75' },
      designLoadRating: 75,
    },
    replacement: { estimatedLoadRestrictionYear: null, estimatedReplacementYear: 2090 },
    outstanding: [],
  });
  structureApi.getInspectionSchedule.mockResolvedValue({ routineFrequencyYears: 3 });
  configurationApi.getLoadRatingCodes.mockResolvedValue({
    loadPostingSigns: [],
    designVehicles: [],
    reasons: [
      { code: 'INSP', description: 'Inspection', deltas: ['INC'] },
      { code: 'DOWN', description: 'Downrated', deltas: ['DEC'] },
      { code: 'OTHR', description: 'Other', deltas: ['UNDEF'] },
      { code: 'HIST', description: 'Historical', deltas: ['UNDEF'] },
    ],
  });
  structureApi.getDocumentFolders.mockResolvedValue({ folders: [], hiddenCount: 0 });
  inspectionApi.saveInspectionRecord.mockReset();
  inspectionApi.saveInspectionRecord.mockResolvedValue(undefined);
  inspectionApi.updateInspection.mockReset();
  inspectionApi.updateInspection.mockResolvedValue(undefined);
  inspectionApi.getReviewCheckLevels.mockResolvedValue([
    { code: 'LVL1', description: 'Level 1: self-check' },
    { code: 'LVL2', description: 'Level 2: self-check and independent check' },
    { code: 'LVL3', description: 'Level 3: self-check and independent peer review' },
  ]);
  Object.assign(authorization, {
    canWriteInspection: true,
    canEdit: true,
    canDelete: true,
    isPeng: true,
    isInspectionReviewer: true,
  });
  structureApi.getStructureRepairs.mockReset();
  structureApi.getStructureRepairs.mockResolvedValue(page([]));
  structureApi.getStructureMonitors.mockReset();
  structureApi.getStructureMonitors.mockResolvedValue(page([]));
});

const renderPage = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/inspection/41']}>
        <Routes>
          <Route path="/inspection/:inspectionId" element={<InspectionDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );

const openTab = (key: string) => userEvent.click(screen.getByTestId(`inspection-tab-${key}`));

/** Chooses an option of a Carbon Dropdown — the toggle button, then the option. */
const choose = async (dropdown: HTMLElement, option: string) => {
  await userEvent.click(dropdown.querySelector('button') as HTMLElement);
  await userEvent.click(within(dropdown).getByRole('option', { name: option }));
};

describe('InspectionDetailPage', () => {
  it('names the inspection by its date and structure, with a middle dot, and its status', async () => {
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Inspection 2024/05/01 · B100' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('inspection-status')).toMatchTextContent('Reviewed');
  });

  it('shows a Reviewed inspection read only: View report and View photos, no Save', async () => {
    renderPage();

    const tab = await screen.findByTestId('inspection-inspection');
    await waitFor(() => expect(tab).toMatchTextContent(/Durable Bridge/));
    expect(within(tab).getByRole('link', { name: /B100/ })).toHaveAttribute(
      'href',
      '/inventory/structure/7',
    );
    expect(tab).toMatchTextContent(/62-145/);
    expect(tab).toMatchTextContent(/Routine/);
    expect(tab).toMatchTextContent(/Jo Smith/);
    expect(tab).toMatchTextContent(/Bridges Ltd/);
    expect(tab).toMatchTextContent(/\$1,200/);
    expect(tab).toMatchTextContent(/All sound\./);
    expect(tab).toMatchTextContent(/Agreed\./);
    // Who set the status and when; how the review was checked.
    expect(tab).toMatchTextContent(/Status set byIDIR\\PAT/);
    expect(tab).toMatchTextContent(/Status date2024\/06\/02/);
    expect(screen.getByTestId('inspection-review-check')).toMatchTextContent(
      /Level 2: self-check and independent check.*AB.*2024\/06\/01/,
    );
    expect(screen.getByTestId('inspection-view-report')).toBeInTheDocument();
    expect(screen.getByTestId('inspection-view-photos')).toMatchTextContent('View photos');
    expect(screen.queryByTestId('inspection-save')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inspection-cancel')).not.toBeInTheDocument();
    expect(tab).not.toMatchTextContent(/Required fields/);
  });

  it('lists the status history with its time as yyyy/mm/dd', async () => {
    renderPage();
    await userEvent.click(await screen.findByTestId('status-history-open'));

    const dialog = await screen.findByTestId('status-history-dialog');
    expect(within(dialog).getByRole('columnheader', { name: 'Changed by' })).toBeInTheDocument();
    expect(within(dialog).getByTestId('status-history-0')).toMatchTextContent(
      /ReviewedIDIR\\PAT2024\/06\/02 9:00 AM/,
    );
  });

  it('says when it has no date yet', async () => {
    inspectionApi.getInspection.mockResolvedValue(inspection({ inspectionDate: null }));
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Inspection No date yet · B100' }),
    ).toBeInTheDocument();
  });

  it('lists the conditions read only, "—" where none, and keeps answers no longer asked', async () => {
    renderPage();
    await screen.findByTestId('inspection-inspection');
    await openTab('condition');

    const approaches = await screen.findByTestId('condition-APP');
    expect(within(approaches).getByTestId('answer-APPQ')).toMatchTextContent(
      /Approach condition\s*Poor\s*Potholes/,
    );
    expect(within(approaches).getByTestId('answer-GR')).toMatchTextContent(
      /Guardrail.*Not answered.*No comment/,
    );
    expect(screen.getByTestId('condition-STR-span-701')).toBeInTheDocument();
    expect(screen.getByTestId('condition-other')).toMatchTextContent(/OLD · GONE/);
    expect(screen.queryByText(/A comment is needed/)).not.toBeInTheDocument();
  });

  it('shows the hazards read only, the checked ones on one line', async () => {
    renderPage();
    await screen.findByTestId('inspection-inspection');
    await openTab('hazards');

    const hazards = await screen.findByTestId('inspection-section-hazards');
    expect(hazards).toMatchTextContent(/Estimated present water level depth \(m\)1\.5/);
    expect(screen.getByTestId('hazards-checked')).toMatchTextContent(/Debris/);
    expect(screen.getByTestId('hazard-comment')).toMatchTextContent(/Some debris at the pier\./);
  });

  it("lists a reviewed inspection's own repairs, read only, and the outstanding on request", async () => {
    renderPage();
    await screen.findByTestId('inspection-inspection');
    await openTab('repairs');

    await waitFor(() =>
      expect(structureApi.getStructureRepairs).toHaveBeenCalledWith(
        '7',
        'CURRENT',
        0,
        10,
        false,
        '41',
        [{ column: 'NUMBER', direction: 'ASC' }],
      ),
    );
    expect(structureApi.getStructureRepairs).not.toHaveBeenCalledWith(
      '7',
      'OUTSTANDING',
      0,
      10,
      false,
      '41',
      [{ column: 'NUMBER', direction: 'ASC' }],
    );
    expect(await screen.findByText('No repairs for this inspection')).toBeInTheDocument();
    expect(
      screen.getByText('Change the view to see repairs from other inspections.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('structure-repair-add')).not.toBeInTheDocument();

    // Read only: no Actions column either; the view stays.
    const view = screen.getByTestId('structure-repairs-view');
    await userEvent.click(view.querySelector('button') as HTMLElement);
    expect(
      within(view)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['View outstanding', 'View all items', 'View current inspection items']);
    await userEvent.click(within(view).getByRole('option', { name: 'View outstanding' }));
    await waitFor(() =>
      expect(structureApi.getStructureRepairs).toHaveBeenLastCalledWith(
        '7',
        'OUTSTANDING',
        0,
        10,
        false,
        '41',
        [{ column: 'NUMBER', direction: 'ASC' }],
      ),
    );
  });

  it('lists the repairs and monitoring items of one Accepted — the expired Reviewed — as Reviewed', async () => {
    inspectionApi.getInspection.mockResolvedValue(
      inspection({ status: { code: 'ACC', description: 'Accepted' } }),
    );
    renderPage();
    await screen.findByTestId('inspection-inspection');
    await openTab('repairs');
    await waitFor(() =>
      expect(structureApi.getStructureRepairs).toHaveBeenCalledWith(
        '7',
        'CURRENT',
        0,
        10,
        false,
        '41',
        [{ column: 'NUMBER', direction: 'ASC' }],
      ),
    );
    await openTab('monitoring');
    await waitFor(() =>
      expect(structureApi.getStructureMonitors).toHaveBeenCalledWith(
        '7',
        'CURRENT',
        0,
        10,
        false,
        '41',
        [{ column: 'NUMBER', direction: 'ASC' }],
      ),
    );
  });

  it.each([
    ['In Progress', 'PRO'],
    // Locked, as Reviewed, but only Reviewed and Accepted open on its own items.
    ['Rejected', 'REJ'],
  ])(
    'lists the outstanding repairs and monitoring items of one %s by default',
    async (description, code) => {
      inspectionApi.getInspection.mockResolvedValue(inspection({ status: { code, description } }));
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('repairs');
      await waitFor(() =>
        expect(structureApi.getStructureRepairs).toHaveBeenCalledWith(
          '7',
          'OUTSTANDING',
          0,
          10,
          false,
          '41',
          [{ column: 'NUMBER', direction: 'ASC' }],
        ),
      );
      await openTab('monitoring');
      await waitFor(() =>
        expect(structureApi.getStructureMonitors).toHaveBeenCalledWith(
          '7',
          'OUTSTANDING',
          0,
          10,
          false,
          '41',
          [{ column: 'NUMBER', direction: 'ASC' }],
        ),
      );
    },
  );

  it('lists the monitoring items and documents read only', async () => {
    renderPage();
    await screen.findByTestId('inspection-inspection');
    await openTab('monitoring');
    // Reviewed: this inspection's own, from the start.
    expect(await screen.findByText('No monitoring items for this inspection')).toBeInTheDocument();

    await openTab('documents');
    await waitFor(() => expect(structureApi.getDocumentFolders).toHaveBeenCalledWith('7', false));
    // Reviewed: no Add files, as legacy.
    expect(await screen.findByTestId('structure-documents-tab')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add files' })).not.toBeInTheDocument();
  });

  describe('changing its repairs and monitoring items', () => {
    const repairRow = {
      id: '3',
      number: 3,
      status: { code: 'SUG', description: 'Suggested' },
      type: { code: 'DECK', description: 'Deck planks' },
      suggested: null,
      required: null,
      completed: null,
      inspectionId: '41',
      inspectionDate: '2024-05-01',
      priority: { code: 'H', description: 'High' },
      completedDate: null,
      estimate: null,
      actualCost: null,
      quantity: null,
      unit: null,
      description: null,
    };
    const inProgress = () => inspection({ status: { code: 'PRO', description: 'In Progress' } });

    it('lets inspection-write add and edit, as legacy, and Level 2 delete — through the inspection', async () => {
      authorization.canEdit = false;
      authorization.canDelete = true;
      inspectionApi.getInspection.mockResolvedValue(inProgress());
      inspectionApi.deleteInspectionRepair.mockResolvedValue(undefined);
      structureApi.getStructureRepairs.mockResolvedValue(page([repairRow]));
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('repairs');

      expect(await screen.findByTestId('structure-repair-add')).toBeInTheDocument();
      expect(await screen.findByTestId('structure-repair-edit-3')).toBeInTheDocument();
      await userEvent.click(screen.getByTestId('structure-repair-delete-3'));
      await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

      await waitFor(() =>
        expect(inspectionApi.deleteInspectionRepair).toHaveBeenCalledWith('41', '3'),
      );
      expect(
        within(screen.getByTestId('structure-monitoring-tab')).getByTestId('structure-monitor-add'),
      ).toBeInTheDocument();
      authorization.canEdit = true;
    });

    describe('Add, the one place a repair is added (CBR-858)', () => {
      const openAdd = async () => {
        inspectionApi.getInspection.mockResolvedValue(inProgress());
        renderPage();
        await screen.findByTestId('inspection-inspection');
        await openTab('repairs');
        await userEvent.click(await screen.findByTestId('structure-repair-add'));
        const dialog = await screen.findByTestId('repair-dialog');
        // Priority first: focus is there once the panel opens.
        await vi.waitFor(() =>
          expect(document.activeElement).toBe(
            within(dialog).getByTestId('repair-priority').querySelector('button'),
          ),
        );
        return dialog;
      };

      it('opens one side panel at a time: View photos closes Add repair, and the page keeps its room', async () => {
        const dialog = await openAdd();
        expect(dialog).toBeInTheDocument();
        const content = document.querySelector<HTMLElement>('.cds--content');

        await userEvent.click(screen.getByTestId('inspection-view-photos'));

        expect(await screen.findByTestId('inspection-photo-panel')).toBeInTheDocument();
        expect(screen.queryByTestId('repair-dialog')).not.toBeInTheDocument();

        await userEvent.click(
          within(screen.getByTestId('inspection-photo-panel')).getByRole('button', {
            name: 'Close',
          }),
        );
        await waitFor(() =>
          expect(screen.queryByTestId('inspection-photo-panel')).not.toBeInTheDocument(),
        );
        // Nothing left open, and nothing left pushed aside.
        expect(screen.queryByTestId('repair-dialog')).not.toBeInTheDocument();
        expect(content?.style.marginInlineEnd ?? '').toBe('');
      });

      it('adds a repair as Suggested through the inspection, and says which number it took', async () => {
        const dialog = await openAdd();
        expect(dialog).toMatchTextContent('Add repair');
        // No number before saving, a locked status, and nothing only a completed repair has.
        expect(within(dialog).queryByText('Repair number')).not.toBeInTheDocument();
        expect(dialog).toMatchTextContent('Suggested');
        expect(within(dialog).queryByTestId('repair-status')).not.toBeInTheDocument();
        expect(within(dialog).queryByTestId('repair-completed-date')).not.toBeInTheDocument();
        expect(within(dialog).queryByTestId('repair-actualCost')).not.toBeInTheDocument();

        await choose(within(dialog).getByTestId('repair-priority'), 'High');
        await choose(within(dialog).getByTestId('repair-type'), 'Deck planks');
        expect(within(dialog).getByLabelText('Quantity (m²)')).toBeInTheDocument();
        await userEvent.type(within(dialog).getByTestId('repair-estimate'), '2500');
        await userEvent.type(within(dialog).getByTestId('repair-quantity'), '8');
        await userEvent.type(within(dialog).getByTestId('repair-description'), 'New planks.');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Save repair' }));

        await vi.waitFor(() =>
          expect(inspectionApi.addInspectionRepair).toHaveBeenCalledWith('41', {
            priorityCode: 'H',
            estimate: 2500,
            typeCode: 'DECK',
            quantity: 8,
            description: 'New planks.',
          }),
        );
        expect(await screen.findByTestId('structure-repairs-notice')).toMatchTextContent(
          'Repair added.',
        );
        expect(screen.queryByTestId('repair-dialog')).not.toBeInTheDocument();
        // Focus back on Add repair.
        await vi.waitFor(() =>
          expect(document.activeElement).toBe(screen.getByTestId('structure-repair-add')),
        );
      });

      it('adds nothing without a priority and a type, and says so beside each', async () => {
        const dialog = await openAdd();
        await userEvent.click(within(dialog).getByRole('button', { name: 'Save repair' }));

        expect(dialog).toMatchTextContent('Priority is required.');
        expect(dialog).toMatchTextContent('Repair type is required.');
        expect(inspectionApi.addInspectionRepair).not.toHaveBeenCalled();
      });

      it('says so when the add fails for no field', async () => {
        inspectionApi.addInspectionRepair.mockRejectedValue(new Error('boom'));
        const dialog = await openAdd();
        await choose(within(dialog).getByTestId('repair-priority'), 'High');
        await choose(within(dialog).getByTestId('repair-type'), 'Deck planks');
        await userEvent.click(within(dialog).getByRole('button', { name: 'Save repair' }));

        expect(await within(dialog).findByTestId('repair-save-error')).toMatchTextContent(
          'The repair was not added.',
        );
        expect(screen.getByTestId('repair-dialog')).toBeInTheDocument();
      });
    });

    it('offers no Delete below Level 2', async () => {
      authorization.canDelete = false;
      inspectionApi.getInspection.mockResolvedValue(inProgress());
      structureApi.getStructureRepairs.mockResolvedValue(page([repairRow]));
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('repairs');

      expect(await screen.findByTestId('structure-repair-edit-3')).toBeInTheDocument();
      expect(screen.queryByTestId('structure-repair-delete-3')).not.toBeInTheDocument();
      authorization.canDelete = true;
    });

    it('changes nothing once the inspection is reviewed: no Add, no Actions, no notice', async () => {
      structureApi.getStructureRepairs.mockResolvedValue(page([repairRow]));
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('repairs');

      await screen.findByTestId('structure-repair-3');
      const repairs = screen.getByTestId('structure-repairs-tab');
      expect(within(repairs).queryByText('Actions')).not.toBeInTheDocument();
      expect(repairs).not.toMatchTextContent(/has been reviewed/);
      expect(screen.queryByTestId('structure-repair-add')).not.toBeInTheDocument();
      expect(screen.queryByTestId('structure-repair-edit-3')).not.toBeInTheDocument();
      expect(screen.getByTestId('structure-monitoring-tab')).not.toMatchTextContent(
        /has been reviewed/,
      );
    });
  });

  describe('changing its documents and photos, as legacy', () => {
    const doc = (id: string, inspectionId: string | null) => ({
      id,
      inspectionId,
      inspectionDate: inspectionId ? '2023-06-01' : null,
      attachmentType: { code: 'PHOTO', description: 'Photograph' },
      created: '2023-06-01',
      extension: 'JPG',
      description: 'Deck',
      filename: `${id}.jpg`,
      auditRecord: false,
      added: '2023-06-02',
    });

    type Doc = ReturnType<typeof doc>;
    /** The server's folders and pages for these files, as the backend answers. */
    const serving = (documents: Doc[]) => {
      const keyOf = (document: Doc) => document.inspectionId ?? 'structure';
      const keys = [...new Set(documents.map(keyOf))];
      structureApi.getDocumentFolders.mockResolvedValue({
        folders: keys.map((key) => {
          const files = documents.filter((document) => keyOf(document) === key);
          return {
            key,
            inspectionId: key === 'structure' ? null : key,
            inspectionDate: files[0].inspectionDate,
            photos: files.length,
            documents: 0,
            lastAdded: '2023-06-02',
          };
        }),
        hiddenCount: 0,
      });
      structureApi.getDocumentFolderFiles.mockImplementation(async (_: string, folder: string) => ({
        documents: documents.filter((document) => keyOf(document) === folder),
      }));
    };

    it("puts this inspection's folder first and open; adds to it from Level 1, deletes at Level 2, never edits", async () => {
      inspectionApi.getInspection.mockResolvedValue(
        inspection({ status: { code: 'SUB', description: 'Submitted' } }),
      );
      inspectionApi.deleteInspectionDocument.mockResolvedValue(undefined);
      serving([doc('1', null), doc('2', '41')]);
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('documents');

      const folder = await screen.findByTestId('documents-folder-41');
      const rows = screen.getAllByTestId(/^documents-folder-/);
      expect(rows[0]).toBe(folder);
      expect(folder).toMatchTextContent(/Inspection 2024\/05\/01/);
      expect(screen.getByRole('button', { name: 'Add files' })).toBeInTheDocument();

      await userEvent.click(await screen.findByTestId('document-tile-2'));
      const viewer = await screen.findByTestId('document-viewer');
      // No editing on an inspection's page, as legacy.
      expect(within(viewer).queryByTestId('document-viewer-type-select')).not.toBeInTheDocument();

      await userEvent.click(within(viewer).getByTestId('document-viewer-delete'));
      await userEvent.click(
        within(await screen.findByRole('dialog', { name: 'Delete file?' })).getByRole('button', {
          name: 'Delete',
        }),
      );
      await waitFor(() =>
        expect(inspectionApi.deleteInspectionDocument).toHaveBeenCalledWith('41', '2'),
      );
    });

    it('shows the thumbnail strip once the user leaves Documents and photos, on the same file', async () => {
      inspectionApi.getInspection.mockResolvedValue(
        inspection({ status: { code: 'SUB', description: 'Submitted' } }),
      );
      serving([doc('2', '41'), doc('3', '41')]);
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('documents');

      await userEvent.click(await screen.findByTestId('document-tile-3'));
      const viewer = await screen.findByTestId('document-viewer');
      expect(within(viewer).queryByTestId('document-viewer-strip')).not.toBeInTheDocument();

      await openTab('condition');
      const strip = await within(viewer).findByTestId('document-viewer-strip');
      expect(within(strip).getByTestId('document-viewer-strip-3')).toHaveAttribute(
        'aria-current',
        'true',
      );
      expect(
        within(strip).getByRole('button', { name: 'Scroll thumbnails left' }),
      ).toBeInTheDocument();
      expect(within(viewer).getByTestId('document-viewer-count')).toMatchTextContent('2 of 2');

      await openTab('documents');
      expect(within(viewer).queryByTestId('document-viewer-strip')).not.toBeInTheDocument();
    });

    it('adds and deletes nothing once Reviewed, and says why', async () => {
      serving([doc('1', null)]);
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('documents');

      expect(await screen.findByTestId('structure-documents-locked')).toMatchTextContent(
        /can no longer be added to it or deleted from it/,
      );
      expect(screen.queryByRole('button', { name: 'Add files' })).not.toBeInTheDocument();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Expand Structure documents and photos' }),
      );
      await userEvent.click(screen.getByTestId('document-tile-1'));
      // The reviewed record is locked whole: no Delete either (UX handoff, 2026-12-10).
      expect(
        within(await screen.findByTestId('document-viewer')).queryByTestId(
          'document-viewer-delete',
        ),
      ).not.toBeInTheDocument();
    });
  });

  describe('editing the record, saved by Save inspection', () => {
    beforeEach(() => {
      inspectionApi.getInspection.mockResolvedValue(
        inspection({ status: { code: 'SUB', description: 'Submitted' } }),
      );
    });

    it('counts a saved record as saved: no unsaved changes once the server has it', async () => {
      inspectionApi.saveInspectionRecord.mockResolvedValue(undefined);
      renderPage();
      await screen.findByTestId('inspection-inspection');
      const name = screen.getByTestId('inspection-edit-inspectorName');
      await userEvent.clear(name);
      await userEvent.type(name, 'Jo Smith-Lee');
      // The server's copy once saved: what the page reads again afterwards.
      inspectionApi.getInspection.mockResolvedValue(
        inspection({
          status: { code: 'SUB', description: 'Submitted' },
          inspectorName: 'Jo Smith-Lee',
        }),
      );

      await userEvent.click(screen.getByTestId('inspection-save'));
      expect(await screen.findByTestId('inspection-feedback')).toMatchTextContent(
        /Inspection saved\./,
      );

      // Nothing left to discard: Cancel is disabled again (the leave prompt goes by the same flag).
      expect(screen.getByTestId('inspection-cancel')).toBeDisabled();
      expect(screen.getByTestId('inspection-edit-inspectorName')).toHaveValue('Jo Smith-Lee');
    });

    it('opens every field, and saves every tab together, keeping edits across tabs', async () => {
      renderPage();
      const tab = await screen.findByTestId('inspection-inspection');
      expect(tab).toMatchTextContent(/Required fields/);

      const name = screen.getByTestId('inspection-edit-inspectorName');
      await userEvent.clear(name);
      await userEvent.type(name, 'Jo Smith-Lee');
      await openTab('hazards');
      const depth = await screen.findByTestId('hazard-presentWaterDepth');
      await userEvent.clear(depth);
      await userEvent.type(depth, '2.5');
      await openTab('condition');
      await userEvent.type(await screen.findByTestId('items-APP-APPQ-comment'), ' and ruts');
      await openTab('inspection');
      expect(screen.getByTestId('inspection-edit-inspectorName')).toHaveValue('Jo Smith-Lee');

      await userEvent.click(screen.getByTestId('inspection-save'));

      await waitFor(() =>
        expect(inspectionApi.saveInspectionRecord).toHaveBeenCalledWith(
          '41',
          expect.objectContaining({
            inspection: expect.objectContaining({
              statusCode: 'SUB',
              inspectorName: 'Jo Smith-Lee',
              inspectionDate: '2024-05-01',
            }),
            loadRating: 55,
            pengComment: 'Agreed.',
            hazards: expect.objectContaining({ presentWaterDepth: 2.5, debris: true }),
            // Every asked group's answers: the stringer's too; one no longer asked is left alone.
            condition: [
              expect.objectContaining({
                questionCode: 'APPQ',
                answer: 'P',
                comment: 'Potholes and ruts',
              }),
              expect.objectContaining({ questionCode: 'PEEL', stringerNumber: 3, answer: 'Yes' }),
            ],
            review: null,
          }),
        ),
      );
      expect(await screen.findByTestId('inspection-feedback')).toMatchTextContent(
        /Inspection saved\./,
      );
    });

    it('refuses the save with every error at once: banner, tab badges, nothing sent', async () => {
      renderPage();
      await screen.findByTestId('inspection-inspection');

      await userEvent.clear(screen.getByTestId('inspection-edit-inspectorCompanyName'));
      await openTab('hazards');
      const width = await screen.findByTestId('hazard-presentWaterWidth');
      await userEvent.type(width, '1.25');
      await userEvent.click(screen.getByTestId('inspection-save'));

      const banner = await screen.findByTestId('inspection-save-errors');
      expect(banner).toHaveAttribute('role', 'alert');
      expect(banner).toMatchTextContent(
        /Cannot save yet\.\s*Check 2 fields in the Inspection and Hydraulic hazards tabs\./,
      );
      expect(screen.getByRole('img', { name: 'Inspection: 1 error' })).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Hydraulic hazards: 1 error' })).toBeInTheDocument();
      expect(screen.getByTestId('inspection-section-hazards')).toMatchTextContent(
        /Enter 0 to 99999\.9, with up to 1 decimal place\./,
      );
      expect(inspectionApi.saveInspectionRecord).not.toHaveBeenCalled();
      // Errors in another tab: focus stays on Save inspection, no tab switch.
      await waitFor(() => expect(screen.getByTestId('inspection-save')).toHaveFocus());
      expect(screen.getByTestId('inspection-section-hazards')).toBeVisible();

      // Fixing one updates the counts.
      await userEvent.clear(width);
      await waitFor(() =>
        expect(screen.getByTestId('inspection-save-errors')).toMatchTextContent(
          /Check 1 field in the Inspection tab\./,
        ),
      );
    });

    it('needs a comment for Poor, and moves focus to it when its tab is the only one in error', async () => {
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('condition');
      const card = await screen.findByTestId('condition-card');
      expect(card).toMatchTextContent(/A comment is needed for any condition of Poor or Unrated\./);

      const comment = screen.getByTestId('items-APP-APPQ-comment');
      // Poor: the comment's label shows, "* Comment", read as the question's comment (INS-09c).
      expect(screen.getByRole('textbox', { name: 'Approach condition Comment' })).toBe(comment);
      expect(
        screen
          .getByTestId('items-APP-APPQ')
          .querySelector('.inspection-record__comment .cds--label'),
      ).toMatchTextContent(/\*\s*Approach condition Comment/);
      await userEvent.clear(comment);
      await userEvent.click(screen.getByTestId('inspection-save'));

      expect(await screen.findByTestId('inspection-save-errors')).toMatchTextContent(
        /Check 1 field in the Condition tab\./,
      );
      expect(card).toMatchTextContent(/Comment is required\./);
      await waitFor(() => expect(comment).toHaveFocus());
      expect(inspectionApi.saveInspectionRecord).not.toHaveBeenCalled();
    });

    it('warns, until saved, what rejecting it does to the schedule', async () => {
      renderPage();
      await screen.findByTestId('inspection-inspection');
      expect(screen.queryByTestId('inspection-status-warning')).not.toBeInTheDocument();

      await choose(screen.getByTestId('inspection-edit-statusCode'), 'Rejected');
      const warning = screen.getByTestId('inspection-status-warning');
      expect(warning).toMatchTextContent(/Changing status to Rejected/);
      expect(warning).toMatchTextContent(
        /When you save, the structure's next routine inspection moves to \d{4}\/\d{2}\/\d{2} and then repeats every year\./,
      );
    });

    it('warns above the range as typed, without stopping the save', async () => {
      renderPage();
      await screen.findByTestId('inspection-inspection');
      await openTab('hazards');
      const depth = await screen.findByTestId('hazard-presentWaterDepth');
      await userEvent.clear(depth);
      await userEvent.type(depth, '25');

      expect(screen.getByTestId('inspection-section-hazards')).toMatchTextContent(
        /Value is more than 20 m\. Check that it is correct\./,
      );
      await userEvent.click(screen.getByTestId('inspection-save'));
      await waitFor(() => expect(inspectionApi.saveInspectionRecord).toHaveBeenCalled());
    });

    it('asks before Cancel throws changes away, and keeps Cancel disabled without changes', async () => {
      renderPage();
      await screen.findByTestId('inspection-inspection');

      expect(screen.getByTestId('inspection-cancel')).toBeDisabled();

      const name = screen.getByTestId('inspection-edit-inspectorName');
      await userEvent.type(name, 'x');
      expect(screen.getByTestId('inspection-cancel')).toBeEnabled();
      await userEvent.click(screen.getByTestId('inspection-cancel'));
      let modal = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
      // The safe choice first (INS-05): focus on Keep editing, and Esc keeps editing.
      await waitFor(() =>
        expect(within(modal).getByRole('button', { name: 'Keep editing' })).toHaveFocus(),
      );
      await userEvent.keyboard('{Escape}');
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Discard unsaved changes?' })).toBeNull(),
      );
      expect(name).toHaveValue('Jo Smithx');

      await userEvent.click(screen.getByTestId('inspection-cancel'));
      modal = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
      await userEvent.click(within(modal).getByRole('button', { name: 'Discard changes' }));
      expect(name).toHaveValue('Jo Smith');
      expect(screen.getByTestId('inspection-cancel')).toBeDisabled();
    });

    it('lets a P.Eng delete it from the ⋯: marked Deleted, then read only', async () => {
      inspectionApi.deleteInspection.mockResolvedValue(undefined);
      renderPage();
      await screen.findByTestId('inspection-inspection');

      await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete inspection' }));
      const modal = await screen.findByRole('dialog', { name: /^Delete inspection .+\?$/ });
      expect(modal).toMatchTextContent(/This action cannot be undone\./);
      await waitFor(() =>
        expect(within(modal).getByRole('button', { name: 'Cancel' })).toHaveFocus(),
      );

      inspectionApi.getInspection.mockResolvedValue({
        ...inspection(),
        status: { code: 'DELETED', description: 'Deleted' },
      });
      await userEvent.click(within(modal).getByRole('button', { name: 'Delete' }));

      await waitFor(() => expect(inspectionApi.deleteInspection).toHaveBeenCalledWith('41'));
      expect(await screen.findByTestId('inspection-delete-outcome')).toMatchTextContent(
        /Inspection deleted\./,
      );
      // Read only for good: no Save, no Change status, and no Delete inspection again.
      await waitFor(() => expect(screen.queryByTestId('inspection-save')).not.toBeInTheDocument());
      expect(screen.queryByTestId('inspection-change-status')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    });

    it('offers no Delete inspection while the switch is off, even to a P.Eng', async () => {
      features.INSPECTION_DELETE_ENABLED = false;
      try {
        renderPage();
        await screen.findByTestId('inspection-inspection');

        expect(screen.queryByTestId('inspection-more-actions')).not.toBeInTheDocument();
      } finally {
        features.INSPECTION_DELETE_ENABLED = true;
      }
    });

    it('offers no Delete inspection to anyone but a P.Eng', async () => {
      Object.assign(authorization, { isPeng: false, canDelete: true });
      renderPage();
      await screen.findByTestId('inspection-inspection');

      expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
    });

    it('moves View report into the ⋯ while the photo panel is open', async () => {
      // Not a P.Eng: the ⋯ shows only while it has View report in it.
      Object.assign(authorization, { isPeng: false });
      vi.spyOn(window, 'open').mockReturnValue(null);
      inspectionApi.getInspectionReport.mockResolvedValue(new Blob(['%PDF']));
      renderPage();
      await screen.findByTestId('inspection-inspection');
      expect(screen.queryByTestId('inspection-more-actions')).not.toBeInTheDocument();

      await userEvent.click(screen.getByTestId('inspection-view-photos'));

      expect(screen.getByTestId('inspection-view-photos')).toMatchTextContent('Hide photos');
      expect(screen.queryByTestId('inspection-view-report')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'View report' }));
      await waitFor(() => expect(inspectionApi.getInspectionReport).toHaveBeenCalledWith('41'));

      await userEvent.click(screen.getByTestId('inspection-view-photos'));
      expect(screen.getByTestId('inspection-view-report')).toBeInTheDocument();
      expect(screen.queryByTestId('inspection-more-actions')).not.toBeInTheDocument();
    });

    it('moves actions into the ⋯ by priority when the header is narrow; Save never moves', async () => {
      Object.assign(authorization, { isPeng: false });
      // Wide enough for the title and Save only: View report, View photos and Cancel all move.
      await browserPage.viewport(560, 900);
      renderPage();
      await screen.findByTestId('inspection-inspection');

      await waitFor(() =>
        expect(screen.queryByTestId('inspection-view-report')).not.toBeInTheDocument(),
      );
      expect(screen.queryByTestId('inspection-view-photos')).not.toBeInTheDocument();
      expect(screen.queryByTestId('inspection-cancel')).not.toBeInTheDocument();
      expect(screen.getByTestId('inspection-save')).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
      const items = (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
      expect(items).toEqual(['View report', 'View photos', 'Cancel']);
      // Nothing to discard yet: Cancel is disabled in the ⋯ as in the header.
      expect(screen.getByTestId('inspection-more-cancel')).toBeDisabled();
      await userEvent.keyboard('{Escape}');

      // Room again: every action comes back to the header, and the ⋯ goes.
      await browserPage.viewport(1600, 900);
      await waitFor(() => expect(screen.getByTestId('inspection-view-report')).toBeInTheDocument());
      expect(screen.getByTestId('inspection-view-photos')).toBeInTheDocument();
      expect(screen.getByTestId('inspection-cancel')).toBeInTheDocument();
      expect(screen.queryByTestId('inspection-more-actions')).not.toBeInTheDocument();
    });

    it('moves View report first: the rest stay while they fit', async () => {
      Object.assign(authorization, { isPeng: false });
      // Room for everything but View report.
      await browserPage.viewport(1600, 900);
      renderPage();
      await screen.findByTestId('inspection-inspection');
      const row = document.querySelector<HTMLElement>('.title-row');
      const actions = document.querySelector<HTMLElement>('.title-actions');
      const report = screen.getByTestId('inspection-view-report');
      if (!row || !actions) throw new Error('no header row');
      // Room for the title's 20rem (320px) and the gap after it, plus the actions with View report
      // (and its 16px gap) swapped for the 32px ⋯ (and its gap), and a few pixels spare: too
      // narrow for every action, wide enough once View report has moved.
      const gap = 16;
      const withReportMoved = actions.offsetWidth - (report.offsetWidth + gap) + (32 + gap);
      const tight = 320 + gap + withReportMoved + 8;
      row.style.width = `${tight}px`;

      await waitFor(() =>
        expect(screen.queryByTestId('inspection-view-report')).not.toBeInTheDocument(),
      );
      expect(screen.getByTestId('inspection-view-photos')).toBeInTheDocument();
      expect(screen.getByTestId('inspection-cancel')).toBeInTheDocument();
      expect(screen.getByTestId('inspection-save')).toBeInTheDocument();
    });

    it('lays out the structure and site as the design: three rows, in its order', async () => {
      renderPage();
      const section = await screen.findByTestId('inspection-section-structure');

      const rows = [...section.querySelectorAll('.inspection-record__row')].map((row) =>
        [...row.querySelectorAll('.inspection-record__read-only-label')].map(
          (label) => label.textContent,
        ),
      );
      expect(rows).toEqual([
        ['Structure #', 'Site # at inspection', 'Crossing name', 'Type/class'],
        ['Forest district', 'Management area'],
        ['Project file ID#-Br.', 'Forest service road', 'Kilometres', 'Designated maintainer'],
      ]);
    });

    it('offers the review comments to a P.Eng only, and Reviewed to an inspection reviewer', async () => {
      Object.assign(authorization, { isPeng: false, isInspectionReviewer: false });
      renderPage();
      const tab = await screen.findByTestId('inspection-inspection');

      expect(screen.queryByTestId('inspection-edit-peng-comment')).not.toBeInTheDocument();
      expect(tab).toMatchTextContent(/Inspection review comments\s*Agreed\./);
      await userEvent.click(
        screen.getByTestId('inspection-edit-statusCode').querySelector('button') as HTMLElement,
      );
      expect(screen.queryByRole('option', { name: 'Reviewed' })).not.toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'Submitted' })).toBeInTheDocument();
    });

    it('with Reviewed picked, asks for the review, then accepts it in the acceptance dialog', async () => {
      renderPage();
      await screen.findByTestId('inspection-inspection');

      await choose(screen.getByTestId('inspection-edit-statusCode'), 'Reviewed');
      const review = await screen.findByTestId('inspection-review-fields');
      // Legacy's suggestion: the inspection date plus the structure's frequency.
      await waitFor(() =>
        expect(review.querySelector('#review-nextRoutineDate')).toHaveValue('2027/05/01'),
      );
      // The design's read-only row only — no structure-life row (INS-02).
      expect(screen.queryByTestId('review-structure-life')).not.toBeInTheDocument();
      expect(review).toMatchTextContent(/Design vehicle configuration/);
      expect(
        screen.getByTestId('inspection-edit-loadRating').closest('.inspection-record__field'),
      ).toMatchTextContent(/\*\s*Load rating \(tonnes\)/);

      await userEvent.click(screen.getByTestId('inspection-save'));
      // 55 over the structure's 50 is an increase: a reason is required.
      expect(await screen.findByTestId('inspection-save-errors')).toMatchTextContent(
        /Check 1 field in the Inspection tab\./,
      );
      expect(screen.queryByTestId('review-dialog')).not.toBeInTheDocument();

      await choose(screen.getByTestId('review-reasonCode'), 'INSP - Inspection');
      await userEvent.click(screen.getByTestId('inspection-save'));

      const dialog = await screen.findByTestId('review-dialog');
      expect(dialog).toMatchTextContent(/Inspection review acceptance/);
      // The report's roles text, as plain text.
      expect(within(dialog).getByTestId('review-disclaimer')).toMatchTextContent(
        /^The professional engineer authenticating this inspection report is responsible/,
      );
      // Initials enabled from the start; whose they are once a level is chosen.
      expect(within(dialog).getByTestId('review-checkerInitials')).toBeEnabled();
      expect(dialog).not.toMatchTextContent(/Enter your own initials\./);
      await userEvent.click(within(dialog).getByTestId('review-accept'));
      expect(dialog).toMatchTextContent(/Check level is required\./);
      expect(dialog).toMatchTextContent(/Checker's initials is required\./);
      expect(inspectionApi.saveInspectionRecord).not.toHaveBeenCalled();

      // An error shows in the helper's place: the initials first, then whose they are.
      await userEvent.type(within(dialog).getByTestId('review-checkerInitials'), 'PE');
      await choose(
        within(dialog).getByTestId('review-checkLevelCode'),
        'Level 2: self-check and independent check',
      );
      expect(dialog).toMatchTextContent(/Enter the independent reviewer's initials\./);
      await choose(within(dialog).getByTestId('review-checkLevelCode'), 'Level 1: self-check');
      expect(dialog).toMatchTextContent(/Enter your own initials\./);
      // What the server has once reviewed, read again after the save. A review reads everything
      // again, and the save counts as done only once the slowest read is back — here the
      // structure's — so the inspection's own new copy arrives before it, as in the app.
      inspectionApi.getInspection.mockResolvedValue({
        ...inspection({ status: { code: 'RVD', description: 'Reviewed' } }),
      });
      const structureNow = await structureApi.getStructure.getMockImplementation()?.('7');
      structureApi.getStructure.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve(structureNow), 300)),
      );
      await userEvent.click(within(dialog).getByTestId('review-accept'));

      await waitFor(() =>
        expect(inspectionApi.saveInspectionRecord).toHaveBeenCalledWith(
          '41',
          expect.objectContaining({
            // The record at the status it has; Reviewed is the review's.
            inspection: expect.objectContaining({ statusCode: 'SUB' }),
            review: expect.objectContaining({
              loadRating: 55,
              reasonCode: 'INSP',
              nextRoutineDate: '2027-05-01',
              routineFrequencyYears: 3,
              loadRatingReviewRequired: true,
              checkLevelCode: 'LVL1',
              checkerInitials: 'PE',
            }),
          }),
        ),
      );
      expect(await screen.findByTestId('inspection-feedback')).toMatchTextContent(
        /Inspection reviewed/,
      );
      // Reviewed and read only: nothing unsaved, so leaving asks nothing.
      await waitFor(() => expect(screen.queryByTestId('inspection-save')).not.toBeInTheDocument());
      await waitFor(() => expect(unsaved.dirty).toBe(false));
    });
  });

  it('moves a Reviewed one back with Change status, taking only its status', async () => {
    renderPage();
    await screen.findByTestId('inspection-inspection');

    await userEvent.click(await screen.findByTestId('inspection-change-status'));
    await choose(screen.getByTestId('inspection-edit-statusCode'), 'Submitted');
    expect(screen.getByTestId('inspection-status-warning')).toMatchTextContent(
      /Changing status to Submitted.*When you save, the review is cleared/,
    );
    // INS-07: the legend, and the review as it stands, read only, under the warning.
    const tab = screen.getByTestId('inspection-inspection');
    expect(tab).toMatchTextContent(/Required fields/);
    expect(screen.getByTestId('inspection-review-check')).toMatchTextContent(
      /Level 2: self-check and independent check.*AB.*2024\/06\/01/,
    );
    expect(tab).toMatchTextContent(/Inspection review comments\s*Agreed\./);
    await userEvent.click(screen.getByTestId('inspection-save'));

    await waitFor(() =>
      expect(inspectionApi.updateInspection).toHaveBeenCalledWith(
        '41',
        expect.objectContaining({ statusCode: 'SUB' }),
      ),
    );
    expect(inspectionApi.saveInspectionRecord).not.toHaveBeenCalled();
  });

  it('says when the inspection does not exist', async () => {
    inspectionApi.getInspection.mockRejectedValue({ status: 404 });
    renderPage();

    expect(await screen.findByTestId('inspection-detail-error')).toMatchTextContent(
      /Inspection not found/,
    );
  });
});
