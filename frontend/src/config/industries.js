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
    name: 'Plastic',
    route: '/factory/plastic',
    backendSectorKey: 'plastic_injection',
    visualType: 'plastic',
    shortDescription:
      'Injection molding presses, multi-level BOM, mold tonnage constraints, resin purging, and assembly planning.',
    specs: ['10 Machines', '10-Day Horizon', 'QM & PM Integrated'],
    engineMode: 'plastic_erp',
  },
  {
    id: 'textile',
    name: 'Textile',
    route: '/factory/textile',
    backendSectorKey: 'textile',
    visualType: 'textile',
    shortDescription:
      'Weaving, dyeing, cutting, and garment line planning with shade-lot tracking and fabric quality control.',
    specs: ['5 Production Stages', 'Loom & Dyeing Units', 'ERP Core Connected'],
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
