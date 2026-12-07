// A fixed set. Per-cue name variables are left to the presets' own text.
export default function UpdateVariableDefinitions(self) {
  self.setVariableDefinitions({
    status: { name: "Status (Connected / Not connected)" },
    cue_count: { name: "Cues read from Mitti" },
    play_state: { name: "Playing / Paused" },
    current_id: { name: "Current cue ID" },
    current_name: { name: "Current cue name" },
    selected_id: { name: "Selected cue ID" },
    selected_name: { name: "Selected cue name" },
    next_name: { name: "Next cue name" },
    previous_name: { name: "Previous cue name" },
    time_left: { name: "Current cue time left (hh:mm:ss)" },
    time_elapsed: { name: "Current cue time elapsed (hh:mm:ss)" },
  });
}

export function variableValues(self) {
  const s = self.link.state;
  return {
    status: s.online ? "Connected" : "Not connected",
    cue_count: s.cues.size,
    play_state: s.playing ? "Playing" : "Paused",
    current_id: s.currentId,
    current_name: s.currentName,
    selected_id: s.selectedId,
    selected_name: s.selectedName,
    next_name: s.nextName,
    previous_name: s.previousName,
    ...timeValues(self),
  };
}

export function timeValues(self) {
  return {
    time_left: self.link.state.timeLeft,
    time_elapsed: self.link.state.timeElapsed,
  };
}
