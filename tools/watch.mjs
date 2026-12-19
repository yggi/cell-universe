// What a run's browser did before it went away (cell-universe#266): a page crashed, closed or its browser disconnected
// is said at once, with the time since launch and the last of what was seen: the page's console, its navigations and
// unloads, the browser's targets as CDP reports them (destroyed, crashed, detached and why), and how the browser's
// process ended. Playwright says none of that when a browser just goes; the harness shows a failed run's last lines.
//   const watched = watcher();
//   const browser = watched.browser(await chromium.launch(watched.launch()));
//   const page = watched.page(await browser.newPage());   …   finally { watched.closing(); await browser.close(); }
// E2E_CHANNEL launches another build of Chromium (`chromium` for the full one rather than the headless shell);
// E2E_BROWSER_ARGS adds switches to it, space-separated (`--enable-logging=stderr --v=1` for its own log, with DEBUG=pw:browser).
const LINES = 80;

export function watcher() {
  const start = Date.now();
  const lines = [];
  const at = () => `${((Date.now() - start) / 1000).toFixed(1)} s`;
  const note = (line) => {
    lines.push(`${at()} ${String(line).slice(0, 300)}`);
    if (lines.length > LINES) lines.shift();
  };
  let done = false;
  let said = false;
  const say = (what) => {
    console.log(`!! ${what} at ${at()}${said ? '' : `; the last ${lines.length} things seen:`}`);
    if (!said) for (const l of lines) console.log(`   ${l}`);
    said = true;
  };
  return {
    note,
    /** Launch options: the channel asked for, the browser's own log noted where Playwright hands it over. */
    launch: (options = {}) => ({
      ...options,
      ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}),
      ...(process.env.E2E_BROWSER_ARGS ? { args: [...(options.args ?? []), ...process.env.E2E_BROWSER_ARGS.split(' ').filter(Boolean)] } : {}),
      logger: {
        isEnabled: (name) => name === 'browser',
        log: (_name, _severity, message) => /dbus|CheckMediaAccessPermission/.test(String(message)) || note(`browser: ${message}`),
      },
    }),
    page(page) {
      page.on('console', (m) => note(`console.${m.type()}: ${m.text()}`));
      page.on('pageerror', (e) => note(`page error: ${e.message}`));
      page.on('framenavigated', (f) => f === page.mainFrame() && note(`navigated: ${f.url()}`));
      page.on('requestfailed', (r) => note(`request failed: ${r.url()} ${r.failure()?.errorText ?? ''}`));
      page.on('crash', () => say('the page crashed'));
      page.on('close', () => done || say('the page closed'));
      // (the page's own unloads and errors, said on its console, which is noted)
      void page
        .addInitScript(() => {
          for (const type of ['pagehide', 'beforeunload', 'unload']) addEventListener(type, () => console.debug(`[watch] ${type}`));
          addEventListener('error', (e) => console.debug(`[watch] error: ${e.message}`));
          addEventListener('unhandledrejection', (e) => console.debug(`[watch] unhandled rejection: ${e.reason}`));
        })
        .catch(() => {});
      return page;
    },
    browser(browser) {
      browser.on('disconnected', () => done || say('the browser disconnected'));
      const proc = browser.process?.();
      proc?.on('exit', (code, signal) => done || say(`the browser's process ended (code ${code}, signal ${signal})`));
      // the browser's targets as CDP sees them: why one goes is said there and nowhere else
      void browser
        .newBrowserCDPSession()
        .then(async (cdp) => {
          cdp.on('Target.targetCrashed', (e) => note(`target crashed: ${e.targetId} ${e.status} ${e.errorCode}`));
          cdp.on('Target.targetDestroyed', (e) => note(`target destroyed: ${e.targetId}`));
          cdp.on('Target.detachedFromTarget', (e) => note(`detached from target: ${e.targetId ?? e.sessionId}`));
          cdp.on('Inspector.detached', (e) => note(`inspector detached: ${e.reason}`));
          await cdp.send('Target.setDiscoverTargets', { discover: true });
        })
        .catch((e) => note(`no CDP session on the browser: ${e.message}`));
      return browser;
    },
    /** The run closing it itself: nothing to say. */
    closing() {
      done = true;
    },
  };
}
