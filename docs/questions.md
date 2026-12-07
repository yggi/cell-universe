# Questions

What is open, and whose question it is.

## The repository

The owner, 2026-12-05: cell-universe "might also align with or subsume the repository functionality in cells, mainly consumed by Jambot currently".

What cells has (read at yggi/cells 0db98db): `src/repository/`, exported as `@yggi/cells/repository`: query by style, fit, learn, recognise, extract, decompose, the catalogue; the seed library in `fragments/`, a module of cells.
It is stateless by design: the learned layer is plain data a frontend hands each query, merged there, never stored (cells decision 048); and it reads the parser, the compiler and the meter's taps to judge a fragment's fit (cells decision 047).

**Decided, 2026-12-05: the first way** ([decision 008](decisions/008-the-users-fragments-live-here.md)). The three, from least to most:

1. **cell-universe stores, cells computes.** cell-universe keeps personal fragments, learned layers, provenance and sync, and hands them to cells' repository as its layer; cells keeps the algorithms and the seed. Nothing in cells moves. _Chosen._
2. **The seed library moves.** cells keeps the algorithms; its seed (`fragments/`) becomes content cell-universe serves. Cells' own tests read the seed, so this needs cells to keep a test copy or take it at a tag.
3. **The repository moves.** Its modules leave cells for a core of their own. They read the language's internals (fit compiles, recognise reads), so this is a large extraction, like cells' own out of Cell studio.

Left open: whether Jambot keeps what its jams learn in a library later (Jambot's choice; how it stores it today is not read here).

## Repositories

The concept is [repositories.md](repositories.md) (decision 040, accepted 2026-12-06); what it leaves open, and whose:

- **The format's third version**, agreed with the concept: `kind: repository` and its keys (`adapter`, `address`, `mode`, `access`, `editable`, `scope`) written in format.md by the first pull request that reads one.
- **The words** _repository_ (cells' query engine, git's) and _adapter_, in the hub's glossary: proposed at yggi/music-commons, the owner's to merge.
- **How a link names a remote page**: under its repository's page (`[[repositories/cells/…]]`), or SilverBullet's federation (`[[!host/page]]`, to check against a pinned version).
- **Editing cells pages here**: decided, the text with cells' diagnostics ([decision 041](decisions/041-cells-text-edited-here.md)); the studio's views through cell-ui are the next step, the owner's, with Cell studio.
- **A shared universe's index** for a host that can't list: its form, and whether it is a hub contract.
- **Which web sources** allow other sites to read them (CORS), checked one by one, not assumed.

## Setups

- **Webmidi's setup on a setup page**: decision 048 keeps the routing matrix webmidi's; whether a setup page carries one (as the routing of its MIDI) waits for a frontend that shares it (cell-universe#6's fourth question).
- **A device's state**: a driver's parameters and one assignment with provenance are [decision 074](decisions/074-a-devices-state-is-its-parameters-with-provenance.md); a state is ephemeral, lasting only distilled as a snapshot, a preset or a scene, and a setup's `loads` is approved; still to build on cell-universe#62: the app's views moved onto it, `loads` read and applied as a diff.
- **This computer as one device**: a local driver for the computer, its audio interfaces its ports, drawn once, and everything browser- and machine-specific behind it (the owner, 2026-12-07); cell-universe#80.
- **Firmware**: what a device can do as its hardware and a stack of firmware deltas, community firmware as pages ([decision 075](decisions/075-what-a-device-can-do-is-its-hardware-and-its-firmware-stack.md), proposed; cell-universe#86); a device page's `firmware:` key is a format addition, the owner's to approve; firmware files kept and flashed, cell-universe#81.
- **Routes of other signals** (a card carried by hand, a network, DMX): a route carries MIDI, audio or a clock's pulses, and a reader passes a route of a signal it doesn't know by (decision 054); each other signal is added with the first driver whose jack needs routing.

## A studio

The owner, 2026-12-05: writing and playing cells stays in Cell studio for now; a shared studio library, or a studio inside cell-universe, is a later step.
Whose: the owner's, when cell-universe has a surface a studio would sit in.

- **Where a recipe keeps an effect** ([decision 052](decisions/052-cells-instruments-and-where-effects-go.md), [decision 071](decisions/071-the-librarys-recordings-handed-to-cells.md)): a recording is a voice of a cells piece now, so an effect is cells' over it; a recording's `recipe` naming one (a fragment, its parameters) is a change to the library's format, the owner's.

## Gaps in cells

To file on cells as a handshake when cell-universe needs them, not before:

- **A MIDI card sends no control change and no program change** (cells `docs/language/midi.md` @ 0db98db): a cells arpeggiator can play a device but not recall its patch or move its knobs.
- **Nothing transforms live events** ([cells-processors.md](cells-processors.md), checked at v0.35.1; yggi/cells#1053): what keeps a live arpeggiator out of cells.
- **FM has no feedback and no loops between operators** (cells `docs/language/physics.md` @ 0db98db): a DX7 patch can't be written exactly in cells, so the DX7 engine is its own.

## Devices

- Whether a pack built here loads in Components and plays on the Circuit Tracks (the owner, on hardware); Components' transfer of samples and projects.
- Whether the FM-1 takes standard DX7 SysEx.
- Whether the NTS-1 mk2's units can be sent over SysEx.
- The recovery story of each device, checked rather than remembered ([devices.md](devices.md)).

## An agent

- **The words** _agent_ (a model acting through tools) and _tool_ (MCP's sense, where `tools/` is this repository's scripts), for the hub's glossary before more files carry them: the owner's to propose at yggi/music-commons ([decision 057](decisions/057-an-agent-reaches-the-app-through-a-bridge.md)).
- **Two agents at once** (Claude Desktop and Claude Code each starting a bridge): the second finds the port taken and links no tab; whether a second bridge should hand its calls to the first is open until it is wanted.

## The local stack

- **A library from GitHub Pages moved to a space**: each origin keeps its own browser storage, so a library kept only at the Pages address comes to the stack by its mirror's folder becoming the space's; a step in the app that sends it is open ([decision 060](decisions/060-silverbullet-keeps-the-library-where-the-app-is-served-beside-it.md)).
- **SilverBullet's search and revisions in the app**: `/.search/query` (words, phrases, meaning) and `/.revisions/` beside our queries and the Undo, where and how.
- **SilverBullet's own MCP endpoint** beside the bridge: for an agent that only reads and writes notes, whether to point it there too.

## Platform

- Whether Chrome on Android offers a directory picker; if not, the tablet's library lives in OPFS alone and reaches the desktop only by sync.
- Several devices on one tablet: a powered USB hub, tested early.

## Words

Clashes written in the hub's glossary before a file carries them: _plugin_ (cells' show plugins and plugin-fragments; here, drivers), _slot_ (a cells MIDI card's output slot; an EP-133 sample slot; here, a bundle's), _fill_, _patch_ (flow3r-aeiou's JSON instrument; cells' text edit; webmidi's patchbay; here not used: an instrument), _module_ (cells' processor after its voices; here not used: a processor), _sound_ (cells' voice or mix; the EP-133's samples; here not used: a recording), _engine_, _project_, the words decision 012 brings: recording, processor, bundle, crate, layout; and decision 046's: _soundcard_ (here a generic driver) and _audio interface_ (a capability), the owner's to propose at the hub.
