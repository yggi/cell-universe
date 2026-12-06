// The app's icons (decision 042): drawn here on a 24-unit grid in one stroke, so every sign shares a weight and a
// corner, and none is a font's guess at a glyph. A name is what a declaration says (`icon: 'import'`); the shapes are
// SVG path data, filled where the name says so.
export const ICONS = {
  import: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  export: 'M12 15V4M7 9l5-5 5 5M5 20h14',
  record: 'circle:12,12,6:fill',
  compose: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  play: 'M7 5l12 7-12 7z:fill',
  stop: 'M6.5 6.5h11v11h-11z:fill',
  pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z:fill',
  more: 'circle:5,12,1.6:fill|circle:12,12,1.6:fill|circle:19,12,1.6:fill',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'circle:11,11,6.5|M16 16l4.5 4.5',
  filter: 'M4 5h16l-6.5 7.5V19l-3-1.5v-5z',
  sync: 'M4.5 10a7.5 7.5 0 0 1 13-3.5L20 9M20 4v5h-5M19.5 14a7.5 7.5 0 0 1-13 3.5L4 15M4 20v-5h5',
  sun: 'circle:12,12,4|M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  menu: 'M4 6h16M4 12h16M4 18h16',
  info: 'circle:12,12,8.5|M12 11v5.5M12 7.6v.1',
  tag: 'M3.5 12.5V4h8.5l8.5 8.5-8 8zM8 8.5v.1',
  folder: 'M3.5 6.5a1 1 0 0 1 1-1h5l2 2.5h8a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z',
  chevron: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  grip: 'circle:9,6,1.3:fill|circle:15,6,1.3:fill|circle:9,12,1.3:fill|circle:15,12,1.3:fill|circle:9,18,1.3:fill|circle:15,18,1.3:fill',
  sparkle: 'M12 3l1.8 5.4L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.6zM18.5 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z:fill',
  wave: 'M3 12h2l2-6 3 12 3-15 3 15 2-6h3',
  cells: 'M12 3l8 9-8 9-8-9zM12 8l3.6 4-3.6 4-3.6-4z',
  device: 'M3.5 7h17v10h-17zM7 11v2M10.5 11v2M15.5 12a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0',
  crate: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  bundle: 'M12 3.5l8.5 4.5-8.5 4.5L3.5 8zM3.5 12.5l8.5 4.5 8.5-4.5M3.5 16.5l8.5 4.5 8.5-4.5',
  note: 'M6 3.5h8l4.5 4.5V20.5H6zM14 3.5V8h4.5M9 12.5h6M9 16h6',
  trash: 'M4.5 6.5h15M9.5 6.5V4h5v2.5M6.5 6.5l1 13.5h9l1-13.5M10 10.5v6M14 10.5v6',
  edit: 'M4 20l1-4.5L16 4.5l3.5 3.5-11 11zM14 7l3 3',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  file: 'M6 3.5h8l4.5 4.5V20.5H6zM14 3.5V8h4.5',
  log: 'M4 8h14l-3.5-3.5M20 16H6l3.5 3.5',
  list: 'M8.5 6.5h12M8.5 12h12M8.5 17.5h12M4 6.5v.1M4 12v.1M4 17.5v.1',
  tiles: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  render: 'M3 12h2.5l2-5 3 10 2.5-7.5M15 12h6M18 9l3 3-3 3',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  read: 'M12 3.5v9M8 9l4 4 4-4M3.5 15.5h17v5h-17z',
  view: 'M3.5 5h17v14h-17zM3.5 10h17M9.5 10v9',
  undo: 'M9 7L4.5 11.5 9 16M4.5 11.5H15a5 5 0 0 1 0 10h-3',
  move: 'M5 12h14M15 8l4 4-4 4M9.5 3.5h-5v17h5',
  copy: 'M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4',
  plug: 'M9 3.5v5M15 3.5v5M6.5 8.5h11V12a5.5 5.5 0 0 1-11 0zM12 17.5V21',
  midi: 'circle:12,12,8.5|circle:8,11,1:fill|circle:16,11,1:fill|circle:12,8,1:fill|circle:9.5,15,1:fill|circle:14.5,15,1:fill',
  keyboard: 'M3.5 6.5h17v11h-17zM7 10v.1M10.5 10v.1M14 10v.1M17.5 10v.1M8 14h8',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
} as const;
export type IconName = keyof typeof ICONS;
export const isIcon = (name: string | undefined): name is IconName => !!name && name in ICONS;

/** An icon's shapes: paths and circles, each stroked or filled. */
export function shapesOf(name: IconName): { readonly d?: string; readonly c?: readonly [number, number, number]; readonly fill: boolean }[] {
  return ICONS[name].split('|').map((part) => {
    const fill = part.endsWith(':fill');
    const body = fill ? part.slice(0, -5) : part;
    if (body.startsWith('circle:')) {
      const [x, y, r] = body.slice(7).split(',').map(Number) as [number, number, number];
      return { c: [x, y, r], fill };
    }
    return { d: body, fill };
  });
}
