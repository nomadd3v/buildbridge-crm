// BuildBridge CRM domain: types, labels and pure logic (no Firebase here, so it is unit-tested directly).

export type Stage = 'new' | 'visited' | 'fixes' | 'interested' | 'quoted' | 'won' | 'lost';
export type Priority = 'hot' | 'warm' | 'cold';
export type FollowUpType = 'call' | 'text' | 'visit' | 'email' | 'social' | 'research' | 'demo' | 'proposal';
export type VisitStatus = 'come_back' | 'dmu_unavailable' | 'dropped_folder' | 'not_interested' | 'no_answer' | 'already_customer';
export type MemoStatus = 'local' | 'uploaded' | 'transcribing' | 'transcribed' | 'applied' | 'dismissed' | 'error';

export const STAGES: readonly { key: Stage; label: string }[] = [
  { key: 'new', label: 'New' }, { key: 'visited', label: 'Visited' }, { key: 'fixes', label: 'Fixes Given' },
  { key: 'interested', label: 'Interested' }, { key: 'quoted', label: 'Quoted' }, { key: 'won', label: 'Won' }, { key: 'lost', label: 'Lost' },
];
export const stageLabel = (s: Stage) => STAGES.find((x) => x.key === s)?.label ?? s;

export const PRIORITIES: readonly Priority[] = ['hot', 'warm', 'cold'];

export const BUSINESS_SEGMENTS = [
  'Restaurant', 'Contractor / Trades', 'Salon / Beauty', 'Landscaping', 'Church', 'Auto Repair', 'Retail', 'Professional Services', 'Other',
] as const;

export const FOLLOW_UP_TYPES: readonly { key: FollowUpType; label: string }[] = [
  { key: 'call', label: 'Call' }, { key: 'text', label: 'Text' }, { key: 'visit', label: 'In-Person Visit' },
  { key: 'email', label: 'Email' }, { key: 'social', label: 'Social' }, { key: 'research', label: 'Research' },
  { key: 'demo', label: 'Demo' }, { key: 'proposal', label: 'Proposal' },
];
export const followUpLabel = (t: FollowUpType) => FOLLOW_UP_TYPES.find((x) => x.key === t)?.label ?? t;

/** "How did it go?" chips, per contact type. */
export const OUTCOME_CHIPS: Partial<Record<FollowUpType, readonly string[]>> = {
  call: ['Spoke to DM', 'Left voicemail', 'No answer', 'Callback scheduled', 'Not interested'],
  text: ['Replied', 'No reply', 'Wrong number'],
  visit: ['Spoke to DM', 'Dropped folder', 'DM unavailable', 'Come back later'],
  demo: ['Demo completed', 'Rescheduled', 'No-show', 'Ready to close'],
};

export const VISIT_STATUSES: readonly { key: VisitStatus; label: string }[] = [
  { key: 'come_back', label: 'Come Back Later' }, { key: 'dmu_unavailable', label: 'Decision Maker Unavailable' },
  { key: 'dropped_folder', label: 'Dropped Folder' }, { key: 'not_interested', label: 'Not Interested' },
  { key: 'no_answer', label: 'No Answer / Closed' }, { key: 'already_customer', label: 'Already a Customer' },
];
export const visitStatusLabel = (s: VisitStatus | '') => VISIT_STATUSES.find((x) => x.key === s)?.label ?? '';

export const MEMO_STATUS: Record<MemoStatus, string> = {
  local: 'Waiting for signal', uploaded: 'Queued for transcription', transcribing: 'Transcribing…',
  transcribed: 'Ready to review', applied: 'Saved to CRM', dismissed: 'Dismissed', error: "Couldn't transcribe",
};

export interface Activity { at: string; kind: 'note' | 'outcome' | 'memo' | 'stage'; text: string }

export interface Lead {
  id: string; ownerId: string;
  name: string; contact: string; phone: string; email: string; address: string; city: string;
  type: string; value: number; priority: Priority; stage: Stage; notes: string; website: string;
  followUpDate: string | null; lastContact: string | null; fixes: string[]; activities: Activity[];
  quoteAmount: number | null; createdAt: string; updatedAt: string;
}
export type LeadInput = Omit<Lead, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;

export interface FollowUp {
  id: string; ownerId: string; leadId: string; leadName: string; type: FollowUpType;
  date: string; note: string; completed: boolean; completedAt: string | null; createdAt: string;
}

export interface Extraction {
  business: { name: string; city: string };
  fields: {
    contact: string; phone: string; email: string; address: string; website: string;
    problems: string[]; fixes: string[]; decisionMaker: string; priority: Priority | ''; followUpDate: string;
  };
  summary: string;
  proposedStatus: VisitStatus | '';
  unsure: string[];
}

export interface Memo {
  id: string; ownerId: string; storagePath: string; contentType: string; recordedAt: string;
  lat: number | null; lng: number | null; durationMs: number; source: 'recorded' | 'uploaded';
  status: MemoStatus; transcript?: string; extraction?: Extraction; sttEngine?: string; extractEngine?: string;
  error?: string | null; leadId?: string;
}

export const blankLead = (name = ''): LeadInput => ({
  name, contact: '', phone: '', email: '', address: '', city: '', type: 'Other', value: 0, priority: 'warm',
  stage: 'new', notes: '', website: '', followUpDate: null, lastContact: null, fixes: [], activities: [], quoteAmount: null,
});

/** Local calendar date as YYYY-MM-DD. */
export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return isoDay(new Date(y, m - 1, d + n));
};

// ---------- follow-up queue ----------
export interface FollowUpGroups { overdue: FollowUp[]; today: FollowUp[]; upcoming: FollowUp[] }
export function groupFollowUps(list: readonly FollowUp[], today: string): FollowUpGroups {
  const open = list.filter((f) => !f.completed).sort((a, b) => byText(a.date, b.date));
  return {
    overdue: open.filter((f) => f.date < today),
    today: open.filter((f) => f.date === today),
    upcoming: open.filter((f) => f.date > today),
  };
}

// ---------- pipeline stats ----------
export interface PipelineStats {
  activeLeads: number; pipelineValue: number; wonRevenue: number; overdueFollowUps: number;
  byStage: { key: Stage; label: string; count: number; value: number }[];
}
export function pipelineStats(leads: readonly Lead[], followUps: readonly FollowUp[], today: string): PipelineStats {
  const active = leads.filter((l) => l.stage !== 'won' && l.stage !== 'lost');
  const val = (l: Lead) => l.quoteAmount ?? l.value ?? 0;
  return {
    activeLeads: active.length,
    pipelineValue: active.reduce((s, l) => s + val(l), 0),
    wonRevenue: leads.filter((l) => l.stage === 'won').reduce((s, l) => s + val(l), 0),
    overdueFollowUps: followUps.filter((f) => !f.completed && f.date < today).length,
    byStage: STAGES.map((s) => {
      const ls = leads.filter((l) => l.stage === s.key);
      return { ...s, count: ls.length, value: ls.reduce((a, l) => a + val(l), 0) };
    }),
  };
}

// ---------- outcome sheet ----------
/** Note text as the outcome sheet saves it: "chip — text", either part optional. */
export const outcomeNote = (chip: string, text: string) => [chip, text.trim()].filter(Boolean).join(' — ');

// ---------- voice memo apply ----------
export type ReviewKey = 'contact' | 'phone' | 'email' | 'decisionMaker' | 'priority' | 'followUpDate' | 'summary';
export const REVIEW_ROWS: readonly { key: ReviewKey; label: string }[] = [
  { key: 'contact', label: 'Contact' }, { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' },
  { key: 'decisionMaker', label: 'Decision Maker' }, { key: 'priority', label: 'Interest' },
  { key: 'followUpDate', label: 'Follow-up' }, { key: 'summary', label: 'Summary' },
];

export interface ApplyPlan {
  lead: Partial<LeadInput>;     // fields to set (or the whole new lead)
  isNew: boolean;
  followUp: { type: FollowUpType; date: string; note: string } | null;
}

/**
 * What confirming a reviewed memo does to the CRM. Pure, so the review screen,
 * the "Skip AI" path and the tests share one rule set:
 *  - accepted fields fill the lead (never blanking an existing value);
 *  - a New lead moves to Visited; fixes merge, capped at 3;
 *  - the visit outcome + summary land in notes and the activity log;
 *  - an accepted follow-up date schedules an In-Person Visit.
 */
export function planApply(
  lead: Lead | null, x: Extraction, accepted: ReadonlySet<ReviewKey>, status: VisitStatus | '', now: Date,
  transcript = '',
): ApplyPlan {
  const at = now.toISOString();
  const take = (k: ReviewKey, v: string) => (accepted.has(k) && v.trim() ? v.trim() : '');
  const base: LeadInput = lead ? { ...lead } : { ...blankLead(x.business.name || 'Untitled lead'), city: x.business.city };
  const patch: Partial<LeadInput> = {};

  const contact = take('contact', x.fields.contact);
  const dm = take('decisionMaker', x.fields.decisionMaker);
  if (contact) patch.contact = dm ? `${contact} · DM: ${dm}` : contact;
  else if (dm) patch.contact = `DM: ${dm}`;
  const phone = take('phone', x.fields.phone); if (phone) patch.phone = phone;
  const email = take('email', x.fields.email); if (email) patch.email = email;
  const prio = take('priority', x.fields.priority); if (prio) patch.priority = prio as Priority;
  if (!lead && x.business.city) patch.city = x.business.city;
  if (!base.website && x.fields.website) patch.website = x.fields.website;
  if (!base.address && x.fields.address) patch.address = x.fields.address;

  if (base.stage === 'new') patch.stage = 'visited';
  const fixes = [...base.fixes];
  for (const f of x.fields.fixes) if (fixes.length < 3 && !fixes.includes(f)) fixes.push(f);
  if (fixes.length !== base.fixes.length) patch.fixes = fixes;

  const summary = take('summary', x.summary) || transcript.trim();
  const statusLabel = visitStatusLabel(status);
  const noteLine = [statusLabel, summary].filter(Boolean).join(' — ');
  if (noteLine) patch.notes = [base.notes.trim(), `${isoDay(now)} ${noteLine}`].filter(Boolean).join('\n');
  patch.activities = [...base.activities, { at, kind: 'memo', text: `Voice memo: ${noteLine || 'saved'}` }];
  patch.lastContact = at;

  const date = take('followUpDate', x.fields.followUpDate);
  if (date) patch.followUpDate = date;
  const followUp = date ? { type: 'visit' as const, date, note: statusLabel || 'Follow up from voice memo' } : null;

  return { lead: lead ? patch : { ...base, ...patch }, isNew: !lead, followUp };
}

/** "Skip AI": keep the raw transcript as the note, fill nothing else. */
export function rawExtraction(transcript: string): Extraction {
  return {
    business: { name: '', city: '' },
    fields: { contact: '', phone: '', email: '', address: '', website: '', problems: [], fixes: [], decisionMaker: '', priority: '', followUpDate: '' },
    summary: transcript, proposedStatus: '', unsure: [],
  };
}

/** Best guess at which existing lead a memo is about (case-insensitive name match). */
export function matchLead(leads: readonly Lead[], name: string): Lead | null {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  return leads.find((l) => l.name.trim().toLowerCase() === n)
    ?? leads.find((l) => l.name.toLowerCase().includes(n) || n.includes(l.name.toLowerCase())) ?? null;
}

// ---------- sample data (fictional town, 555 numbers, example.com) ----------
export function sampleLeads(today: string): { lead: LeadInput; followUp?: { type: FollowUpType; date: string; note: string } }[] {
  const L = (p: Partial<LeadInput> & { name: string }): LeadInput => ({ ...blankLead(), city: 'Pelican Bay', ...p });
  return [
    { lead: L({ name: 'Harbor Lane Bakery', type: 'Restaurant', value: 2400, priority: 'warm', stage: 'new', phone: '555-0142' }) },
    { lead: L({ name: 'Gull Street Barbers', type: 'Salon / Beauty', value: 1800, priority: 'hot', stage: 'interested', contact: 'Dana (owner)', phone: '555-0147', fixes: ['new mobile website', 'online booking'] }),
      followUp: { type: 'call', date: addDays(today, -2), note: 'Send quote' } },
    { lead: L({ name: 'Cedar Hollow Roofing', type: 'Contractor / Trades', value: 4200, priority: 'hot', stage: 'quoted', quoteAmount: 4200, contact: 'Marcus Lee', email: 'office@cedarhollow.example.com', city: 'Cedar Hollow' }),
      followUp: { type: 'proposal', date: today, note: 'Walk through the quote' } },
    { lead: L({ name: 'Tidewater Lawn & Garden', type: 'Landscaping', value: 1500, priority: 'warm', stage: 'visited', notes: 'Owner out; come back Friday.' }),
      followUp: { type: 'visit', date: addDays(today, 3), note: 'Come Back Later' } },
    { lead: L({ name: 'Marlow Community Church', type: 'Church', value: 3000, priority: 'warm', stage: 'fixes', city: 'Marlow', fixes: ['fix Google profile hours'] }),
      followUp: { type: 'demo', date: addDays(today, 6), note: 'Show the events page demo' } },
    { lead: L({ name: 'Bayside Auto Care', type: 'Auto Repair', value: 2600, priority: 'cold', stage: 'lost', notes: 'Happy with current site.' }) },
    { lead: L({ name: 'Driftwood Boutique', type: 'Retail', value: 3200, priority: 'hot', stage: 'won', quoteAmount: 3400, contact: 'Priya N.' }) },
    { lead: L({ name: 'Northpoint Tax & Books', type: 'Professional Services', value: 2000, priority: 'cold', stage: 'new', website: 'northpoint.example.com' }) },
  ];
}

/** Ordinal compare for ISO dates/timestamps. localeCompare would give the same order but loads
 *  ICU collation on first use, a long task on the first render of the leads page. */
export const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
