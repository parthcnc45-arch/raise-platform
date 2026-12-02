// The REST API uses the wizard's field names. Only the listed fields may be written.
const stepColumns: Record<number, string[]> = {
  1: [
    'firm_name', 'applicant_first_name', 'applicant_last_name', 'contact_email',
    'presenter_option', 'referred_by', 'job_title', 'linkedin_url', 'website',
    'headquarters', 'investor_background', 'partner_men', 'partner_women', 'partner_other_gender',
    'partner_ethnicities', 'ownership_men', 'ownership_women', 'ownership_other_gender',
    'ownership_white', 'ownership_bipoc', 'ownership_other_race', 'team_also_includes',
  ],
  2: [
    'investment_stages', 'investment_thesis', 'thematic_focus', 'ai_year', 'ai_percent',
    'has_geo_focus', 'geo_focus', 'total_committed_capital', 'first_investment_year',
    'blind_pool_funds', 'spvs', 'fundraising_timing', 'target_fund_size', 'min_check_size',
    'expected_final_close', 'service_legal', 'service_fund_admin', 'service_tax',
    'service_audit', 'service_compliance', 'service_insurance', 'has_cfo',
  ],
  3: [
    'performance_option', 'number_of_funds', 'supplemental_info',
  ],
  4: [],
  5: [
    'publish_option', 'headline', 'executive_summary', 'share_deck', 'allow_performance',
    'show_email',
  ],
};
const fundColumns = 'fund_name fund_type vintage as_of fund_size called dpi rvpi net_irr'.split(' ');
const companyColumns = 'company_name website stage status first_investment_year first_investment_amount initial_ownership total_invested current_ownership board_seat comment'.split(' ');
const fieldNames: Record<string, string> = {
  applicant_first_name: 'firstName', applicant_last_name: 'lastName', job_title: 'title',
  fund_name: 'name', fund_type: 'type', fund_size: 'size',
};
const fieldName = (column: string) => fieldNames[column] ?? column.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase());

export class FormRequestError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new FormRequestError(400, 'Expected a JSON object.');
  }
  return value as Record<string, unknown>;
}

function onlyKeys(input: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(input).some(key => !allowed.includes(key))) {
    throw new FormRequestError(400, 'The request contains an unrecognized field.');
  }
}

function toColumns(input: unknown, columns: string[]) {
  const values = object(input);
  onlyKeys(values, columns.map(fieldName));
  const row: Record<string, string | null> = {};
  for (const column of columns) {
    const value = values[fieldName(column)];
    if (value == null) { row[column] = null; continue; }
    if (typeof value !== 'string' || value.includes('\u0000') || value.length > 100_000) {
      throw new FormRequestError(422, 'Expected a text value of at most 100,000 characters for ' + fieldName(column) + '.');
    }
    row[column] = value.trim() || null;
  }
  return row;
}

function fromColumns(row: Record<string, unknown>, columns: string[]) {
  return Object.fromEntries(columns.map(column => [fieldName(column), row[column] ?? '']));
}

export function parseStep(step: number, body: unknown) {
  const columns = stepColumns[step];
  if (!columns) throw new FormRequestError(400, 'The step must be between 1 and 5.');
  const input = object(body);
  const listKey = step === 3 ? 'funds' : step === 4 ? 'portfolioCompanies' : undefined;
  onlyKeys(input, ['answers', 'complete', ...(listKey ? [listKey] : [])]);
  if (typeof input.complete !== 'boolean') throw new FormRequestError(400, 'Set complete to true or false.');
  const answers = toColumns(input.answers, columns);
  let rows: Record<string, string | null>[] = [];
  if (listKey) {
    const list = input[listKey];
    const limit = step === 3 ? 10 : 3;
    if (!Array.isArray(list) || list.length > limit) {
      throw new FormRequestError(422, 'Provide ' + listKey + ' as an ordered array of at most ' + limit + ' rows.');
    }
    rows = list.map(row => toColumns(row, step === 3 ? fundColumns : companyColumns));
  }
  return { answers, rows, complete: input.complete };
}

type DraftRow = Record<string, unknown> & { position: number };

export function draftSteps(answers: Record<string, unknown>, funds: DraftRow[], companies: DraftRow[]) {
  const ordered = (rows: DraftRow[], columns: string[]) =>
    rows.sort((a,b) => a.position - b.position).map(row => fromColumns(row, columns));
  return Object.fromEntries(Object.entries(stepColumns).map(([step, columns]) => [step, {
    answers: fromColumns(answers, columns),
    ...(step === '3' && { funds: ordered(funds, fundColumns) }),
    ...(step === '4' && { portfolioCompanies: ordered(companies, companyColumns) }),
  }]));
}

export function formProgress(lastCompletedStep: number) {
  return { lastCompletedStep, nextStep: Math.min(lastCompletedStep + 1, 5), percentage: lastCompletedStep * 20 };
}
