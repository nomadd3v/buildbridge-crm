// BuildBridge CRM rules: leads, follow-ups, memos (Firestore) and memo audio (Storage).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  RulesTestEnvironment, assertFails, assertSucceeds, initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { getBytes, ref, uploadBytes } from 'firebase/storage';

let env: RulesTestEnvironment;
const now = '2026-12-15T10:00:00.000Z';

const lead = (ownerId: string, extra: Record<string, unknown> = {}) => ({
  ownerId, name: 'Harbor Lane Bakery', contact: '', phone: '', email: '', address: '', city: 'Pelican Bay',
  type: 'Restaurant', value: 1800, priority: 'warm', stage: 'new', notes: '', website: '',
  followUpDate: null, lastContact: null, fixes: [], activities: [], quoteAmount: null,
  createdAt: now, updatedAt: now, ...extra,
});
const followUp = (ownerId: string, extra: Record<string, unknown> = {}) => ({
  ownerId, leadId: 'l1', leadName: 'Harbor Lane Bakery', type: 'visit', date: '2026-12-18',
  note: '', completed: false, completedAt: null, createdAt: now, ...extra,
});
const memo = (ownerId: string, id: string, extra: Record<string, unknown> = {}) => ({
  ownerId, storagePath: `memos/${ownerId}/${id}.webm`, contentType: 'audio/webm', recordedAt: now,
  lat: null, lng: null, durationMs: 9000, source: 'recorded', status: 'uploaded', createdAt: now, updatedAt: now, ...extra,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-call-desk',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 4724 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 4729 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => { await env.clearFirestore(); await env.clearStorage(); });

const ctx = (uid?: string) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext());
const db = (uid?: string) => ctx(uid).firestore();
const seed = (path: string, data: Record<string, unknown>) =>
  env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), path), data));

describe('leads', () => {
  it('a rep can add and edit their own lead', async () => {
    await assertSucceeds(setDoc(doc(db('alice'), 'leads/l1'), lead('alice')));
    await assertSucceeds(updateDoc(doc(db('alice'), 'leads/l1'), { stage: 'visited', updatedAt: now }));
  });
  it('a rep cannot add a lead as someone else, or read/edit/delete theirs', async () => {
    await assertFails(setDoc(doc(db('alice'), 'leads/l1'), lead('bob')));
    await seed('leads/l1', lead('bob'));
    await assertFails(getDoc(doc(db('alice'), 'leads/l1')));
    await assertFails(updateDoc(doc(db('alice'), 'leads/l1'), { stage: 'won' }));
    await assertFails(deleteDoc(doc(db('alice'), 'leads/l1')));
    await assertFails(getDoc(doc(db(), 'leads/l1')));
  });
  it('rejects bad shapes: unknown stage, extra keys, more than 3 fixes, owner change', async () => {
    await assertFails(setDoc(doc(db('alice'), 'leads/l1'), lead('alice', { stage: 'maybe' })));
    await assertFails(setDoc(doc(db('alice'), 'leads/l2'), lead('alice', { secret: 1 })));
    await assertFails(setDoc(doc(db('alice'), 'leads/l3'), lead('alice', { fixes: ['a', 'b', 'c', 'd'] })));
    await seed('leads/l4', lead('alice'));
    await assertFails(updateDoc(doc(db('alice'), 'leads/l4'), { ownerId: 'bob' }));
  });
});

describe('followUps', () => {
  it('owner-only, with a valid type and date', async () => {
    await assertSucceeds(addDoc(collection(db('alice'), 'followUps'), followUp('alice')));
    await assertFails(addDoc(collection(db('alice'), 'followUps'), followUp('bob')));
    await assertFails(addDoc(collection(db('alice'), 'followUps'), followUp('alice', { type: 'fax' })));
    await assertFails(addDoc(collection(db('alice'), 'followUps'), followUp('alice', { date: 'Thursday' })));
    await seed('followUps/f1', followUp('bob'));
    await assertFails(getDoc(doc(db('alice'), 'followUps/f1')));
    await assertFails(updateDoc(doc(db('alice'), 'followUps/f1'), { completed: true }));
  });
});

describe('sampleLoads', () => {
  it('the sample book loads once per rep: a second load is denied', async () => {
    await assertSucceeds(setDoc(doc(db('alice'), 'sampleLoads/alice'), { ownerId: 'alice', at: now }));
    await assertFails(setDoc(doc(db('alice'), 'sampleLoads/alice'), { ownerId: 'alice', at: now }));
    await assertFails(deleteDoc(doc(db('alice'), 'sampleLoads/alice')));
    await assertFails(setDoc(doc(db('bob'), 'sampleLoads/alice'), { ownerId: 'bob', at: now }));
  });
});

describe('memos', () => {
  it('a rep creates an uploaded memo pointing at their own audio path', async () => {
    await assertSucceeds(setDoc(doc(db('alice'), 'memos/m1'), memo('alice', 'm1')));
  });
  it('rejects another path, another owner, or a pre-filled transcript', async () => {
    await assertFails(setDoc(doc(db('alice'), 'memos/m1'), memo('alice', 'm1', { storagePath: 'memos/bob/m1.webm' })));
    await assertFails(setDoc(doc(db('alice'), 'memos/m2'), memo('bob', 'm2')));
    await assertFails(setDoc(doc(db('alice'), 'memos/m3'), memo('alice', 'm3', { transcript: 'fake' })));
    await assertFails(setDoc(doc(db('alice'), 'memos/m4'), memo('alice', 'm4', { status: 'transcribed' })));
  });
  it('the client may only mark a memo applied/dismissed, never rewrite the transcript', async () => {
    await seed('memos/m1', { ...memo('alice', 'm1'), status: 'transcribed', transcript: 'hello' });
    await assertFails(updateDoc(doc(db('alice'), 'memos/m1'), { transcript: 'edited' }));
    await assertFails(updateDoc(doc(db('alice'), 'memos/m1'), { status: 'transcribed', updatedAt: now }));
    await assertSucceeds(updateDoc(doc(db('alice'), 'memos/m1'), { status: 'applied', leadId: 'l1', updatedAt: now }));
  });
  it("another rep cannot read or change someone's memo", async () => {
    await seed('memos/m1', { ...memo('alice', 'm1'), status: 'transcribed' });
    await assertFails(getDoc(doc(db('bob'), 'memos/m1')));
    await assertFails(updateDoc(doc(db('bob'), 'memos/m1'), { status: 'applied' }));
    await assertFails(deleteDoc(doc(db('bob'), 'memos/m1')));
  });
});

describe('storage: memo audio', () => {
  const audio = new Uint8Array([1, 2, 3, 4]);
  it('a rep can upload audio to their own folder and read it back', async () => {
    const s = ctx('alice').storage();
    await assertSucceeds(uploadBytes(ref(s, 'memos/alice/m1.webm'), audio, { contentType: 'audio/webm' }));
    await assertSucceeds(getBytes(ref(s, 'memos/alice/m1.webm')));
  });
  it("no uploads to another rep's folder, no non-audio, nothing signed out", async () => {
    await assertFails(uploadBytes(ref(ctx('alice').storage(), 'memos/bob/m1.webm'), audio, { contentType: 'audio/webm' }));
    await assertFails(uploadBytes(ref(ctx('alice').storage(), 'memos/alice/x.html'), audio, { contentType: 'text/html' }));
    await assertFails(uploadBytes(ref(ctx().storage(), 'memos/alice/m2.webm'), audio, { contentType: 'audio/webm' }));
  });
  it("a rep cannot read another rep's audio", async () => {
    await env.withSecurityRulesDisabled((c) => uploadBytes(ref(c.storage(), 'memos/bob/m1.webm'), audio, { contentType: 'audio/webm' }));
    await assertFails(getBytes(ref(ctx('alice').storage(), 'memos/bob/m1.webm')));
  });
  it('rejects files of 10 MB or more', async () => {
    const big = new Uint8Array(10 * 1024 * 1024);
    await assertFails(uploadBytes(ref(ctx('alice').storage(), 'memos/alice/big.webm'), big, { contentType: 'audio/webm' }));
  });
});
