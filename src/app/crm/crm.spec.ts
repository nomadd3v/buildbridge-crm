import {
  Extraction, FollowUp, Lead, ReviewKey, blankLead, groupFollowUps, matchLead, outcomeNote, pipelineStats, planApply, rawExtraction, sampleLeads,
} from './crm';

const now = new Date(2026, 11, 15, 12); // local noon, so the local-date assertions hold in any time zone
const lead = (p: Partial<Lead> = {}): Lead => ({
  ...blankLead('Harbor Lane Bakery'), id: 'l1', ownerId: 'u1', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...p,
});
const ex = (): Extraction => ({
  business: { name: 'Harbor Lane Bakery', city: 'Pelican Bay' },
  fields: {
    contact: 'Rosa Delgado (owner)', phone: '555-0142', email: '', address: '', website: '',
    problems: ['no website, only Facebook'], fixes: ['new website', 'online ordering'], decisionMaker: '', priority: 'hot', followUpDate: '2026-12-24',
  },
  summary: 'Owner wants a quote.', proposedStatus: 'come_back', unsure: [],
});
const all = new Set<ReviewKey>(['contact', 'phone', 'email', 'decisionMaker', 'priority', 'followUpDate', 'summary']);

describe('planApply', () => {
  it('fills an existing lead from accepted fields and moves New to Visited', () => {
    const p = planApply(lead(), ex(), all, 'come_back', now);
    expect(p.isNew).toBe(false);
    expect(p.lead.contact).toBe('Rosa Delgado (owner)');
    expect(p.lead.phone).toBe('555-0142');
    expect(p.lead.priority).toBe('hot');
    expect(p.lead.stage).toBe('visited');
    expect(p.lead.fixes).toEqual(['new website', 'online ordering']);
    expect(p.lead.notes).toBe('2026-12-15 Come Back Later — Owner wants a quote.');
    expect(p.lead.activities?.at(-1)?.text).toBe('Voice memo: Come Back Later — Owner wants a quote.');
    expect(p.lead.lastContact).toBe(now.toISOString());
    expect(p.followUp).toEqual({ type: 'visit', date: '2026-12-24', note: 'Come Back Later' });
  });
  it('leaves unaccepted fields alone and never blanks existing values', () => {
    const p = planApply(lead({ phone: '555-0100', priority: 'cold' }), ex(), new Set<ReviewKey>(['summary']), '', now);
    expect(p.lead.phone).toBeUndefined();
    expect(p.lead.priority).toBeUndefined();
    expect(p.lead.contact).toBeUndefined();
    expect(p.followUp).toBeNull();
  });
  it('does not move a lead backwards and caps fixes at 3', () => {
    const p = planApply(lead({ stage: 'quoted', fixes: ['a', 'b'] }), ex(), all, '', now);
    expect(p.lead.stage).toBeUndefined();
    expect(p.lead.fixes).toEqual(['a', 'b', 'new website']);
  });
  it('creates a new lead named from the memo when none is picked', () => {
    const p = planApply(null, ex(), all, 'come_back', now);
    expect(p.isNew).toBe(true);
    expect(p.lead.name).toBe('Harbor Lane Bakery');
    expect(p.lead.city).toBe('Pelican Bay');
    expect(p.lead.stage).toBe('visited');
  });
  it('Skip AI keeps the raw transcript as the note and fills nothing else', () => {
    const p = planApply(lead(), rawExtraction('Talked to the owner, call back.'), new Set<ReviewKey>(['summary']), '', now, 'Talked to the owner, call back.');
    expect(p.lead.notes).toBe('2026-12-15 Talked to the owner, call back.');
    expect(p.lead.contact).toBeUndefined();
    expect(p.followUp).toBeNull();
  });
  it('records the decision maker next to the contact', () => {
    const x = ex(); x.fields.decisionMaker = 'Sam (owner)'; x.fields.contact = 'Front desk';
    expect(planApply(lead(), x, all, '', now).lead.contact).toBe('Front desk · DM: Sam (owner)');
  });
});

describe('follow-ups and stats', () => {
  const fu = (id: string, date: string, completed = false): FollowUp => ({
    id, ownerId: 'u1', leadId: 'l1', leadName: 'x', type: 'call', date, note: '', completed, completedAt: null, createdAt: '',
  });
  it('groups open follow-ups into Overdue, Today and Upcoming', () => {
    const g = groupFollowUps([fu('a', '2026-12-20'), fu('b', '2026-12-10'), fu('c', '2026-12-15'), fu('d', '2026-12-01', true)], '2026-12-15');
    expect(g.overdue.map((f) => f.id)).toEqual(['b']);
    expect(g.today.map((f) => f.id)).toEqual(['c']);
    expect(g.upcoming.map((f) => f.id)).toEqual(['a']);
  });
  it('computes the four stat cards from sample data', () => {
    const leads = sampleLeads('2026-12-15').map(({ lead: l }, i) => ({ ...l, id: `l${i}`, ownerId: 'u1', createdAt: '', updatedAt: '' }));
    const s = pipelineStats(leads, [fu('a', '2026-12-13'), fu('b', '2026-12-16')], '2026-12-15');
    expect(s.activeLeads).toBe(6);
    expect(s.wonRevenue).toBe(3400);
    expect(s.pipelineValue).toBe(2400 + 1800 + 4200 + 1500 + 3000 + 2000);
    expect(s.overdueFollowUps).toBe(1);
    expect(s.byStage.find((b) => b.key === 'lost')?.count).toBe(1);
  });
  it('joins the outcome chip and note the way the sheet saves them', () => {
    expect(outcomeNote('Spoke to DM', ' wants a quote ')).toBe('Spoke to DM — wants a quote');
    expect(outcomeNote('', 'just a note')).toBe('just a note');
    expect(outcomeNote('No answer', '')).toBe('No answer');
  });
  it('matches a memo to an existing lead by name', () => {
    const ls = [lead({ id: 'a', name: 'Gull Street Barbers' }), lead({ id: 'b', name: 'Harbor Lane Bakery' })];
    expect(matchLead(ls, 'harbor lane bakery')?.id).toBe('b');
    expect(matchLead(ls, 'Gull Street')?.id).toBe('a');
    expect(matchLead(ls, '')).toBeNull();
  });
});
