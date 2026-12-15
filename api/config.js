import { requireAnySession } from "../lib/requireAuth.js";
import { requireManagedGuild } from "../lib/customerAuth.js";
import { requireEntitlement } from "../lib/subscriptions.js";
import { readSession } from "../lib/session.js";
import {
  loadGuildConfig,
  mergeGuildConfig,
  saveGuildConfig,
  preferWebsiteShop,
} from "../lib/guildConfig.js";
import { normalizeLoa } from "../lib/loaConfig.js";
import { normalizeActivityCheck } from "../lib/activityCheckConfig.js";
import { diffConfig } from "../lib/configChangeDiff.js";

const RAILWAY_API =
  process.env.BOT_API_URL ||
  "https://discord-bot-production-1488.up.railway.app";

async function fetchBotConfig(guildId, dashboardSecret) {
  const response = await fetch(`${RAILWAY_API}/api/guild/${guildId}/config`, {
    headers: { Authorization: `Bearer ${dashboardSecret}` },
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: data.error || "Bot config failed",
      data,
      secretMismatch: response.status === 401 || response.status === 403,
    };
  }
  return { ok: true, config: data.config || null, data };
}

async function pushBotConfig(guildId, dashboardSecret, body) {
  const response = await fetch(`${RAILWAY_API}/api/guild/${guildId}/config`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${dashboardSecret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  return {
    ok: response.ok,
    status: response.status,
    data,
    secretMismatch: response.status === 401 || response.status === 403,
  };
}

function stableJson(value) {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (value && typeof value === "object") {
    return "{" + Object.keys(value).sort().map((key) => JSON.stringify(key) + ":" + stableJson(value[key])).join(",") + "}";
  }
  return JSON.stringify(value);
}

function buildFullPushBody(mirrored) {
  if (!mirrored || typeof mirrored !== "object") return {};
  const keys = [
    "warnChannelId",
    "inviteLeaderboardChannelId",
    "dashboardLogChannelId",
    "levelUpChannelId",
    "levelingEnabled",
    "currencyEnabled",
    "shopEnabled",
    "leveling",
    "currency",
    "shop",
    "birthday",
    "selfRoles",
    "levelRoles",
    "bump",
    "verification",
    "suggestions",
    "tickets",
    "qotd",
    "analytics",
    "ai",
    "automod",
    "applications",
    "loa",
    "activityCheck",
    "systems",
    "auditLog",
    "logging",
  ];
  const out = {};
  for (const k of keys) {
    if (mirrored[k] !== undefined) out[k] = mirrored[k];
  }
  return out;
}

export default async function handler(req, res) {
  try {
    const dashboardSecret = process.env.DASHBOARD_API_SECRET;
    if (!dashboardSecret) {
      return res.status(500).json({
        error: "Missing DASHBOARD_API_SECRET on Vercel — required to talk to the bot",
      });
    }

    if (String(req.query?.resource || "") === "partnership-banner-image") {
      const imageId = String(req.query?.imageId || "").trim();
      if (req.method !== "GET" || !/^[a-f0-9-]{20,40}$/i.test(imageId)) {
        return res.status(400).json({ error: "Invalid image request." });
      }
      const imageResponse = await fetch(`${RAILWAY_API}/api/partnership-banners/${encodeURIComponent(imageId)}/image`, {
        headers: { Authorization: `Bearer ${dashboardSecret}` },
        cache: "no-store"
      });
      if (!imageResponse.ok) {
        const data = await imageResponse.json().catch(() => ({}));
        return res.status(imageResponse.status).json({ error: data.error || "Partnership banner unavailable." });
      }
      const bytes = Buffer.from(await imageResponse.arrayBuffer());
      res.setHeader("Content-Type", imageResponse.headers.get("content-type") || "application/octet-stream");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      return res.status(200).send(bytes);
    }

    if (String(req.query?.resource || "") === "partnership-banner") {
      requireAnySession(req);
      if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const response = await fetch(`${RAILWAY_API}/api/partnership-banners`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${dashboardSecret}`,
          "Content-Type": "application/json",
          "Cache-Control": "no-store"
        },
        body: JSON.stringify(body),
        cache: "no-store"
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return res.status(response.status).json(data);
      const id = String(data.id || "").trim();
      if (!id) return res.status(502).json({ error: "The bot saved the upload but did not return an image ID." });
      return res.status(200).json({
        ...data,
        imageUrl: `https://bot-website-ruby-six.vercel.app/api/config?resource=partnership-banner-image&imageId=${encodeURIComponent(id)}`
      });
    }

    if (String(req.query?.resource || "") === "custom-emojis") {
      requireAnySession(req);
      const imageId = String(req.query?.imageId || "").trim();
      if (imageId) {
        if (req.method !== "GET" || !/^[a-f0-9-]{20,40}$/i.test(imageId)) {
          return res.status(400).json({ error: "Invalid image request." });
        }
        const imageResponse = await fetch(`${RAILWAY_API}/api/emojis/${imageId}/image`, {
          headers: { Authorization: `Bearer ${dashboardSecret}` },
          cache: "no-store",
        });
        if (!imageResponse.ok) {
          const data = await imageResponse.json().catch(() => ({}));
          return res.status(imageResponse.status).json({ error: data.error || "Image unavailable." });
        }
        const bytes = Buffer.from(await imageResponse.arrayBuffer());
        res.setHeader("Content-Type", imageResponse.headers.get("content-type") || "application/octet-stream");
        res.setHeader("Cache-Control", "private, max-age=300");
        return res.status(200).send(bytes);
      }
      if (!["GET", "POST", "DELETE"].includes(req.method)) {
        return res.status(405).json({ error: "Method not allowed" });
      }
      const init = {
        method: req.method,
        headers: { Authorization: `Bearer ${dashboardSecret}`, "Cache-Control": "no-store" },
        cache: "no-store",
      };
      if (req.method !== "GET") {
        const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const response = await fetch(`${RAILWAY_API}/api/emojis`, init);
      const data = await response.json().catch(() => ({}));
      return res.status(response.status).json(data);
    }

    if (String(req.query?.resource || "") === "application-review") {
      const reviewGuildId = String(req.query?.guildId || "").trim();
      if (reviewGuildId.length < 15 || reviewGuildId.length > 22 || !reviewGuildId.split("").every((ch) => ch >= "0" && ch <= "9")) return res.status(400).json({ error: "Missing or invalid server ID." });
      const access = await requireManagedGuild(req, reviewGuildId);
      const session = access.session;
      const reviewerId = String(session?.discordId || "").trim();
      if (!reviewerId) return res.status(401).json({ error: "Connect your Discord account to cast application votes." });
      if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
      const target = `${RAILWAY_API}/api/guild/${reviewGuildId}/applications`;
      const init = { headers: { Authorization: `Bearer ${dashboardSecret}`, "Cache-Control": "no-store" }, cache: "no-store" };
      if (req.method === "POST") {
        const voteBody = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
        if (!voteBody.appId || !["accept", "deny"].includes(voteBody.vote)) return res.status(400).json({ error: "Choose an application and a valid vote." });
        init.method = "POST";
        init.headers["Content-Type"] = "application/json";
        init.body = JSON.stringify({ reviewerId, appId: String(voteBody.appId), vote: String(voteBody.vote), positionId: voteBody.positionId ? String(voteBody.positionId) : null });
      }
      const reviewResponse = await fetch(target, init);
      const reviewData = await reviewResponse.json().catch(() => ({}));
      return res.status(reviewResponse.status).json(reviewData);
    }

    const guildId = req.query?.guildId;
    if (!guildId) {
      return res.status(400).json({ error: "Missing guildId" });
    }
    const guildAccess = await requireManagedGuild(req, guildId);

    if (req.method === "GET") {
      let stored = null;
      let pgError = null;
      try {
        stored = await loadGuildConfig(guildId);
      } catch (err) {
        pgError = err.message;
        console.error("Postgres load failed:", err.message);
      }

      let bot = { ok: false };
      try {
        bot = await fetchBotConfig(guildId, dashboardSecret);
      } catch (err) {
        bot = { ok: false, error: err.message };
      }

      if (stored) {
        if (bot.ok && bot.config) {
          const merged = preferWebsiteShop(stored, bot.config);
          if (
            JSON.stringify(merged.shop) !== JSON.stringify(stored.shop) ||
            JSON.stringify(merged.applications) !== JSON.stringify(stored.applications)
          ) {
            try {
              await saveGuildConfig(guildId, merged);
              stored = merged;
            } catch (_) {}
          }
        }
        return res.status(200).json({
          config: stored,
          source: "postgres",
          botOnline: !!bot.ok,
          secretMismatch: !!bot.secretMismatch,
          pgError: null,
        });
      }

      if (bot.ok && bot.config) {
        try {
          await saveGuildConfig(guildId, bot.config);
        } catch (_) {}
        return res.status(200).json({
          config: bot.config,
          source: "bot",
          botOnline: true,
          secretMismatch: false,
          pgError,
        });
      }

      return res.status(200).json({
        config: {},
        source: "empty",
        botOnline: false,
        secretMismatch: !!bot.secretMismatch,
        pgError,
        warning: bot.error || pgError || "No config found yet",
      });
    }

    if (req.method === "POST") {
      const body =
        typeof req.body === "string"
          ? JSON.parse(req.body || "{}")
          : req.body || {};

      const aiSettings = body.ai && typeof body.ai === "object"
        ? (body.ai.settings && typeof body.ai.settings === "object" ? { ...body.ai, ...body.ai.settings } : body.ai)
        : null;
      if (aiSettings?.enabled === true && !guildAccess.isStaff) {
        await requireEntitlement(guildAccess.account.id, "ai");
      }

      let mirrored = null;
      let previousConfig = {};
      try {
        const prior = await loadGuildConfig(guildId);
        previousConfig = prior ? JSON.parse(JSON.stringify(prior)) : {};
      } catch (readErr) {
        console.warn("Could not load prior config for audit diff:", readErr.message);
      }
      try {
        mirrored = await mergeGuildConfig(guildId, body);
        const extraKeys = [
          "analytics",
          "qotd",
          "suggestions",
          "tickets",
          "verification",
          "bump",
          "ai",
          "automod",
          "applications",
          "loa",
          "activityCheck",
          "systems",
          "auditLog",
          "logging",
        ];
        let needsResave = false;
        for (const k of extraKeys) {
          if (body[k] && typeof body[k] === "object") {
            if (k === "ai") {
              mirrored.ai = { ...(mirrored.ai || {}), ...body.ai };
              if (body.ai.staff && typeof body.ai.staff === "object") {
                mirrored.ai.staff = {
                  ...(mirrored.ai.staff || {}),
                  ...body.ai.staff,
                  allowedActions: {
                    ...((mirrored.ai.staff && mirrored.ai.staff.allowedActions) || {}),
                    ...(body.ai.staff.allowedActions || {}),
                  },
                };
              }
            } else if (k === "automod") {
              mirrored.automod = {
                ...(mirrored.automod || {}),
                ...body.automod,
              };
            } else if (k === "applications") {
              mirrored.applications = {
                ...(mirrored.applications || {}),
                ...body.applications,
                positions: Array.isArray(body.applications.positions)
                  ? body.applications.positions
                  : (mirrored.applications && mirrored.applications.positions) || [],
                questions: Array.isArray(body.applications.questions)
                  ? body.applications.questions
                  : (mirrored.applications && mirrored.applications.questions) || [],
              };
            } else if (k === "loa") {
              mirrored.loa = normalizeLoa(body.loa, mirrored.loa || {});
            } else if (k === "activityCheck") {
              mirrored.activityCheck = normalizeActivityCheck(
                body.activityCheck,
                mirrored.activityCheck || {}
              );
            } else if (k === "logging") {
              mirrored.logging = { ...(mirrored.logging || {}), ...body.logging };
              if (body.logging.replaceCategories && body.logging.categories) {
                mirrored.logging.categories = body.logging.categories;
              }
              if (body.logging.replaceEvents && body.logging.events) {
                mirrored.logging.events = body.logging.events;
              }
            } else {
              mirrored[k] = { ...(mirrored[k] || {}), ...body[k] };
            }
            needsResave = true;
          }
        }
        if (body.dashboardLogChannelId !== undefined) {
          mirrored.dashboardLogChannelId = body.dashboardLogChannelId || null;
          needsResave = true;
        }
        if (needsResave) {
          await saveGuildConfig(guildId, mirrored);
        }

        // Verify the exact ticket payload survived the Postgres JSONB write.
        // Do not return a successful save response if the stored ticket config
        // differs from what the dashboard submitted.
        if (body.tickets && typeof body.tickets === "object") {
          const persisted = await loadGuildConfig(guildId);
          if (!persisted || stableJson(persisted.tickets || {}) !== stableJson(mirrored.tickets || {})) {
            throw new Error("Ticket settings did not match the saved Postgres record. The dashboard has not confirmed this save.");
          }
        }
      } catch (pgErr) {
        console.error("Website Postgres config save failed:", pgErr.message);
        return res.status(500).json({
          error:
            "Failed to save to Postgres. On Vercel set DATABASE_URL to the Railway PUBLIC URL (host like xxx.proxy.rlwy.net).",
          detail: pgErr.message,
        });
      }

      const pushBody = buildFullPushBody(mirrored);
      const dashboardSession = guildAccess.session || {};
      pushBody._auditContext = {
        actorId: guildAccess.account?.discord_id || dashboardSession.discordId || dashboardSession.userId || null,
        actorName: guildAccess.account?.global_name || dashboardSession.globalName || guildAccess.account?.username || dashboardSession.username || dashboardSession.discordUsername || null,
        changes: diffConfig(previousConfig, mirrored)
      };

      let botOk = false;
      let botData = {};
      let botStatus = null;
      let secretMismatch = false;
      try {
        let pushed = await pushBotConfig(guildId, dashboardSecret, pushBody);
        if (!pushed.ok && (pushed.status === 502 || pushed.status === 503 || pushed.status === 504)) {
          await new Promise((r) => setTimeout(r, 800));
          pushed = await pushBotConfig(guildId, dashboardSecret, pushBody);
        }
        botOk = pushed.ok;
        botStatus = pushed.status;
        botData = pushed.data || {};
        secretMismatch = !!pushed.secretMismatch;

        if (pushed.ok && botData.config) {
          const safe = preferWebsiteShop(mirrored, botData.config);
          try {
            await saveGuildConfig(guildId, safe);
            mirrored = safe;
          } catch (_) {}
        }
      } catch (botErr) {
        console.error("Bot config POST failed:", botErr.message);
        botData = { error: botErr.message };
      }

      const systemsInPush = [
        "loa",
        "applications",
        "automod",
        "activityCheck",
        "ai",
        "tickets",
        "verification",
        "systems",
        "auditLog",
        "logging",
      ]
        .filter((k) => pushBody[k] != null)
        .join(", ");

      let warning = null;
      const commandSync = botData.commandSync || null;
      if (!botOk) {
        if (secretMismatch) {
          warning =
            "Saved to website Postgres, but live bot push got 401. Set the SAME DASHBOARD_API_SECRET on Vercel and Railway.";
        } else {
          warning =
            "Saved on the website (Postgres). Live bot push failed — check BOT_API_URL / Railway.";
        }
      } else if (commandSync && commandSync.ok === false) {
        warning =
          "Settings reached the bot, but Discord could not refresh this server's slash commands: " +
          (commandSync.reason || "unknown command registration error");
      } else if (botData.logResult && botData.logResult.discord === false && botData.logResult.discordFallback === false) {
        warning = "Settings were saved, but the audit entry could not be delivered to Discord. Check the configured log channels and the bot's channel permissions.";
      }

      return res.status(200).json({
        ok: true,
        config: mirrored,
        savedToPostgres: true,
        savedToBot: botOk,
        botHttpStatus: botStatus,
        secretMismatch,
        systemsPushed: systemsInPush || null,
        commandSync,
        logResult: botData.logResult || null,
        changes: botData.changes || null,
        warning,
      });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Config API error:", error);
    return res.status(error.status || 500).json({
      error: error.message || "Internal error",
    });
  }
}
