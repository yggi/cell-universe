// The Circuit Tracks' file protocol: the Circuits' (`circuit/files.ts`, decision 225) on its product byte.
import { CIRCUIT_TRACKS_MODEL } from '../../circuit/family';
import { circuitFiles } from '../../circuit/files';

export { crc32, crcText, FILE_TYPE, fromNibbles, nibbles, pack7, unpack7, type FileListed, type FileType, type Opened, type PackListed } from '../../circuit/files';
export const TRACKS_FILES = circuitFiles(CIRCUIT_TRACKS_MODEL.product);
export const { fileMessage, STATE_QUERY, isStateReply, loadedPackOf, openSession, closeSession, listPacks, listFiles, fileCrc, readFile } = TRACKS_FILES;
