# 004 · Writes follow others and need a way back

**Date:** 2026-12-05 · **Status:** accepted (the owner, in the planning conversation of 2026-12-05): "we follow what others do and works out; we look for systems with fallbacks like a bootloader and the option to restore original firmware if things go wrong".

## Context

ep133-sysex and KO-Multitool are read-only by design, and ep133-sysex's `SAFETY.md` sorts commands into tiers; a library that loads devices must write.

## Decision

- **Four tiers, by where a write's bytes come from:**
  1. **read**;
  2. **write by a vendor's spec** (Novation's documented patch SysEx);
  3. **write by replaying a vendor tool's recorded traces** (TE's Sample Tool, Novation Components), or by what an established community tool already does;
  4. **write on a guess: never.**
- **A driver states its device's way back** (a bootloader, an official firmware restore) and the prior art it follows; a write capability is enabled only when both exist.
- **A snapshot before every write**, automatically, of what the write overwrites.
- **Nothing that flashes firmware** is a capability of cell-universe.

## Consequences

- The library is the safety net: a write can always be undone from the snapshot taken before it.
- A recorded trace of a vendor's tool is both the source of a write and its test fixture (ep133-sysex's trace schema).
- The order of writing follows the ways back: flow3r first, Circuit Tracks patches, then EP-133 and Circuit Tracks samples ([../roadmap.md](../roadmap.md)).
