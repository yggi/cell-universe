# 057 · An agent reaches the app through a bridge

**Date:** 2026-12-06 · **Status:** accepted for the bridge, the link and the first tools, which only read (the owner, 2026-12-06: "bridge a)", and "go ahead"), for the library's writes (2026-12-06: "go ahead with the agent plan"), and for the devices' (2026-12-06: "change on wire accepted", decision 063); what lets an agent check what it made proposed, its own pull request.

## Context

The owner wants an agent (Claude Desktop, Claude Code, any client of the Model Context Protocol) to work the library and the devices from a prompt: "a Circuit Tracks pack of percussion and patches for industrial and IDM", or "sweep knob X on the EP-133 in 10 steps, play group A's pad 3 at each, full length, record each on the soundcard, and put the takes in a crate `office-chair-filterama`".
An MCP server offers tools (a name, a description, an input's JSON Schema) that the agent's client lists and calls; the client starts a local server and speaks to it over stdio, or reaches one over HTTP.
Everything the app can do lives in its tab: Web MIDI, Web Audio, the library in OPFS (decision 015), the questions it asks (decision 022); a page can't be a server a client starts or reaches.

## Decision

1. **A bridge, `tools/mcp/bridge.mjs`**: an MCP server over stdio that the person's client starts, and a link on `127.0.0.1:47133` that the app's tab opens.
   It knows MCP and the link and nothing of the library; Node alone, no dependency (decision 014).
2. **The tab declares the tools**: a provider declares `agentTools` as it declares actions (decision 034), each a name, a description, an input's JSON Schema, whether it only reads, and what it runs; the tab sends them when it links, the bridge lists them and tells the client when they change.
   A driver will declare its own, as it declares its actions (decision 037).
3. **The link is Server-Sent Events and POSTs**: the bridge sends each call down an event stream the tab opens, and the tab posts its tools and its answers back.
   The bridge answers only the app's origins (`https://yggi.github.io`, and `localhost` or `127.0.0.1` on any port, for `npm run dev`) and a code it makes on its first run, kept in `~/.config/cell-universe/bridge.json`; the person types the code once into Settings → Agent, where it is kept in this browser (decision 050: the machine's, not the library's).
   One tab is linked at a time, the newest; a call the tab hasn't answered in 30 s fails, said to the agent.
4. **An agent goes through the app as the person does**: a change to the library is written through the session with an Undo (decision 023); what a device keeps, or a loss of what it holds, is asked in the app's own dialog (decision 022); nothing is sent that a vendor doesn't document (decision 004).
   The client's approval of a call stands beside these, never in their place.
5. **The agent plans, the app performs**: anything timed (a sweep, a take, a pad played its full length) is one tool the app runs on its own clock, never a call per step, since a call takes the agent seconds.
6. **The order of the tools**, each step its own pull request:
   - Done: tools that only read: the library at a glance (`library_overview`), a query in decision 035's language (`library_query`), a page (`library_page`), the devices and what is plugged in (`devices`); and the bridge's own `cell_universe_status`, which says how to link when no tab is.
   - Done: the library's writes, each a change in decision 062's history the person sees and can undo: `tag_pages`, `write_note`, `make_crate`, `add_to_crate`, `compose_pack` (decision 009; the pack built from its page by the person, since the build is a download for Novation Components), and `library_changes` and `undo_change`, the agent undoing only its own and never over a later change.
   - Done: the devices', decision 063: `device_controls`, `device_send`, `device_play_slot`, `record_take` and `run_sequence`, only what a driver declares sent, a sequence checked whole and its cautions asked once up front, timed by Web MIDI's timestamps.
   - Done: any device and a setup, decision 064: every kind of control a driver declares or the person learned, a note on a part; `setup_read`, `setup_paths` with proposals, `setup_check`, `midi_listen` and `setup_add_route`.
   - Done: what lets an agent check what it made, decision 065: `recording_features`, a measure followed across takes against what was set; and a setup saved, a route taken off, a jack's mode set.
   - Done: a score performed, decision 069: `score_parts`, `perform_score`, `stop_playing` and `keep_performance`, as the app's one playback the person sees and stops, a kept one a change they can undo.

## Why

- **The tab is where the work is**: the devices are reached, the library kept and the questions asked there, so a tool that runs there needs nothing of the app written twice.
- **Tools declared by providers** keep one place to add one, as actions have, and a driver brings its own device's tools as it brings its panel.
- **SSE and POSTs** are in every browser and in Node's `http`, so neither side needs a library; a WebSocket would need one in Node, or its framing written by hand.
- **An origin and a code**: a page of another site can't reach the bridge, since the browser says where a page is from and the bridge refuses the rest; a program on the machine that isn't the person's agent doesn't know the code.

## Why not the others

- **A server over the mirror's folder, without the tab** (core is pure, the mirror a folder of pages): no devices and no audio, and it would race the mirror's sync while the app is open; kept for later, for what needs only the library.
- **WebMCP** (a page declaring its tools to an agent in the browser): no bridge at all, but not yet in the browsers the app runs on; the tools are the same shape, so it would be a second way in.
- **Driving the app's buttons through browser automation**: nothing to build, but slow and brittle, and the agent sees pixels, not what they mean.
- **The MCP SDK**: a dependency for about 150 lines of JSON-RPC over stdio.

## Consequences

- `tools/mcp/bridge.test.ts` runs the bridge as the client does and links a tab to it: MCP's handshake, a call relayed and answered, another origin and a wrong code refused, a tab replaced by a newer one, a call left unanswered failing.
- `node tools/mcp/e2e.mjs` (about 20 s, by hand; 2026-12-06: passes): Vite serving the app, the bridge started as a client would, the tab linked from Settings → Agent in headless Chromium, and each tool called over stdio.
- Two clients each starting a bridge (Claude Desktop and Claude Code at once) share one port: the second says so through `cell_universe_status` and links no tab.
- Chrome may ask the person whether the page may reach apps on this device (its local network access), once.
- The words _agent_ (a model acting through tools) and _tool_ (MCP's sense; `tools/` is this repository's scripts) are proposed to the hub's glossary before more files carry them ([questions.md](../questions.md)).
