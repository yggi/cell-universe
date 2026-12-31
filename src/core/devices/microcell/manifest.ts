/**
 * microcell's manifests as its firmware writes them (decision 157): every control, its engines and its program banks,
 * declared once in each device's `src/controls.h` in yggi/microcell and served by the device over SysEx. Kept byte for
 * byte in `manifests.json`, one build a device (its board there), so the hash a unit says in its hello is compared with
 * it (`manifestHash`). `tools/microcell/manifests.ts` writes that file from the manifests microcell's CI publishes on its
 * Pages, each entry naming the commit and the address it was read at; the nightly workflow `microcell-manifests` opens a
 * pull request when one changed. Pure.
 */
import MANIFESTS_FILE from './manifests.json';

/** A device's manifest as kept: the build it was read from, its hash (FNV-1a, hex) and its text. */
export interface KeptManifest {
  readonly board: string;
  readonly version: string;
  readonly commit: string;
  readonly hash: string;
  readonly seen: string;
  readonly text: string;
}

/** The manifests kept, by device id (`manifests.json`). */
export const MANIFESTS: Readonly<Record<'chromafield' | 'chipcell' | 'soundpal' | 'companion' | 'fifth' | 'protocell', KeptManifest>> = MANIFESTS_FILE.manifests;

/** A control as the manifest declares it (yggi/microcell `docs/control-protocol.md`). */
export interface ManifestControl {
  readonly id: string;
  readonly label: string;
  readonly group: string;
  /** `device`, or the engine it belongs to. */
  readonly scope: string;
  readonly type: 'float' | 'int' | 'bool' | 'enum' | 'trigger';
  readonly lo: number;
  readonly hi: number;
  readonly def: number;
  /** Its pinned 14-bit NRPN, 0–16383 on the wire over [lo, hi]. */
  readonly nrpn?: number;
  /** Its default performance CC on a content channel. */
  readonly cc?: number;
  readonly unit?: string;
  readonly options?: readonly string[];
  readonly preset?: boolean;
  readonly persist?: boolean;
  readonly reboot?: boolean;
  readonly hidden?: boolean;
}

export interface ManifestEngine {
  readonly id: string;
  readonly label: string;
  readonly bank: number;
  readonly factory: readonly string[];
}

/** A signal an input module publishes (yggi/microcell `route/decl.h`): a pad, an axis, a button, an encoder's turn. */
export interface ManifestInput {
  readonly id: string;
  readonly label: string;
  readonly kind: 'unipolar' | 'bipolar' | 'gate' | 'relative' | 'pad';
}

/** Where a route sends an input: a control, or a MIDI message out of the device. */
export type RouteTarget = 'control' | 'mod' | 'cc' | 'cc_relative' | 'nrpn' | 'bend' | 'note' | 'poly_pressure' | 'channel_pressure';

/**
 * A route as the manifest writes it: its source by the input's id; a control route its control by id (and its NRPN as
 * `number`), a MIDI route its channel; `signal` the note the device gives a pad; `curve` and `amount` only off linear.
 */
export interface ManifestRoute {
  readonly source: string;
  readonly target: RouteTarget;
  readonly channel?: number;
  readonly number?: number | 'signal';
  readonly control?: string;
  readonly lo: number;
  readonly hi: number;
  readonly curve?: 'lin' | 'exp' | 'log' | 's';
  readonly amount?: number;
  readonly on?: boolean;
}

/**
 * What a device that keeps pieces of cells takes (decision 192): what it plays, the bytecode and dictionary it reads (hex),
 * the highest profile, the voices an instrument may have, and its slots, programs `first` to `last` of `bank`.
 */
export interface ManifestCells {
  readonly plays: readonly string[];
  readonly bytecode: number;
  readonly dictionary: string;
  readonly profile: number;
  readonly voices: number;
  readonly bank: number;
  readonly first: number;
  readonly last: number;
  /**
   * Its processors of events' slots, where it has them: `own` + k the firmware's behind a processor control's option k, read
   * only; `channel` + n what a host sent for channel n, the last option.
   */
  readonly processors?: { readonly own: number; readonly channel: number };
  /**
   * A chain of processors of cells before each of its parts' gear, where it runs them (decision 217; fifth, a track's):
   * `links` in a row, each chosen by the control `control` names, `{track}` and `{link}` counted from 1, as the slot of a
   * piece sent (0 none).
   */
  readonly chains?: { readonly links: number; readonly control: string };
  /** Its whole plays (decision 206), where it keeps any: `count` slots from `slot` + 1, each up to `parts` parts, one chosen by the control named. */
  readonly wholes?: { readonly slot: number; readonly count: number; readonly parts: number; readonly control: string };
}

/** The files it keeps on a card and gives by path (decision 218): the folders they are in, and the largest one's bytes. */
export interface ManifestFiles {
  readonly folders: readonly string[];
  readonly largest: number;
}

/** Something the whole mix passes, by the controls that set it. */
export interface ManifestStageEffect {
  readonly id: string;
  readonly label: string;
  readonly sub?: string;
  readonly controls: readonly string[];
}

/**
 * What is inside the device, as its firmware declares it (decision 199; yggi/microcell `docs/control-protocol.md`): its
 * sources (`stream` the jack's, none for its own pins), its parts, up to `at_once` of them with an instrument, what the
 * mix passes and the streams it is heard on. Controls, engines and sources by id.
 */
export interface ManifestStage {
  readonly sources: readonly { readonly id: string; readonly label: string; readonly sub?: string; readonly stream?: string }[];
  readonly parts: readonly {
    readonly id: string;
    readonly label: string;
    readonly note?: string;
    readonly channel: number;
    readonly from: readonly string[];
    readonly engine: string;
    readonly program: string;
    /** The program that means no instrument of its own. */
    readonly none?: number;
    readonly level?: string;
    readonly pan?: string;
    /** The control that chooses the processor its notes pass first, its first option none. */
    readonly processor?: string;
    /** The controls that set how it is handed the keys held. */
    readonly processing?: readonly string[];
  }[];
  readonly at_once: number;
  readonly main: readonly ManifestStageEffect[];
  readonly to: readonly string[];
}

export interface Manifest {
  readonly protocol: number;
  readonly device: string;
  readonly label: string;
  readonly version: string;
  readonly snapshots: { readonly bank: number; readonly slots: number; readonly storable: boolean };
  readonly engines: readonly ManifestEngine[];
  readonly controls: readonly ManifestControl[];
  /** A device with input modules: the signals they publish, in their fixed order (a route names its source by index). */
  readonly inputs?: readonly ManifestInput[];
  /** Its default routes, the firmware's; a host may have edited the live ones (SysEx 30). */
  readonly routes?: readonly ManifestRoute[];
  /** The pieces of cells it takes from a host, and its slots for them (decision 192). */
  readonly cells?: ManifestCells;
  /** The files it gives by path (decision 218). */
  readonly files?: ManifestFiles;
  /** What is inside it (decision 199); none in a firmware that doesn't say. */
  readonly stage?: ManifestStage;
  /**
   * The faces it draws (decision 171): `face`, in this app's DeviceFace shape, its controls bound by NRPN; read as the
   * vendor's document (`layout.ts`), never trusted to stand.
   */
  readonly layouts?: { readonly face?: unknown };
}

/** ChromaField's manifest: its text, as the firmware writes it, what its hash is of (the ESP32-S3 build's: the C3's pins differ). */
export const CHROMAFIELD_MANIFEST_TEXT: string = MANIFESTS.chromafield.text;

export const CHROMAFIELD_MANIFEST = JSON.parse(CHROMAFIELD_MANIFEST_TEXT) as Manifest;

export const MICROCELL_COMMIT: string = MANIFESTS.chromafield.commit;

/**
 * ChipCell's manifest (decision 157), as its firmware writes it: a four-voice chip synth, its engines `chip_melody` and
 * `chip_rhythm` (yggi/microcell#2; the ESP32-S3 build's pin defaults: the C3's differ, and so does its hash).
 */
export const CHIPCELL_MANIFEST_TEXT: string = MANIFESTS.chipcell.text;

export const CHIPCELL_MANIFEST = JSON.parse(CHIPCELL_MANIFEST_TEXT) as Manifest;

export const CHIPCELL_COMMIT: string = MANIFESTS.chipcell.commit;

/**
 * SoundPal's manifest (decision 159): a handheld of five touch pads, a joystick and an encoder playing the chip
 * synth's engines, and the inputs and default routes that make it a controller (yggi/microcell#6; one build, the ESP32-S3
 * Super Mini's).
 */
export const SOUNDPAL_MANIFEST_TEXT: string = MANIFESTS.soundpal.text;

export const SOUNDPAL_MANIFEST = JSON.parse(SOUNDPAL_MANIFEST_TEXT) as Manifest;

export const SOUNDPAL_COMMIT: string = MANIFESTS.soundpal.commit;

/**
 * Companion's manifest (decision 170): an AtomS3R between a Launchkey Mini MK4 and its gear, an eight-track sequencer, the
 * keys' transposition, the SAM2695's master effects, the Circuit Tracks' filter, a Cells loop and the L6max's strips; no
 * engines, no programs (yggi/microcell#17, the tracks' tone controls from #45; one build, the AtomS3R's).
 */
export const COMPANION_MANIFEST_TEXT: string = MANIFESTS.companion.text;

export const COMPANION_MANIFEST = JSON.parse(COMPANION_MANIFEST_TEXT) as Manifest;

export const COMPANION_COMMIT: string = MANIFESTS.companion.commit;

/**
 * fifth's manifest (decision 171): an M5Stack Tab5 running companion's engine (the brain: clock, eight tracks, keys, the
 * Cells loop, the SAM2695, the Circuit Tracks' filter, the L6max's strips) at companion's NRPNs, and the face its screen
 * draws (its `layouts/face.json`), under `layouts` (yggi/microcell#34 onwards; the Tab5 build, P4 v1.x).
 */
export const FIFTH_MANIFEST_TEXT: string = MANIFESTS.fifth.text;

export const FIFTH_MANIFEST = JSON.parse(FIFTH_MANIFEST_TEXT) as Manifest;

export const FIFTH_COMMIT: string = MANIFESTS.fifth.commit;

/**
 * protocell's manifest (decision 192): microcell's reference device, an ESP32-S3-Zero and an I2S amplifier playing one
 * instrument of cells at a time, eight built in and 120 slots for those sent from here (yggi/microcell#152, #153).
 */
export const PROTOCELL_MANIFEST_TEXT: string = MANIFESTS.protocell.text;

export const PROTOCELL_MANIFEST = JSON.parse(PROTOCELL_MANIFEST_TEXT) as Manifest;

export const PROTOCELL_COMMIT: string = MANIFESTS.protocell.commit;
