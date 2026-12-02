/**
 * Extensible Frontend Industry Registry.
 *
 * Adding a new industry requires adding an entry here (and registering its
 * backend sector configuration) without rewriting EntryScreen or shared ERP views.
 */

export const DEFAULT_INDUSTRY_ID = 'plastic';

export const INDUSTRIES = [
  {
    id: 'plastic',
    nameKey: 'entry.industries.plastic.name',
    route: '/factory/plastic',
    backendSectorKey: 'plastic_injection',
    visualType: 'plastic',
    descriptionKey: 'entry.industries.plastic.description',
    specKeys: [
      'entry.industries.plastic.spec1',
      'entry.industries.plastic.spec2',
      'entry.industries.plastic.spec3',
    ],
    engineMode: 'plastic_erp',
  },
  {
    id: 'textile',
    nameKey: 'entry.industries.textile.name',
    route: '/factory/textile',
    backendSectorKey: 'textile',
    visualType: 'textile',
    descriptionKey: 'entry.industries.textile.description',
    specKeys: [
      'entry.industries.textile.spec1',
      'entry.industries.textile.spec2',
      'entry.industries.textile.spec3',
    ],
    engineMode: 'textile_workspace',
  },
];

export function getIndustryById(industryId) {
  if (!industryId) return null;
  const normalized = String(industryId).trim().toLowerCase();
  return INDUSTRIES.find((ind) => ind.id === normalized) || null;
}

export function isValidIndustryId(industryId) {
  return Boolean(getIndustryById(industryId));
}
