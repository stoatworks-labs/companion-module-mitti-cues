// Three buttons per cue, in playlist order:
//
//   SELECT   JUMP   PLAY
//
// Mitti has no folders and nothing to arm, so that is the whole set: SELECT
// moves the selection, JUMP makes the cue current without starting it, PLAY
// plays it.
//
// Preset ids are built from the Cue ID, so they stay stable across a re-read.
// A preset dragged onto a button is a copy: it keeps its Cue ID. When Cue IDs
// are playlist positions (Mitti's default), reordering the playlist changes
// which cue a placed button fires. Typing a Cue ID on the cue in Mitti pins it.
//
// @companion-module/base 2.x takes presets as (structure, definitions); there
// is no `category` on a definition.

const WHITE = 0xffffff;
const BLACK = 0x000000;
const GREY = 0x333333;
const GREEN = 0x009900;
const AMBER = 0xcc7a00;
const BLUE = 0x0066cc;

const KINDS = ["select", "jump", "play"];

/** Preset ids must not carry characters from a free-text Cue ID. */
const slug = (id) =>
  String(id).replace(/[^A-Za-z0-9]/g, (ch) => `_${ch.charCodeAt(0)}_`);

function buildCuePresets(cue) {
  const name = cue.name.length > 28 ? `${cue.name.slice(0, 27)}…` : cue.name;
  const what = `cue ${cue.id}${cue.name ? ` ${cue.name}` : ""}`;
  const make = (verb, title, actionId, options, feedbacks) => ({
    type: "simple",
    name: `${title} ${what}`,
    style: {
      text: [verb, cue.id, name].filter(Boolean).join("\n"),
      size: "auto",
      color: WHITE,
      bgcolor: GREY,
      show_topbar: false,
    },
    steps: [
      { down: [{ actionId, options: { cue: cue.id, ...options } }], up: [] },
    ],
    feedbacks: feedbacks.map(([feedbackId, style]) => ({
      feedbackId,
      options: { cue: cue.id },
      style,
    })),
  });
  return {
    select: make("SELECT", "Select", "cueSelect", {}, [
      ["cueSelected", { bgcolor: AMBER, color: BLACK }],
    ]),
    jump: make("JUMP", "Jump to", "cueJump", {}, [
      ["cueCurrent", { bgcolor: BLUE, color: WHITE }],
    ]),
    play: make("PLAY", "Play", "cuePlay", { forceCut: false }, [
      ["cuePaused", { bgcolor: BLUE, color: WHITE }],
      ["cuePlaying", { bgcolor: GREEN, color: WHITE }],
    ]),
  };
}

export default function UpdatePresets(self) {
  const state = self.link.state;
  const presets = {};

  presets.reload = {
    type: "simple",
    name: "Re-read the playlist",
    style: {
      text: `RE-READ\n$(${self.label}:cue_count) cues`,
      size: "14",
      color: WHITE,
      bgcolor: GREY,
      show_topbar: false,
    },
    steps: [{ down: [{ actionId: "reloadCues", options: {} }], up: [] }],
    feedbacks: [
      {
        feedbackId: "connected",
        options: {},
        style: { bgcolor: GREEN, color: WHITE },
      },
    ],
  };
  const structure = [
    {
      id: "mitti",
      name: "Mitti",
      description:
        state.cues.size > 0
          ? `${state.cues.size} cues read from Mitti. The presets below rebuild when the playlist changes.`
          : "No cues read from Mitti yet — the cue presets appear here once it has reported its playlist.",
      definitions: [
        {
          id: "mitti-main",
          type: "simple",
          name: "Mitti",
          presets: ["reload"],
        },
      ],
    },
  ];

  const ids = [];
  for (const cue of state.cues.values()) {
    const built = buildCuePresets(cue);
    for (const kind of KINDS) {
      const id = `${kind}_${slug(cue.id)}`;
      presets[id] = built[kind];
      ids.push(id);
    }
  }
  if (ids.length > 0) {
    structure.push({
      id: "playlist",
      name: "Playlist",
      description:
        "Three buttons per cue, in playlist order: select, jump, play.",
      definitions: [
        { id: "playlist-cues", type: "simple", name: "Cues", presets: ids },
      ],
      keywords: ["cue", "select", "jump", "play"],
    });
  }

  self.setPresetDefinitions(structure, presets);
}
