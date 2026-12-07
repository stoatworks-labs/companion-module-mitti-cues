import osc from "osc";
import { InstanceStatus } from "@companion-module/base";

// Mitti's OSC, as this module uses it.
//
//   commands  -> Mitti, UDP 51000:  /mitti/{cue}/select | jump | play
//                                   /mitti/playCueWithCueIDForceCut "ID"
//                                   /mitti/resendOSCFeedback, /mitti/ping
//   feedback  <- Mitti, to ONE address set in Mitti's settings:
//                                   /mitti/{cue}/cueName "name"   (one per cue)
//                                   /mitti/{cue}/deleted
//                                   /mitti/currentCueID, /mitti/selectedCueID,
//                                   /mitti/togglePlay, /mitti/cueTimeLeft, /mitti/pong ...
//
// There is no "give me the playlist" request. Mitti enumerates it as a side
// effect of /mitti/resendOSCFeedback, which makes it send a cueName for every
// cue. So one resend is treated as a snapshot: the cues named during it, in the
// order they arrived, ARE the playlist, and anything not named is gone.
//
// {cue} in those addresses is the Cue ID, which is the playlist position unless
// someone typed a custom one in Mitti. The same token is used to address the
// cue in commands, so this module never has to know which it is.
//
// resendOSCFeedback and ping change nothing in Mitti. Nothing else is sent
// until an operator presses a button.

const PING_EVERY_MS = 2000;
const ONLINE_WITHIN_MS = 4500;
const SWEEP_QUIET_MS = 400;
const RESEND_DEBOUNCE_MS = 500;

/** Words Mitti accepts in place of a cue id; never cues themselves. */
const RESERVED = new Set(["current", "previous", "next", "selected", "all"]);
const UNSAFE_IN_ADDRESS = /[\s#*,/?[\]{}]/;

export function emptyState() {
  return {
    online: false,
    lastPong: 0,
    cues: new Map(), // cue id -> { id, name }, in playlist order
    currentId: "",
    currentName: "",
    selectedId: "",
    selectedName: "",
    nextName: "",
    previousName: "",
    playing: false,
    timeLeft: "",
    timeElapsed: "",
  };
}

const first = (args) => args?.[0]?.value;
/** Mitti sends "-" for a name that does not exist (empty playlist, no next cue). */
const text = (v) =>
  v === undefined || v === null || v === "-" ? "" : String(v);
/** "-00:01:23:10" -> "00:01:23". Frames change ten times a second and nothing
 *  on a button needs them. */
const clock = (v) =>
  text(v)
    .replace(/^-/, "")
    .replace(/[:;.]\d{1,3}$/, "");

/** What an operator typed, as Mitti wants it in an address. null if unusable. */
export function cueToken(ref) {
  const raw = String(ref ?? "").trim();
  if (!raw || UNSAFE_IN_ADDRESS.test(raw)) return null;
  return RESERVED.has(raw.toLowerCase())
    ? raw.toLowerCase()
    : raw.toUpperCase();
}

const sameId = (a, b) =>
  a !== "" && b !== "" && String(a).toUpperCase() === String(b).toUpperCase();

export class MittiLink {
  /**
   * @param {object} self  the module instance (or the test's stand-in). Needs
   *   config, log(), updateStatus(), onCuesChanged() (rebuild presets) and
   *   onStateChanged() (re-check feedbacks, refresh variables).
   */
  constructor(self) {
    this.self = self;
    this.state = emptyState();
    this.port = null;
    this.timers = {};
    this.sweep = null; // Map of the cues named so far in the current resend
  }

  // --- lifecycle ------------------------------------------------------------

  async connect() {
    const self = this.self;
    const listen = Number(self.config.feedbackPort) || 51001;
    const udp = new osc.UDPPort({
      localAddress: "0.0.0.0",
      localPort: listen,
      metadata: true,
    });
    this.port = udp;
    udp.on("ready", () => {
      if (this.port !== udp) return;
      // Listening proves nothing about Mitti: UDP has no handshake. Status
      // stays Connecting until a pong actually comes back.
      self.updateStatus(
        InstanceStatus.Connecting,
        `Listening on ${listen} — waiting for Mitti. Set Mitti's OSC "Feedback To" to this machine, port ${listen}.`,
      );
      this.timers.ping = setInterval(() => this.#tick(), PING_EVERY_MS);
      this.#tick();
      this.resend();
    });
    udp.on("message", (msg) => {
      if (this.port === udp) this.#onMessage(msg);
    });
    udp.on("error", (err) => {
      if (this.port !== udp) return;
      if (err.code === "EADDRINUSE") {
        self.log("error", `Feedback port ${listen} is already in use.`);
        self.updateStatus(
          InstanceStatus.BadConfig,
          `Port ${listen} is in use — by the stock Mitti module? Mitti sends feedback to one place only.`,
        );
      } else {
        self.log("error", `UDP error: ${err.message}`);
      }
    });
    udp.open();
  }

  /** osc's UDPPort.close() takes no callback, so await its "close" event, with
   *  a timeout because a socket that never opened emits nothing. */
  async close() {
    for (const t of Object.values(this.timers)) {
      clearTimeout(t);
      clearInterval(t);
    }
    this.timers = {};
    this.sweep = null;
    const port = this.port;
    if (!port) return;
    this.port = null;
    await new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, 1000);
      port.once("close", done);
      try {
        port.close();
      } catch {
        done();
      }
    });
  }

  // --- wire -----------------------------------------------------------------

  send(command, args = []) {
    if (!this.port) return false;
    const { host, port } = this.self.config;
    if (!host) return false;
    try {
      this.port.send(
        { address: `/mitti/${command}`, args },
        String(host),
        Number(port) || 51000,
      );
      return true;
    } catch (e) {
      this.self.log("error", `Failed to send /mitti/${command}: ${e.message}`);
      return false;
    }
  }

  #tick() {
    this.send("ping");
    const online = Date.now() - this.state.lastPong < ONLINE_WITHIN_MS;
    if (online === this.state.online) return;
    this.state.online = online;
    if (!online) {
      this.self.updateStatus(
        InstanceStatus.ConnectionFailure,
        "No answer from Mitti — check it is running, OSC is enabled, and its Feedback To points here.",
      );
      this.self.onStateChanged();
    }
  }

  // --- reading the playlist -------------------------------------------------------

  /** Ask Mitti to send everything again, and treat what comes back as the playlist. */
  resend() {
    clearTimeout(this.timers.resend);
    this.timers.resend = null;
    this.sweep = new Map();
    this.send("resendOSCFeedback");
    this.#sweepQuiet();
  }

  scheduleResend() {
    if (this.timers.resend || this.sweep) return;
    this.timers.resend = setTimeout(() => this.resend(), RESEND_DEBOUNCE_MS);
  }

  #sweepQuiet() {
    clearTimeout(this.timers.sweep);
    this.timers.sweep = setTimeout(() => this.#endSweep(), SWEEP_QUIET_MS);
  }

  #endSweep() {
    const seen = this.sweep;
    this.sweep = null;
    // An empty sweep means Mitti did not answer, not that the playlist is
    // empty: keep what is known rather than wiping every preset.
    if (!seen || seen.size === 0) return;
    const before = JSON.stringify([...this.state.cues.values()]);
    this.state.cues = seen;
    if (JSON.stringify([...seen.values()]) !== before) {
      this.self.log("info", `Read ${seen.size} cue(s) from Mitti.`);
      this.self.onCuesChanged();
      this.self.onStateChanged();
    }
  }

  #onMessage(msg) {
    const address = String(msg.address ?? "");
    if (!address.startsWith("/mitti/")) return;
    const path = address.slice(7).split("/");
    const value = first(msg.args);
    const s = this.state;

    if (path.length === 1) {
      switch (path[0]) {
        case "pong": {
          s.lastPong = Date.now();
          if (!s.online) {
            s.online = true;
            this.self.updateStatus(InstanceStatus.Ok);
            // Mitti has just appeared (or come back): its playlist may differ.
            this.resend();
            this.self.onStateChanged();
          }
          return;
        }
        case "togglePlay":
          s.playing = Number(value) === 1 || value === true;
          break;
        case "currentCueID":
          s.currentId = text(value);
          break;
        case "currentCueName":
          s.currentName = text(value);
          break;
        case "selectedCueID":
          s.selectedId = text(value);
          break;
        case "selectedCueName":
          s.selectedName = text(value);
          break;
        case "nextCueName":
          s.nextName = text(value);
          break;
        case "previousCueName":
          s.previousName = text(value);
          break;
        case "cueTimeLeft": {
          const t = clock(value);
          if (t === s.timeLeft) return;
          s.timeLeft = t;
          this.self.onTimeChanged();
          return;
        }
        case "cueTimeElapsed": {
          const t = clock(value);
          if (t === s.timeElapsed) return;
          s.timeElapsed = t;
          this.self.onTimeChanged();
          return;
        }
        default:
          return;
      }
      this.self.onStateChanged();
      return;
    }

    if (
      path.length !== 2 ||
      RESERVED.has(path[0].toLowerCase()) ||
      path[0] === ""
    )
      return;
    const id = path[0];
    if (path[1] === "cueName") {
      const cue = { id, name: text(value) };
      if (this.sweep) {
        this.sweep.set(id, cue);
        this.#sweepQuiet();
        return;
      }
      const known = s.cues.get(id);
      if (known && known.name === cue.name) return;
      // A rename, or a cue this module has not seen. Show it now; a new cue
      // also means the order is unknown, so ask for the whole list again.
      s.cues.set(id, cue);
      if (!known) this.scheduleResend();
      this.self.onCuesChanged();
      this.self.onStateChanged();
    } else if (path[1] === "deleted") {
      if (this.sweep) return;
      if (s.cues.delete(id)) {
        this.self.onCuesChanged();
        this.self.onStateChanged();
      }
      // Deleting a cue renumbers the ones after it when IDs are positions.
      this.scheduleResend();
    }
  }

  // --- what the feedbacks ask -----------------------------------------------------

  isCurrent(ref) {
    return sameId(cueToken(ref) ?? "", this.state.currentId);
  }

  isSelected(ref) {
    return sameId(cueToken(ref) ?? "", this.state.selectedId);
  }

  // --- commands -------------------------------------------------------------------

  /** verb: select | jump | play */
  cueCommand(ref, verb, { forceCut = false } = {}) {
    const token = cueToken(ref);
    if (!token) {
      this.self.log(
        "warn",
        `${verb}: "${ref}" is not a usable cue ID (blank, or it contains a space or an OSC-reserved character).`,
      );
      return false;
    }
    if (verb === "play" && forceCut) {
      return this.send("playCueWithCueIDForceCut", [
        { type: "s", value: token },
      ]);
    }
    return this.send(`${token}/${verb}`);
  }
}
