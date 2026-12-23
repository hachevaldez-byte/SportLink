export type FolioEntity = 'ORG' | 'TOR' | 'EQP' | 'JUG' | 'JGO' | 'COB';

const FOLIO_PAD_LENGTH: Record<FolioEntity, number> = {
  ORG: 4,
  TOR: 4,
  EQP: 4,
  JUG: 6,
  JGO: 6,
  COB: 6,
};

export function formatFolio(entity: FolioEntity, sequence: number): string {
  const safeSeq = Math.max(1, Math.floor(sequence));
  const padded = String(safeSeq).padStart(FOLIO_PAD_LENGTH[entity], '0');
  return `${entity}-${padded}`;
}

export function isFolioQuery(query: string): boolean {
  return /^(ORG|TOR|EQP|JUG|JGO|COB)-\d{1,8}$/i.test(query.trim());
}

export function normalizeFolio(folio: string): string {
  return folio.trim().toUpperCase();
}
