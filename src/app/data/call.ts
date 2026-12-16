import { Timestamp } from '@angular/fire/firestore';

export type Outcome = 'booked' | 'callback' | 'no-sale';

/** One logged phone call, as stored in the `calls` collection. */
export interface Call {
  id: string;
  ownerId: string;
  guestName: string;
  destination: string;
  outcome: Outcome;
  callbackAt: Timestamp | null;
  notes: string | null;
  createdAt: Timestamp | null; // null for a moment while the server time is pending
}

export interface NewCall {
  guestName: string;
  destination: string;
  outcome: Outcome;
  callbackAt: Date | null;
  notes: string;
}
