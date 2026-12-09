import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../server-builder.js", import.meta.url), "utf8");

test("Server Builder exposes guided, template, and prompt-only build paths", () => {
  assert.match(source, /value="guided"/);
  assert.match(source, /value="templates"/);
  assert.match(source, /value="auto"/);
  assert.match(source, /async function startPlanning\([\s\S]*?builderPath === "guided"[\s\S]*?askNextQuestion\(\)/);
  assert.match(source, /builderPath !== "guided"[\s\S]*?generatePlan\(\)/);
});

test("Server Builder templates cover six distinct community types", () => {
  for (const name of [
    "Gaming Community",
    "Roleplay / RPG Community",
    "General Community",
    "Creator / Streamer",
    "School / Study",
    "Support / Ticket Server"
  ]) assert.ok(source.includes(name), `missing template: ${name}`);
  assert.doesNotMatch(source, /Minecraft SMP|Gaming Network/);
});

test("all build paths keep the shared plan review and approval workflow", () => {
  assert.match(source, /await loadPreflight\(\)/);
  assert.match(source, /data-action="approve-apply"/);
  assert.match(source, /data-action="confirm-apply"/);
});
