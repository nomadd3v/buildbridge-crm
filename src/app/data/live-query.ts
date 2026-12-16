import { Query, onSnapshot } from '@angular/fire/firestore';
import { Observable } from 'rxjs';

/**
 * Live query that only emits once the server has answered. Snapshots served from the local
 * cache while offline (metadata.fromCache) are skipped, so an empty cache never reads as
 * "no data" and the empty-state actions (e.g. "Load sample data") can't show by mistake.
 *
 * The listener starts in its own task (setTimeout 0) rather than inside the caller's, so
 * opening several queries while a page is being created doesn't make one long main-thread task.
 */
export function serverFirst<T>(q: Query): Observable<T[]> {
  return new Observable<T[]>((sub) => {
    let synced = false;
    let stop: (() => void) | undefined;
    const t = setTimeout(() => {
      stop = onSnapshot(q, { includeMetadataChanges: true }, (s) => {
        if (!s.metadata.fromCache) synced = true;
        if (synced) sub.next(s.docs.map((d) => ({ ...d.data(), id: d.id }) as T));
      }, (e) => sub.error(e));
    });
    return () => { clearTimeout(t); stop?.(); };
  });
}
