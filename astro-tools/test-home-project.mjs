import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = process.cwd();
const output = await readFile(path.join(root, "dist/index.html"), "utf8");

assert.doesNotMatch(output, /LIVE LOADOUT|status-panel|feature-tile/, "homepage removes the Live Loadout section");
assert.match(output, /class="level-label home-activity-kicker"><span class="status-light" aria-hidden="true"><\/span><span>LATEST TRANSMISSIONS<\/span><\/p>/, "blinking indicator moves into the transmissions label");
assert.match(output, /class="[^"]*\bhome-activity-item\b/, "homepage keeps recent activity entries");
assert.match(output, /class="home-activity-description"/, "activity cards include article summaries");
assert.match(output, /class="home-activity-index"/, "activity cards include sequence markers");
assert.doesNotMatch(output, /SELECTED WORK|class="home-project(?: |")|VIEW PROJECT/, "homepage omits the selected project section");

console.log(JSON.stringify({
  projectSection: false,
  liveLoadout: false,
  recentActivity: true,
  transmissionsIndicator: true,
  failures: 0,
}, null, 2));
