// Generates the app's sound into src/sounds/. Run with `pnpm sounds`; the .snd file is committed,
// so this only needs running again when the sound is changed.
//
// A .snd file is what the firmware's own converter (scripts/audio.py in busybar-firmware) produces:
// raw signed 16-bit little-endian PCM, mono, 44100 Hz, no header.

import { mkdirSync, writeFileSync } from "node:fs";

const RATE = 44100;
const OUT = new URL("../src/sounds/", import.meta.url);

/** Ramp at both ends of a tone, so it does not click. */
const EDGE_S = 0.008;

/** The amplifier takes a moment to wake up, and would swallow the start of a short sound. */
const LEAD_IN_S = 0.12;

function silence(seconds) {
  return new Array(Math.round(seconds * RATE)).fill(0);
}

/** A tone that fades out after its attack, like a small bell. */
function chime(hz, seconds, volume = 0.6) {
  const count = Math.round(seconds * RATE);
  const edge = Math.round(EDGE_S * RATE);
  const samples = [];

  for (let i = 0; i < count; i++) {
    const envelope = Math.min(1, i / edge, (count - 1 - i) / edge) * Math.exp((-3 * i) / count);
    samples.push(Math.sin((2 * Math.PI * hz * i) / RATE) * volume * envelope);
  }

  return samples;
}

function write(name, parts) {
  const samples = [silence(LEAD_IN_S), ...parts].flat();
  const pcm = Buffer.alloc(samples.length * 2);

  samples.forEach((sample, i) => pcm.writeInt16LE(Math.round(sample * 32767), i * 2));

  writeFileSync(new URL(name, OUT), pcm);
  console.log(`${name}: ${(samples.length / RATE).toFixed(2)} s, ${pcm.length} bytes`);
}

mkdirSync(OUT, { recursive: true });

// The bar's small speaker barely plays anything under 400 Hz: both notes are well above.

// A new activity came in: two bright notes going up, a fourth apart. Short and friendly.
write("activity.snd", [chime(1175, 0.14), chime(1568, 0.4)]);

// A new activity with a personal record: a quick arpeggio up, the top note held. Clearly more than the chime.
write("record.snd", [chime(1175, 0.1), chime(1568, 0.1), chime(1976, 0.1), chime(2349, 0.55)]);
