import test from "node:test";
import assert from "node:assert/strict";
import { filterBotGuildsForUser } from "./guildVisibility.js";

test("server picker shows only bot servers the signed-in Discord user can manage", () => {
  const botGuilds = [
    { id: "111", name: "Friend's server", memberCount: 42 },
    { id: "222", name: "Website owner's server", memberCount: 90 },
    { id: "333", name: "Shared server", memberCount: 18 },
  ];
  const discordGuilds = [
    { id: "111", name: "Friend's server", canManage: true, owner: true, accessLevel: "owner" },
    { id: "333", name: "Shared server", canManage: false, owner: false },
    { id: "444", name: "Not joined by bot", canManage: true, owner: false, accessLevel: "administrator" },
  ];

  assert.deepEqual(filterBotGuildsForUser(botGuilds, discordGuilds), [
    {
      id: "111",
      name: "Friend's server",
      icon: null,
      owner: true,
      accessLevel: "owner",
      approximate_member_count: 42,
      approximate_presence_count: 0,
    },
  ]);
});

test("server picker fails closed for missing or malformed membership lists", () => {
  assert.deepEqual(filterBotGuildsForUser([{ id: "111" }], null), []);
  assert.deepEqual(filterBotGuildsForUser(null, [{ id: "111", canManage: true }]), []);
});
