# 151 · A device's MIDI: its controls by where their names come from, its templates shared, and General kept short

**Date:** 2026-12-12 · **Status:** accepted (the owner, 2026-12-12: the refinements asked in words; a kept template a data page with its controls, chosen from three) · Builds on [027](027-the-wire-logged-traced-and-named.md), [129](129-a-setups-controls-turn-instruments-knobs.md), [147](147-a-devices-pages-in-four-tiers.md) and [148](148-a-samplers-pull-shared-the-circuit-tracks-over-its-file-protocol.md)

## Context

Decision 147 folded On it and For it into Edit › General, so a sampler's drum map, a synth's patches and a device's history stood there in one long page.
The Circuit Tracks' 8 MIDI templates were read with every read but shown as 8 facts, a line of CC numbers each; a controller like the Novation Launchkey 25 Mk4 Mini keeps the same kind of thing as custom modes.
A control heard was named in the MIDI log by its driver or the person, but Learn showed only its address, and what a template sends was named nowhere.

## Decision

1. **Edit › General is short**: its setups, its checks, its documents, the pages made for it, and a line to each sub-page holding what grows with the device (`generalSkips`). A sampler's drum map is Samples'; a synth's cards (what each plays, Load, Revert, Keep) head its driver's patch editor, which stands offline too; History is Manage › History.
2. **Edit › MIDI has sections, each an address** (`edit/midi`, `edit/midi/controls`, `edit/midi/templates`): Routes (its jacks, the loaded setup's routes, the clock), Controls, and Templates where its driver reads some.
3. **A driver declares its templates** (`TemplateStore`, `src/core/devices/templates.ts`): the slot of its read they arrive in, how their bytes are told as templates (each control's label, what it sends, its channel or the track's, its range), and the parts whose channels a track's may be. The Circuit Tracks' is the first; a read gives one fact for them, not eight.
4. **Templates shows one at a time**, read only, and **Keep as a page** writes a `data` page of format `midi-template` under `templates/<driver>/`, its controls in its frontmatter in the shape a device page's learned `controls:` take, the device's own bytes beside it (no format version; [format.md](../format.md)); a kept page draws its table.
5. **Controls in three groups**: learned and added (the person's, the driver's documented ones folded under them); configurable on it (its templates, identical ones together); routed in cell-universe (a setup's controls from it or to its voices, decision 129).
6. **A control is named wherever it is heard**: the MIDI log names what a template sends where neither driver nor person does (an address several templates send named by all of them, which is chosen not known here), shows a named control's value meaning, and Learn shows a control's name and who named it before its address, with Rename… for one already named.

7. **A template is edited on its page** (the owner, 2026-12-12: "continue with template editing"): each control picked from the named controls of the device it is `for` (a link in its frontmatter) or given a CC by hand, its channel (its own or the track's) and range set; saved into its frontmatter and its `.syx` written again from it by the driver (`TemplateStore.encode`), so the two agree, with an Undo. Its table shows what each control plays on that device, by that device's names.
8. **A template set up for a device** from the controls it is known by (`templateFrom`): from the controller's Templates, or from the device's Controls, which lists the templates set up to play it; each control the device's next CC in order, on its channel, to be edited after.
9. **A driver brings pages to a library** (the owner, 2026-12-12: "a driver/engine can bring pages/data to the library"): `Driver.brings`, each page made the same everywhere under a name of its own, added on the person's click as the seed is (decision 049). The Circuit Tracks' first: _NTS-1 on a MIDI track_ (`templates/circuit-tracks/nts-1`), a MIDI template whose eight knobs send the NTS-1 mkII's OSC A, OSC B, CUTOFF, RESONANCE, ATTACK, RELEASE, DELAY MIX and REVERB MIX on the track's channel (Korg's CCs; the choice ours, no type switch among them), its page naming the kind of device it plays (`plays: nts-1-mk2`) and so its knobs by the NTS-1 driver's names with no NTS-1 in the library. The seed's pages brought the same way by the engines they are for is the follow-up.

## Gaps

1. **Writing a template to the device** (the owner allows Circuit Hacks' code as the source of a write, decision 148), what it held kept first (decision 004).
2. **Which template is chosen** on the device is not read, so an address several send is named by all of them.
3. **The Launchkey 25 Mk4 Mini** needs a driver before its custom modes can be read.
4. None of it has run on the owner's unit yet.
