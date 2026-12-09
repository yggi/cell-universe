# 126 · A route's channels: mono and stereo summed, doubled and split

**Date:** 2026-12-09 · **Status:** accepted (the owner, 2026-12-09: "stereo/mono should be flexible, we can also split the L6max stereo channels into mono" and "channel key is ok"; "go ahead with 204") · cell-universe#204, builds on [053](053-jacks-bundles-and-modes.md).

## Context

- A jack's stream knows its channels (decision 053), but a route named only a jack, never a channel of it, and nothing compared the channels at its two ends.
- The owner's studio needs both:
  - the L6max's mono AUX SEND 1 into the Circuit Tracks' Input 1 and the NTS-1's stereo output into its Input 2, one jack of two sockets;
  - AUX SEND 2, mono, into the EP-133's stereo input.
- `signalPaths` never proposed a cable into a jack a route took, so a split jack's free side was never offered.

## Decision

- **An audio route may say its channels**, an optional `channels` on it in the setup's page: `out` and `in`, each a channel from 1 or a list of them; an end not named takes all its jack's.
  - A reader that doesn't know the key passes it by, and one it can't read is passed by, so the format stays version 7 ([format.md](../format.md)).
- **The owner's rules join them** (`src/core/setups/channels.ts`):
  - as many out as in: each to its own;
  - several into one: summed;
  - one into several: the same signal on each;
  - a stereo input split into two mono inputs, or a stereo output into two mono outputs, by routes that each take one channel.
- **Shown where it isn't each to its own:**
  - a wire's label on the graph says how its channels meet (`L+R → 2`, `1 → L R`), with ⚠ where it can't be (a channel the jack hasn't, three into two);
  - a route's row has a menu of every way it may take one channel or all at each end, the default first;
  - the agent reads it from `setup_read` and writes it with `setup_add_route`.
- **A jack's channels may be named** by its driver (`names`), where not L and R: the Circuit Tracks' Inputs 1 and 2.
- **Free while a channel is:** a cable may be proposed into a jack while one of its channels no route takes, naming that channel. Two cables into one jack are two wires, told apart by their channels.

## Why

- **The rules, not a problem, by default:** the owner set them, and a mismatch is what such studios do every day; the label makes it seen.
- **Channels on the route, not jacks split in the driver:** the Circuit Tracks' and the L6max's stereo inputs are pairs a stereo cable takes whole, and splitting them as jacks would lose that.
- **The cable decides, so the route says it:** a stereo output into a mono input on a plain TRS to TS cable gives the left channel alone, not the sum, and a balanced mono send into an unbalanced stereo input gives the right channel inverted. The menu's choices name what the cable does, and #209 hears which it is.

## Consequences

- `Route.channels`, `JackStream.names`, `channelPlan`, `channelChoices`, `Wire.channels`, `PathStep.channels`, held by `src/core/setups/channels.test.ts` and the owner's studio in it.
- Next: the NTS-1's and the MS-70CDR's jacks (#206, #207) complete the studio; the channels heard and captured by a check (#209).
