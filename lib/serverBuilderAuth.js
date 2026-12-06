import { requireCustomerAccount } from "./customerAuth.js";

const ADMIN_PERMISSION = 1n << 3n;

function fail(message, status = 403, code = "SERVER_BUILDER_ADMIN_REQUIRED") {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

export function hasDiscordAdministratorPermission(rawPermissions) {
  try {
    const permissions = BigInt(rawPermissions || "0");
    return (permissions & ADMIN_PERMISSION) === ADMIN_PERMISSION;
  } catch {
    return false;
  }
}

export async function lookupAdministratorGuild(token, guildId, fetchImpl = fetch) {
  if (!token) throw fail("Connect Discord before using the Server Builder.", 401, "DISCORD_NOT_LINKED");
  let response;
  try {
    response = await fetchImpl("https://discord.com/api/v10/users/@me/guilds", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    throw fail("Discord could not verify your current server permissions. Try again.", 502, "DISCORD_LOOKUP_FAILED");
  }
  if (response.status === 401) throw fail("Your Discord connection expired. Reconnect Discord.", 401, "DISCORD_SESSION_EXPIRED");
  if (!response.ok) throw fail("Discord could not verify your current server permissions. Try again.", 502, "DISCORD_LOOKUP_FAILED");
  const guilds = await response.json();
  const guild = (Array.isArray(guilds) ? guilds : []).find((item) => String(item.id) === String(guildId));
  if (!guild) throw fail("Your connected Discord account is not a member of this server.", 403, "DISCORD_GUILD_ACCESS_REQUIRED");
  if (!hasDiscordAdministratorPermission(guild.permissions)) {
    throw fail("The Server Builder requires the Discord Administrator permission. Manage Server alone is not enough.", 403, "DISCORD_ADMINISTRATOR_REQUIRED");
  }
  return { id: String(guild.id), name: String(guild.name || "Discord server") };
}

export async function requireBuilderAdministrator(req, guildId) {
  const customer = await requireCustomerAccount(req);
  const id = String(guildId || "").trim();
  if (!/^\\d{15,22}$/.test(id)) throw fail("A valid Discord server ID is required.", 400, "INVALID_GUILD_ID");
  const guild = await lookupAdministratorGuild(customer.session?.discordToken, id);
  return { ...customer, guild };
}
