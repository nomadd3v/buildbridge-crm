import { EnvironmentInjector, Injectable, inject, runInInjectionContext, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, authState } from '@angular/fire/auth';
import {
  Firestore, addDoc, collection, deleteDoc, doc, query, setDoc, updateDoc, where, writeBatch,
} from '@angular/fire/firestore';
import { Storage, ref, uploadBytes } from '@angular/fire/storage';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import {
  ApplyPlan, FollowUp, FollowUpType, Lead, LeadInput, Memo, byText, isoDay, outcomeNote, sampleLeads,
} from './crm';
import { serverFirst } from '../data/live-query';

/** undefined = still loading. */
type Live<T> = T[] | undefined;

/**
 * The signed-in rep's CRM data as live signals, plus every write the screens make.
 * Provided by the signed-in route, not the root, so Firestore and Storage load lazily.
 * Security rules enforce "own data only"; the queries ask for the same thing.
 */
@Injectable()
export class CrmStore {
  private readonly auth = inject(Auth);
  private readonly db = inject(Firestore);
  private readonly storage = inject(Storage);
  private readonly injector = inject(EnvironmentInjector);
  readonly error = signal('');

  private inCtx<T>(fn: () => T): T { return runInInjectionContext(this.injector, fn); }
  private get uid() {
    const u = this.auth.currentUser;
    if (!u) throw new Error('Not signed in');
    return u.uid;
  }

  private live<T>(name: string, sort: (a: T, b: T) => number): Observable<Live<T>> {
    return authState(this.auth).pipe(
      switchMap((u) => u
        ? this.inCtx(() => serverFirst<T>(query(collection(this.db, name), where('ownerId', '==', u.uid))))
          .pipe(map((rows) => [...rows].sort(sort)))
        : of([] as T[])),
      catchError((e) => { this.error.set(`Couldn't load ${name}: ${e?.message ?? e}`); return of([] as T[]); }),
    );
  }

  readonly leads = toSignal(this.live<Lead>('leads', (a, b) => byText(b.updatedAt, a.updatedAt)), { initialValue: undefined as Live<Lead> });
  readonly followUps = toSignal(this.live<FollowUp>('followUps', (a, b) => byText(a.date, b.date)), { initialValue: undefined as Live<FollowUp> });
  readonly memos = toSignal(this.live<Memo>('memos', (a, b) => byText(b.recordedAt, a.recordedAt)), { initialValue: undefined as Live<Memo> });

  lead(id: string) { return this.leads()?.find((l) => l.id === id); }

  // ---------- leads ----------
  async addLead(input: LeadInput): Promise<string> {
    const now = new Date().toISOString();
    const r = await this.inCtx(() => addDoc(collection(this.db, 'leads'), { ...input, ownerId: this.uid, createdAt: now, updatedAt: now }));
    return r.id;
  }
  updateLead(id: string, patch: Partial<LeadInput>) {
    return this.inCtx(() => updateDoc(doc(this.db, 'leads', id), { ...patch, updatedAt: new Date().toISOString() }));
  }
  deleteLead(id: string) { return this.inCtx(() => deleteDoc(doc(this.db, 'leads', id))); }

  // ---------- follow-ups ----------
  addFollowUp(lead: Pick<Lead, 'id' | 'name'>, f: { type: FollowUpType; date: string; note: string }) {
    return this.inCtx(() => addDoc(collection(this.db, 'followUps'), {
      ownerId: this.uid, leadId: lead.id, leadName: lead.name, type: f.type, date: f.date, note: f.note.slice(0, 1000),
      completed: false, completedAt: null, createdAt: new Date().toISOString(),
    }));
  }

  /**
   * Outcome sheet "Save & Close": log what happened on the lead, close the follow-up
   * (if this came from the queue) and optionally book the next one.
   */
  async logOutcome(lead: Lead, o: { type: FollowUpType; chip: string; note: string; followUpId?: string; next?: { type: FollowUpType; date: string } }) {
    const now = new Date().toISOString();
    const text = outcomeNote(o.chip, o.note) || 'Contact logged';
    const label = o.type === 'visit' ? 'Visit' : o.type[0].toUpperCase() + o.type.slice(1);
    await this.updateLead(lead.id, {
      activities: [...lead.activities, { at: now, kind: 'outcome', text: `${label}: ${text}` }],
      lastContact: now,
      stage: lead.stage === 'new' ? 'visited' : lead.stage,
      followUpDate: o.next?.date ?? lead.followUpDate,
    });
    if (o.followUpId) {
      await this.inCtx(() => updateDoc(doc(this.db, 'followUps', o.followUpId!), { completed: true, completedAt: now }));
    }
    if (o.next) await this.addFollowUp(lead, { type: o.next.type, date: o.next.date, note: text });
  }

  // ---------- voice memos ----------
  /** Create the memo doc first (the rules and the function both key off it), then upload. */
  async uploadMemo(blob: Blob, meta: { source: 'recorded' | 'uploaded'; durationMs: number; lat: number | null; lng: number | null; ext: string }) {
    const uid = this.uid;
    const memoRef = this.inCtx(() => doc(collection(this.db, 'memos')));
    const contentType = (blob.type || `audio/${meta.ext}`).split(';')[0];
    const storagePath = `memos/${uid}/${memoRef.id}.${meta.ext}`;
    const now = new Date().toISOString();
    await this.inCtx(() => setDoc(memoRef, {
      ownerId: uid, storagePath, contentType, recordedAt: now, lat: meta.lat, lng: meta.lng,
      durationMs: Math.round(meta.durationMs), source: meta.source, status: 'uploaded', createdAt: now, updatedAt: now,
    }));
    await this.inCtx(() => uploadBytes(ref(this.storage, storagePath), blob, { contentType }));
    return memoRef.id;
  }

  /** Confirm a reviewed memo: write the planned lead change and follow-up, mark the memo applied. */
  async applyMemo(memo: Memo, leadId: string | null, plan: ApplyPlan): Promise<string> {
    let id = leadId;
    if (plan.isNew || !id) id = await this.addLead(plan.lead as LeadInput);
    else await this.updateLead(id, plan.lead);
    if (plan.followUp) await this.addFollowUp({ id, name: (plan.lead.name ?? this.lead(id)?.name) || 'Lead' }, plan.followUp);
    await this.inCtx(() => updateDoc(doc(this.db, 'memos', memo.id), { status: 'applied', leadId: id, updatedAt: new Date().toISOString() }));
    return id;
  }
  dismissMemo(memo: Memo) {
    return this.inCtx(() => updateDoc(doc(this.db, 'memos', memo.id), { status: 'dismissed', updatedAt: new Date().toISOString() }));
  }

  // ---------- sample data ----------
  /** Returns false when the rules say this rep already loaded it (see sampleLoads in firestore.rules). */
  async loadSample(): Promise<boolean> {
    const uid = this.uid;
    const now = new Date().toISOString();
    const today = isoDay();
    const batch = this.inCtx(() => writeBatch(this.db));
    batch.set(this.inCtx(() => doc(this.db, 'sampleLoads', uid)), { ownerId: uid, at: now });
    for (const { lead, followUp } of sampleLeads(today)) {
      const lr = this.inCtx(() => doc(collection(this.db, 'leads')));
      batch.set(lr, { ...lead, followUpDate: followUp?.date ?? null, ownerId: uid, createdAt: now, updatedAt: now });
      if (followUp) {
        const fr = this.inCtx(() => doc(collection(this.db, 'followUps')));
        batch.set(fr, { ...followUp, ownerId: uid, leadId: lr.id, leadName: lead.name, completed: false, completedAt: null, createdAt: now });
      }
    }
    try {
      await this.inCtx(() => batch.commit());
      return true;
    } catch (e) {
      if ((e as { code?: string })?.code === 'permission-denied') return false;
      throw e;
    }
  }
}
