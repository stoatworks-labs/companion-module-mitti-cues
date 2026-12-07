# AGENTS.md — bringing an LLM up to speed on this Companion module

Orientation for an AI assistant (or a new human) picking this project up cold. There is no
`CLAUDE.md` here; this is the entry point.

---

## 1. What this is

A **Bitfocus Companion connection module** that learns **Mitti**'s playlist from its OSC
feedback and generates three preset buttons per cue: Select, Jump, Play. It is a companion to
the stock Mitti module, not a replacement: no transport, no toggles, no image controls.

JavaScript, Node 22 runtime, `nodejs-ipc` API. `@companion-module/base` 2.x.

## 2. Nothing here has met a real Mitti

Written on 2026-12-07 during a live event, when there was no Mitti free to test against.
`test/smoke.mjs` runs against a fake Mitti that follows the vocabulary in
[automitti](https://github.com/stoatworks-labs/automitti)'s `docs/MITTI.md`, which was read out
of Mitti 2.8.18's binary. **The fake agreeing with the module proves they share an author.**
The README's "Status" section lists what to confirm on first contact; when that is done, update
it, the user guide's status block and the website's `statusNote` together.

The assumptions that carry the most weight:

- **The order `/mitti/{id}/cueName` arrives in after `resendOSCFeedback` is playlist order.**
  Preset order depends on it (`#endSweep` in `src/mitti.js`).
- **`{id}` in `/mitti/{id}/cueName` is the same token as `currentCueID` and `selectedCueID`**,
  and the token `/mitti/{id}/play` accepts. Every feedback depends on it.
- **A resend names every cue.** A cue not named in a sweep is dropped from the presets.

## 3. There is no "give me the playlist" request

```
Companion surface  ──▶  this module  ──UDP OSC 51000──▶  Mitti
                                     ◀──UDP OSC 51001──  (feedback, to ONE address)
```

Mitti enumerates its cues as a side effect of `/mitti/resendOSCFeedback`. So a resend is
treated as a snapshot: the cues named during it, in arrival order, are the playlist. The sweep
ends after 400 ms of quiet. **An empty sweep means Mitti did not answer, not that the playlist
is empty**, and keeps what is known.

**Mitti sends feedback to exactly one address.** This module and the stock Mitti module cannot
both have it. That is a property of Mitti, not something to work around here; automitti's relay
exists for that.

## 4. It only pings and asks for a resend until a button is pressed

`/mitti/ping` every 2 seconds and `/mitti/resendOSCFeedback` on connect, when Mitti comes back,
and after a cue is added or deleted. Neither changes anything in Mitti, and the test asserts
nothing else is sent while connecting.

## 5. Layout

| File               | Role                                                                |
| ------------------ | ------------------------------------------------------------------- |
| `src/main.js`      | `InstanceBase` lifecycle, config fields, the three change hooks     |
| `src/mitti.js`     | `MittiLink`: the socket, liveness, the playlist sweep, the commands |
| `src/actions.js`   | Actions, and the cue dropdown the feedbacks share                   |
| `src/feedbacks.js` | Feedbacks                                                           |
| `src/variables.js` | A fixed set of variables                                            |
| `src/presets.js`   | The generator: three buttons per cue, in playlist order             |
| `src/upgrades.js`  | Companion config migrations (none yet)                              |
| `test/smoke.mjs`   | Drives the real source against a fake Mitti on real UDP sockets     |

## 6. Traps already paid for

- **`osc`'s `UDPPort.close()` takes no callback.** `new Promise((r) => port.close(r))` never
  settles, so `destroy()` hangs. Await the `"close"` event with a timeout.
- **Listening proves nothing.** Status stays Connecting until a `/mitti/pong` arrives. Reporting
  Ok on an open socket would show green against a Mitti that is not there.
- **`cueTimeLeft` arrives about ten times a second.** It goes through `onTimeChanged()`, which
  sets two variables and checks no feedbacks, and only when the seconds change.
- **Mitti sends `-` for a name that does not exist.** `text()` turns it into an empty string.
- **The test never uses 51000 or 51001.** A real Mitti or Companion on the same machine must
  not hear it.

## 7. Deliberate choices — do not "fix" these

- **Cue IDs are compared case-insensitively and sent uppercase**, as the stock module does.
  `current`, `selected`, `next`, `previous` and `all` are Mitti's own words and go lowercase.
- **No Arm, no folders.** Mitti has neither.
- **Buttons store the Cue ID, which is the playlist position by default.** A placed button
  follows the position after a reorder. That is Mitti's addressing; the guide says how to pin
  one with a custom Cue ID.

## 8. Context that matters

This drives live event production. A button press here puts video in front of an audience.
Send nothing when a cue reference cannot be used, never invent state, and keep going when Mitti
restarts.

## 9. Conventions

- British spelling in prose. Prettier for formatting (`npm run format`).
- `package.json` and `companion/manifest.json` carry the same version; the test checks it.
- `src/about-field.js`, `.github/FUNDING.yml`, `.github/ISSUE_TEMPLATE/` and `ATTRIBUTIONS.md`
  are generated by `stoatworks-backend`. Edit them there.
- The README's Download block is written by `stoatworks-backend/release/gen-downloads.py`.
