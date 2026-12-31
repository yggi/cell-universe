# 211 · A page's open changes are its draft, a page below it

**Date:** 2026-12-31 · **Status:** proposed · Builds on [201](201-open-changes-kept-on-a-page-or-as-a-layer.md), [207](207-one-graph.md) and [210](210-layer-pages-values-by-address.md)

## Context

What is changed on a page and not saved is held in the browser it was changed in ([201](201-open-changes-kept-on-a-page-or-as-a-layer.md)), a different way for each page, and a play's was listed after a reload and no longer there when it opened.
Another device with the same library sees none of it, and clearing the browser's storage loses it.
The owner's model has a change make a draft below the page that holds the value ([207](207-one-graph.md)), and since [210](210-layer-pages-values-by-address.md) there is a page that says values laid over another: a layer.

## Decision

1. **A page's draft is a layer below it**, `processors/performances/night/draft`, its values at their addresses on the page, and `was` beside them, what each was as it was changed (`src/core/format/draft.ts`).

   ```yaml
   kind: layer
   title: Draft of Night
   set:
     '[[processors/performances/night]].tempo': 1.3
   was:
     '[[processors/performances/night]].tempo': 1.1
   ```

2. **One draft a page**, whatever of it changed: a play's stage has no word before its places, the rest have one: `mix.tracks`, `mix.gain`, `audition`, `recipe`, `controls`.
3. **It opens with its page and lies straight over it**: a page saved anew since, here or elsewhere, keeps what it says where the draft says nothing; a change whose place is gone is passed by.
   A recording's edit says in `was` which file it was made on (the page's `hash`): it is frames of that file, so once the page has another, bounced since, it is let go of.
4. **It is written by itself**, 0.8 s after the last change, and deleted once nothing is open: kept, reverted or taken into a layer.
   It has no Undo, reads no other page again and starts nothing playing anew (`session.writeAside`).
   Till it is written this browser holds it, so a tab closed at once loses nothing.
5. **It belongs to its page**: moved and deleted with it, in no list and no row of the tree; a copy is of the page as saved, without it.
6. **A page that says nothing is open lets go only of a draft this visit took up or made**, so a draft that comes in from another device while its page is open here stays, and is taken up when the page is next opened.
7. **What a draft keeps so far** are the values a page's frontmatter says: a play's stage, a bundle's mix, an audition, a recording's recipe, a template's controls.
   In this browser alone stay changes to a file or a text (a score's notes, a pattern's steps, a cells text), a pack's slots, how a score that isn't a play is performed, and pages of a remote repository.
   What a device holds, edited live, is kept nowhere: it is heard from the device.
8. **A library that isn't upgraded to version 16 keeps its drafts in the browser**, and writes them once it is.

9. **One list saves them all, where the person says** ([save-to.png](211/save-to.png)): the open changes' list ticks any, of open pages and closed ones alike, and saves them to their own pages, a new layer, a new setup on the one loaded (loaded then), or a setup or layer there is, those on now first.
   A new layer stands below the page its values are of, `processors/performances/night/fast`, or in `layers/` where they are of several.
   A stage and a mix go to any of them; an audition, a recipe and a template's controls to their own pages alone, since no setup reads them.
10. **Before it saves, it says what is heard then** (`src/core/setups/heard.ts`): as now; no more, where that layer isn't on; or another value, where a layer above sets it too, which it offers to take out there, ticked.
    What is heard no more goes back to what its page says.

## Alternatives

- **A place for each change** in the list: the same reached by ticking and saving twice, with a menu a row.
- **A new layer laid over the loaded setup by itself**: heard at once, but it changes a setup nobody named; a new setup or the loaded one itself does that when asked.
- **The values written into the page itself, as they change**: no draft at all, but then nothing says what was saved, and the page as saved can't be played, kept or gone back to.
- **A draft a kind** (`draft-stage`, `draft-mix`): nothing to tell apart inside one, more pages below each.
- **An audition's draft below the audition's page**: nearer to the page that holds the value, but an instrument that has no audition yet would have a draft of nothing.
- **Every change in the history with an Undo**: a knob's turn would push out what the history is for.

## Consequences

- An edit survives the browser and reaches every device the library is synced to, which writes a small file as knobs are turned.
- The YAML subset's quoted key may start with `#` too, since a feature's panel toggle is kept as `#panel` in the values a draft or a setup's layer writes.
- An audition and a draft are in no table: an audition was, among the layers.
