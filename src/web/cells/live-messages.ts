// What the page says to the live player's worker beside cells' host shell (#156): the instruments and fragments a
// performance's `from` lines name, and the recordings its voices play, by what is inside `sound(…)`.
export type ToLiveWorker =
  | { readonly type: 'universe:pages'; readonly pages: readonly { readonly name: string; readonly text: string }[] }
  | { readonly type: 'universe:sounds'; readonly sounds: Readonly<Record<string, Uint8Array>> };
