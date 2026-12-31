# 221 · A device's pages are text

**Date:** 2026-12-31 · **Status:** proposed · Builds on [035](035-a-view-is-a-query-and-a-table.md), [089](089-grey-a-chromatic-hairline-and-the-home-a-control-room.md), [211](211-a-draft-is-a-page.md), [212](212-a-device-page-is-a-layer-over-its-driver.md), [214](214-a-devices-page-is-its-outside-and-play-its-inside.md), [215](215-edit-and-manage-by-feature.md) and [219](219-what-is-on-it-beside-what-is-for-it.md)

## Context

Decisions 212 to 219 made a device one description, and its pages Play, Edit and Manage, the same for a custom device, protocell and the Circuit Tracks.
What stood on each page was still written in a component, so a person could not put a synth's face beside their notes, take the pins off a page or keep the programs under the keys.
The home has been a page of blocks since decision 089, as SilverBullet's pages are; a device's pages were not.

## Decision

1. **Each page of a device is a text of blocks.**
   A block is fenced; its lines say what it draws (`of: inside`, `as: grid`), and the words after its name where it stands (`area=wide`, decision 089).
2. **What is drawn first is made from what the device is** (`src/app/device/laid.ts`, declared by `Block.laid`), and written nowhere.
   Play is its graph, the face pressed on it, its keys and the knobs no face has; Voices what is on it beside what is for it; Manage a card each.
   A thing with a view of its own, its Firmware or a driver's editor, is one block: ` ```block ` with `of: firmware`.
3. **The person's own is a note below the device's page**: `devices/attic/play.md`, `devices/attic/edit/voices.md`, by the page's address, Play by its word.
   It has no kind of its own, so the format's version stays: a reader that doesn't know it reads a note.
   It moves and goes with its device, and stands in no list; a text as it was first is taken away rather than kept.
4. **Edit this page**, among a page's actions, opens its text over it: the page is drawn from the text as it is typed, any block the device's pages have is added from a list, and it is kept by Save.
   What is typed and not kept is an open change of the device, held by this browser as a cells text is (decision 201).
5. **The same blocks stand on any page.**
   On a device's own page or below it they are that device's; elsewhere a line names it, `device: [[devices/attic]]`.
   A block that can draw nothing of what it names says so, and what there is.
6. **What is pressed is shared by a device's blocks on a page** (`src/app/device/place.svelte.ts`): the graph, the face and the keys say one part.
   Where a page has no block of the face pressed, the graph shows it under itself.

The blocks:

| Block      | `of`                                                                               | Draws                                                      |
| ---------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `graph`    | `inside` or `outside`; `as: net`, `grid` or `rack` for its inside                  | the device's features, or its jacks and cables             |
| `face`     | `chosen`, or a feature, a row of it or a part (`mixer`, `mixer/synth1`, `synth1`)  | what is set there                                          |
| `keys`     |                                                                                    | the keys or pads of the part played                        |
| `knobs`    |                                                                                    | that part's knobs no face has                              |
| `names`    | any of `jacks`, `parts`, `programs`, `controls`                                    | the names said on the device's page                        |
| `library`  | `on` or `for`                                                                      | what is on it, or for it                                   |
| `controls` | `mapped`, `turns` or `templates`                                                   | what is mapped, what each does, what is configurable on it |
| `about`    | `facts`, `driver`, `setups`, `browser`, `abilities`, `actions`, `keep` or `delete` | one thing Manage says                                      |
| `block`    | the id of a thing done with it                                                     | that thing                                                 |

Two layouts have no areas, `columns` and `cards`: blocks beside each other as many as fit, one whose area is `wide` a row of its own, `bare` one with no card.

![Play, drawn from its text](221/play.png)

![Its text changed, the page under it](221/editing.png)

![A face and nothing else, on a note of the person's](221/gig.png)

## Why

- **A text is what the library keeps** (decision 005): it is read in SilverBullet, copied to another device by hand and undone as any page.
- **The default is made, never written**, so a driver that learns a feature shows it on every page nobody changed.
- **What to draw is said in the lines, where to put it after the name**, as the home's blocks do, so one reader cuts them all.
- A key on the device's page was the other way; a page's text inside a page's frontmatter is unreadable, and SilverBullet can't edit it as text.

## Consequences

- A page the person keeps is theirs whole: a feature the device gains later is not on it until they add its block or go back to the first text.
- Which pages a device has, and so the tabs and the tree, is still made from what it is (decision 215); a text changes what stands on one.
- A block of Manage may be put on Play; its actions still ask first, as they do anywhere.
- The device's own page stays its outside, what it has and its notes, which may hold these blocks.
- Nothing here sends anything a device was not sent before.
- `tools/tier-text/e2e.mjs` holds it.
