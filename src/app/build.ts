// What this build is (decision 076): written by vite.config.ts as the app is built or served, shown in the system tab.
// A build with no git (an exported folder) knows only when it was made.

export interface Build {
  readonly version: string;
  /** `production` for a build, `development` for the dev server. */
  readonly mode: string;
  readonly commit?: string;
  readonly branch?: string;
  /** Whether the working tree had changes not committed. */
  readonly dirty: boolean;
  /** When the commit was made, ISO 8601. */
  readonly committed?: string;
  /** When this was built, or the dev server started, ISO 8601. */
  readonly built: string;
  /** The siblings' tags it was built with, by package name without `@yggi/`. */
  readonly siblings: Readonly<Record<string, string>>;
}

declare const __BUILD__: Build;

export const BUILD: Build = __BUILD__;

/** Where its commit is read. */
export const commitHref = (commit: string): string => `https://github.com/yggi/cell-universe/commit/${commit}`;
