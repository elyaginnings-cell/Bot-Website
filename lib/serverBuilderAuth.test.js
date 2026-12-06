import test from "node:test";
import assert from "node:assert/strict";
import { hasDiscordAdministratorPermission, lookupAdministratorGuild } from "./serverBuilderAuth.js";

test("only the Discord Administrator bit grants builder access", () => {
  assert.equal(hasDiscordAdministratorPermission("8"), true);
  assert.equal(hasDiscordAdministratorPermission("32"), false);
  assert.equal(hasDiscordAdministratorPermission("40"), true);
  assert.equal(hasDiscordAdministratorPermission("not-a-bitfield"), false);
});

test("fresh Discord lookup permits an Administrator and returns the selected guild", async () => {
  const fetchImpl = async () => ({
    status: 200,
    ok: true,
    json: async () => [
      { id: "12345678901234567", name: "Community", permissions: "8" }
    ]
  });
  const guild = await lookupAdministratorGuild("oauth-token", "12345678901234567", fetchImpl);
  assert.deepEqual(guild, { id: "12345678901234567", name: "Community" });
});

test("Manage Server alone is rejected", async () => {
  const fetchImpl = async () => ({
    status: 200,
    ok: true,
    json: async () => [
      { id: "12345678901234567", name: "Community", permissions: "32" }
    ]
  });
  await assert.rejects(
    lookupAdministratorGuild("oauth-token", "12345678901234567", fetchImpl),
    (error) => error.status === 403 && error.code === "DISCORD_ADMINISTRATOR_REQUIRED"
  );
});

test("missing membership and expired OAuth fail closed", async () => {
  await assert.rejects(
    lookupAdministratorGuild("oauth-token", "12345678901234567", async () => ({
      status: 200, ok: true, json: async () => []
    })),
    (error) => error.status === 403
  );
  await assert.rejects(
    lookupAdministratorGuild("oauth-token", "12345678901234567", async () => ({
      status: 401, ok: false, json: async () => ({})
    })),
    (error) => error.status === 401
  );
});
