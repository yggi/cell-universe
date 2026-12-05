# 018 · A placement keeps the device's checksum: a slot with the same `crc` holds what it held

**Date:** 2026-12-05 · **Status:** accepted (the owner, 2026-12-05: "change the format for the checksum").

## Context

A snapshot places what a device held, slot by slot: `slot`, `item` (the hash of what was read) and `name` (decision 012).
Pulling the EP-133's samples again (cell-universe#3) has to know which slots changed without reading their audio, which is the slow part (about 65 kB/s).
The name and the length were all a placement could compare, so a sample re-recorded at the same length under the same name was missed.
The EP-133 reports a checksum in each slot's metadata (`crc`, among the slot fields ep133-sysex lists, `src/metadata.ts` @ v0.2.0, read; present in its `FakeDevice`'s capture from hardware).

## Decision

- **A placement may carry `crc`**: the device's own checksum of what the slot holds, as the device reports it, written as text (`crc: "2874448156"`) so no reader rounds it.
- It is the device's word, not the library's: the library never computes it, and compares it only with what the same device said before.
- **A slot is unchanged** when its `crc` is the one the last snapshot placed and the library holds that placement's item; where either side has no `crc`, the same name and the same length decide, as before.
- The format stays `cell-universe/2`: the key is optional, and a reader that does not know it keeps it as written.

## Why

- A checksum the device keeps is the cheapest true answer to "did this change", and it costs one metadata read the driver already makes.
- Text, because a 32-bit checksum is past what some YAML readers keep exact as a number.

## Consequences

- A renamed slot with the same `crc` is not pulled again: its placement takes the new name and keeps its item.
- Other drivers may fill `crc` from their own devices' checksums; none does yet.
