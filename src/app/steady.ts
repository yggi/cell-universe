/**
 * What a reading makes, the same object while it says the same: a device read every second or so makes its stage anew
 * each time, and a graph drawn anew for it takes away what is open or under a hand there. Plain data alone.
 */
export function steady<T>(): (made: T) => T {
  let last: { readonly said: string; readonly made: T } | undefined;
  return (made) => {
    const said = JSON.stringify(made) ?? '';
    if (last?.said !== said) last = { said, made };
    return last.made;
  };
}
