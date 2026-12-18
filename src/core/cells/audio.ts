/**
 * A processor of audio written in cells (decision 180): a piece over a live input of the host's, `&in s=input(in)`
 * (cells' decision 118), whose `&out` is what it does to the sound. The host names the input `in` and plays into it
 * what it chooses, a device's audio input or a microphone; offline an input is silent, so it is heard live. Pure.
 */

/** The live input a processor of audio plays over, as its piece names it: `s=input(in)`. */
export const AUDIO_INPUT = 'in';

const TAKES = new RegExp(`^&\\w+\\b[^\\n#]*\\bs=input\\(${AUDIO_INPUT}\\)`, 'm');

/** Whether a piece plays over the live input a processor of audio is given (`s=input(in)` on a line of its own text). */
export const takesInput = (text: string): boolean => TAKES.test(text);
