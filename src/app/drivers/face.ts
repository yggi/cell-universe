// What a driver's own face is given by the remote control (decision 045): the device, the channels set, each part's
// runtime by name (`RemoteControl.faces`), and where a touch goes, past the questions asked first (decision 022).
import type { PanelRuntime } from '@yggi/webmidi/panels';
import type { DevicePage } from '../../core';

export interface FaceProps {
  page: DevicePage;
  channels: Readonly<Record<string, number>>;
  runtimes: Readonly<Record<string, PanelRuntime>>;
  onsend: (data: readonly number[]) => void;
}
