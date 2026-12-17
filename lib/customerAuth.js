import { query } from "./db.js";
import { getStoredDiscordAccessToken } from "./discordTokens.js";
import { readSession } from "./session.js";
import { isStaffDiscordId, isStaffEmail, isWebsiteOwnerEmail } from "./staffAuth.js";

const ADMIN = 1n << 3n;
const MANAGE_GUILD = 1n << 5n;

function fail(message, status = 401, code = "CUSTOMER_AUTH_REQUIRED") {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

export async function requireCustomerAccount(req) {
  let session;
  try {
    session = readSession(req);
  } catch {
    throw fail("Your session is invalid. Please sign in again.");
  }
  if (!session?.accountId) {
    throw fail("Sign in to your customer account to continue.");
  }

  const result = await query(
    `SELECT id, email, discord_id, username, global_name, avatar
     FROM accounts WHERE id = $1`,
    [session.accountId]
  );
  const account = result.rows[0];
  if (!account) throw fail("Your account could not be found. Please sign in again.");

  // Email/password sessions carry no browser Discord token. Restore the linked
  // account's saved OAuth token (refreshing it server-side when necessary).
  if (!session.discordToken && account.discord_id) {
    session.discordToken = await getStoredDiscordAccessToken(account.id);
  } else if (account.discord_id) {
    const storedToken = await getStoredDiscordAccessToken(account.id);
    if (storedToken) session.discordToken = storedToken;
  }

  return {
    session,
    account,
    isOwner: isWebsiteOwnerEmail(account.email),
    isStaff: isWebsiteOwnerEmail(account.email) || isStaffEmail(account.email) || isStaffDiscordId(account.discord_id),
  };
}

export async function requireWebsiteOwner(req) {
  const customer = await requireCustomerAccount(req);
  if (!customer.isOwner) {
    throw fail("Website owner access is required.", 403, "OWNER_REQUIRED");
  }
  return customer;
}

export async function getDiscordGuildPermissions(token) {
  if (!token) {
    throw fail("Connect your Discord account before managing servers.", 401, "DISCORD_NOT_LINKED");
  }
  // Discord can briefly rate-limit or return 5xx while the dashboard loads
  // channels, roles, and config in parallel. Retry transient failures instead
  // of turning a temporary upstream response into a permanently stuck editor.
  let response = null;
  let lastNetworkError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      response = await fetch("https://discord.com/api/v10/users/@me/guilds", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      });
      lastNetworkError = null;
    } catch (error) {
      lastNetworkError = error;
      response = null;
    }

    if (response?.ok || response?.status === 401) break;
    const retryable = !response || response.status === 429 || response.status >= 500;
    if (!retryable || attempt === 2) break;

    const retryAfter = Number(response?.headers?.get("retry-after") || 0);
    const delayMs = Math.min(5000, Math.max(500, retryAfter ? retryAfter * 1000 : 500 * (attempt + 1)));
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  if (response?.status === 401) {
    throw fail("Your Discord connection expired. Reconnect Discord.", 401, "DISCORD_SESSION_EXPIRED");
  }
  if (!response?.ok) {
    const status = response?.status || 0;
    const reason = lastNetworkError
      ? "Discord could not be reached from the website."
      : status === 403
        ? "Discord denied the server-permission lookup. Reconnect Discord and approve the server-list permission."
        : status === 429
          ? "Discord is rate-limiting server-permission checks. Wait a moment and retry."
          : `Discord's server-permission API returned HTTP ${status || "network error"}.`;
    console.error("[customerAuth] Discord guild permission lookup failed:", {
      status,
      retryAfter: response?.headers?.get("retry-after") || null,
      networkError: lastNetworkError?.message || null,
    });
    throw fail(reason, 502, "DISCORD_LOOKUP_FAILED");
  }
  const guilds = await response.json();
  return (Array.isArray(guilds) ? guilds : []).map((guild) => {
    let permissions = 0n;
    try { permissions = BigInt(guild.permissions || "0"); } catch {}
    const administrator = (permissions & ADMIN) === ADMIN;
    const manager = (permissions & MANAGE_GUILD) === MANAGE_GUILD;
    const owner = guild.owner === true;
    return {
      id: String(guild.id),
      name: String(guild.name || "Discord server"),
      icon: guild.icon || null,
      owner,
      administrator,
      manager,
      canManage: owner || administrator || manager,
      accessLevel: owner ? "owner" : administrator ? "administrator" : manager ? "manager" : null,
    };
  });
}

export async function requireManagedGuild(req, guildId) {
  const customer = await requireCustomerAccount(req);
  const id = String(guildId || "").trim();
  if (!/^\d{15,22}$/.test(id)) {
    throw fail("A valid Discord server ID is required.", 400, "INVALID_GUILD_ID");
  }

  // Website ownership/staff status never substitutes for Discord membership.
  // Every selected server must belong to the signed-in Discord user's live
  // manageable guild list, preventing cross-customer server access.
  const guilds = await getDiscordGuildPermissions(customer.session.discordToken);
  const live = guilds.find((guild) => guild.id === id);
  if (!live?.canManage) {
    throw fail("Your Discord account is not currently a member with permission to manage this server.", 403, "SERVER_PERMISSION_REVOKED");
  }

  return { ...customer, guild: live };
}
