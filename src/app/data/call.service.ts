import { EnvironmentInjector, Injectable, inject, runInInjectionContext } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, user } from '@angular/fire/auth';
import {
  Firestore, Timestamp, addDoc, collection, collectionData, deleteDoc, doc,
  orderBy, query, serverTimestamp, updateDoc, where,
} from '@angular/fire/firestore';
import { Observable, of, switchMap } from 'rxjs';
import { Call, NewCall, Outcome } from './call';

/**
 * Reads and writes the signed-in agent's calls.
 * The list is a live Firestore listener: any change, from this tab or another,
 * shows up without a refresh.
 */
@Injectable({ providedIn: 'root' })
export class CallService {
  private readonly auth = inject(Auth);
  private readonly db = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly callsRef = collection(this.db, 'calls');

  /** AngularFire wants its calls made inside Angular's injection context. */
  private inCtx<T>(fn: () => T): T {
    return runInInjectionContext(this.injector, fn);
  }

  /** The current Firebase user, or null when signed out. */
  readonly user = toSignal(user(this.auth), { initialValue: null });

  /** The agent's own calls, newest first. Security rules also enforce "own only". */
  readonly calls = toSignal(
    user(this.auth).pipe(
      switchMap((u): Observable<Call[]> =>
        u
          ? this.inCtx(() => collectionData(
              query(this.callsRef, where('ownerId', '==', u.uid), orderBy('createdAt', 'desc')),
              { idField: 'id' },
            ) as Observable<Call[]>)
          : of([]),
      ),
    ),
    { initialValue: [] as Call[] },
  );

  async add(c: NewCall): Promise<void> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('Not signed in');
    await this.inCtx(() => addDoc(this.callsRef, {
      ownerId: uid,
      guestName: c.guestName.trim(),
      destination: c.destination.trim(),
      outcome: c.outcome,
      callbackAt: c.outcome === 'callback' && c.callbackAt ? Timestamp.fromDate(c.callbackAt) : null,
      notes: c.notes.trim() || null,
      createdAt: serverTimestamp(),
    }));
  }

  /** Close out a callback: mark it booked or no-sale. */
  setOutcome(call: Call, outcome: Outcome): Promise<void> {
    return this.inCtx(() => updateDoc(doc(this.db, 'calls', call.id), {
      outcome,
      callbackAt: outcome === 'callback' ? call.callbackAt : null,
    }));
  }

  remove(call: Call): Promise<void> {
    return this.inCtx(() => deleteDoc(doc(this.db, 'calls', call.id)));
  }
}
