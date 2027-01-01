# The Circuit engine: a reference for an implementation

What is known of the synth engine of Novation's Circuit and Circuit Tracks, block by block, each fact with its source, so the engine can be implemented on this computer (decision 155, #279) without guessing where a document answers.
The patch's bytes, fields, ranges and defaults are code already (`src/core/engines/circuit/`); this page says what each field does and how it sounds, which the code doesn't.
This computer plays a patch by writing it in cells from what this page knows (`cells.ts` and `curves.ts` there, decision [226](decisions/226-a-patch-of-another-engine-heard-as-a-rendition-in-cells.md)), each guess replaced there once measured.
Nothing here is run on hardware yet: the curves marked **measure** wait for #60.

## Sources

| Key | Source                                                                                                                                                                                                      | Standing                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| G   | Novation, Circuit Tracks Programmer's Reference Guide v3 (2022-10-19): fields, ranges, defaults, CCs and NRPNs (pp. 3–8), the patch's 340 bytes (pp. 13–15)                                                 | vendor, read                                |
| A   | Novation support, [Circuit and Circuit Tracks Synth Engine Explained](https://support.novationmusic.com/hc/en-gb/articles/4626313782674-Circuit-and-Circuit-Tracks-Synth-Engine-Explained), read 2026-12-12 | vendor, read                                |
| M   | Novation, [MiniNova User Guide, Synth menus: reference section](https://userguides.novationmusic.com/hc/en-gb/articles/29023680862738), read 2026-12-12                                                     | vendor, read; another product               |
| W   | [Web Tracks](https://webtracks.namirsab.dev), namirsab/circuit-tracks-tools `webapp/js/audio/synth.js` @ f064cee (MIT)                                                                                      | a fan's approximation, its curves unsourced |
| N   | NC Editor's value names (its Lua tables), as `fields.ts` holds them                                                                                                                                         | a tool's, read                              |

**Heritage.** A says the engine is based on the MiniNova's, with fewer controls.
M's defaults for the fields both have are G's exactly (amp envelope 2, 90, 127, 40; filter envelope 2, 75, 35, 45; envelope 3 10, 70, 64, 40; LFO rate 68; Q normalise 64; pre-FX and post-FX 0 dB), so M's times and curves are the best documented guess for the Circuit's where A and G are silent.
A fact taken from M below is marked M, and stays a guess until measured.

## Signal path

- Two oscillators, noise and the ring modulator (oscillator 1 × oscillator 2) are mixed (A), then pass the pre-FX level (−12 to +18 dB, A, M) into the filter's drive and the filter, then the amp envelope, then the patch's distortion, chorus or phaser, and EQ, then the post-FX level (−12 to +18 dB) (A; the order of distortion, chorus and EQ as W wires it, not documented).
- The filter's routing (G: normal, oscillator 1 bypassing it, oscillators 1 and 2 bypassing it): noise always passes the filter (A).
- Six voices of polyphony per synth (A); the track's delay and reverb sends and the master compressor are the project's, not the patch's (A).

## Oscillators (×2)

| Field       | Range (G)                        | What it does                                                                                                                              | Curve                                    |
| ----------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Wave        | 0–29, 30 waves (N names them)    | 14 analogue-style and 16 wavetables (A); which index is which past N's names is undocumented                                              | the wavetables' frames: **record** (#60) |
| PW index    | 0–127, centre 64 (M: −64 to +63) | a pulse wave's width; on a wavetable, its position across 9 frames (A)                                                                    | linear across the frames (A implies)     |
| Interpolate | 0–127, default 0 (M default 127) | how smoothly a wavetable's frames blend: 127 smoothest, 0 abrupt steps (A)                                                                | **measure**                              |
| V-sync      | 0–127                            | a virtual oscillator syncing it, adding harmonics; at multiples of 16 a transposition up the harmonic series, between them discordant (A) | multiples of 16 = harmonic n+1 (A)       |
| Density     | 0–127                            | up to 8 extra copies of the oscillator (A)                                                                                                | copies per value: **measure**            |
| Detune      | 0–127                            | spreads the density's copies (A)                                                                                                          | cents per value: **measure**             |
| Semitones   | 0–127, centre 64                 | ±64 semitones (M), +12 an octave (A)                                                                                                      | 1 semitone a step                        |
| Cents       | 0–127, centre 64                 | ±50 cents (A, M)                                                                                                                          | about 0.78 cent a step                   |
| Bend range  | 52–76, centre 64                 | ±12 semitones of the pitch wheel (M)                                                                                                      | 1 semitone a step                        |

M's oscillator has more than G's (hardness, drift, phase, a fixed note); the Circuit holds none of them in its patch.

## Mixer

| Field               | Range (G)        | What it does                                                                 |
| ------------------- | ---------------- | ---------------------------------------------------------------------------- |
| Osc 1, Osc 2, Noise | 0–127            | each source's level (A); noise is white (M's other noise types are not in G) |
| Ring mod            | 0–127            | oscillator 1 × oscillator 2 (A)                                              |
| Pre FX, Post FX     | 52–82, centre 64 | −12 to +18 dB (A, M): 1 dB a step from 52 (G's 31 values over A's 30 dB)     |

## Filter

| Field             | Range (G)          | What it does                                                                                          | Curve                                                      |
| ----------------- | ------------------ | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Type              | 0–5                | low-pass 12 and 24 dB, band-pass 6/6 and 12/12 dB, high-pass 12 and 24 dB (G, A)                      | slopes as named                                            |
| Frequency         | 0–127, default 127 | cutoff for low- and high-pass, centre for band-pass (A)                                               | Hz per value: **measure** (W guesses 20 × 1000^(v/127) Hz) |
| Resonance         | 0–127              | a boost around the cutoff (A)                                                                         | **measure**                                                |
| Q normalise       | 0–127, default 64  | the width of the resonant peak (A)                                                                    | **measure**                                                |
| Tracking          | 0–127, default 127 | 127 follows the keyboard 1:1, 0 fixed (A)                                                             | linear between (A implies)                                 |
| Env 2 → freq      | 0–127, centre 64   | the filter envelope's depth and direction (A)                                                         | octaves at the ends: **measure** (W guesses ±5)            |
| Drive, Drive type | 0–127; 0–6         | before the filter (A): diode, valve, clipper, cross-over, rectifier, bit reducer, rate reducer (G, A) | each type's curve: **measure**                             |
| Routing           | 0–2                | normal, oscillator 1 bypasses, oscillators 1 and 2 bypass (G); noise always filtered (A)              |                                                            |

## Envelopes

| Field                                       | Range (G)        | What it does                                            | Times                                                                                                                        |
| ------------------------------------------- | ---------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Env 1 (amp) attack, decay, sustain, release | 0–127            | the voice's level (A)                                   | M: attack about 250 ms at 64 and over 20 s at 127; decay about 150 ms at 64; release about 360 ms at 64 and over 20 s at 127 |
| Env 2 (filter) the same                     | 0–127            | the filter's sweep (A)                                  | M: as the amp envelope's                                                                                                     |
| Velocity (env 1, env 2)                     | 0–127, centre 64 | how much velocity scales the envelope (A); M −64 to +63 | **measure**                                                                                                                  |
| Env 3 delay                                 | 0–127            | a wait before its attack                                | 127 is 10 s, about 85 is 1 s (A); M says 60–70 is 1 s                                                                        |
| Env 3 attack, decay, sustain, release       | 0–127            | a modulation source alone (A)                           | M: as the amp envelope's                                                                                                     |

M's envelopes have slopes, repeats and key tracking the Circuit's patch doesn't hold.

## LFOs (×2)

| Field                                                     | Range (G)                                                 | What it does                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Waveform                                                  | 0–37                                                      | sine, triangle, sawtooth, square, random S/H, time S/H, piano envelope, sequences 1–7, alternatives 1–8, then pitch sequences (chromatic, chromatic 16, major, major 7, minor 7, min arp 1 and 2, diminished, dec minor, minor 3rd, pedal, 4ths, 4ths ×12, 1625 major and minor, 2511) (G, A, N); a pitch sequence is chromatic at a mod depth of ±30 (A); the sequences' steps are undocumented (W guesses them) |
| Phase                                                     | 0–119                                                     | the start, in 3° steps, 0–357° (A, M)                                                                                                                                                                                                                                                                                                                                                                             |
| Slew                                                      | 0–127                                                     | softens the wave's edges (A)                                                                                                                                                                                                                                                                                                                                                                                      |
| Delay, delay sync                                         | 0–127; 0–35                                               | a wait before it starts, free or in beats (A)                                                                                                                                                                                                                                                                                                                                                                     |
| Rate, rate sync                                           | 0–127, default 68; 0–35                                   | 0 stops it, 40–70 suits most uses (A); synced rates lock to MIDI clock (A), their names `SYNC_RATES` (N); Hz per value: **measure** (W guesses 0.05 × 600^(v/127) Hz)                                                                                                                                                                                                                                             |
| One shot, key sync, common sync, delay trigger, fade mode | live only (G: NRPN 0:122 and 0:123, no byte of their own) | one cycle; free or key sync, the phase its start; voices phase-locked; single (legato, mono only) or multi trigger; fade in, fade out, gate in, gate out (A)                                                                                                                                                                                                                                                      |

## Mod matrix (20 slots)

- Each slot multiplies two sources and scales them by its depth; slots add (A).
- Sources (G, N): direct, velocity, keyboard, LFO 1 and 2 (unipolar and bipolar), envelopes 1, 2 and 3; three values (1–3) are named by nothing read.
- Destinations (G, N): pitch of both oscillators or each, each's V-sync and index, each's level, noise and ring mod levels, filter drive, frequency and resonance, LFO 1 and 2 rate, amp and filter envelope decay.
- Depth 0–127, centre 64 (G); M −64 to +63. G's NRPNs reach slots 1–12 while a synth plays; slots 13–20 go only with the whole patch.

## Macros (8)

- Each macro turns up to four destinations, each over its own start and end with a depth (G); its settings stay with the patch outside Components (A).
- Destinations: 71 (`MACRO_DESTINATIONS`, N), from portamento and post-FX level through every oscillator, mixer, filter, envelope and LFO field to the effects and the twenty mod slots' depths.
- How a macro combines with the field's own value is undocumented; W adds it to the base value over a full swing of ±126 (a guess).

## Effects

| Field                                                     | Range (G)                  | What it does                                                                                    |
| --------------------------------------------------------- | -------------------------- | ----------------------------------------------------------------------------------------------- |
| Distortion, type, comp                                    | 0–127; 0–6; 0–127          | the patch's own distortion, the drive's seven types (A); comp acts on diode and valve alone (A) |
| Chorus, type, rate, rate sync, feedback, mod depth, delay | 0–127; chorus or phaser; … | a phaser needs more feedback, a negative feedback inverts the phase (A)                         |
| EQ bass, mid, treble gain                                 | 0–127, centre 64           | ±12 dB (A, M)                                                                                   |
| EQ bass frequency                                         | 0–127, default 64          | low shelf, 12 dB an octave: 0 about 140 Hz, 64 about 500 Hz, 127 about 880 Hz (A, M)            |
| EQ mid frequency                                          | 0–127, default 64          | a bell: 0 440 Hz, 64 about 1.2 kHz, 127 2.2 kHz (A, M)                                          |
| EQ treble frequency                                       | 0–127, default 125         | high shelf, 12 dB an octave: 0 about 650 Hz, 64 about 2 kHz, 127 about 4.4 kHz (A, M)           |

## Voice

| Field      | Range (G)                   | What it does                                                                                                            |
| ---------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Polyphony  | mono, mono auto-glide, poly | mono plays the last note; auto-glide glides only when played legato; poly up to six notes, a repeated note stacking (A) |
| Portamento | 0–127                       | off at 0, its time above (A); M: 115 is about 1 s                                                                       |
| Pre-glide  | 52–76, centre 64            | a glide from ±12 semitones, before portamento (A)                                                                       |
| Octave     | 58–69, centre 64            | the keyboard's octave (A)                                                                                               |

## Left to measure on hardware (#60)

In the order an implementation needs them, each a recording of one field swept with the rest at the initial patch:

1. Filter frequency to Hz, at each type, with tracking at 0.
2. The amp envelope's attack, decay and release to seconds at 0, 32, 64, 96 and 127 (checking M's).
3. Resonance and Q normalise: the peak's height and width.
4. Env 2 → freq: octaves at 0 and 127.
5. LFO rate to Hz.
6. The 16 wavetables, 9 frames each, and the analogue waves' shapes.
7. Density and detune: copies and cents.
8. Drive and distortion: each type's curve.
9. The LFO sequences' steps.
10. How a macro combines with its field.
