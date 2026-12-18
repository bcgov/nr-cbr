/** "repairs", "repairs and monitors", "inspections, repairs and monitors" — as the server words it. */
export const joinedLabels = (labels: string[]): string =>
  labels.length < 2 ? (labels[0] ?? '') : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;

/** "Structure B100 has inspections and repairs and cannot be deleted." — why a row's Delete is refused. */
export const blockedSentence = (name: string, blockers: string[]): string =>
  `Structure ${name} has ${joinedLabels(blockers)} and cannot be deleted.`;
