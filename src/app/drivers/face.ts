// What a driver's screen line on its face is given (decision 047): the device, the channels set, the choice made, each
// part's runtime by name (`DeviceFace.parts`), so a driver may write the screen and feed its parts what the device holds.
import type { PanelRuntime } from '@yggi/webmidi/panels';
import type { DeviceFace, DevicePage } from '../../core';

export interface ScreenProps {
  readonly page: DevicePage;
  readonly face: DeviceFace;
  readonly channels: Readonly<Record<string, number>>;
  readonly choice: string;
  readonly runtimes: Readonly<Record<string, PanelRuntime>>;
}
