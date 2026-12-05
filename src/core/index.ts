// The pure core: no DOM, no Node, no timers (tsconfig.pure.json). Its first part is the library's format, version 1.
export * from './format/page';
export * from './format/library';
export type { YamlValue } from './format/yaml';
