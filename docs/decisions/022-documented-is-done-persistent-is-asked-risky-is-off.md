# 022 · What is documented is done; what persists or is lost is asked first; what is untried stays off

**Date:** 2026-12-05 · **Status:** accepted (the owner's words, 2026-12-05: "changing FX settings is acceptable, enable the x/y knobs, one (disable-able) warning on use. rough rule: we do everything that is documented behavior, we warn when deleting / editing / overwriting something persistent across reboots. we disable and safeguard all experimental/risky behavior until verified or with an explicit and informed user consent (like browser SSL warnings) / same for program change, warn when we lose something.")

Amended by [067](067-every-action-has-an-impact-and-each-actor-an-allowance.md) (2026-12-07): a caution is an impact class now, and what is asked follows the person's allowance; by default the EP-133's X and Y and a Circuit Tracks project are still asked, a Circuit Tracks patch no longer.

## Context

[Decision 020](020-live-control.md) sent nothing that stores and no program change, so the EP-133's knobs X and Y (which change an FX setting the device keeps) and the Circuit Tracks' patch and project select (which load over what is playing) were left out.
That line kept the app safe, and it kept it from doing what the devices document.

## Decision

- **What a vendor documents is done**: a message in the vendor's guide is sent, whatever it changes on the device.
- **Before deleting, editing or overwriting something the device keeps across a restart, or losing something it holds, the app asks**: one question for each kind, before its first message, saying what will change or be lost; _Send_ sends it and answers it for the visit, _Send, and don't ask again_ answers it in this browser, _Don't send_ sends nothing. The messages touched while it asks wait (a knob's last value); "Ask again" brings every question back. In code a remote control's `cautions` name them; the app asks (`src/app/drivers/RemoteControl.svelte`).
- **What is experimental or risky stays off** until it is verified on a device, or until the person consents after being told what may happen, as a browser's certificate warning asks: nothing here takes that path yet.
- **Now asked:**
  - the EP-133's knobs X and Y (CC 12, 13, 14.5): they change the FX setting the device keeps in its project;
  - the Circuit Tracks' program changes (p. 10): a patch on a synth's channel, a project on 16, each loaded over what is playing, so an edit not saved on the device is lost.
- **Not asked:** a Circuit Tracks patch, drum or project edit by CC or NRPN: it lives in RAM and is lost on a restart unless saved on the device (User Guide pp. 23, 33, 36).
- **Still off:** the EP-133's program change and bank select: which sound a bank and a program reach, and what the choice replaces, is one line in its guide (14.1); untried until verified.
- This amends decision 020's line: a program change and a message the device keeps are live control now, asked first; SysEx still never goes through a remote control's `play` (a read by its own path, decision 021).
- The writes of [decision 004](004-writes-follow-others-and-need-a-way-back.md) (a sample, a patch or a project replaced by SysEx) keep their tiers, their way back and their snapshot.

## Why

- The devices' own controls do these things with no question; a remote control that refuses them is less than the device.
- A question before a change that can't be taken back is what every tool that deletes asks; a question that can be switched off doesn't stand in the way of someone who knows.
- Untried behaviour can do what nobody expected, and a device is not ours to experiment on unasked.

## Consequences

- Each caution is tested in core (`src/core/devices/remote-control.test.ts`), and the asking driven in Chromium against a fake device: nothing goes out before the answer, the last value goes out on _Send_.
- A new control that changes what a device keeps comes with its caution, or it is not offered.
