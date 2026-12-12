# 148 · A sampler's pull shared, the Circuit Tracks' over its file protocol

**Date:** 2026-12-12 · **Status:** accepted (the owner, 2026-12-12: "hacks code is enough for writing to the device. we start with reading, wiring it into our driver architecture, ideally generalizing and abstracting. one component for sample managment on the device, shared between all samplers, and the device driver holds the details how the upload/download is actually realized. sharing one with ep-133 would be a good start.") and built for reading · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [009](009-circuit-tracks-packs.md) and [047](047-a-face-as-data-and-samplers-declared.md)

## Context

Decision 047 made a sampler's samples one description (`SampleStore`) and the app's pull, list and slots one view for every sampler.
Each driver still wrote its own half of the pull: which slots the library keeps unchanged, the progress, the stop, the placements.
The Circuit Tracks had no pull over USB: decision 009 waited for a recording of Components before anything spoke its file protocol.
Circuit Hacks (Ghillermo/CIRCUIT-HACKS-RC, MIT) now publishes code that speaks that protocol on stock firmware, run in emulation of the stock firmware and on its author's unit, reads and writes.

## Decision

1. **Circuit Hacks' code is the Circuit Tracks' source for its file protocol**, reads and writes, in place of decision 004's recording of Components (the owner's word). Its hazards are guards here: a session asked for before it is opened, never opened twice, closed once.
2. **A sampler's pull is shared in core** (`src/core/devices/samples.ts`): `keptAs` decides what the library keeps unchanged (the device's checksum, else name and shape), `pullSlots` pulls the rest by the driver's own `pull`, its progress said and stopped when asked, and `slotPlacements` places every slot. The EP-133 moved to it first; the Circuit Tracks uses it as its second.
3. **The driver holds how a slot comes and goes**: its protocol, its file, its checksum; the app's samples view stays one for every sampler.
4. **A link may gather a request's many replies** (`Link.gather`): a list or a file in packets, kept until the driver's test says done, its timers the host's, so a protocol's reading stays pure in core.
5. **The Circuit Tracks' samples are pulled only when asked** (`ReadOptions.samples`): its file session stops the transport and locks the panel, so a plain Read leaves it alone. The loaded pack's 64 slots are read, each with the device's CRC-32.

## Consequences

- Writes (a sample, a pack, a project sent) come next over the same protocol, a snapshot first (decision 004's way back), then `SampleStore.send` moves to `link`.
- A Circuit Tracks' samples are read only from the loaded pack; the other packs, their projects and patch banks wait.
- A plain Read of the Circuit Tracks places its synths alone, so its samples' slots show as last pulled until the next pull.
- Not yet run on the owner's unit (#60).
