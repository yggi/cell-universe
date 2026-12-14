// What a run's browser said before it went away (cell-universe#266): a page crashed, closed or its browser disconnected
// is said at once, with the time since launch and the browser's last lines on its stderr, which Playwright prints only
// when a call fails and the harness cuts to its last 40 lines.
//   const browser = await chromium.launch(watched.launch());  watched.page(page);  watched.browser(browser);
const LINES = 60;

export function watcher() {
  const start = Date.now();
  const lines = [];
  const at = () => `${((Date.now() - start) / 1000).toFixed(1)} s`;
  const say = (what) => {
    console.log(`!! ${what} at ${at()}; the browser's last ${lines.length} lines:`);
    for (const l of lines) console.log(`   ${l}`);
  };
  let done = false;
  return {
    /** Launch options: the browser's stderr kept, its last lines. */
    launch: (options = {}) => ({
      ...options,
      logger: {
        isEnabled: (name) => name === 'browser',
        log: (_name, _severity, message) => {
          const line = String(message);
          if (/dbus|CheckMediaAccessPermission/.test(line)) return;
          lines.push(`${at()} ${line.slice(0, 300)}`);
          if (lines.length > LINES) lines.shift();
        },
      },
    }),
    page(page) {
      page.on('crash', () => say('the page crashed'));
      page.on('close', () => done || say('the page closed'));
      return page;
    },
    browser(browser) {
      browser.on('disconnected', () => done || say('the browser disconnected'));
      return browser;
    },
    /** The run closing it itself: nothing to say. */
    closing() {
      done = true;
    },
  };
}
