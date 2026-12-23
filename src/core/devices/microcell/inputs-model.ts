/**
 * A microcell device's bare pins as its model answers for them (decisions 112 and 195): how they stand (SysEx 36), its
 * routes set, taken off, kept and reset (32, 34, 35), and a learning that asks for hands off, then a touch, then finds
 * one, or of all of them, hands off alone (disturbed where one is pressed). No hand is on it: `options.pressed` says which inputs are held and how far, `options.near` how near a hand is to others, and a learning moves on a step each
 * time it is asked how its pins stand (`options.patience`, 3 by default). Stands in for yggi/microcell
 * `lib/microcell_core/src/microcell/control_protocol.h` and `devices/protocell/src/sensing.h` @ c3b639e.
 */
import type { Manifest } from './manifest';
import { CMD, u14 } from './protocol';
import { decodeRoute, encodeRoute, ROUTE_BYTES } from './routes';

const HEAD = [0xf0, 0x7d, 0x6d, 0x63];
const MOST_ROUTES = 32;

export interface InputsUnit {
  readonly receive: (b: ArrayLike<number>) => number[][] | null;
  /** Its live routes' bytes, one after another. */
  readonly routes: () => readonly number[];
}

export function inputsUnit(m: Manifest, options: Readonly<Record<string, unknown>>, learnt: () => number, done: () => void): InputsUnit {
  const inputs = m.inputs ?? [];
  const pressed = (options.pressed ?? {}) as Readonly<Record<number, number>>;
  const near = (options.near ?? {}) as Readonly<Record<number, number>>;
  const patience = typeof options.patience === 'number' ? options.patience : 3;
  const defaults = () => (m.routes ?? []).flatMap((r) => (encodeRoute(m, r) ? [encodeRoute(m, r)!] : []));
  let routes = defaults();
  // a learning: the input it is of, as its control was last set, and how often it has been asked about since
  let learning = 0;
  let asked = 0;
  let result = 0;
  const found = new Set<number>(Object.keys(pressed).map(Number));

  const now = (): number[] => {
    const wanted = learnt();
    if (wanted !== learning) {
      if (!wanted && asked) result = 3;
      learning = wanted;
      asked = 0;
      if (wanted) result = 0;
    }
    if (learning && ++asked >= 2 * patience) {
      const every = learning > inputs.length;
      if (!every) found.add(learning - 1);
      result = every && Object.keys(pressed).length ? 4 : 1;
      // (its control says none again, so the same one can be asked for once more)
      learning = asked = 0;
      done();
    }
    const at = learning - 1;
    const each = inputs.flatMap((_, i) => {
      const value = Math.round((pressed[i] ?? near[i] ?? 0) * 127);
      return [value, (pressed[i] ? 1 : 0) | (found.has(i) ? 2 : 0), 0, ...u14(found.has(i) ? 258 : 0)];
    });
    const every = at >= inputs.length;
    const touching = at >= 0 && !every && asked >= patience;
    return [
      inputs.length,
      ...each,
      at < 0 ? 0x7f : every ? 0x7e : at,
      at < 0 ? 0 : touching ? 2 : 1,
      result,
      touching ? 90 : every ? Math.round((asked / (2 * patience)) * 127) : 0,
    ];
  };

  const say = (cmd: number, ...p: number[]) => [[...HEAD, cmd, ...p, 0xf7]];
  return {
    routes: () => routes.flat(),
    receive: (b) => {
      if (!HEAD.every((x, i) => b[i] === x)) return null;
      const p = Array.from(b).slice(5, b.length - 1);
      switch (b[4]) {
        case CMD.inputs:
          return say(CMD.inputsReply, ...now());
        case CMD.routeSet: {
          const [index = 0, ...bytes] = p;
          if (bytes[0] === 0x7f && index < routes.length) routes = routes.filter((_, i) => i !== index);
          else if (bytes.length === ROUTE_BYTES && decodeRoute(m, bytes) && index <= routes.length && index < MOST_ROUTES)
            routes = [...routes.slice(0, index), bytes, ...routes.slice(index + 1)];
          else return say(CMD.nak, CMD.routeSet, 2);
          return say(CMD.ack, CMD.routeSet);
        }
        case CMD.routesStore:
          return say(CMD.ack, CMD.routesStore);
        case CMD.routesDefault:
          routes = defaults();
          return say(CMD.ack, CMD.routesDefault);
        default:
          return null;
      }
    },
  };
}
