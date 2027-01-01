// Devices running yggi/microcell firmware (decision 157): the family, ChromaField, ChipCell, SoundPal, Companion, fifth and protocell its models
// (`driver.ts`), their manifests as kept here (`manifest.ts`), the parameters read from them (`parameters.ts`), the
// inputs and routes of a model with input modules (`routes.ts`, decision 159), the control protocol (`protocol.ts`) and
// their models (`model.ts`), how a model's inputs stand and its bare pins (`inputs.ts`, decision 195); their releases on microcell's Pages (`feed.ts`) and an update sent over SysEx (`update.ts`,
// decision 161); a face a model's manifest carries (`layout.ts`, decision 171) and its sets read (`set.ts`);
// the pieces of cells a model keeps in its slots (`cells.ts`, decision 192), whole plays among them (`plays.ts`, decision 206);
// the files a model keeps on its card (`files.ts`, decision 218), both sent whole by `transfer.ts`.
import { driverPackage } from '../sdk';
import { CHIPCELL_DRIVER, CHROMAFIELD_DRIVER, COMPANION_DRIVER, FIFTH_DRIVER, MICROCELL_FAMILY_HW, PROTOCELL_DRIVER, SOUNDPAL_DRIVER } from './driver';
import { CHIPCELL_MANIFEST, CHROMAFIELD_MANIFEST, COMPANION_MANIFEST, FIFTH_MANIFEST, PROTOCELL_MANIFEST, SOUNDPAL_MANIFEST, type Manifest } from './manifest';

export {
  CHIPCELL_DRIVER,
  CHIPCELL_LINE,
  CHROMAFIELD_DRIVER,
  CHROMAFIELD_LINE,
  COMPANION_DRIVER,
  COMPANION_LINE,
  FIFTH_DRIVER,
  FIFTH_LINE,
  PROTOCELL_DRIVER,
  PROTOCELL_LINE,
  MICROCELL_FAMILY_HW,
  readChipcell,
  readChromafield,
  readCompanion,
  readFifth,
  readProtocell,
  readSoundpal,
  SOUNDPAL_DRIVER,
  SOUNDPAL_LINE,
  manifestOfDriver,
} from './driver';
export {
  CHIPCELL_MANIFEST,
  CHIPCELL_MANIFEST_TEXT,
  CHROMAFIELD_MANIFEST,
  CHROMAFIELD_MANIFEST_TEXT,
  COMPANION_MANIFEST,
  COMPANION_MANIFEST_TEXT,
  FIFTH_COMMIT,
  FIFTH_MANIFEST,
  FIFTH_MANIFEST_TEXT,
  PROTOCELL_MANIFEST,
  PROTOCELL_MANIFEST_TEXT,
  MANIFESTS,
  MICROCELL_COMMIT,
  SOUNDPAL_MANIFEST,
  SOUNDPAL_MANIFEST_TEXT,
  type KeptManifest,
  type Manifest,
  type ManifestCells,
  type ManifestFiles,
  type ManifestControl,
  type ManifestEngine,
  type ManifestInput,
  type ManifestRoute,
  type RouteTarget,
} from './manifest';
export { layoutControl, microcellControl, MICROCELL_DRUMS, MUSIC_PORT, programControls, programPanel } from './remote';
export { manifestFace, type ManifestFace } from './layout';
export { readMicrocellSet, microcellSetMessages, microcellSetSummary, type MicrocellSet, type SetStep, type SetTrack } from './set';
export { chromaParameters, chromaParts, fromWire, toWire, WIRE_MAX } from './parameters';
export {
  joinUrl,
  MICROCELL_FLASHER,
  MICROCELL_KEYS,
  MICROCELL_RELEASES,
  manifestOnPages,
  MANIFEST_LOOKUP_RELEASES,
  microcellOffers,
  offersOf,
  readIndex,
  readRelease,
  type PagesIndex,
  type PagesRelease,
} from './feed';
export { appDescription, CHUNK, confirmUpdate, pack7, parseReply, sendUpdate, unpack7, updateStatus, UPDATE, UPDATE_REASONS, WINDOW } from './update';
export {
  BY_CC,
  chooseProgram,
  erasePiece,
  heldPiece,
  pieceName,
  pieceAt,
  pieceHash,
  piecePlaying,
  processorSlot,
  pieceProblem,
  pieceReady,
  pieceRoom,
  pieceSlots,
  readPiece as readPieceBack,
  sendPiece,
  slotFor,
  type Piece,
  type PieceKnob,
  type PiecePlaying,
  type PieceRoom,
  type PieceSlot,
} from './cells';
export {
  backOnTrack,
  chainKept,
  cardName,
  gmProgramFor,
  INSTRUMENT_NAME,
  mostAtOnce,
  readSong,
  SCENES,
  settingsKept,
  SONG_GLOBALS,
  SONGS,
  songChannel,
  songFiles,
  songFolder,
  songJack,
  songMoved,
  songsAmong,
  songSettings,
  songSound,
  songTracks,
  trackControls,
  trackName,
  trackNamed,
  type CardSong,
  type SongSound,
  type SongTracks,
  type SongVoice,
} from './songs';
export { cardOf, cardPlace, cardRoom, eraseCardFile, heldFile, listCard, onCard, readCardFile, writeCardFile, type DeviceFile, type CardListing, type CardRoom } from './files';
export {
  encodePlay,
  isPlay,
  playNumber,
  playsAmong,
  playSlots,
  readPlay,
  slotWords,
  wholePlay,
  type HeardPlay,
  type HeardPart,
  type PlayNote,
  type WholePart,
  type WholePlay,
} from './plays';
export { CMD, fnv1a, manifestTextAs, readChunk, readHello, readManifestText, request } from './protocol';
export {
  AS_CHANNEL_1,
  inputsNow,
  KNOB_CC,
  knobRoute,
  learnEvery,
  pinsOf,
  pressureTo,
  programControlsOf,
  readInputs,
  setRoute,
  type InputLearning,
  type InputNow,
  type InputsNow,
  type Pin,
} from './inputs';
export { chipcellModel, chromafieldModel, companionModel, fifthModel, protocellModel, soundpalModel } from './model';
export { EMPTY_SEQUENCER_CORE, SEQUENCER_CORE } from './sequencer';
export { readDump, readDumpPart, readValues, readValuesPart, valuesMessages } from './values';
export { FRAME_DOC, readFrame, readFramePart, type LightFrame } from './frame';
export { decodeRoute, encodeRoute, NOTE_FROM_SIGNAL, readRoutes, readRoutesPart, routeLine, ROUTE_TARGETS } from './routes';

/** What this folder gives the app (decision 144). */
export const MICROCELL_PACKAGE = driverPackage({
  id: 'microcell',
  label: MICROCELL_FAMILY_HW.label,
  drivers: [CHROMAFIELD_DRIVER, CHIPCELL_DRIVER, SOUNDPAL_DRIVER, COMPANION_DRIVER, FIFTH_DRIVER, PROTOCELL_DRIVER],
});

/** A microcell model's manifest by its driver's id (the program editor's, cell-universe#301); none for another driver. */
export function microcellManifestOf(driver: string): Manifest | undefined {
  return driver === CHROMAFIELD_DRIVER.id
    ? CHROMAFIELD_MANIFEST
    : driver === CHIPCELL_DRIVER.id
      ? CHIPCELL_MANIFEST
      : driver === SOUNDPAL_DRIVER.id
        ? SOUNDPAL_MANIFEST
        : driver === COMPANION_DRIVER.id
          ? COMPANION_MANIFEST
          : driver === FIFTH_DRIVER.id
            ? FIFTH_MANIFEST
            : driver === PROTOCELL_DRIVER.id
              ? PROTOCELL_MANIFEST
              : undefined;
}
