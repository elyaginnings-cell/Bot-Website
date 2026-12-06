import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("AI Server Builder uses the dashboard's selected server, not its own picker", async () => {
  const source = await readFile(new URL("../server-builder.js", import.meta.url), "utf8");
  assert.match(source, /window\.selectedServer/);
  assert.match(source, /dashboard:server-changed/);
  assert.doesNotMatch(source, /sb-guild|loadGuilds|resource=customer-servers|server_access/);
});

test("Dashboard selection changes notify the AI Server Builder", async () => {
  const source = await readFile(new URL("../script-part1.js", import.meta.url), "utf8");
  assert.match(source, /dashboard:server-changed/);
  assert.match(source, /window\.selectedServer = selectedServer/);
});

test("AI Server Builder controls do not trigger dashboard unsaved-change prompts", async () => {
  const source = await readFile(new URL("../script-part1.js", import.meta.url), "utf8");
  assert.match(source, /el\.closest\("#server-builder"\)/);
});


test("Server Builder apply uses a visible inline confirmation and reports preflight blockers", async () => {
  const source = await readFile(new URL("../server-builder.js", import.meta.url), "utf8");
  assert.match(source, /function requestApplyConfirmation\(\)/);
  assert.match(source, /data-action="approve-apply"/);
  assert.match(source, /data-action="confirm-apply"/);
  assert.match(source, /Cannot apply yet:/);
  assert.doesNotMatch(source, /window\.confirm/);
  assert.doesNotMatch(source, /data-action="approve-apply"[^>]*disabled/);
});
