# 209 · Cables with plugs and splitters, format 15

**Date:** 2026-12-30 · **Status:** proposed (the change of the format accepted by the owner, 2026-12-30: two formats, cables first, layer pages after them) · Builds on [048](048-setups.md), [053](053-jacks-bundles-and-modes.md), [127](127-a-routes-channels.md), [168](168-setups-in-layers-with-absences-and-ranges.md), [207](207-one-graph.md) and [208](208-the-names-of-one-graph.md)

## Context

A setup's page wrote a route from a device to a device, its jacks beside it as words, `out: Output`, and its channels as a map of their own.
A splitter, one plug at the EP-133 and two at a mixer, was two routes that said nothing of each other, though a socket takes one plug.
The graph under a setup already names a wire's ends by address ([207](207-one-graph.md), point 19); its page did not.

## Decision

1. **A setup's page writes `cables`**, in place of `routes`: each a map of `from`, `to`, `signal` and an optional `note`.
2. **A plug is an address**: `[[devices/ep-133#output]]`, the device's page and the jack by its driver's id, and past the link the channels it takes there, `/1` or `/1+2`; `computer` for this computer, no jack said where none is known.
   A link into a page is what SilverBullet reads too, so a cable's ends open their devices there.
3. **A side with several plugs is a list**, and the cable a splitter: one plug against several goes to each; as many against as many go each to its own.

   ```yaml
   cables:
     - from: ['[[devices/ep-133#output]]/1', '[[devices/ep-133#output]]/2']
       to: ['[[devices/l6max#input-1]]', '[[devices/l6max#input-2]]']
       signal: audio
   ```

4. **Which plugs are one cable follows from the sockets**: two ways out of one socket, or into one, are one cable, of the same signal under the same note; each side of a pair of sockets (`×2` in its driver's connector) is a socket of its own.
   Nothing asks the person whether a cable is a splitter: adding a second one at a taken socket makes it so.
5. **In code a cable is read as its routes** (`routesOf`, `cablesOf`, `src/core/format/cables.ts`), one from a jack to a jack each: a check hears one way through a splitter at a time, and its state, its channels and its layer are that way's.
   The graph draws each as a wire of its own out of the one socket, for the same reason.
6. **A jack is named by its id on the page and said by its label on screen**; words no jack is known by stay the person's, in the address.
7. **A library is written as its own version writes it until the person upgrades it**: version 14's setups keep `routes`, and either key is read in any version.
   Upgrade turns each setup's routes into cables and an absence's `route` into `cable`; a route it can't read stays in `routes`, as it was.
   Making a mirror of a folder upgraded a library's own page to the newest version, not its pages; it now writes version 3 to a library of version 2, what a repository's page needs, and leaves the rest alone.
8. **The agent's tools say cable**: `setup_add_cable` and `setup_remove_cable`, for `setup_add_route` and `setup_remove_route`; `setup_read` says which wires are one splitter.

## Alternatives

- **One entry a plug pair, and a name for the splitter they share**: a name to invent and keep, for what the socket already says.
- **A splitter as a device of its own**: it has no driver, no page and nothing to set, and each cable through it would be two.
- **The jack's label in the address**: a label is the maker's words, in a language and with slashes in them; the id is what the modes and the graph name already.
- **Cables in code too, in place of routes**: every check, path and state is of one way through, so each reader would take a cable apart again; [208](208-the-names-of-one-graph.md) meant `Route` to go with its key, and it stays as the name of that one way.
- **Cables and layer pages in one version**: one press of Upgrade in place of two, and cables waiting on what layers still leave open; the owner chose two.

## Consequences

- An app older than this one doesn't open a library of version 15 and names the versions it knows: every browser and computer on one library is updated before Upgrade is pressed.
- Whether a plug fits its socket is not said yet: the drivers' connectors are words.
- A setup's count of cables counts a splitter once.
- The next version, 16, writes layer pages (cell-universe#475).
