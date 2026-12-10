import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("Reaction Roles is available in independent System Controls", () => {
  const source = fs.readFileSync(new URL("../features-systems.js", import.meta.url), "utf8");
  assert.match(source, /\["reactionRoles","🎭","Reaction Roles","Community"\]/);
  assert.match(source, /data-sys-key=/);
});
