import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("AI Server Builder uses the authenticated customer server picker", async () => {
  const source = await readFile(new URL("../server-builder.js", import.meta.url), "utf8");
  assert.match(source, /fetch\("\/api\/user"/);
  assert.match(source, /credentials:\s*"include"/);
  assert.match(source, /Array\.isArray\(profile\.server_access\)/);
  assert.match(source, /profile\.discord_connected/);
  assert.match(source, /server\.rank/);
});

test("Server Builder validates Discord guild IDs as digits", async () => {
  const [route, auth] = await Promise.all([
    readFile(new URL("../api/guilds.js", import.meta.url), "utf8"),
    readFile(new URL("../lib/serverBuilderAuth.js", import.meta.url), "utf8")
  ]);
  assert.match(route, /\/\^\\d\{15,22\}\$\//);
  assert.match(auth, /\/\^\\d\{15,22\}\$\//);
  assert.doesNotMatch(route, /\/\^\\\\d\{15,22\}\$\//);
  assert.doesNotMatch(auth, /\/\^\\\\d\{15,22\}\$\//);
});

test("AI Server Builder accepts manager-level access like the customer picker", async () => {
  const source = await readFile(new URL("../server-builder.js", import.meta.url), "utf8");
  assert.match(source, /\["owner", "administrator", "manager"\]/);
});

test("AI Server Builder controls do not trigger dashboard unsaved-change prompts", async () => {
  const source = await readFile(new URL("../script-part1.js", import.meta.url), "utf8");
  assert.match(source, /el\.closest\("#server-builder"\)/);
  assert.match(source, /!el\.closest\("#server-builder"\)/);
});

test("AI Server Builder reads the exact server list returned by the dashboard profile API", async () => {
  const source = await readFile(new URL("../server-builder.js", import.meta.url), "utf8");
  assert.match(source, /profile\.server_access/);
  assert.match(source, /"server manager"/);
  assert.doesNotMatch(source, /resource=customer-servers/);
});
