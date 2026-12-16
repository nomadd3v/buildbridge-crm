// Voice-memo pipeline: Storage upload -> faster-whisper -> Claude extraction -> pending transcript.
// The client writes memos/{memoId} (status "uploaded") first, then uploads the audio to
// memos/{uid}/{memoId}.{ext}. This trigger does the rest; the rep reviews and applies in the app.
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { logger } from "firebase-functions/v2";
import { onObjectFinalized } from "firebase-functions/v2/storage";
import { extract } from "./extract";

initializeApp();
const run = promisify(execFile);

// The hub's existing faster-whisper venv. Overridable for other machines.
const STT_PYTHON = process.env.STT_PYTHON || join(homedir(), ".local/share/vsi-voice-worker/.venv/bin/python");
const STT_SCRIPT = join(__dirname, "../stt/transcribe.py");
const PATH_RE = /^memos\/([^/]+)\/([A-Za-z0-9_-]+)\.(webm|ogg|m4a|mp4|mp3|wav|aac)$/;

export const transcribeMemo = onObjectFinalized({ timeoutSeconds: 300, memory: "1GiB" }, async (event) => {
  const path = event.data.name ?? "";
  const m = PATH_RE.exec(path);
  if (!m) return;
  const [, uid, memoId, ext] = m;
  const ref = getFirestore().doc(`memos/${memoId}`);
  const snap = await ref.get();
  if (!snap.exists || snap.get("ownerId") !== uid) {
    logger.warn("memo doc missing or owner mismatch, ignoring upload", { path });
    return;
  }

  await ref.update({ status: "transcribing", updatedAt: FieldValue.serverTimestamp() });
  const dir = await mkdtemp(join(tmpdir(), "memo-"));
  try {
    const file = join(dir, `audio.${ext}`);
    await getStorage().bucket(event.data.bucket).file(path).download({ destination: file });

    // Low priority on the shared box: nice 19, two whisper threads.
    const { stdout } = await run("nice", ["-n", "19", STT_PYTHON, STT_SCRIPT, file], { timeout: 240_000, maxBuffer: 4 << 20 });
    const stt = JSON.parse(stdout.trim().split("\n").pop() ?? "{}") as { text?: string; engine?: string };
    const transcript = (stt.text ?? "").trim();
    if (!transcript) throw new Error("No speech found in the recording");

    const today = new Date().toISOString().slice(0, 10);
    const { extraction, engine } = await extract(transcript, today);
    await ref.update({
      status: "transcribed", transcript, extraction,
      sttEngine: `${stt.engine}@hub`, extractEngine: engine, error: null,
      updatedAt: FieldValue.serverTimestamp(),
    });
    logger.info("memo transcribed", { memoId, engine });
  } catch (e) {
    logger.error("memo failed", { memoId, err: String(e) });
    await ref.update({ status: "error", error: String((e as Error).message ?? e).slice(0, 300), updatedAt: FieldValue.serverTimestamp() });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
