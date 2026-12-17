import { query } from "./db.js";
import { decrypt, encrypt } from "./session.js";

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("Missing SESSION_SECRET");
  return value;
}

/** Store OAuth credentials encrypted with the same server-only key as sessions. */
export async function saveDiscordOAuthTokens(accountId, tokenData) {
  if (!accountId || !tokenData?.access_token) return;
  const accessEncrypted = encrypt(tokenData.access_token, secret());
  const refreshEncrypted = tokenData.refresh_token
    ? encrypt(tokenData.refresh_token, secret())
    : null;
  const expiresIn = Math.max(0, Number(tokenData.expires_in) || 0);
  await query(
    `UPDATE accounts
     SET discord_access_token_encrypted = $2,
         discord_refresh_token_encrypted = COALESCE($3, discord_refresh_token_encrypted),
         discord_token_expires_at = NOW() + ($4 * INTERVAL '1 second'),
         updated_at = NOW()
     WHERE id = $1`,
    [accountId, accessEncrypted, refreshEncrypted, expiresIn]
  );
}

/**
 * Return a valid access token for a linked account. Refresh is performed
 * server-side and rotated refresh tokens are persisted immediately.
 */
export async function getStoredDiscordAccessToken(accountId) {
  if (!accountId) return null;
  const result = await query(
    `SELECT discord_access_token_encrypted, discord_refresh_token_encrypted,
            discord_token_expires_at
     FROM accounts WHERE id = $1`,
    [accountId]
  );
  const row = result.rows[0];
  if (!row) return null;

  const now = Date.now();
  if (row.discord_access_token_encrypted && row.discord_token_expires_at &&
      new Date(row.discord_token_expires_at).getTime() > now + 60_000) {
    try {
      return decrypt(row.discord_access_token_encrypted, secret());
    } catch {
      // A key rotation invalidates old ciphertext; try refresh if possible.
    }
  }
  if (!row.discord_refresh_token_encrypted) return null;

  let refreshToken;
  try {
    refreshToken = decrypt(row.discord_refresh_token_encrypted, secret());
  } catch {
    return null;
  }

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  let response;
  try {
    response = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  const tokenData = await response.json();
  if (!tokenData.access_token) return null;
  await saveDiscordOAuthTokens(accountId, {
    ...tokenData,
    refresh_token: tokenData.refresh_token || refreshToken,
  });
  return tokenData.access_token;
}
