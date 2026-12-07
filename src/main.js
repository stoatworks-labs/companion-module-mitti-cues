import { InstanceBase, InstanceStatus } from "@companion-module/base";
import { UpgradeScripts } from "./upgrades.js";
import UpdateActions from "./actions.js";
import UpdateFeedbacks from "./feedbacks.js";
import UpdateVariableDefinitions, {
  variableValues,
  timeValues,
} from "./variables.js";
import UpdatePresets from "./presets.js";
import { MittiLink } from "./mitti.js";
import { aboutField } from "./about-field.js";

export default class ModuleInstance extends InstanceBase {
  constructor(internal) {
    super(internal);
    this.link = new MittiLink(this);
  }

  async init(config) {
    this.config = config;
    this.updateStatus(InstanceStatus.Connecting);
    UpdateVariableDefinitions(this);
    this.onCuesChanged();
    this.onStateChanged();
    await this.link.connect();
  }

  async destroy() {
    await this.link.close();
  }

  async configUpdated(config) {
    this.config = config;
    await this.link.close();
    this.link = new MittiLink(this);
    this.onCuesChanged();
    this.onStateChanged();
    await this.link.connect();
  }

  getConfigFields() {
    return [
      {
        type: "static-text",
        id: "info",
        width: 12,
        label: "Connection",
        value:
          "Mitti: <b>Settings &rarr; OSC/UDP Controls</b>. Tick <b>Enable</b>, set <b>Feedback To</b> to <b>Custom</b>, and enter this Companion machine's IP and the feedback port below. The playlist is read from that feedback, so without it there are no cue presets. Mitti sends feedback to one place only: this module and the stock Mitti module cannot both receive it.",
      },
      {
        type: "textinput",
        id: "host",
        label: "Mitti host",
        tooltip: "IPv4 address or hostname of the Mitti machine",
        width: 6,
        minLength: 1,
        default: "127.0.0.1",
      },
      {
        type: "number",
        id: "port",
        label: "Mitti OSC port",
        width: 6,
        min: 1,
        max: 65535,
        asInteger: true,
        default: 51000,
      },
      {
        type: "number",
        id: "feedbackPort",
        label: "Feedback port (this machine)",
        width: 6,
        min: 1,
        max: 65535,
        asInteger: true,
        default: 51001,
      },

      // Vendored from stoatworks-backend/about. A Companion module has no
      // UI of its own, so this config panel is the only surface it has.
      aboutField(),
    ];
  }

  /** The playlist changed: everything that lists cues is rebuilt. */
  onCuesChanged() {
    UpdateActions(this);
    UpdateFeedbacks(this);
    UpdatePresets(this);
  }

  /** Only live state changed. */
  onStateChanged() {
    this.setVariableValues(variableValues(this));
    this.checkAllFeedbacks();
  }

  /** Only the clocks moved: no feedback depends on them. */
  onTimeChanged() {
    this.setVariableValues(timeValues(this));
  }
}

export { UpgradeScripts };
