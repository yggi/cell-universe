# 173 · A device is read as it connects

**Date:** 2026-12-16 · **Status:** accepted, built (the owner, 2026-12-16: "also an automatic reading per device on connection (all devices)") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [013](013-devices.md), [047](047-a-face-as-data-and-samplers-declared.md) and [172](172-a-microcell-unit-brings-its-own-manifest.md)

## Context

A device page was read only on the person's click (Read, decision 013): its firmware, facts and holdings kept as a snapshot.
A microcell unit on a build its driver doesn't keep brings its own manifest on a read (decision 172), so until its first read the app plays it by the controls its driver keeps.

## Decision

- **Every device whose driver reads is read as it connects**: as MIDI is granted with it plugged in, as its ports appear, and as its page is added; one after another, a read or pull the person started going first.
- **The read is the plain one**: what Read does, never a sampler's slots or their audio (`samples`, decision 047), so nothing is asked that costs the device.
- **Quiet**: no toast; its page's Manage › Driver says when it was last read on connection and what it said, or why it failed.
- **Each page can say not to** ("Read it when it connects", kept in this browser by page name); on by default.

## Why

- **A read writes nothing to the device** (decision 004): it is the inquiry and requests its driver documents; a snapshot is kept only when what it holds changed.
- **The app knows what is plugged in before it is played**: its firmware, and a microcell unit's own controls and face (decision 172), without a click.
- **Quiet and refusable**: a device that answers slowly or not at all is said on its page, not in a toast each time it is plugged in.
