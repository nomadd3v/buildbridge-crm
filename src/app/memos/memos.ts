import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CrmStore } from '../crm/crm.store';
import { MEMO_STATUS, Memo, MemoStatus } from '../crm/crm';

interface Pending { key: number; blob: Blob; ext: string; durationMs: number; lat: number | null; lng: number | null; source: 'recorded' | 'uploaded'; error: string }

const EXT: Record<string, string> = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/aac': 'aac', 'video/webm': 'webm', 'video/mp4': 'm4a' };
const AUDIO_TYPE: Record<string, string> = { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac' };
const extFor = (type: string, name = '') => EXT[type.split(';')[0]] ?? (name.split('.').pop() ?? '').toLowerCase();
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Voice memos: one tap to record (time-stamped, optional GPS), or upload an audio file.
 * Both go through the same pipeline: Storage upload -> Cloud Function -> review.
 */
@Component({
  selector: 'app-memos',
  imports: [DatePipe, RouterLink],
  template: `
    <div class="page">
      <header class="page-head"><div><h1>Voice memos</h1><p>Talk through the visit. It's transcribed on the server and turned into a draft you review before anything is saved.</p></div></header>

      <section class="panel capture" aria-label="New memo">
        <button class="rec" [class.on]="recording()" (click)="recording() ? stop() : start()" [attr.aria-pressed]="recording()">
          <span class="rec-dot" aria-hidden="true"></span>
          <span>{{ recording() ? 'Stop and send' : 'Record memo' }}</span>
          @if (recording()) { <span class="num timer" aria-live="off">{{ clock() }}</span> }
        </button>
        <div class="opts">
          <label class="check"><input type="checkbox" [checked]="useGps()" (change)="useGps.set($any($event.target).checked)" /> Attach location</label>
          <label class="btn btn-sm upload">Upload audio file
            <input type="file" accept="audio/*" class="sr-only" (change)="pick($event)" /></label>
        </div>
        <p class="small faint">Start with the business name and town ("Harbor Lane Bakery, Pelican Bay"), then say who you met, what's wrong online, and the next step.</p>
        @if (status()) { <p class="small muted" role="status">{{ status() }}</p> }
        @if (micError()) { <p class="alert" role="alert">{{ micError() }}</p> }
      </section>

      @if (pending().length) {
        <section class="panel" aria-labelledby="pend-h">
          <div class="panel-head"><h2 id="pend-h">Not sent yet</h2></div>
          <ul class="rows">
            @for (p of pending(); track p.key) {
              <li class="memo"><span class="tag"><span class="dot"></span>{{ statusText('local') }}</span>
                <span class="small muted">{{ p.error }}</span>
                <button class="btn btn-sm" (click)="retry(p)">Retry</button></li>
            }
          </ul>
        </section>
      }

      <section class="panel" aria-labelledby="list-h">
        <div class="panel-head"><h2 id="list-h">Recent memos</h2></div>
        @if (store.memos() === undefined) {
          <div aria-busy="true"><div class="skeleton"></div><div class="skeleton"></div></div>
        } @else {
          <ul class="rows">
            @for (m of memos(); track m.id) {
              <li>
                <a class="row-link memo" [routerLink]="['/memos', m.id]">
                  <span class="tag"><span class="dot" [class]="dotFor(m.status)"></span>{{ statusText(m.status) }}</span>
                  <span class="what">
                    <b>{{ m.extraction?.business?.name || (m.source === 'uploaded' ? 'Uploaded memo' : 'Voice memo') }}</b>
                    <span class="small muted clip">{{ m.extraction?.summary || m.transcript || m.error || '…' }}</span>
                  </span>
                  <span class="small faint num when">{{ m.recordedAt | date: 'MMM d, h:mm a' }}@if (m.lat !== null) { · GPS }</span>
                </a>
              </li>
            } @empty { <li class="state small">No memos yet. Record your first one above.</li> }
          </ul>
        }
      </section>
    </div>
  `,
  styles: `
    .capture { padding: var(--s5); display: grid; gap: var(--s4); justify-items: start; }
    .rec { display: inline-flex; align-items: center; gap: var(--s3); min-height: 56px; padding: 0 var(--s5);
      background: var(--yellow); color: var(--ink); border: var(--line); border-radius: var(--pill); box-shadow: 4px 4px 0 var(--ink); font: 800 1.05rem var(--sans); cursor: pointer;
      transition: transform var(--fast), box-shadow var(--fast); }
    .rec:hover { transform: translate(-2px, -2px); box-shadow: 6px 6px 0 var(--ink); }
    .rec:active { transform: translate(3px, 3px); box-shadow: 1px 1px 0 var(--ink); }
    .rec.on { background: var(--card); border-color: var(--err); box-shadow: 4px 4px 0 var(--err); }
    .rec-dot { width: 12px; height: 12px; border-radius: var(--pill); background: var(--ink); }
    .rec.on .rec-dot { background: var(--err); animation: pulse 1s ease-in-out infinite; }
    @keyframes pulse { 50% { opacity: 0.3; } }
    .timer { font-family: var(--sans); }
    .opts { display: flex; flex-wrap: wrap; gap: var(--s4); align-items: center; }
    .upload { position: relative; }
    .upload:focus-within { outline: 3px solid var(--violet); outline-offset: 3px; border-radius: var(--pill); }
    .memo { grid-template-columns: 190px minmax(0, 1fr) auto; }
    li.memo { display: grid; gap: var(--s3); align-items: center; padding: var(--s3) var(--s4); }
    .what { display: grid; min-width: 0; }
    .clip { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    @media (max-width: 640px) { .memo { grid-template-columns: 1fr; } .when { order: -1; } }
  `,
})
export class Memos implements OnDestroy {
  protected readonly store = inject(CrmStore);
  protected readonly recording = signal(false);
  protected readonly elapsed = signal(0);
  protected readonly useGps = signal(true);
  protected readonly status = signal('');
  protected readonly micError = signal('');
  protected readonly pending = signal<Pending[]>([]);
  protected readonly memos = computed(() => (this.store.memos() ?? []).filter((m) => m.status !== 'dismissed'));
  protected readonly clock = computed(() => { const s = Math.floor(this.elapsed() / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; });

  private rec?: MediaRecorder;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private tick?: ReturnType<typeof setInterval>;
  private where: Promise<GeolocationPosition | null> = Promise.resolve(null);

  protected statusText(s: MemoStatus) { return MEMO_STATUS[s]; }
  protected dotFor(s: MemoStatus) {
    return 'dot ' + ({ transcribed: 'dot-hot', applied: 'dot-ok', error: 'dot-err' } as Record<string, string>)[s];
  }

  async start() {
    this.micError.set('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
      this.rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      this.chunks = [];
      this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); void this.finish(); };
      this.where = this.useGps() ? this.locate() : Promise.resolve(null);
      this.rec.start(1000);
      this.startedAt = Date.now();
      this.elapsed.set(0);
      this.tick = setInterval(() => this.elapsed.set(Date.now() - this.startedAt), 250);
      this.recording.set(true);
    } catch (e) {
      this.micError.set(`Microphone unavailable: ${(e as Error).message}. You can upload an audio file instead.`);
    }
  }

  stop() { this.rec?.stop(); }

  private async finish() {
    clearInterval(this.tick);
    this.recording.set(false);
    const type = this.rec?.mimeType || 'audio/webm';
    const blob = new Blob(this.chunks, { type });
    const pos = await this.where;
    await this.send({ key: Date.now(), blob, ext: extFor(type) || 'webm', durationMs: Date.now() - this.startedAt,
      lat: pos?.coords.latitude ?? null, lng: pos?.coords.longitude ?? null, source: 'recorded', error: '' });
  }

  async pick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    // Browsers often label .webm/.m4a as video/*; go by the extension and re-label it as audio.
    const ext = extFor(file.type, file.name);
    if (!/^(audio|video)\//.test(file.type || 'audio/') || !Object.values(EXT).includes(ext)) { this.micError.set('Choose an audio file (webm, ogg, m4a, mp3, wav or aac).'); return; }
    if (file.size >= MAX_BYTES) { this.micError.set('That file is over 10 MB. Trim it and try again.'); return; }
    this.micError.set('');
    const pos = this.useGps() ? await this.locate() : null;
    const blob = new Blob([file], { type: AUDIO_TYPE[ext] });
    await this.send({ key: Date.now(), blob, ext, durationMs: 0, lat: pos?.coords.latitude ?? null, lng: pos?.coords.longitude ?? null, source: 'uploaded', error: '' });
  }

  protected retry(p: Pending) {
    this.pending.update((l) => l.filter((x) => x.key !== p.key));
    return this.send(p);
  }

  private async send(p: Pending) {
    this.status.set('Uploading…');
    try {
      await this.store.uploadMemo(p.blob, p);
      this.status.set('Uploaded. Transcription has started.');
    } catch (e) {
      // Offline or the upload failed: keep it on this device and offer a retry.
      this.pending.update((l) => [...l, { ...p, error: (e as Error).message }]);
      this.status.set('');
    }
  }

  private locate(): Promise<GeolocationPosition | null> {
    if (!('geolocation' in navigator)) return Promise.resolve(null);
    return new Promise((res) => navigator.geolocation.getCurrentPosition(res, () => res(null), { timeout: 8000, maximumAge: 60000 }));
  }

  ngOnDestroy() { clearInterval(this.tick); if (this.rec?.state === 'recording') this.rec.stop(); }
}
