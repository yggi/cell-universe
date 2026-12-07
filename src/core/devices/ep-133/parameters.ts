/**
 * The EP-133's parameters with their aspect (cell-universe#62, step 1): knobs X and Y, the FX parameter, by CC 12 and 13
 * on its basic channel [read: Teenage Engineering, EP-133 K.O. II guide, 14.5, the MIDI CC map]. Nothing reads them
 * back and the device keeps what they are set to (14.3), so a value is known only once heard or sent; asked first
 * (decision 022).
 */
import type { DeviceParameter } from '../state';
import { EP133_CCS } from './face';

const knob = (id: 'x' | 'y'): DeviceParameter => ({
  id: `fx-${id}`,
  name: `FX knob ${id.toUpperCase()}`,
  aspect: 'sound',
  domain: { kind: 'range', lo: EP133_CCS[id].range[0], hi: EP133_CCS[id].range[1] },
  address: { kind: 'cc', part: 'ep133', number: EP133_CCS[id].cc },
  seen: 'Teenage Engineering, EP-133 K.O. II guide, 14.5 the MIDI CC map; kept by the device, 14.3',
});

export const EP133_PARAMETERS: readonly DeviceParameter[] = [knob('x'), knob('y')];
