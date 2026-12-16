"""Transcribe one audio file with faster-whisper (small.en, CPU int8).

Usage: transcribe.py <audio file>   -> prints JSON {"text": ..., "engine": ...}
Same decode + model settings as the field CRM's voice-memo worker.
"""
import json, os, subprocess, sys

import numpy as np
from faster_whisper import WhisperModel

MODEL = os.environ.get("WHISPER_MODEL", "small.en")
FFMPEG = os.environ.get("FFMPEG", os.path.expanduser("~/.local/bin/ffmpeg"))


def main(path: str) -> None:
    out = subprocess.run(
        [FFMPEG, "-nostdin", "-loglevel", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
        capture_output=True, check=False,
    )
    if out.returncode != 0:
        raise SystemExit(f"ffmpeg decode failed: {out.stderr.decode(errors='replace')[:200]}")
    pcm = np.frombuffer(out.stdout, dtype=np.int16).astype(np.float32) / 32768.0
    model = WhisperModel(MODEL, device="cpu", compute_type="int8", cpu_threads=2)
    segments, _ = model.transcribe(pcm, language="en", vad_filter=True, beam_size=5)
    text = " ".join(s.text.strip() for s in segments).strip()
    print(json.dumps({"text": text, "engine": f"faster-whisper:{MODEL}"}))


if __name__ == "__main__":
    main(sys.argv[1])
