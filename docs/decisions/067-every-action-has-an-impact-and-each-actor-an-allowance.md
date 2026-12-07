# 067 · Every action on a device has an impact, and each actor an allowance

**Date:** 2026-12-07 · **Status:** accepted (the owner, 2026-12-07: "we should not make that hardwired special case rules but generalize: #62 leads the way, each control is classified as: read …, trigger …, toggle …, ephemeral/parameter set …, permanent set …, destructive set …, transformative set … and finally experimental set … user can set up to which level agent is allowed to act, when it has to ask and what is forbidden, with sane defaults. same mechanism for learned midi messages. they are controls of a blank template device, and classified by the user.") · Amends [022](022-documented-is-done-persistent-is-asked-risky-is-off.md), [045](045-circuit-tracks-face-memory-and-editor.md)'s asking, [056](056-a-mixer-set-presets-and-scenes.md)'s asking and [063](063-an-agent-plays-the-devices-on-the-apps-clock.md)'s; follows [cell-universe#62](https://github.com/yggi/cell-universe/issues/62)

## Context

What was asked before it was sent had grown one rule at a time: a driver's cautions (the EP-133's X and Y, the Circuit Tracks' program changes), the L6max's controls never heard and its scenes, the Circuit Tracks' patch loaded into working memory, each asked its own way and each with its own "don't ask again".
An agent's sequence was asked where a driver's caution matched and nowhere else, so a control the person learned on a device with no driver went out unasked, and the L6max's Undo sent to the mixer with no question at all.
The word "effect" was taken: it is an audio effect here (decision 052) and on the devices themselves, so this record says **impact**.

## Decision

1. **Every action on a device is of one impact**, least first (`src/core/devices/impacts.ts`):
   - **read**: changes nothing and does nothing on the device (a list, a snapshot, what it sends heard);
   - **trigger**: changes nothing but is heard or seen (a slot or a one-shot played, a probe);
   - **toggle**: starts something until it is stopped (a note on until its note off);
   - **parameter**: sets a value the device forgets on a restart (a level, a cutoff, a program change, a patch into working memory);
   - **persistent**: writes what the device keeps across a restart (a setting saved, a sample added);
   - **destructive**: deletes or overwrites more than values (a sample, a patch or a project replaced, a project loaded over one playing);
   - **transformative**: turns the device into something else (a firmware update);
   - **experimental**: unverified or undocumented, with a fair chance of bricking it.
2. **A message's impact** is the greatest a driver's class matching it says (`RemoteControl.impacts`, decision 022's cautions generalised), else what its control says, else its kind's: a note toggles, a control or a program change sets a parameter, anything else is experimental.
3. **A learned control is one of a blank device's**, classified by the person on its device's page, kept as `impact` in its `controls:` entry (docs/format.md); unclassified, it is experimental.
4. **Each actor has an allowance**: up to one impact done at once, up to another done once asked, nothing beyond. They are set in Settings → Acting on devices and kept in this browser, so an agent that writes the library's pages can't raise its own.
   - **The person**, by default: at once up to parameter, asked up to experimental (decision 022's informed consent).
   - **An agent**, by default: at once up to parameter, asked up to persistent; destructive, transformative and experimental refused.
5. **One gate**: `devices.play` sends a message only as far as its actor's allowance goes, and one that must be asked only once asked; `devices.allows` asks with what the impact does; a sequence (decision 063) judges each step and asks once, first, refusing the whole before anything is sent where one step is past the allowance.
6. **Now so**:
   - the EP-133's X and Y are persistent, so they are asked;
   - a Circuit Tracks patch by program change, or loaded into working memory, is a parameter, done at once;
   - a Circuit Tracks project by program change is destructive, so it is asked;
   - the L6max's controls and scenes are parameters, done at once, their Undo saying which controls it can't set back, never having heard them;
   - a slot played and a setup's probe note are a trigger and a toggle;
   - the agent's `device_controls` gives each control's impact and whether it may send it.
7. **"Don't ask again"** stays the person's, for the remote control's questions; an agent's questions follow its allowance alone.

## Why

- **One scale and one gate**: a new driver, device or tool says what its actions do and is governed with no rule of its own; the person sees one list and sets two lines per actor.
- **Impacts, not devices**: what a message does is a fact about the device, written once by the driver or the person; how far to go is a choice about who acts, made once.
- **Kept in the browser**: the allowance guards against what acts through this tab, so nothing that acts through it may change it.
- **Learned is experimental until said**: nobody documented it; the person who learned it knows what it does, and says so in one choice.

## Why not the others

- **A caution per kind of message, as before**: each new device and tool added its own asking, two of them differently, and an agent's reach followed whichever had one.
- **A way back as its own axis** (the L6max's unheard controls): a parameter is undone by the device's restart at worst; the toast says what an Undo can't set back, and an owner who wants parameters asked sets that.

## Consequences

- `src/core/devices/impacts.test.ts`, `src/core/agent/sequence.test.ts` and `src/core/devices/remote-control.test.ts` hold the scale, the verdicts, learned controls classified, and a sequence refused or asked by an allowance.
- `node tools/livetrak/e2e.mjs` (2026-12-07: passes) sends an unheard control at once, then, with the person's allowance lowered in Settings to toggle, holds one until yes.
- `node tools/circuit-tracks/e2e.mjs` loads a patch with no question.
- `node tools/mcp/devices-e2e.mjs` sees knob X persistent and asked, Vibrato done at once.
- Nothing new goes on the wire: what is sent is what was sent; only when the person is asked changed, and what an agent may never send.
- Writes to a device's flash (decision 004) stay off; when they come, each declares its impact, and the snapshot before it stays required.
