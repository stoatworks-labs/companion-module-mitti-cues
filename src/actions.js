// Every per-cue action takes one field: the Cue ID. In Mitti that is the
// playlist position unless a custom ID was typed on the cue. The dropdown lists
// the cues Mitti has reported and accepts typed text, including Mitti's own
// words: current, selected, next, previous.
//
// OSC over UDP is unacknowledged, so no action can report failure. What comes
// back is state, through the feedbacks.

export function cueOption(self) {
  const choices = [...self.link.state.cues.values()].map((cue) => ({
    id: cue.id,
    label: `${cue.id} · ${cue.name || "(unnamed)"}`,
  }));
  return {
    id: "cue",
    type: "dropdown",
    label: "Cue",
    choices,
    default: choices[0]?.id ?? "1",
    // Typed text passes through as a string; allowInvalidValues does the same for
    // a value computed by an expression, which would otherwise skip the action.
    allowCustom: true,
    allowInvalidValues: true,
    tooltip:
      "Pick a cue Mitti has reported, or type a Cue ID. Also accepts current, selected, next and previous.",
  };
}

export default function UpdateActions(self) {
  const cue = cueOption(self);
  const ref = (event) => String(event.options.cue ?? "").trim();

  self.setActionDefinitions({
    cueSelect: {
      name: "Cue: select",
      description:
        "Move Mitti's selection to this cue. Nothing on the output changes.",
      options: [cue],
      callback: async (event) => {
        self.link.cueCommand(ref(event), "select");
      },
    },
    cueJump: {
      name: "Cue: jump (cue up)",
      description:
        "Make this the current cue without starting it — unless Mitti is already playing, in which case it keeps playing from the new cue.",
      options: [cue],
      callback: async (event) => {
        self.link.cueCommand(ref(event), "jump");
      },
    },
    cuePlay: {
      name: "Cue: play",
      description: "Play this cue now.",
      options: [
        cue,
        {
          id: "forceCut",
          type: "checkbox",
          label: "Force cut",
          tooltip: "Cut to the cue even if a transition is enabled.",
          default: false,
        },
      ],
      callback: async (event) => {
        self.link.cueCommand(ref(event), "play", {
          forceCut: event.options.forceCut === true,
        });
      },
    },
    reloadCues: {
      name: "Re-read the playlist",
      description:
        "Ask Mitti to send its whole state again and rebuild the presets from the cues it names.",
      options: [],
      callback: async () => {
        self.link.resend();
      },
    },
  });
}
