import { describe, expect, it } from 'vitest';

import { blockedSentence, joinedLabels } from './deleteBlockers';

describe('delete blockers', () => {
  it('joins the names of what is in the way as the server does', () => {
    expect(joinedLabels(['repairs'])).toBe('repairs');
    expect(joinedLabels(['repairs', 'monitors'])).toBe('repairs and monitors');
    expect(joinedLabels(['inspections', 'repairs', 'monitors'])).toBe(
      'inspections, repairs and monitors',
    );
  });

  it('says why a structure cannot be deleted', () => {
    expect(blockedSentence('B7', ['inspections', 'repairs'])).toBe(
      'Structure B7 has inspections and repairs and cannot be deleted.',
    );
  });
});
