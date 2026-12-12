# 153 · A device's state said and checked by hand, its parameters for the agent, and its program changed one way for every driver

**Date:** 2026-12-12 · **Status:** accepted and built (the owner, 2026-12-12, on cell-universe#103: "said values in a setup that can not be read should become part of a checklist to manually validate. they can also be used to debug problems later"; "program changes accepted for the circuit tracks, program change should be a general driver mechanism (midi layer) and ui across drivers, with overrides/specialization by driver-layers. disable-able warning and offer to save state to a page first when possible") · Builds on [004](004-writes-follow-others-and-need-a-way-back.md), [022](022-documented-is-done-persistent-is-asked-risky-is-off.md), [073](073-every-action-has-an-impact-and-each-actor-an-allowance.md), [074](074-a-devices-state-is-its-parameters-with-provenance.md), [080](080-the-clock-followed-led-sent-and-kept-on-a-setup.md), [145](145-a-devices-knobs-kept-as-a-preset-and-no-page-takes-anothers-place.md), [149](149-a-driver-is-hardware-plus-a-stack-of-layers.md) and [152](152-a-setups-page-in-tiers-its-devices-routes-and-settings-as-tables.md)

## Context

Decision 074 gave a device's state a `said` source, and nothing let the person say anything: a setup's clock was checked against the Circuit Tracks' and the EP-133's clock switches as they leave the factory (docs/clock.md, "Left").
The agent could list a device's controls (`device_controls`) and not its parameters, nor where a value came from, nor set several as one with a way back.
The Circuit Tracks' state left out the LFOs' flags (four on one NRPN, 0:122, and two fade modes on 0:123), its project's parameters on channel 16, and choosing a project, which loses more than values (073).
Program changes were each remote control's own list (`RemoteControl.programs`) and impact classes, the Circuit Tracks' and the MS-70CDR's, with no way to keep what plays first.

## Decision

1. **A program is a parameter, every driver's the same way** (`src/core/devices/programs.ts`): a parameter whose address is a program change on a part and which `recalls` (074), with what loading one `loses` in a line and its impact where it is more than a parameter's.
   MIDI 1.0's layer gives a device with no driver of its own one on its channel (`MIDI_PROGRAM`, 0–127, in the generic `notes` feature); a driver's own layers say theirs instead (149), as the Circuit Tracks' synth patches and project, the MS-70CDR's patch and the L6max's scenes do.
   `programsOf` lists them on the channels set, `programImpacts` says their impact to the gate (`impactClassesOf`), and `RemoteControl.programs` is gone.
2. **One way to load one** (`src/app/programs.svelte.ts`): Use › Programs on every device that has one (each its part, its channel, the program known now and how, Load), and the remote control's popover, both through it.
   Before a program that loses something the person is warned, the warning turned off for that device's program in a tap ("Load, and don't warn again", kept in this browser) and on again from Use › Programs.
   The warning offers to keep what plays first where it can: a driver's app half registers its own way (`registerProgramKeeper`; the Circuit Tracks' synth patch read where not known and kept as an instrument page), else what the state knows of the parts the recall resets is kept as a preset (145); where nothing can be kept it says so.
   The impact gate judges the message as every other (073): a Circuit Tracks project is destructive, asked of the person and refused to an agent.
3. **A recall may reach other parts** (`reaches`): a Circuit Tracks project sets both synths and the drums, so loading one forgets what was known of them too.
4. **The Circuit Tracks' remainder**: the project a part of its own on channel 16 (fixed), its parameters (p. 12) and its project select declared there; each LFO flag a parameter of its own on a band of the shared NRPN (`band` on an NRPN address: the parameter's value `v` is `band[0] + v` on the wire, a value heard there sets the parameter whose band holds it), off and on its two values, each fade mode its four.
5. **A setting only a device's menu sets is said, and a setup checks it by hand** (`src/core/setups/by-hand.ts`): a device's Edit › Settings lists its menu parameters, where each is set on it, its factory value, as known and how, as its history last kept it, and what the person says it is (kept in its state as `said`, with when; nothing is sent).
   A setup's Use › Settings adds a checklist after its loads: each menu setting it needs (a clock switch along its clock's path, a value selecting a jack's mode it uses, a value a load's preset holds), what it needs, why, and how it stands: read so, said so, set otherwise, or to check while only the factory's value is assumed; "It is" says it in a tap.
   What is said is kept in the device's history like every known value ([087](087-a-devices-history-its-page-by-sides-and-its-documents.md)), so a problem looked into later finds what the person said and when.
6. **The agent on the state** (`src/app/contrib/agent-devices.ts`): `device_state` lists a device's parameters, each how it is set (a CC, an NRPN and its band, a program change, or by hand with where), its values, and its value now with where it came from and when, narrowed by part, aspect or known; `device_assign` sets values by id or name, as numbers or words, planned as one diff (`assignmentPlan`: a recall first, its way back every value known over MIDI on what it resets), asked once in the app with each change from and to, judged by the agent's allowance, sent, undone as one with `undo_change`; menu settings are said back to set by hand, and with `said` nothing is sent: the values are what the person told the agent.
7. **No format change**: a said value lives in the visit's state and in snapshots' `parameters`, as every known value does; the warnings turned off are this browser's.

## Consequences

- A setup's clock problems still say "as it leaves the factory" until the person says the switch, and then say what they said; the checklist is where they say it.
- Every driver's program change is warned alike; one with `loses` says its own words, one without the generic line.
- A load of a Circuit Tracks project by a setup's `slot` is destructive: the setup's one question asks it, and an agent's setup_load is refused it.
- The L6max's end-to-end run read its history on Edit › General and its loads on a setup's first page: moved to Manage › History (151) and Use › Settings (152), fixed here.
- Left: a said value outlives the visit only in history, not in the next visit's state; reading the last snapshot back into the state, marked as kept rather than said, is a step for later.
