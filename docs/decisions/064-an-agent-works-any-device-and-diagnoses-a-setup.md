# 064 · An agent works any device, and diagnoses a setup

**Date:** 2026-12-06 · **Status:** accepted (merged as #75, 2026-12-07; the owner, 2026-12-06: "try to keep device control general, not specific to our reference hardware. idea: let the agent help debugging setup problems and provide proposals").

## Context

Decision 063 gave an agent the devices, but only what the EP-133 needed: a driver's cc controls set and its pads played.
A driver declares more (14-bit controllers, NRPNs, RPNs, program changes, values by what they mean, parts on channels), and the person names more on a device's page (decision 027), and none of it was offered.
The owner's questions are a setup's: "why does X not sound when I press the keyboard on Y?" and "how can I get the delay effect from the Circuit Tracks onto a recording from the EP-133?"
A setup already knows its devices' jacks, what each passes through, its routes and each wire's state, and checks a wire by a probe or a sound heard (decisions 048, 053 and 055); an agent could read none of it.

## Decision

1. **Every kind a device declares is sent** (`controlMessages` in `src/core/agent/sequence.ts`, by webmidi's writers): a cc, a 14-bit controller's two halves, an NRPN's or an RPN's four controllers (a 7-bit value ×128, or `value14` whole), a program change; the bend and pressure are refused, as the app sends neither live.
2. **A value by what it means** where the driver names its values (`"Delay"`), and **a note by number on a part**, the part by its id or label on the channel set for it, or the device's first.
3. **The controls the person learned on a device's page are a device's controls too**, beside its driver's; a device whose driver isn't here plays by them alone, with no cautions known.
4. **A device is named by its page or its title** in every device and setup tool.
5. **Five setup tools** (`src/app/contrib/agent-setups.ts`): `setup_read` reads a setup as nodes, jacks and wires with their states; `setup_paths` finds how a signal goes between two devices, `via` a third where asked; `setup_check` checks wires as the Setups view does, at most 12 a call; `midi_listen` sums up what a device sends while the person plays it, at most 30 s; `setup_add_route` adds a route to a saved setup as the agent's change.
6. **Paths and proposals are pure** (`signalPaths` in `src/core/setups/paths.ts`): every path of at most 5 wires, each device on the way passing the signal by what its driver declares (its source quoted) or, where it declares nothing, taken to and said so; a path's first absent or failed wire is where it is blocked; where no path is clear, up to 3 proposals of cables between free jacks not over USB, fewest added first, connectors named.
7. **What no jack carries is said in words** (a device with no MIDI output, a USB that carries no audio), and a way through the computer that isn't live (recorded, then played) is said beside it.
8. **Nothing new goes on the wire for a setup**: a check sends what decision 048's checks send, and listening sends nothing.

## Why

- **General by declaration**: what the agent can do with a device is what its driver and its page declare, so a new driver is an agent's at once, with nothing written for it here.
- **Diagnosis is the graph's**: the jacks, their `through` and the wires' states already answer most "why doesn't it sound", and a proposal is a path with cables added, so one search answers both questions.
- **Sources quoted**: a device passing a signal is a fact from a guide, so the agent can say where it was read, and say plainly where nothing was.
- **Listening by channel**: a keyboard on one channel and a synth's part on another is the commonest silence, and only what the keyboard sends shows it.

## Why not the others

- **Raw MIDI from the agent**: past every driver's documents and cautions (decision 063).
- **Effects modelled in jacks**: whether a device's delay acts on what comes in at its inputs is a guide's sentence per device, not a stream; the agent reads it from the source `setup_paths` quotes.
- **Proposals through USB between devices**: the computer is the host a device's USB reaches; a device acting as a USB host is a driver's to declare when one does.

## Consequences

- `src/core/agent/sequence.test.ts`: a cc14's halves, an NRPN's and an RPN's four, a program change, a value by its meaning, a note on a part, and each wrong one said.
- `src/core/setups/paths.test.ts`: a declared MIDI path blocked at its failed cable; the EP-133's output through the Circuit Tracks' inputs, by its guide, to a soundcard proposed with two cables; a pass taken where a driver declares none; what no jack carries.
- `src/core/agent/heard.test.ts`: notes, named controls, programs and a clock by channel, and its sentence.
- `node tools/mcp/setups-e2e.mjs` (about 40 s, by hand; 2026-12-06: passes): a fake Circuit Tracks and Scarlett; a note on Synth 2's channel, the setup read and checked, a channel heard, the missing way to the computer proposed, added as a route, checked, failed with the cable pulled and narrowed, blocked there, and undone.
- The owner's two questions, answered from the drivers here: the keyboard's MIDI path, its channel heard against the synth's parts' channels, then the synth's audio on to where it is heard; and the EP-133's output into the Circuit Tracks' Inputs 1 and 2, which its guide says are mixed with its own sounds, whether its delay acts on them a question for the guide.
- Learned controls are sent to their device: they were heard from it, but no vendor documents them; the owner merged it so (decision 004 covers what a device keeps, and a channel message keeps nothing).
