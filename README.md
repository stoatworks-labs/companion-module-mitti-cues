# companion-module-mitti-cues

> **AI-assisted project.** This module was created with [Claude](https://claude.com/claude-code)
> (Anthropic), directed and reviewed by a human author. Check it over before you rely on it for
> a show.

A [Bitfocus Companion](https://bitfocus.io/companion) module that learns
[Mitti](https://imimot.com/mitti/)'s playlist from its OSC feedback and builds
**Select / Jump / Play** preset buttons for every cue, with feedback on which
cue is selected, current and playing.

The [project page](https://stoatworks-labs.com/software/companion-mitti-cues/) has the downloads and the [user guide](https://stoatworks-labs.com/software/companion-mitti-cues/guide/).

It is not the stock Mitti module and does not replace it. That one has the
transport, the per-cue toggles and the image controls. This one exists for a
single job: a button per cue, already named, without typing a cue ID into each.

Mitti is a product of Imimot. This module is not affiliated with or endorsed by
them.

<!-- downloads:start -->

## Download

**[v0.1.1](https://github.com/stoatworks-labs/companion-module-mitti-cues/releases/tag/v0.1.1)**

This release contains:

- [`companion-module-mitti-cues-pkg.tgz`](https://github.com/stoatworks-labs/companion-module-mitti-cues/releases/latest/download/companion-module-mitti-cues-pkg.tgz) — npm package, 54 KB
- [`mitti-cues-0.1.1.tgz`](https://github.com/stoatworks-labs/companion-module-mitti-cues/releases/download/v0.1.1/mitti-cues-0.1.1.tgz) — npm package, 54 KB

All builds, checksums and release notes: [github.com/stoatworks-labs/companion-module-mitti-cues/releases](https://github.com/stoatworks-labs/companion-module-mitti-cues/releases).

<!-- downloads:end -->

## Status: not yet run against a real Mitti

**It has been tested against an emulated Mitti only.** `test/smoke.mjs` runs the
real module source against a fake Mitti that follows the OSC vocabulary read out
of Mitti 2.8.18. Nobody has connected it to an actual Mitti yet. Try it on a
rehearsal machine before a show, in this order:

1. Status goes green and the log says `Read N cue(s) from Mitti`.
2. The Presets tab's Playlist section lists the cues in playlist order.
3. SELECT, then JUMP, then PLAY on a harmless cue.
4. The buttons light.

If any step fails, [open an issue](https://github.com/stoatworks-labs/companion-module-mitti-cues/issues)
with the Companion log.

## One thing to know first

**Mitti sends its feedback to one address only.** This module and the stock
Mitti module cannot both receive it. If the stock module's lights are part of a
running show, do not repoint Mitti's _Feedback To_ at this module mid-show.

## What it does

- **Reads the playlist** from the cue names Mitti sends after a
  `resendOSCFeedback`, and again when cues are added, removed or renamed.
- **Presets:** three buttons per cue, in playlist order: Select, Jump, Play.
- **Actions:** select, jump (cue up), play (with optional force cut), re-read
  the playlist. The cue field is a dropdown of what Mitti reported; it also
  takes a typed Cue ID, or `current`, `selected`, `next`, `previous`.
- **Feedbacks:** selected, current, playing, current and paused, and whether
  Mitti is answering.
- **Variables:** play state, current, selected, next and previous cue, time
  left and elapsed, cue count.

Mitti has no folders and nothing to arm, so there are no folder groups and no
Arm button. Jump is the nearest thing to a load.

## Setting it up

In Mitti: **Settings → OSC/UDP Controls**. Tick **Enable**, set **Feedback To**
to **Custom**, and enter the Companion machine's IP and the module's feedback
port (51001 by default). Then give the module the Mitti machine's address.

Everything else is in [companion/HELP.md](companion/HELP.md) and the
[user guide](docs/USER-GUIDE.md).

## Develop

```bash
npm install
npm test
npm run package
```

`npm run package` writes `mitti-cues-<version>.tgz`, which Companion imports
from **Modules → Import module package**. [AGENTS.md](AGENTS.md) has the layout
and the traps.

<!-- attributions:start -->
This project is built on other people's work — see [ATTRIBUTIONS.md](ATTRIBUTIONS.md).
<!-- attributions:end -->
