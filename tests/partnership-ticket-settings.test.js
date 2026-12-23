import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("partnership controls are nested inside the existing Tickets dashboard", () => {
  const panel = read("../tickets-ui-a.js");
  const editor = read("../tickets-ui-b.js");
  const config = read("../tickets-ui-c.js");
  const systemControls = read("../features-systems.js");

  for (const id of [
    "data-partner-enabled",
    "data-partner-review",
    "data-partner-announcement",
    "data-partner-role",
    "data-partner-color",
    "data-partner-q-label"
  ]) {
    assert.ok(editor.includes(id), `missing Tickets setting: ${id}`);
  }

  assert.match(panel, /type: "partnership"/);
  assert.match(editor, /Server Name and Server Invite Link are always required/);
  assert.match(editor, /partnership:\s*p/);
  assert.match(config, /legacyPartnership/);
  assert.match(config, /legacyTarget\.partnership/);
  assert.doesNotMatch(systemControls, /partnership/i);
});

test("dashboard persists partnership settings under tickets.partnership", () => {
  const editor = read("../tickets-ui-b.js");
  const config = read("../tickets-ui-c.js");
  for (const field of [
    "reviewChannelId:",
    "announcementChannelId:",
    "adChannelId:",
    "reviewerRoleIds:",
    "roleColor:",
    "customQuestions:"
  ]) {
    assert.match(editor, new RegExp(field), `partnership payload must include ${field}`);
  }
  assert.match(config, /cat\.partnership\.reviewChannelId/);
  assert.match(config, /cat\.partnership\.announcementChannelId/);
  assert.match(config, /cat\.partnership\.reviewerRoleIds/);
  assert.match(config, /legacyTarget\.partnership/);
});
