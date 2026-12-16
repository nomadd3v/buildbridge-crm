// Security rules tests, run against the local Firestore emulator:
//   npm run test:rules
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  RulesTestEnvironment, assertFails, assertSucceeds, initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;

const call = (ownerId: string, extra: Record<string, unknown> = {}) => ({
  ownerId, guestName: 'Dana Fields', destination: 'Orlando', outcome: 'booked',
  callbackAt: null, notes: null, createdAt: serverTimestamp(), ...extra,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-call-desk',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 4724 },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

const db = (uid?: string) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

/** Seed a call owned by `uid`, bypassing rules. */
async function seed(id: string, uid: string) {
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'calls', id), { ...call(uid), createdAt: Timestamp.now() }),
  );
}

describe('calls: ownership', () => {
  it('an agent can log a call for themselves', async () => {
    await assertSucceeds(addDoc(collection(db('alice'), 'calls'), call('alice')));
  });
  it('an agent cannot log a call as someone else', async () => {
    await assertFails(addDoc(collection(db('alice'), 'calls'), call('bob')));
  });
  it('signed-out users can do nothing', async () => {
    await seed('c1', 'alice');
    await assertFails(getDoc(doc(db(), 'calls', 'c1')));
    await assertFails(addDoc(collection(db(), 'calls'), call('alice')));
  });
  it("an agent cannot read, edit or delete another agent's call", async () => {
    await seed('c1', 'alice');
    await assertFails(getDoc(doc(db('bob'), 'calls', 'c1')));
    await assertFails(updateDoc(doc(db('bob'), 'calls', 'c1'), { outcome: 'no-sale' }));
    await assertFails(deleteDoc(doc(db('bob'), 'calls', 'c1')));
  });
  it('the owner can close out and delete their call', async () => {
    await seed('c1', 'alice');
    await assertSucceeds(updateDoc(doc(db('alice'), 'calls', 'c1'), { outcome: 'no-sale' }));
    await assertSucceeds(deleteDoc(doc(db('alice'), 'calls', 'c1')));
  });
  it('the owner cannot hand a call to another agent', async () => {
    await seed('c1', 'alice');
    await assertFails(updateDoc(doc(db('alice'), 'calls', 'c1'), { ownerId: 'bob' }));
  });
});

describe('calls: data shape', () => {
  it('rejects an unknown outcome', async () => {
    await assertFails(addDoc(collection(db('alice'), 'calls'), call('alice', { outcome: 'maybe' })));
  });
  it('rejects a callback with no callback time', async () => {
    await assertFails(addDoc(collection(db('alice'), 'calls'), call('alice', { outcome: 'callback' })));
  });
  it('accepts a callback with a time', async () => {
    await assertSucceeds(addDoc(collection(db('alice'), 'calls'),
      call('alice', { outcome: 'callback', callbackAt: Timestamp.fromDate(new Date(Date.now() + 3600e3)) })));
  });
  it('rejects extra fields and a client-made timestamp', async () => {
    await assertFails(addDoc(collection(db('alice'), 'calls'), call('alice', { isAdmin: true })));
    await assertFails(addDoc(collection(db('alice'), 'calls'), call('alice', { createdAt: Timestamp.now() })));
  });
  it('rejects an empty guest name', async () => {
    await assertFails(addDoc(collection(db('alice'), 'calls'), call('alice', { guestName: '' })));
  });
});
