# 003 · Cells items are fragment files

**Date:** 2026-12-05 · **Status:** accepted (the owner, in the planning conversation of 2026-12-05): "a cells-based synth is a synth description in cells, but extends to things like custom arpeggiators, sequencers, euclidean engines; the fragments, plugin and API already provide interfaces"; running and editing cells "goes to Cell studio for now; we can work towards further modularization with a shared studio library or a studio inline in cell-universe".

## Context

Read at yggi/cells 0db98db: instrument and module fragments describe synths (decision 067); a fragment's signature declares its parameters with defaults (065); a document gives several fragments (082); plugin-fragments run WASM that writes braid text (085); cells renders audio, pure (062); a fragment's identity is `e3:` (106); the repository finds fragments by style and is stateless (041, 048).

## Decision

- **A cells patch, arpeggiator, sequencer or engine is a fragment file**, read by `@yggi/cells` at a tag; nothing here re-parses the language.
- **Its signature is its parameter schema**, so its control surface is generated as any engine's is.
- **A bank is a document of fragments.**
- **Its identity is `e3:`**, not the hash of its bytes, so a renamed copy is the same item.
- **A cells synth is a virtual device**, in-process, as webmidi makes the built-in sound an output (webmidi decision 004).
- **cell-universe previews and renders** a cells item (cells' renderer, plugin-fragments' fills in a worker) and **renders it into samples** for devices without an engine for it.
- **Writing and playing pieces stays in Cell studio**: cell-universe opens an item there; a shared studio library or a studio here is a later decision.
- **Not a universal exchange format:** cells is the format of cells' own engine; other engines keep their native formats, translated within a family only.

## Consequences

- A MIDI card's lack of CC and program change, and FM's lack of feedback, are cells' gaps to file when needed ([../questions.md](../questions.md#gaps-in-cells)).
- cell-universe follows cells' changelog at each pin, as Cell studio and Jambot do.
- A page's text is now written here, cells reading each change, and heard here; Cell studio keeps the graph, the wheels and live play ([decision 041](041-cells-text-edited-here.md)).
- How far cell-universe takes on cells' repository is open ([../questions.md](../questions.md#the-repository)).
