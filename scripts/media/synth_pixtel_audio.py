#!/usr/bin/env python3
"""
PIXTEL v4.4.4 — Authentic 16-Bit Chiptune BGM + Real SFX Mixer.

Parses BGM_TRACKS directly from src/audio/bgmSequencer.ts (town, meadow, boss,
quartz, login, create), synthesizes band-limited 44.1kHz stereo chiptune beds,
and mixes real public/sfx/*.ogg clips via ffmpeg at exact scene cue timestamps
for:
  - trailer_16x9.wav        (YouTube 16:9 Trailer)
  - demo_16x9.wav           (README / docs gameplay-demo.mp4)
  - short_puzzles_9x16.wav  (9:16 Co-op Puzzles & Obby Short)
  - short_community_9x16.wav(9:16 Community & Cosmetics Short)
"""

from __future__ import annotations

import argparse
import array
import json
import math
import re
import subprocess
import wave
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
BGM_SOURCE = REPO_ROOT / "src" / "audio" / "bgmSequencer.ts"
SFX_DIR = REPO_ROOT / "public" / "sfx"

SAMPLE_RATE = 44100


def midi_to_hz(midi: int) -> float:
    return 440.0 * (2.0 ** ((midi - 69) / 12.0))


def parse_bgm_tracks(source_path: Path = BGM_SOURCE) -> dict[str, dict[str, Any]]:
    """Extracts BGM_TRACKS verbatim from src/audio/bgmSequencer.ts."""
    text = source_path.read_text(encoding="utf-8")
    m = re.search(r"export const BGM_TRACKS:\s*Record<[^>]+>\s*=\s*\{(.*?)\n\};", text, re.S)
    if not m:
        raise RuntimeError(f"Could not locate BGM_TRACKS in {source_path}")
    block = m.group(1)

    track_re = re.compile(
        r"(\w+):\s*\{\s*"
        r"id:\s*\"([^\"]+)\",\s*"
        r"label:\s*\"([^\"]+)\",\s*"
        r"bpm:\s*(\d+(?:\.\d+)?),\s*"
        r"leadWave:\s*\"(\w+)\",\s*"
        r"bassWave:\s*\"(\w+)\",\s*"
        r"leadNotes:\s*\[([^\]]+)\],\s*"
        r"bassNotes:\s*\[([^\]]+)\],\s*"
        r"leadGain:\s*(\d+(?:\.\d+)?),\s*"
        r"bassGain:\s*(\d+(?:\.\d+)?),?",
        re.S,
    )
    tracks: dict[str, dict[str, Any]] = {}
    for tm in track_re.finditer(block):
        key = tm.group(1)
        lead_notes = [int(x.strip()) for x in tm.group(7).split(",") if x.strip()]
        bass_notes = [int(x.strip()) for x in tm.group(8).split(",") if x.strip()]
        tracks[key] = {
            "id": tm.group(2),
            "label": tm.group(3),
            "bpm": float(tm.group(4)),
            "leadWave": tm.group(5),
            "bassWave": tm.group(6),
            "leadNotes": lead_notes,
            "bassNotes": bass_notes,
            "leadGain": float(tm.group(9)),
            "bassGain": float(tm.group(10)),
        }
    if not tracks:
        raise RuntimeError("Parsed zero tracks from BGM_TRACKS")
    return tracks


def _render_voice_samples(
    freq: float,
    wave_type: str,
    gain_amt: float,
    dur_sec: float,
    sample_rate: int = SAMPLE_RATE,
) -> list[float]:
    """Band-limited 16-bit oscillator matching WebAudio envelope in bgmSequencer.ts."""
    total_samples = max(1, int(round((dur_sec + 0.025) * sample_rate)))
    attack_samples = max(1, int(round(0.014 * sample_rate)))
    decay_samples = max(1, int(round(dur_sec * sample_rate)) - attack_samples)
    nyquist_cap = 15500.0
    two_pi_f = 2.0 * math.pi * freq / sample_rate

    # Precompute harmonics for square / sawtooth to avoid aliasing grit
    harmonics: list[tuple[int, float]] = []
    if wave_type == "square":
        max_h = max(1, min(11, int(nyquist_cap / max(20.0, freq))))
        for k in range(1, max_h + 1, 2):
            harmonics.append((k, (4.0 / math.pi) / k))
    elif wave_type == "sawtooth":
        max_h = max(1, min(14, int(nyquist_cap / max(20.0, freq))))
        for k in range(1, max_h + 1):
            sign = -1.0 if (k % 2 == 1) else 1.0
            harmonics.append((k, sign * (2.0 / math.pi) / k))

    out = [0.0] * total_samples
    for n in range(total_samples):
        if n < attack_samples:
            # Smooth rise from near-zero to gain_amt
            t = n / attack_samples
            env = gain_amt * (0.04 + 0.96 * t)
        elif n < attack_samples + decay_samples:
            t = (n - attack_samples) / decay_samples
            # Exponential decay matching WebAudio exponentialRampToValueAtTime
            env = gain_amt * (0.002 ** t)
        else:
            # Tail fade-out to zero (zero clicks)
            rem = total_samples - (attack_samples + decay_samples)
            t = (n - (attack_samples + decay_samples)) / max(1, rem)
            env = gain_amt * 0.002 * max(0.0, 1.0 - t)

        phase_rad = n * two_pi_f
        if wave_type == "sine":
            val = math.sin(phase_rad)
        elif wave_type == "triangle":
            cyc = (n * freq / sample_rate) % 1.0
            val = 4.0 * abs(cyc - 0.5) - 1.0
        elif harmonics:
            val = 0.0
            for k, amp in harmonics:
                val += amp * math.sin(phase_rad * k)
        else:
            val = math.sin(phase_rad)

        out[n] = val * env
    return out


def synthesize_loop_bar(track: dict[str, Any], sample_rate: int = SAMPLE_RATE) -> tuple[list[float], list[float]]:
    """Synthesizes one full 16-step bar of a PIXTEL BGM track in stereo."""
    bpm = float(track["bpm"])
    step_sec = (60.0 / bpm) / 2.0
    lead_notes: list[int] = track["leadNotes"]
    bass_notes: list[int] = track["bassNotes"]
    n_steps = len(lead_notes)
    bar_samples = int(round(n_steps * step_sec * sample_rate))

    # Scale relative gains cleanly up to rich mastering headroom (preserving exact lead/bass ratio)
    max_g = max(float(track["leadGain"]), float(track["bassGain"]), 0.01)
    norm_scale = 0.48 / max_g
    lead_gain = float(track["leadGain"]) * norm_scale
    bass_gain = float(track["bassGain"]) * norm_scale

    # Render slightly past bar boundary and wrap tail cleanly so loops have zero seam clicks
    buf_l = [0.0] * bar_samples
    buf_r = [0.0] * bar_samples

    for idx in range(n_steps):
        start_sample = int(round(idx * step_sec * sample_rate))
        lm = lead_notes[idx]
        if lm > 0:
            samples = _render_voice_samples(
                midi_to_hz(lm),
                track["leadWave"],
                lead_gain,
                step_sec * 0.85,
                sample_rate,
            )
            for j, s in enumerate(samples):
                pos = (start_sample + j) % bar_samples
                # Subtle stereo lead presence
                buf_l[pos] += s * 0.94
                buf_r[pos] += s * 1.04

        bm = bass_notes[idx]
        if bm > 0:
            samples = _render_voice_samples(
                midi_to_hz(bm),
                track["bassWave"],
                bass_gain,
                step_sec * 0.92,
                sample_rate,
            )
            for j, s in enumerate(samples):
                pos = (start_sample + j) % bar_samples
                buf_l[pos] += s * 1.03
                buf_r[pos] += s * 0.95

    # Subtle 16-bit room echo (115ms tap, -15dB) wrapped across bar for cohesive studio warmth
    echo_delay = int(round(0.115 * sample_rate))
    echo_l = [0.0] * bar_samples
    echo_r = [0.0] * bar_samples
    for i in range(bar_samples):
        src_i = (i - echo_delay) % bar_samples
        echo_l[i] = buf_l[i] + buf_r[src_i] * 0.16
        echo_r[i] = buf_r[i] + buf_l[src_i] * 0.16

    return echo_l, echo_r


def write_track_wav(track: dict[str, Any], out_path: Path, min_duration_sec: float = 28.0) -> Path:
    """Writes a stereo 16-bit 44.1kHz WAV looped to at least min_duration_sec."""
    bar_l, bar_r = synthesize_loop_bar(track, SAMPLE_RATE)
    bar_len = len(bar_l)
    target_samples = int(round(min_duration_sec * SAMPLE_RATE))
    repeats = max(1, math.ceil(target_samples / max(1, bar_len)))

    peak = max(max(abs(x) for x in bar_l), max(abs(x) for x in bar_r), 1e-6)
    master = min(1.0, 0.78 / peak)

    interleaved = array.array("h")
    bar_pcm = array.array("h")
    for i in range(bar_len):
        lv = max(-32767, min(32767, int(round(bar_l[i] * master * 32767))))
        rv = max(-32767, min(32767, int(round(bar_r[i] * master * 32767))))
        bar_pcm.append(lv)
        bar_pcm.append(rv)

    for _ in range(repeats):
        interleaved.extend(bar_pcm)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(interleaved.tobytes())
    return out_path


def default_cues() -> dict[str, Any]:
    """Fallback timeline matching the 6-act trailer (~52s) and two 9:16 shorts (~25s)."""
    return {
        "trailer_16x9": {
            "duration": 52.0,
            "bgm_segments": [
                {"track": "meadow", "duration": 8.0},
                {"track": "boss", "duration": 12.0},
                {"track": "quartz", "duration": 12.0},
                {"track": "town", "duration": 22.0},
            ],
            "sfx": [
                {"file": "waypoint_chime.ogg", "at": 2.2, "vol": 0.95},
                {"file": "boss_roar_warden.ogg", "at": 8.4, "vol": 1.00},
                {"file": "coop_ping.ogg", "at": 13.8, "vol": 0.85},
                {"file": "chest_open.ogg", "at": 18.2, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": 20.6, "vol": 0.90},
                {"file": "waypoint_chime.ogg", "at": 25.0, "vol": 0.90},
                {"file": "chest_open.ogg", "at": 30.2, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": 33.4, "vol": 0.85},
                {"file": "chest_open.ogg", "at": 36.2, "vol": 0.90},
                {"file": "forge_anvil.ogg", "at": 41.2, "vol": 0.95},
                {"file": "waypoint_chime.ogg", "at": 48.5, "vol": 0.90},
            ],
        },
        "demo_16x9": {
            "duration": 52.0,
            "bgm_segments": [
                {"track": "meadow", "duration": 8.0},
                {"track": "boss", "duration": 12.0},
                {"track": "quartz", "duration": 12.0},
                {"track": "town", "duration": 22.0},
            ],
            "sfx": [
                {"file": "waypoint_chime.ogg", "at": 2.2, "vol": 0.95},
                {"file": "boss_roar_warden.ogg", "at": 8.4, "vol": 1.00},
                {"file": "coop_ping.ogg", "at": 13.8, "vol": 0.85},
                {"file": "chest_open.ogg", "at": 18.2, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": 20.6, "vol": 0.90},
                {"file": "waypoint_chime.ogg", "at": 25.0, "vol": 0.90},
                {"file": "chest_open.ogg", "at": 30.2, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": 33.4, "vol": 0.85},
                {"file": "chest_open.ogg", "at": 36.2, "vol": 0.90},
                {"file": "forge_anvil.ogg", "at": 41.2, "vol": 0.95},
                {"file": "waypoint_chime.ogg", "at": 48.5, "vol": 0.90},
            ],
        },
        "short_puzzles_9x16": {
            "duration": 25.0,
            "bgm_segments": [
                {"track": "quartz", "duration": 13.5},
                {"track": "meadow", "duration": 13.0},
            ],
            "sfx": [
                {"file": "coop_ping.ogg", "at": 1.2, "vol": 0.95},
                {"file": "waypoint_chime.ogg", "at": 7.5, "vol": 0.95},
                {"file": "coop_ping.ogg", "at": 14.2, "vol": 0.85},
                {"file": "chest_open.ogg", "at": 21.0, "vol": 1.00},
                {"file": "waypoint_chime.ogg", "at": 23.0, "vol": 0.90},
            ],
        },
        "short_community_9x16": {
            "duration": 25.0,
            "bgm_segments": [
                {"track": "town", "duration": 26.5},
            ],
            "sfx": [
                {"file": "coop_ping.ogg", "at": 2.4, "vol": 0.90},
                {"file": "chest_open.ogg", "at": 6.2, "vol": 0.95},
                {"file": "forge_anvil.ogg", "at": 13.0, "vol": 0.95},
                {"file": "waypoint_chime.ogg", "at": 22.0, "vol": 0.95},
            ],
        },
    }


def mix_audio_timeline(
    name: str,
    spec: dict[str, Any],
    bgm_wavs: dict[str, Path],
    out_wav: Path,
) -> None:
    """Sequences BGM beds with crossfades and mixes public/sfx/*.ogg cues via ffmpeg."""
    total_dur = float(spec["duration"])
    segments: list[dict[str, Any]] = spec["bgm_segments"]
    sfx_events: list[dict[str, Any]] = spec.get("sfx", [])

    # Step 1: Build continuous crossfaded BGM bed
    bgm_bed = out_wav.parent / f"_{name}_bgm_bed.wav"
    cmd_bgm: list[str] = ["ffmpeg", "-y"]
    for seg in segments:
        trk = seg["track"]
        dur = float(seg["duration"]) + 0.6  # extra overlap pad for acrossfade
        cmd_bgm.extend(["-t", f"{dur:.3f}", "-i", str(bgm_wavs[trk])])

    if len(segments) == 1:
        seg_dur = total_dur
        fc = f"[0:a]aresample={SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:{seg_dur:.3f},volume=0.68[out]"
    else:
        chains: list[str] = []
        for idx in range(len(segments)):
            chains.append(f"[{idx}:a]aresample={SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo[s{idx}]")
        cur = "s0"
        for idx in range(1, len(segments)):
            nxt = f"m{idx}"
            chains.append(f"[{cur}][s{idx}]acrossfade=d=0.45:c1=tri:c2=tri[{nxt}]")
            cur = nxt
        chains.append(f"[{cur}]atrim=0:{total_dur:.3f},volume=0.68[out]")
        fc = ";".join(chains)

    cmd_bgm.extend(["-filter_complex", fc, "-map", "[out]", "-c:a", "pcm_s16le", str(bgm_bed)])
    subprocess.run(cmd_bgm, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)

    # Step 2: Mix real public/sfx/*.ogg clips onto BGM bed with normalize=0 + alimiter
    valid_sfx = [
        ev for ev in sfx_events
        if (SFX_DIR / ev["file"]).is_file() and 0.0 <= float(ev["at"]) < total_dur - 0.15
    ]

    if not valid_sfx:
        fade_out_st = max(0.2, total_dur - 0.8)
        subprocess.run(
            [
                "ffmpeg", "-y", "-i", str(bgm_bed),
                "-af", f"afade=t=in:st=0:d=0.25,afade=t=out:st={fade_out_st:.3f}:d=0.80,alimiter=limit=0.92",
                "-c:a", "pcm_s16le", str(out_wav),
            ],
            check=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        return

    cmd_mix: list[str] = ["ffmpeg", "-y", "-i", str(bgm_bed)]
    for ev in valid_sfx:
        cmd_mix.extend(["-i", str(SFX_DIR / ev["file"])])

    mix_chains: list[str] = [
        f"[0:a]aresample={SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo[bed]"
    ]
    mix_labels = ["[bed]"]
    for i, ev in enumerate(valid_sfx, start=1):
        delay_ms = max(0, int(round(float(ev["at"]) * 1000.0)))
        vol = float(ev.get("vol", 0.9))
        lbl = f"fx{i}"
        mix_chains.append(
            f"[{i}:a]aresample={SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"volume={vol:.2f},adelay={delay_ms}|{delay_ms}[{lbl}]"
        )
        mix_labels.append(f"[{lbl}]")

    fade_out_st = max(0.2, total_dur - 0.8)
    mix_chains.append(
        f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=first:dropout_transition=0:normalize=0,"
        f"afade=t=in:st=0:d=0.25,afade=t=out:st={fade_out_st:.3f}:d=0.80,"
        f"alimiter=limit=0.92[final]"
    )

    cmd_mix.extend([
        "-filter_complex", ";".join(mix_chains),
        "-map", "[final]",
        "-t", f"{total_dur:.3f}",
        "-c:a", "pcm_s16le",
        str(out_wav),
    ])
    subprocess.run(cmd_mix, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)


def verify_audio_levels(wav_path: Path) -> tuple[float, float]:
    res = subprocess.run(
        ["ffmpeg", "-i", str(wav_path), "-af", "volumedetect", "-f", "null", "-"],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    mean_m = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", res.stderr)
    max_m = re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", res.stderr)
    mean_db = float(mean_m.group(1)) if mean_m else -99.0
    max_db = float(max_m.group(1)) if max_m else -99.0
    if mean_db <= -45.0 or max_db <= -20.0:
        raise RuntimeError(f"Audio too quiet in {wav_path}: mean={mean_db} dB, max={max_db} dB")
    return mean_db, max_db


def main() -> None:
    parser = argparse.ArgumentParser(description="Synthesize PIXTEL 16-bit BGM + SFX audio tracks.")
    parser.add_argument("--cues", type=Path, default=None, help="Optional JSON cues file from record_promo_suite.py")
    parser.add_argument("--out-dir", type=Path, default=Path("/tmp/pixtel_media_audio"))
    args = parser.parse_args()

    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    tracks = parse_bgm_tracks()
    bgm_wavs: dict[str, Path] = {}
    for tid in ("town", "meadow", "boss", "quartz", "login", "create"):
        if tid in tracks:
            wav_p = out_dir / f"bgm_{tid}.wav"
            write_track_wav(tracks[tid], wav_p, min_duration_sec=36.0)
            bgm_wavs[tid] = wav_p

    cues = json.loads(args.cues.read_text(encoding="utf-8")) if args.cues and args.cues.is_file() else default_cues()

    for mix_name, spec in cues.items():
        out_wav = out_dir / f"{mix_name}.wav"
        mix_audio_timeline(mix_name, spec, bgm_wavs, out_wav)
        mean_db, max_db = verify_audio_levels(out_wav)
        print(f"[audio] {out_wav.name}: mean={mean_db:.1f} dB, max={max_db:.1f} dB")


if __name__ == "__main__":
    main()
