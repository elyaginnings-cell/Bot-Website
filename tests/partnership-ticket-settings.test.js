import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("partnership controls are nested inside the existing Tickets dashboard", () => {
  const panel = read("../tickets-ui-a.js");
  const config = read("../tickets-ui-c.js");
  const systemControls = read("../features-systems.js");

  for (const id of [
    "partner-enabled",
    "partner-review-channel",
    "partner-announcement-channel",
    "partner-reviewer-roles",
    "partner-role-color",
    "partner-q1-label",
    "partner-q2-label",
    "partner-q3-label"
  ]) {
    assert.ok(panel.includes(id), `missing Tickets setting: ${id}`);
  }

  assert.match(panel, /Server Name and Server Invite Link are permanent required fields/);
  assert.match(config, /partnership:\s*\{/);
  assert.doesNotMatch(systemControls, /partnership/i);
});

test("dashboard persists partnership settings under tickets.partnership", () => {
  const config = read("../tickets-ui-c.js");
  assert.match(config, /reviewChannelId:/);
  assert.match(config, /announcementChannelId:/);
  assert.match(config, /reviewerRoleIds:/);
  assert.match(config, /roleColor:/);
  assert.match(config, /customQuestions:/);
});
