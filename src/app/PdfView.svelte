<script lang="ts">
  // A kept PDF read on its page (cell-universe#81, decision 112): a manual, a reference, an update guide, the same on every
  // browser, a tablet's included. pdf.js is loaded only when one opens; each page is drawn as it nears the view and let go
  // as it leaves, so a manual of 200 pages holds a few canvases, never all.
  import { onDestroy } from 'svelte';
  import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
  import { fileOf } from './page-file';

  let { page }: { page: { readonly name: string; readonly title: string; readonly attachment?: string } } = $props();

  let pdf = $state<PDFDocumentProxy | null>(null);
  let problem = $state('');
  /** Each page's width over its height, read before any is drawn, so the scroll is the document's length from the start. */
  let aspects = $state<number[]>([]);
  let zoom = $state(1);
  let at = $state(1);
  let scroller = $state<HTMLElement>();
  const shown = new Map<number, HTMLCanvasElement>();
  let observer: IntersectionObserver | undefined;
  /** The open document's task, whose end lets its worker go. */
  let task: PDFDocumentLoadingTask | undefined;

  async function open(p: typeof page) {
    const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    // pdf.js takes the buffer over to its worker, so it is given a copy and the library's bytes stay whole
    void task?.destroy();
    task = pdfjs.getDocument({ data: (await fileOf(p)).slice() });
    const doc = await task.promise;
    const first = await doc.getPage(1);
    const a = first.getViewport({ scale: 1 });
    // a page's own size is read as it is drawn; until then each is taken as the first's
    aspects = Array.from({ length: doc.numPages }, () => a.width / a.height);
    pdf = doc;
  }

  $effect(() => {
    problem = '';
    pdf = null;
    open(page).catch((e: unknown) => (problem = `${page.title} could not be read as a PDF: ${e instanceof Error ? e.message : String(e)}`));
  });

  async function draw(n: number, holder: HTMLElement) {
    if (!pdf || shown.has(n)) return;
    const canvas = document.createElement('canvas');
    shown.set(n, canvas);
    const p = await pdf.getPage(n);
    const base = p.getViewport({ scale: 1 });
    if (Math.abs(base.width / base.height - aspects[n - 1]!) > 0.01) aspects[n - 1] = base.width / base.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = p.getViewport({ scale: (holder.clientWidth / base.width) * dpr });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    if (shown.get(n) !== canvas) return;
    holder.replaceChildren(canvas);
    await p.render({ canvas, viewport }).promise.catch(() => {});
  }

  function forget(n: number, holder: HTMLElement) {
    const canvas = shown.get(n);
    if (!canvas) return;
    shown.delete(n);
    canvas.width = canvas.height = 0;
    holder.replaceChildren();
  }

  /** Each page's holder: drawn as it comes within a screen of the view, let go as it leaves. */
  function sheet(holder: HTMLElement, n: number) {
    observer ??= new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const k = Number((e.target as HTMLElement).dataset.page);
          if (e.isIntersecting) void draw(k, e.target as HTMLElement);
          else forget(k, e.target as HTMLElement);
        }
      },
      { root: scroller, rootMargin: '100% 0px' },
    );
    observer.observe(holder);
    return {
      destroy() {
        observer?.unobserve(holder);
        forget(n, holder);
      },
    };
  }

  /** Redrawn at the new width: the zoom changed every page's size. */
  $effect(() => {
    void zoom;
    // a copy: each is let go and drawn again, so the map changes as it is walked
    for (const n of [...shown.keys()]) {
      const holder = scroller?.querySelector<HTMLElement>(`[data-page="${n}"]`);
      if (holder) {
        forget(n, holder);
        void draw(n, holder);
      }
    }
  });

  function onScroll() {
    if (!scroller) return;
    const top = scroller.scrollTop + scroller.clientHeight / 3;
    for (const el of scroller.querySelectorAll<HTMLElement>('[data-page]'))
      if (el.offsetTop + el.offsetHeight > top) {
        at = Number(el.dataset.page);
        break;
      }
  }

  function go(n: number) {
    const k = Math.max(1, Math.min(aspects.length, Math.round(n) || 1));
    const sheet = scroller?.querySelector<HTMLElement>(`[data-page="${k}"]`);
    if (scroller && sheet) scroller.scrollTop = sheet.offsetTop;
    at = k;
  }

  onDestroy(() => {
    observer?.disconnect();
    void task?.destroy();
  });
</script>

<section class="pdf">
  {#if problem}
    <p class="soft">{problem}</p>
  {:else if !pdf}
    <p class="soft">Opening {page.title}…</p>
  {:else}
    <div class="bar">
      <label>
        Page
        <input type="number" min="1" max={aspects.length} value={at} onchange={(e) => go(e.currentTarget.valueAsNumber)} />
        <span class="soft">of {aspects.length}</span>
      </label>
      <span class="zoom">
        <button onclick={() => (zoom = Math.max(0.5, zoom - 0.25))} aria-label="Smaller" disabled={zoom <= 0.5}>−</button>
        <span class="soft num">{Math.round(zoom * 100)}%</span>
        <button onclick={() => (zoom = Math.min(3, zoom + 0.25))} aria-label="Larger" disabled={zoom >= 3}>+</button>
      </span>
    </div>
    <div class="pages" bind:this={scroller} onscroll={onScroll}>
      {#each aspects as aspect, i (i)}
        <div class="sheet" data-page={i + 1} style:width={`${zoom * 100}%`} style:aspect-ratio={aspect} use:sheet={i + 1}></div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .pdf {
    display: grid;
    gap: 0.5rem;
    min-width: 0;
  }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .bar label,
  .zoom {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .bar input {
    width: 4.5rem;
    min-height: 36px;
  }
  .zoom button {
    min-width: 36px;
    min-height: 36px;
  }
  /* block layout, so each page keeps the height its aspect gives it and the scroll is this box's, not the view's */
  .pages {
    height: min(80vh, 1100px);
    overflow: auto;
    overscroll-behavior: contain;
    position: relative;
    padding: 0.6rem;
    background: var(--line);
    border-radius: 4px;
  }
  .sheet {
    margin: 0 auto 0.6rem;
    max-width: none;
    background: #fff;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
  }
  .sheet :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
