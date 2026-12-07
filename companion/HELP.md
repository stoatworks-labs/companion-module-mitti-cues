# Mitti Cues

Reads the playlist from Mitti and builds three preset buttons for every cue:
**Select**, **Jump** and **Play**.

## Connection

In Mitti, open **Settings → OSC/UDP Controls**:

1. Tick **Enable**.
2. Set **Feedback To** to **Custom**, and enter this Companion machine's IP and
   the _Feedback port_ from this module's settings (default **51001**).

**Step 2 is what makes the cue presets appear.** Mitti has no "send me the
playlist" request: the module learns the cues from Mitti's feedback. Without it,
buttons you build by hand still fire, but there are no cue presets and every
button stays dark.

**Mitti sends feedback to one place only.** This module and the stock Mitti
module cannot both receive it. If both are on the same Companion with the same
feedback port, the second one reports the port in use. Use one or the other, or
put a relay in between.

## Presets

Open the **Presets** tab for this connection. The **Playlist** section has
three buttons per cue, in playlist order:

| Button     | Press                                        | Lights                                   |
| ---------- | -------------------------------------------- | ---------------------------------------- |
| **SELECT** | Moves Mitti's selection to the cue           | Amber while it is selected               |
| **JUMP**   | Makes it the current cue without starting it | Blue while it is the current cue         |
| **PLAY**   | Plays the cue                                | Green while playing, blue current-paused |

Mitti has no folders and nothing to arm, so there are no folder groups and no
ARM button. JUMP is the closest thing to a load. If Mitti is already playing,
a jump keeps playing from the new cue.

The presets rebuild when cues are added, removed or renamed. The **Re-read**
button in the _Mitti_ section does the same on demand.

### Cue IDs and reordering

Each button stores the cue's **Cue ID**. In Mitti that is the cue's position in
the playlist unless you typed an ID on the cue.

So with default IDs, a button made for cue 3 fires **whatever is third**. If you
reorder the playlist after placing buttons, they follow the positions, not the
clips. To pin a button to a clip, give the cue its own ID in Mitti (up to 6
characters) and drag the preset again.

## Actions

| Action               | Does                                                         |
| -------------------- | ------------------------------------------------------------ |
| Cue: select          | Selects the cue                                              |
| Cue: jump (cue up)   | Makes it current without starting it                         |
| Cue: play            | Plays it. _Force cut_ ignores an enabled transition          |
| Re-read the playlist | Asks Mitti to send everything again and rebuilds the presets |

The _Cue_ field is a dropdown of the cues Mitti reported. You can also type a
Cue ID, or one of `current`, `selected`, `next`, `previous`.

## Feedbacks

Cue is selected, cue is current, cue is playing, cue is current and paused, and
_Mitti is answering_.

## Variables

`status`, `cue_count`, `play_state`, `current_id`, `current_name`,
`selected_id`, `selected_name`, `next_name`, `previous_name`, `time_left`,
`time_elapsed`.

## If it does not connect

| Status says          | Look at                                                         |
| -------------------- | --------------------------------------------------------------- |
| Listening — waiting  | Mitti's Feedback To: it must be this machine and the port shown |
| No answer from Mitti | Mitti running, OSC enabled, host and port, firewall             |
| Port … is in use     | Another module (the stock Mitti one?) already has that port     |
