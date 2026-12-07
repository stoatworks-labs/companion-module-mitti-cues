// Drives the module's real source against a fake Mitti on real UDP sockets.
// Verifies: the playlist is learned from a resendOSCFeedback sweep, presets are
// generated per cue, actions emit the addresses Mitti accepts, and feedback
// drives the button states.
//
// The fake follows the vocabulary read out of Mitti 2.8.18 (automitti's
// docs/MITTI.md). It is an emulation, not proof that Mitti agrees.
import osc from "osc";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { readdirSync, readFileSync } from "node:fs";

const watchdog = setTimeout(() => {
  console.error("\nTIMED OUT — no completion within 30s.");
  process.exit(2);
}, 30000);
watchdog.unref?.();

const MOD = new URL("../src/", import.meta.url).pathname;
const UpdateActions = (await import(`${MOD}actions.js`)).default;
const UpdateFeedbacks = (await import(`${MOD}feedbacks.js`)).default;
const UpdateVariables = (await import(`${MOD}variables.js`)).default;
const { variableValues: readVariables, timeValues } = await import(
  `${MOD}variables.js`
);
const UpdatePresets = (await import(`${MOD}presets.js`)).default;
const { MittiLink, cueToken } = await import(`${MOD}mitti.js`);

// Deliberately not 51000/51001: a real Mitti or Companion on this machine must
// never hear this test.
const APP_PORT = 51920;
const MOD_PORT = 51921;

// --- the fake Mitti -------------------------------------------------------
const mitti = {
  cues: [
    { id: "1", name: "Walk-in loop" },
    { id: "2", name: "Opener" },
    { id: "OPEN", name: "Sponsor reel" },
    { id: "4", name: "Award VT 1" },
  ],
  current: 0,
  selected: 1,
  playing: false,
  answering: true,
};
const received = [];
const app = new osc.UDPPort({
  localAddress: "127.0.0.1",
  localPort: APP_PORT,
  metadata: true,
});
app.open();
await new Promise((r) => app.on("ready", r));
const out = (address, args = []) =>
  app.send({ address, args }, "127.0.0.1", MOD_PORT);
const s = (value) => [{ type: "s", value }];
const sendMaster = () => {
  out("/mitti/togglePlay", [{ type: "i", value: mitti.playing ? 1 : 0 }]);
  out("/mitti/currentCueName", s(mitti.cues[mitti.current]?.name ?? "-"));
  out("/mitti/currentCueID", s(mitti.cues[mitti.current]?.id ?? "-"));
  out("/mitti/selectedCueName", s(mitti.cues[mitti.selected]?.name ?? "-"));
  out("/mitti/selectedCueID", s(mitti.cues[mitti.selected]?.id ?? "-"));
  out("/mitti/nextCueName", s(mitti.cues[mitti.current + 1]?.name ?? "-"));
  out("/mitti/cueTimeLeft", s("-00:00:45:12"));
};
const sendAll = () => {
  for (const c of mitti.cues) out(`/mitti/${c.id}/cueName`, s(c.name));
  sendMaster();
};
const find = (ref) =>
  mitti.cues.findIndex((c) => c.id === String(ref).toUpperCase());
app.on("message", (m) => {
  received.push(m);
  if (!mitti.answering) return;
  const parts = m.address.replace(/^\/mitti\//, "").split("/");
  if (parts.length === 2) {
    const i = find(parts[0]);
    if (i < 0) return;
    if (parts[1] === "select") mitti.selected = i;
    if (parts[1] === "jump") mitti.current = i;
    if (parts[1] === "play") {
      mitti.current = i;
      mitti.playing = true;
    }
    return sendMaster();
  }
  if (parts[0] === "ping") return out("/mitti/pong");
  if (parts[0] === "resendOSCFeedback") return sendAll();
  if (parts[0] === "playCueWithCueIDForceCut") {
    const i = find(m.args[0].value);
    if (i >= 0) {
      mitti.current = i;
      mitti.playing = true;
      sendMaster();
    }
  }
});

// --- the fake instance --------------------------------------------------
let actions = {};
let feedbacks = {};
let variables = {};
let presetStructure = [];
let presetDefs = {};
let variableValues = {};
let status = null;
let cuesChanged = 0;
const logs = [];

const self = {
  label: "mitti",
  config: { host: "127.0.0.1", port: APP_PORT, feedbackPort: MOD_PORT },
  log: (level, msg) => logs.push(`${level}: ${msg}`),
  updateStatus: (st, m) => (status = { s: st, m }),
  checkFeedbacks: () => {},
  checkAllFeedbacks: () => {},
  setActionDefinitions: (d) => (actions = d),
  setFeedbackDefinitions: (d) => (feedbacks = d),
  setVariableDefinitions: (d) => (variables = d),
  setPresetDefinitions: (st, p) => {
    presetStructure = st;
    presetDefs = p;
  },
  setVariableValues: (v) => Object.assign(variableValues, v),
  onCuesChanged() {
    cuesChanged++;
    UpdateActions(self);
    UpdateFeedbacks(self);
    UpdatePresets(self);
  },
  onStateChanged() {
    self.setVariableValues(readVariables(self));
  },
  onTimeChanged() {
    self.setVariableValues(timeValues(self));
  },
};
self.link = new MittiLink(self);
UpdateVariables(self);
self.onCuesChanged();

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await wait(25);
  }
  return false;
};
const fb = (id, options = {}) => feedbacks[id].callback({ options }, {});
const fire = (id, options = {}) => actions[id].callback({ options });
const sent = async (id, options) => {
  received.length = 0;
  await fire(id, options);
  await wait(80);
  return received.filter((m) => m.address !== "/mitti/ping");
};
const addresses = async (id, options) =>
  (await sent(id, options)).map((m) => m.address);

let failures = 0;
const check = async (label, fn) => {
  try {
    await fn();
    console.log(`  ok   ${label}`);
  } catch (e) {
    failures++;
    console.log(`  FAIL ${label}\n       ${e.message}`);
  }
};

console.log("\n== before connecting ==");
await check("presets exist with no playlist (just the Mitti section)", () => {
  assert.equal(presetStructure.length, 1);
  assert.ok(presetDefs.reload);
});
await check("an action pressed before connecting does not throw", async () => {
  await fire("cuePlay", { cue: "1" });
});
await check(
  "cueToken: ids uppercase, reserved words lowercase, junk refused",
  () => {
    assert.equal(cueToken(" open "), "OPEN");
    assert.equal(cueToken("Current"), "current");
    assert.equal(cueToken("3"), "3");
    assert.equal(cueToken(""), null);
    assert.equal(cueToken("a b"), null);
    assert.equal(cueToken("a/b"), null);
  },
);

console.log("\n== connecting and reading ==");
await self.link.connect();
await check("goes online on the first pong", async () => {
  assert.ok(await until(() => self.link.state.online), JSON.stringify(status));
  assert.equal(status.s, "ok");
});
await check("reads the playlist, in the order Mitti sent it", async () => {
  assert.ok(
    await until(() => self.link.state.cues.size === 4),
    `${self.link.state.cues.size} cues`,
  );
  assert.deepEqual([...self.link.state.cues.keys()], ["1", "2", "OPEN", "4"]);
  assert.equal(self.link.state.cues.get("OPEN").name, "Sponsor reel");
});
await check("sent only ping and resendOSCFeedback while connecting", () => {
  const others = received
    .map((m) => m.address)
    .filter((a) => !/\/(ping|resendOSCFeedback)$/.test(a));
  assert.deepEqual(others, []);
});
await check("variables reflect Mitti", async () => {
  await until(() => variableValues.cue_count === 4);
  assert.equal(variableValues.status, "Connected");
  assert.equal(variableValues.cue_count, 4);
  assert.equal(variableValues.current_id, "1");
  assert.equal(variableValues.selected_name, "Opener");
  assert.equal(variableValues.play_state, "Paused");
  assert.equal(variableValues.time_left, "00:00:45");
});

console.log("\n== definitions ==");
await check("4 actions, 5 feedbacks, 11 variables", () => {
  assert.equal(Object.keys(actions).length, 4);
  assert.equal(Object.keys(feedbacks).length, 5);
  assert.equal(Object.keys(variables).length, 11);
});
await check("every feedback is boolean with a defaultStyle", () => {
  for (const [id, f] of Object.entries(feedbacks)) {
    assert.equal(f.type, "boolean", `${id} type`);
    assert.ok(f.defaultStyle, `${id} defaultStyle`);
  }
});
await check("the cue dropdown lists the 4 cues and accepts typed text", () => {
  const opt = actions.cuePlay.options[0];
  assert.deepEqual(
    opt.choices.map((c) => c.id),
    ["1", "2", "OPEN", "4"],
  );
  assert.equal(opt.allowCustom, true);
});

console.log("\n== presets ==");
await check("three presets per cue, plus the re-read button", () => {
  assert.equal(Object.keys(presetDefs).length, 4 * 3 + 1);
  assert.deepEqual(
    presetStructure.map((x) => x.name),
    ["Mitti", "Playlist"],
  );
  assert.deepEqual(presetStructure[1].definitions[0].presets.slice(0, 6), [
    "select_1",
    "jump_1",
    "play_1",
    "select_2",
    "jump_2",
    "play_2",
  ]);
});
await check("structure and definitions reference each other exactly", () => {
  const referenced = presetStructure.flatMap((x) =>
    x.definitions.flatMap((g) => g.presets),
  );
  assert.equal(new Set(referenced).size, referenced.length);
  for (const ref of referenced) assert.ok(presetDefs[ref], `missing ${ref}`);
  for (const id of Object.keys(presetDefs))
    assert.ok(referenced.includes(id), `${id} in no section`);
});
await check(
  "every preset is 'simple' and uses real action/feedback ids",
  () => {
    for (const [id, p] of Object.entries(presetDefs)) {
      assert.equal(p.type, "simple", `${id} type`);
      for (const step of p.steps) {
        for (const a of [...step.down, ...step.up])
          assert.ok(actions[a.actionId], `${id} -> ${a.actionId}`);
      }
      for (const f of p.feedbacks)
        assert.ok(feedbacks[f.feedbackId], `${id} -> ${f.feedbackId}`);
    }
  },
);
await check("preset text and target", () => {
  assert.equal(presetDefs.play_OPEN.style.text, "PLAY\nOPEN\nSponsor reel");
  assert.equal(presetDefs.play_OPEN.steps[0].down[0].options.cue, "OPEN");
});

console.log("\n== outbound addresses ==");
await check("select -> /mitti/2/select", async () =>
  assert.deepEqual(await addresses("cueSelect", { cue: "2" }), [
    "/mitti/2/select",
  ]),
);
await check("jump -> /mitti/OPEN/jump (typed lowercase)", async () =>
  assert.deepEqual(await addresses("cueJump", { cue: "open" }), [
    "/mitti/OPEN/jump",
  ]),
);
await check("play -> /mitti/4/play with no arguments", async () => {
  const m = await sent("cuePlay", { cue: "4", forceCut: false });
  assert.deepEqual(
    m.map((x) => x.address),
    ["/mitti/4/play"],
  );
  assert.equal(m[0].args.length, 0);
});
await check(
  "play with force cut -> playCueWithCueIDForceCut 'OPEN'",
  async () => {
    const m = await sent("cuePlay", { cue: "OPEN", forceCut: true });
    assert.equal(m[0].address, "/mitti/playCueWithCueIDForceCut");
    assert.equal(m[0].args[0].type, "s");
    assert.equal(m[0].args[0].value, "OPEN");
  },
);
await check("'selected' passes through lowercase", async () =>
  assert.deepEqual(await addresses("cuePlay", { cue: "Selected" }), [
    "/mitti/selected/play",
  ]),
);
await check("a blank cue sends NOTHING", async () =>
  assert.deepEqual(await addresses("cuePlay", { cue: " " }), []),
);
await check("a cue id with a space sends NOTHING", async () =>
  assert.deepEqual(await addresses("cuePlay", { cue: "a b" }), []),
);

console.log("\n== feedbacks ==");
await check(
  "playing lights on the cue just played, and only that one",
  async () => {
    await fire("cuePlay", { cue: "2" });
    assert.ok(
      await until(() => fb("cuePlaying", { cue: "2" }) === true),
      "never lit",
    );
    assert.equal(fb("cuePlaying", { cue: "1" }), false);
    assert.equal(fb("cueCurrent", { cue: "2" }), true);
    assert.equal(fb("cuePaused", { cue: "2" }), false);
    assert.equal(variableValues.play_state, "Playing");
  },
);
await check(
  "selected follows Mitti's selection, case-insensitively",
  async () => {
    await fire("cueSelect", { cue: "OPEN" });
    assert.ok(
      await until(() => fb("cueSelected", { cue: "open" }) === true),
      "never lit",
    );
    assert.equal(fb("cueSelected", { cue: "2" }), false);
  },
);
await check("jump moves current", async () => {
  await fire("cueJump", { cue: "4" });
  assert.ok(
    await until(() => fb("cueCurrent", { cue: "4" }) === true),
    "never lit",
  );
  assert.equal(fb("cueCurrent", { cue: "2" }), false);
});
await check("a blank or unknown cue is dark", () => {
  assert.equal(fb("cueCurrent", { cue: "" }), false);
  assert.equal(fb("cuePlaying", { cue: "99" }), false);
});
await check("connected is lit", () => assert.equal(fb("connected"), true));

console.log("\n== the playlist changing ==");
await check("a rename shows at once and rebuilds presets", async () => {
  mitti.cues[1].name = "New opener";
  out("/mitti/2/cueName", s("New opener"));
  assert.ok(
    await until(() => presetDefs.play_2?.style.text === "PLAY\n2\nNew opener"),
    "not renamed",
  );
});
await check(
  "a deleted cue goes, and a re-read picks up the new order",
  async () => {
    mitti.cues = [
      { id: "1", name: "Walk-in loop" },
      { id: "2", name: "Sponsor reel" },
      { id: "3", name: "Award VT 1" },
    ];
    received.length = 0;
    out("/mitti/4/deleted");
    assert.ok(
      await until(() => !self.link.state.cues.has("4")),
      "cue 4 still there",
    );
    assert.ok(
      await until(() =>
        received.some((m) => m.address === "/mitti/resendOSCFeedback"),
      ),
      "no re-read",
    );
    assert.ok(
      await until(() => self.link.state.cues.get("3")?.name === "Award VT 1"),
      "not re-read",
    );
    assert.deepEqual([...self.link.state.cues.keys()], ["1", "2", "3"]);
    assert.equal(presetDefs.play_OPEN, undefined);
    assert.equal(Object.keys(presetDefs).length, 3 * 3 + 1);
  },
);
await check("an unchanged re-read does not rebuild presets", async () => {
  const before = cuesChanged;
  await fire("reloadCues");
  await wait(700);
  assert.equal(cuesChanged, before);
});

console.log("\n== losing Mitti ==");
await check("a re-read with no answer keeps the known playlist", async () => {
  mitti.answering = false;
  await fire("reloadCues");
  await wait(700);
  assert.equal(self.link.state.cues.size, 3);
});
await check("goes offline when pongs stop, and says so", async () => {
  assert.ok(
    await until(() => self.link.state.online === false, 9000),
    "still online",
  );
  assert.equal(status.s, "connection_failure");
  assert.equal(fb("connected"), false);
  assert.equal(variableValues.status, "Not connected");
});
await check("comes back, and re-reads the playlist", async () => {
  mitti.cues.push({ id: "4", name: "Playout" });
  mitti.answering = true;
  assert.ok(
    await until(() => self.link.state.online === true, 5000),
    "never came back",
  );
  assert.ok(
    await until(() => self.link.state.cues.get("4")?.name === "Playout"),
    "not re-read",
  );
});

console.log("\n== teardown ==");
await check("close() settles and is safe twice", async () => {
  const closed = await Promise.race([
    self.link
      .close()
      .then(() => self.link.close())
      .then(() => "closed"),
    new Promise((r) => setTimeout(() => r("hung"), 3000)),
  ]);
  assert.equal(closed, "closed");
});
await check("a port already in use is reported as bad config", async () => {
  self.config.feedbackPort = APP_PORT; // the fake Mitti holds it
  self.link = new MittiLink(self);
  await self.link.connect();
  assert.ok(
    await until(() => status?.s === "bad_config"),
    JSON.stringify(status),
  );
  await self.link.close();
});
app.close();

console.log("\n== source traps ==");
// fileURLToPath, not .pathname: a checkout path with a space in it is %20 in a URL.
const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const sources = readdirSync(SRC)
  .filter((f) => f.endsWith(".js"))
  .map((f) => [f, readFileSync(SRC + f, "utf8")]);
await check("no bare checkFeedbacks() in src/", () =>
  assert.deepEqual(
    sources
      .filter(([, b]) => /[^A-Za-z]checkFeedbacks\(\s*\)/.test(b))
      .map(([f]) => f),
    [],
  ),
);
await check("no parseVariablesInString/Field call in src/", () =>
  assert.deepEqual(
    sources
      .filter(([, b]) => /parseVariablesIn(String|Field)\s*\(/.test(b))
      .map(([f]) => f),
    [],
  ),
);
await check("companion/manifest.json version matches package.json", () => {
  const read = (p) =>
    JSON.parse(
      readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8"),
    );
  assert.equal(
    read("../companion/manifest.json").version,
    read("../package.json").version,
  );
});
await check(
  "config fields: plain host text, number ports, no regex",
  async () => {
    const ModuleInstance = (await import(`${MOD}main.js`)).default;
    const fields = ModuleInstance.prototype.getConfigFields.call({});
    const byId = Object.fromEntries(fields.map((f) => [f.id, f]));
    assert.equal(byId.host.type, "textinput");
    assert.equal(byId.port.type, "number");
    assert.equal(byId.feedbackPort.type, "number");
    assert.deepEqual(
      fields.filter((f) => "regex" in f).map((f) => f.id),
      [],
    );
  },
);

console.log(
  failures === 0
    ? "\nAll checks passed.\n"
    : `\n${failures} CHECK(S) FAILED.\n`,
);
process.exit(failures === 0 ? 0 : 1);
