# 227 · A LiveTrak read over its editor's port, the L6 under the L6max

**Date:** 2027-01-01 · **Status:** proposed, built (the owner, 2027-01-01: "again a foundational l6 driver, and the L6max as a layer on top", pointing at philmillman/zoom-l6-companion "for advanced access")

## Context

Decision [054](054-the-livetrak-mixer.md) sent the L6 nothing until a trace agreed with its CC map, and decision [055](055-jack-modes-and-a-mixer-followed.md) left ZOOM L6 Editor's port alone.
philmillman/zoom-l6-companion (@ d97fb14, MIT) has since recorded L6 Editor with both models: what it asks, what it gets, and the command behind each setting it writes.
Its capture of an L6 (`01-connect`) holds the same 66 CC numbers as midi.guide's L6 map, and its capture of an L6max (`maxA-connect`) the same 94.
Nothing here was run on hardware.

## Decision

1. **The L6 is the foundation.** `liveTrakLayers(m)` is every layer both models have, made for a model's channels: found, jacks, inside, USB audio, controls, mixer, scenes, settings, pads, card. The L6 has those alone, so its mixer is followed and set as the L6max's is.
2. **The L6max is a layer on top** (`L6MAX_LAYER`): the settings it alone has. What differs by channel count or CC number is its map (`L6MAX_MIX`), made by the same code as the L6's (`mixerOf`).
3. **Read over the editor's port, in the editor's own words.** A read sends the identity request, `F0 52 00 00 2B F7` and `46 02 <pad>` for each of four pads, each once: six messages, all of them reads, as the editor was recorded sending them. No heartbeat is sent, so no session is held. It runs as the device comes, as every driver's read does (decision 173), and its page can turn that off.
4. **Only what a capture showed to follow a setting is read.** 40 of the L6's settings; of the L6max's, its USB audio mode, Monitor Point and Sub-Out Point. The rest of the L6max's dump looks like the L6's moved, which is a guess, so it is left out.
5. **A driver may say a sibling port is the one it is read over** (`SiblingPorts.reads`), as one may play its notes (decision 164). Its model answers there, and a read's `values` stand in the device's state as read.
6. **What only a menu sets is a parameter all the same**, standing where it acts in the device's graph: an AUX send's point on its channel, an effect's knobs at the EFX, Monitor Point before MONITOR. A face says it and can't turn it (`FaceParam.fixed`), for any driver.
7. **A scene recalled forgets the menu settings a scene holds** (`recallsMenus`): the effects' knobs and the AUX points.

## Not done

- **No setting is written.** The commands are known (`31 <id> …`, each in its parameter's `seen`), and decision [004](004-writes-follow-others-and-need-a-way-back.md)'s tier 3 would allow them with a way back; they need the editor's session held by a heartbeat, and change what goes on the wire, so they wait for the owner's word.
- **The pads are not played.** Their notes are read on an L6, and not yet found in an L6max's dump.
- **A CC map changed in L6 Editor is said, not followed**: the read names the controls that moved.
- **File transfer mode is not switched from here**, and the card's files are not listed.

## Consequences

- L6 Editor and this app must not both be open: Zoom says not to use the port, and the community's notes say two sessions overlap badly. A read that gets no answer in two seconds says so.
- A unit whose firmware lays its dump out otherwise is told by its first byte and its length, and then nothing of it is read.
- The L6max's remaining settings are found by reading twice with one changed between, on the unit ([#60](https://github.com/yggi/cell-universe/issues/60)).
