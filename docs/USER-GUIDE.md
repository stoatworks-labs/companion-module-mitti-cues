# Companion — Mitti Cues user guide

This module learns the playlist from [Mitti](https://imimot.com/mitti/) and gives you three
ready-made buttons for every cue: **Select**, **Jump** and **Play**. You drag them onto a Stream
Deck (or any other Bitfocus Companion surface) from the Presets tab, already named, and they
light up for the cue that is selected, current and playing.

The [README](../README.md) covers installing the module. This guide is about connecting it and
knowing what the buttons mean.

> **Before you rely on this:** released at v0.1.1, and **not yet run against a real Mitti**. It
> was written during a live event with no Mitti free to test on, and has only been checked
> against an emulated one. Try it on a rehearsal machine first, following "First run" below.
>
> This module was built with AI assistance, directed and reviewed by a human author. Mitti is a
> product of Imimot; this module is not affiliated with them.

---

## Read this before you connect it to a running show

**Mitti sends its feedback to one address only.** The playlist, the lights and the countdown all
travel in that feedback.

If the stock Mitti module is already on your Companion and its lights or countdown are in use,
pointing Mitti's *Feedback To* at this module takes them away from the stock one. The stock
module's buttons still fire; they go dark.

So it is one or the other, unless you put a relay in between that copies Mitti's feedback to
both. Do not change *Feedback To* in the middle of a show.

---

## Connecting

In Mitti, open **Settings → OSC/UDP Controls**:

1. Tick **Enable**.
2. Set **Feedback To** to **Custom**. Enter this Companion machine's IP, and the port from the
   module's *Feedback port* field (default **51001**).

In Companion, add the connection and set:

| Field | Value |
| --- | --- |
| Mitti host | The Mitti machine's address. `127.0.0.1` if Companion is on the same Mac |
| Mitti OSC port | `51000` |
| Feedback port (this machine) | `51001`, or whatever you typed into Mitti |

**Step 2 is what makes the cue buttons appear.** Mitti has no way to be asked for its playlist.
The module learns the cues from the names Mitti sends in its feedback. Without the feedback,
buttons you build by hand still fire, there are no cue presets, and every light stays off.

If the stock Mitti module is on the same Companion with the same feedback port, the second of
the two reports the port in use.

---

## First run

Do this on a rehearsal machine before trusting it:

1. The connection goes green. The Companion log says `Read N cue(s) from Mitti`.
2. The Presets tab's **Playlist** section lists your cues, in playlist order.
3. Drag the three buttons for a harmless cue onto a page.
4. Press **SELECT**. The cue is selected in Mitti and the button goes amber.
5. Press **JUMP**. The cue becomes current and the button goes blue.
6. Press **PLAY**. The cue plays and the button goes green.

If one of those does not happen, please
[open an issue](https://github.com/stoatworks-labs/companion-module-mitti-cues/issues) with the
Companion log. Step 2's order is the thing least certain.

---

## What each button does and shows

| Button | Press | Lights |
| --- | --- | --- |
| **SELECT** | Moves Mitti's selection to the cue | Amber while selected |
| **JUMP** | Makes it the current cue without starting it | Blue while current |
| **PLAY** | Plays the cue | Green playing, blue when current and paused |

Mitti has no folders and nothing to arm, so there are no folder groups and no ARM button. JUMP
is the nearest thing to a load: the cue is up and waiting.

**If Mitti is already playing, JUMP keeps playing** from the new cue. It only waits when Mitti
is paused.

The presets rebuild themselves when cues are added, removed or renamed. The **RE-READ** button
in the *Mitti* section does it on demand.

---

## Buttons follow positions unless you pin them

Each button stores the cue's **Cue ID**. In Mitti that is the cue's position in the playlist,
unless you have typed an ID on the cue.

So with default IDs, a button made for cue 3 plays **whatever is third**. Reorder the playlist
after placing buttons and they follow the positions, not the clips. The button's label still
shows the old clip's name, because a button on a page is a copy.

To pin a button to a clip, give the cue its own Cue ID in Mitti (up to 6 characters), then drag
the preset again.

---

## Building buttons by hand

The actions are **Cue: select**, **Cue: jump (cue up)**, **Cue: play** and
**Re-read the playlist**. *Cue: play* has a **Force cut** tick box that ignores an enabled
transition.

The *Cue* field is a dropdown of the cues Mitti reported. You can also type a Cue ID, or one of
Mitti's own words: `current`, `selected`, `next`, `previous`.

The feedbacks are selected, current, playing, current and paused, and *Mitti is answering*. Put
that last one on any page whose colours you depend on: when Mitti goes away, the buttons hold
their last colour.

---

## When it will not connect

| Status says | Look at |
| --- | --- |
| Listening, waiting for Mitti | Mitti's *Feedback To*: this machine's IP and the port shown |
| No answer from Mitti | Mitti running, OSC enabled, host and port, firewall (UDP) |
| Port … is in use | Another module, usually the stock Mitti one, already has that port |
