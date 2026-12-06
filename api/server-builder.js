import { requireBuilderAdministrator } from "../lib/serverBuilderAuth.js";

const BOT_API_URL = String(process.env.BOT_API_URL || "https://discord-bot-production-1488.up.railway.app").replace(/\/+$/, "");

function builderSecret() {
  return String(process.env.SERVER_BUILDER_API_SECRET || process.env.DASHBOARD_API_SECRET || "").trim();
}

function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body || "{}"); } catch {}
  }
  return {};
}

async function callBot(action, method, payload) {
  const secret = builderSecret();
  if (!secret) {
    const error = new Error("Server Builder API secret is not configured on the website.");
    error.status = 503;
    throw error;
  }
  const query = method === "GET" ? "?" + new URLSearchParams(Object.entries(payload || {}).map(([key, value]) => [key, String(value ?? "")])).toString() : "";
  let response;
  try {
    response = await fetch(`${BOT_API_URL}/api/server-builder/${action}${query}`, {
      method,
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json"
      },
      ...(method === "GET" ? {} : { body: JSON.stringify(payload || {}) }),
      cache: "no-store",
      signal: AbortSignal.timeout(90000)
    });
  } catch {
    const error = new Error("The Discord bot could not be reached. No server changes were requested.");
    error.status = 502;
    throw error;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok && response.status !== 207) {
    const error = new Error(data.error || "The Server Builder request failed.");
    error.status = response.status;
    error.details = data.validationErrors || data;
    throw error;
  }
  return { status: response.status, data };
}

export default async function handler(req, res) {
  try {
    const action = String(req.query?.action || "");
    if (!["guilds", "question", "plan", "session", "preflight", "approve", "execute"].includes(action)) {
      return res.status(400).json({ error: "Unknown Server Builder action." });
    }
    if (action === "guilds") {
      if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
      // Guild discovery is read-only. Only servers with the live Administrator bit are returned.
      const { requireCustomerAccount } = await import("../lib/customerAuth.js");
      const customer = await requireCustomerAccount(req);
      if (!customer.session?.discordToken) return res.status(401).json({ error: "Connect Discord first." });
      const response = await fetch("https://discord.com/api/v10/users/@me/guilds", {
        headers: { Authorization: `Bearer ${customer.session.discordToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000)
      });
      if (response.status === 401) return res.status(401).json({ error: "Your Discord connection expired." });
      if (!response.ok) return res.status(502).json({ error: "Discord could not verify your servers." });
      const guilds = await response.json();
      const { hasDiscordAdministratorPermission } = await import("../lib/serverBuilderAuth.js");
      return res.status(200).json({
        guilds: (Array.isArray(guilds) ? guilds : [])
          .filter((guild) => hasDiscordAdministratorPermission(guild.permissions))
          .map((guild) => ({ id: String(guild.id), name: String(guild.name || "Discord server"), icon: guild.icon || null }))
      });
    }

    const body = readBody(req);
    const guildId = String(body.guildId || req.query?.guildId || "").trim();
    await requireBuilderAdministrator(req, guildId);

    if (action === "session") {
      if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
      const result = await callBot("session", "GET", { guildId, sessionId: req.query?.sessionId });
      return res.status(result.status).json(result.data);
    }
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

    const allowed = {
      question: ["description", "mode", "answers"],
      plan: ["description", "mode", "answers"],
      preflight: ["sessionId"],
      approve: ["sessionId", "planHash", "roleMappings", "unmatchedDecisions"],
      execute: ["sessionId", "planHash", "approvalId"]
    };
    const payload = { guildId };
    for (const key of allowed[action] || []) {
      if (body[key] !== undefined) payload[key] = body[key];
    }
    if (action === "question" || action === "plan") {
      if (typeof payload.description !== "string" || !payload.description.trim()) {
        return res.status(400).json({ error: "Describe the server you want to build." });
      }
    }
    const result = await callBot(action, "POST", payload);
    return res.status(result.status).json(result.data);
  } catch (error) {
    console.error("Server Builder API error:", error);
    return res.status(error.status || 500).json({
      error: error.message || "Could not complete the Server Builder request.",
      code: error.code || undefined,
      details: error.details || undefined
    });
  }
}
