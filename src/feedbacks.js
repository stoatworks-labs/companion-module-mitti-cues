import { cueOption } from "./actions.js";

// All of these read what Mitti last sent. If Mitti's "Feedback To" does not
// point at this module, actions still work and every feedback stays dark.

export default function UpdateFeedbacks(self) {
  const cue = cueOption(self);
  const flag = (name, description, bgcolor, test, color = 0xffffff) => ({
    type: "boolean",
    name,
    description,
    defaultStyle: { bgcolor, color },
    options: [cue],
    callback: (feedback) => test(feedback.options.cue) === true,
  });

  self.setFeedbackDefinitions({
    cueSelected: flag(
      "Cue is selected",
      "Lights while this is Mitti's selected cue.",
      0xcc7a00,
      (ref) => self.link.isSelected(ref),
    ),
    cueCurrent: flag(
      "Cue is current",
      "Lights while this is Mitti's current cue, playing or not.",
      0x0066cc,
      (ref) => self.link.isCurrent(ref),
    ),
    cuePlaying: flag(
      "Cue is playing",
      "Lights while this is the current cue and Mitti is playing.",
      0x009900,
      (ref) => self.link.isCurrent(ref) && self.link.state.playing,
    ),
    cuePaused: flag(
      "Cue is current and paused",
      "Lights while this is the current cue and Mitti is not playing.",
      0x0066cc,
      (ref) => self.link.isCurrent(ref) && !self.link.state.playing,
    ),
    connected: {
      type: "boolean",
      name: "Mitti is answering",
      description:
        "Lights while Mitti has answered a ping within the last few seconds.",
      defaultStyle: { bgcolor: 0x009900, color: 0xffffff },
      options: [],
      callback: () => self.link.state.online,
    },
  });
}
