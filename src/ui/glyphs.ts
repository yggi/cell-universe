// Glyphs on a 24-unit grid in one stroke (cell-universe decision 042), as data: a shape is SVG path data, or
// `circle:x,y,r`, filled with `:fill`, several joined by `|`. The ui layer's own components draw these; an app adds its
// own set in the same notation (cell-universe's `icons.ts`) and draws it with the same `Glyph`.
export const GLYPHS = {
  chevron: 'M9 6l6 6-6 6',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  info: 'circle:12,12,8.5|M12 11v5.5M12 7.6v.1',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  expand: 'M14 5h5v5M10 19H5v-5M19 5l-6 6M5 19l6-6',
  play: 'M7 5l12 7-12 7z:fill',
  stop: 'M6.5 6.5h11v11h-11z:fill',
  record: 'circle:12,12,6:fill',
  keep: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  edit: 'M4 20l1-4.5L16 4.5l3.5 3.5-11 11zM14 7l3 3',
} as const;

export type GlyphName = keyof typeof GLYPHS;

export interface Shape {
  readonly d?: string;
  readonly c?: readonly [number, number, number];
  readonly fill: boolean;
}

/** A glyph's shapes, from its notation: paths and circles, each stroked or filled. */
export function shapesOf(spec: string): Shape[] {
  return spec.split('|').map((part) => {
    const fill = part.endsWith(':fill');
    const body = fill ? part.slice(0, -5) : part;
    if (body.startsWith('circle:')) {
      const [x, y, r] = body.slice(7).split(',').map(Number) as [number, number, number];
      return { c: [x, y, r], fill };
    }
    return { d: body, fill };
  });
}
