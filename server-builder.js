(function () {
  "use strict";
  if (window.__aiServerBuilderV1) return;
  window.__aiServerBuilderV1 = true;

  const state = {
    guildId: "", mode: "replace", description: "", answers: [],
    question: null, sessionId: "", plan: null, planHash: "", preflight: null, confirmingApply: false,
    roleSuggestions: [], systemPolicy: null, report: null, approvalId: "", executionState: "", busy: false
  };

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);

  async function api(action, payload = {}, method = "POST") {
    const url = new URL("/api/guilds", window.location.origin);
    url.searchParams.set("resource", "server-builder");
    url.searchParams.set("action", action);
    if (method === "GET") {
      Object.entries(payload).forEach(([key, value]) => url.searchParams.set(key, String(value ?? "")));
    }
    const response = await fetch(url.toString(), {
      method,
      headers: { "Content-Type": "application/json" },
      ...(method === "GET" ? {} : { body: JSON.stringify(payload) }),
      credentials: "include",
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok && response.status !== 207) {
      const details = Array.isArray(data.details) ? data.details : Array.isArray(data.validationErrors) ? data.validationErrors : [];
      const error = new Error([data.error || "The Server Builder request failed.", ...details].join(" — "));
      error.details = details;
      throw error;
    }
    return data;
  }

  function host() {
    return document.querySelector("#server-builder .settings-panel");
  }

  function setStatus(message, kind = "info") {
    const target = document.getElementById("sb-status");
    if (!target) return;
    target.textContent = message;
    target.dataset.kind = kind;
  }

  function setBusy(value) {
    state.busy = value;
    const page = document.getElementById("server-builder");
    if (page) page.classList.toggle("sb-busy", value);
    page?.querySelectorAll("button,input,select,textarea").forEach((button) => {
      if (button.hasAttribute("data-keep-enabled")) return;
      if (value) { if (button.dataset.wasDisabled === undefined) button.dataset.wasDisabled = button.disabled ? "1" : "0"; button.disabled = true; }
      else if (button.dataset.wasDisabled !== undefined) { button.disabled = button.dataset.wasDisabled === "1"; delete button.dataset.wasDisabled; }
    });
  }

  function mount() {
    const root = host();
    if (!root || root.dataset.ready === "1") return;
    root.dataset.ready = "1";
    root.innerHTML = `
      <div class="sb-shell">
        <div class="sb-intro">
          <span class="eyebrow">SERVER ARCHITECT</span>
          <h2>Build your server with AI.</h2>
          <p>Describe your community, complete a 20–40 question discovery interview, then inspect the proposed structure, systems, and permissions before applying anything.</p>
        </div>
        <div class="sb-setup">
          <div class="sb-field"><span>Selected dashboard server</span><div id="sb-selected-guild" class="sb-selected-guild" role="status">Select a server using the dashboard's Server button.</div></div>
          <label class="sb-field"><span>Build mode</span><select id="sb-mode"><option value="replace">Fresh rebuild — clear eligible existing structure first</option><option value="create">Add structure without deleting existing resources</option></select></label>
          <label class="sb-field sb-full"><span>Describe the server you want</span><textarea id="sb-description" rows="4" maxlength="8000" placeholder="Example: A cozy gaming community with clear staff roles, game-specific channels, a private staff area, welcome and rules channels, and a simple verification flow."></textarea></label>
          <div class="sb-actions sb-full"><button class="button" id="sb-start" type="button">Start with AI</button><span id="sb-status" role="status" aria-live="polite">Nothing changes on Discord until you explicitly approve the final plan.</span></div>
        </div>
        <section id="sb-question-panel" class="sb-panel" hidden></section>
        <section id="sb-plan-panel" class="sb-panel" hidden></section>
        <section id="sb-report-panel" class="sb-panel" hidden></section>
        <div class="sb-footnote">Requires Discord Administrator permission. This builder creates roles, categories, channels and permissions, then applies the selected built-in Coffee Shop system toggles and refreshes this server’s slash commands. It does not install external bots or change server-wide Discord verification settings or integrations; server rules and selected setup panels are posted in the channels shown in the report. Discord does not support custom installed fonts; the builder uses supported Unicode styling and emoji. Replacement deletes are irreversible, and partial results are reported honestly.</div>
      </div>`;
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    window.addEventListener("dashboard:server-changed", syncSelectedGuild);
    syncSelectedGuild();
  }

  function syncSelectedGuild() {
    const selected = window.selectedServer || null;
    const nextId = selected?.id ? String(selected.id) : "";
    if (state.guildId && nextId && state.guildId !== nextId && (state.sessionId || state.answers.length)) resetBuilder();
    state.guildId = nextId;
    const target = document.getElementById("sb-selected-guild");
    if (target) target.textContent = selected?.name || "Select a server using the dashboard's Server button.";
  }

  function selectedGuildName() {
    return window.selectedServer?.name || "selected server";
  }

  function handleChange(event) {

    if (event.target.id === "sb-mode") {
      if (state.answers.length || state.sessionId) resetBuilder();
      state.mode = event.target.value;
    }
    if (event.target.id === "sb-description") {
      if (state.answers.length || state.sessionId) resetBuilder();
      state.description = event.target.value.trim();
    }
  }

  async function handleClick(event) {
    const button = event.target?.closest?.("button[data-action]");
    if (!button || state.busy) return;
    event.preventDefault();
    const action = button.dataset.action;
    if (action === "answer") return submitAnswer();
    if (action === "generate") return generatePlan();
    if (action === "refine") return refinePlan();
    if (action === "approve-apply") return requestApplyConfirmation();
    if (action === "confirm-apply") { state.confirmingApply = false; return approveAndApply().catch((error) => setStatus(error.message, "error")); }
    if (action === "cancel-apply") { state.confirmingApply = false; renderPlan(); return setStatus("Fresh rebuild cancelled. Nothing was changed.", "info"); }
    if (action === "reset") return resetBuilder();
    if (action === "check-status") return checkExecutionStatus();
  }

  async function startPlanning() {
    syncSelectedGuild();
    state.mode = document.getElementById("sb-mode")?.value || "create";
    state.description = document.getElementById("sb-description")?.value.trim() || "";
    if (!state.guildId) return setStatus("Choose a Discord server first.", "warning");
    if (!state.description) return setStatus("Describe the community you want to build first.", "warning");
    state.answers = [];
    state.sessionId = "";
    state.approvalId = "";
    state.executionState = "";
    state.confirmingApply = false;
    state.plan = null;
    state.systemPolicy = null;
    state.report = null;
    document.getElementById("sb-plan-panel").hidden = true;
    document.getElementById("sb-report-panel").hidden = true;
    setBusy(true);
    setStatus("Thinking through the server structure…");
    try {
      await askNextQuestion();
    } catch (error) {
      setStatus(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function askNextQuestion() {
    const data = await api("question", {
      guildId: state.guildId, mode: state.mode,
      description: state.description, answers: state.answers
    });
    if (data.complete) {
      document.getElementById("sb-question-panel").hidden = false;
      document.getElementById("sb-question-panel").innerHTML = `
        <div class="sb-panel-heading"><span class="eyebrow">DISCOVERY COMPLETE</span><h3>Ready to draft the server.</h3><p>${data.progress?.manualRequired ? "The 40-question limit was reached. Unresolved details will use safe defaults or require manual setup." : "The minimum interview and required topic coverage are complete. Any remaining details will use safe defaults or be listed for manual setup."}</p>${data.unresolvedSystems?.length ? `<p>Not enabled because the preference remained unclear: ${data.unresolvedSystems.map(escapeHtml).join(", ")}.</p>` : ""}<p class="sb-progress">Interview: ${data.progress?.count || state.answers.length} / 20 minimum questions</p></div>
        <button class="button" type="button" data-action="generate">Generate server plan</button>`;
      state.question = null;
      return;
    }
    state.question = data;
    renderQuestion();
    setStatus("Question ready — choose an answer to continue.", "success");
  }

  function renderQuestion() {
    const panel = document.getElementById("sb-question-panel");
    if (!panel) return;
    panel.hidden = false;
    panel.innerHTML = `
      <div class="sb-panel-heading"><span class="eyebrow">SERVER DISCOVERY · QUESTION ${state.answers.length + 1} OF 40 MAXIMUM</span><h3>${escapeHtml(state.question.question)}</h3><p>${escapeHtml(state.question.rationale || "Choose the closest answer, or describe what you have in mind.")}</p><p class="sb-progress">Answered: ${state.question.progress?.count ?? state.answers.length} / 20 minimum · Topics covered: ${(state.question.progress?.covered || []).length}</p></div>
      <div class="sb-choice-list">${state.question.choices.map((choice, index) => `
        <label class="sb-choice"><input type="radio" name="sb-answer" value="${escapeHtml(choice.value)}"><span>${escapeHtml(choice.label)}</span></label>`).join("")}</div>
      <label class="sb-field"><span>Or write your own answer</span><textarea id="sb-free-answer" rows="2" maxlength="500" placeholder="Your own answer (optional)"></textarea></label>
      <div class="sb-actions"><button class="button" type="button" data-action="answer">Continue</button><span>Question ${state.answers.length + 1} of 40 maximum</span></div>`;
  }

  async function submitAnswer() {
    const panel = document.getElementById("sb-question-panel");
    const selected = panel?.querySelector('input[name="sb-answer"]:checked')?.value || "";
    const custom = panel?.querySelector("#sb-free-answer")?.value.trim() || "";
    const answer = custom || selected;
    if (!answer) return setStatus("Choose an option or enter your own answer.", "warning");
    state.answers.push({ question: state.question.question, answer });
    setBusy(true);
    setStatus("Adapting the next question to your answer…");
    try { await askNextQuestion(); }
    catch (error) { setStatus(error.message, "error"); }
    finally { setBusy(false); }
  }

  async function generatePlan() {
    setBusy(true);
    setStatus("Generating and validating your server plan…");
    try {
      const data = await api("plan", {
        guildId: state.guildId, mode: state.mode,
        description: state.description, answers: state.answers
      });
      state.sessionId = data.sessionId;
      state.plan = data.plan;
      state.planHash = data.planHash;
      state.systemPolicy = data.systemPolicy || null;
      await loadPreflight();
      renderPlan();
      setStatus("Plan generated. Review every role, channel, permission and migration choice before approval.", "success");
    } catch (error) {
      setStatus(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function loadPreflight() {
    state.preflight = await api("preflight", { guildId: state.guildId, sessionId: state.sessionId });
    state.roleSuggestions = state.preflight.roleMappingSuggestions || [];
  }

  function renderPlan() {
    const panel = document.getElementById("sb-plan-panel");
    if (!panel || !state.plan) return;
    panel.hidden = false;
    const plan = state.plan;
    const snapshot = state.preflight?.snapshot || { roles: [], channels: [] };
    const readiness = state.preflight?.readiness;
    const protectedRoleIds = new Set((readiness?.protectedRoleIds || []).map(String));
    const protectedChannelIds = new Set((readiness?.protectedChannelIds || []).map(String));
    const oldRoles = state.mode === "replace" ? (snapshot.roles || []).filter((role) =>
      !role.managed && role.id !== snapshot.id && !role.protected && !protectedRoleIds.has(String(role.id))
    ) : [];
    const oldChannels = state.mode === "replace" ? (snapshot.channels || []).filter((channel) =>
      !channel.isThread && !channel.protected && !protectedChannelIds.has(String(channel.id))
    ) : [];
    const systemLabels = {
      achievements: "Achievements", activitycheck: "Activity Check", ai: "AI Chat & Staff AI",
      analytics: "Analytics", applications: "Applications", auditLog: "Audit Log",
      automod: "Auto Moderation", birthday: "Birthdays", bump: "Bump Rewards",
      chess: "Chess", currency: "Currency & Beans", customEmojis: "Custom Emojis",
      fishing: "Fishing", giveaways: "Giveaways", help: "Help Commands",
      invites: "Invite Tracking", leveling: "Leveling & XP", loa: "Leave of Absence",
      logging: "Message & Event Logging", memberPresence: "Member Presence",
      moderation: "Moderation Commands", profile: "Member Profiles",
      punishment: "Warnings & Punishments", qotd: "Question of the Day",
      selfroles: "Self Roles", shop: "Community Shop", suggestions: "Suggestions",
      tickets: "Support Tickets", verification: "Member Verification"
    };
    const selectedSystems = Array.isArray(plan.systems) ? plan.systems : [];
    const systemsPreview = selectedSystems.length
      ? selectedSystems.map((key) => escapeHtml(systemLabels[key] || key)).join(", ")
      : state.mode === "replace"
        ? "No built-in systems selected; all system toggles will be disabled."
        : "No new systems selected; existing system settings will be preserved.";
    const systemsApplyNote = state.mode === "replace"
      ? "Unselected systems will be disabled for this fresh rebuild."
      : "Only selected systems will be enabled; existing system settings will be preserved.";
    const roleCards = [...plan.roles].sort((a, b) => b.position - a.position).map((role) => `
      <article class="sb-role-card"><span class="sb-role-dot" style="--role-color:${escapeHtml(role.color)}"></span><div><strong>${escapeHtml(role.name)}</strong><small>${escapeHtml(role.key)} · ${role.permissions.length} permissions</small><p>${role.permissions.length ? role.permissions.map(escapeHtml).join(", ") : "No additional role permissions"}</p></div></article>`).join("");
    const categoryTree = [...plan.categories].sort((a, b) => a.position - b.position).map((category) => {
      const channels = plan.channels.filter((channel) => channel.categoryKey === category.key).sort((a, b) => a.position - b.position);
      return `<div class="sb-category"><strong>▾ ${escapeHtml(category.name)}</strong>${channels.map(renderChannel).join("")}</div>`;
    }).join("") + plan.channels.filter((channel) => !channel.categoryKey).map(renderChannel).join("");
    const mappingUI = "";
    const preflightHtml = readiness?.ok
      ? '<p class="sb-preflight-ok">Bot preflight passed. The bot can manage the proposed structure.</p>'
      : `<div class="sb-preflight-error"><strong>Preflight needs attention</strong><ul>${(readiness?.errors || ["Preflight could not be completed."]).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>`;
    panel.innerHTML = `
      <div class="sb-panel-heading"><span class="eyebrow">PLAN PREVIEW</span><h3>${escapeHtml(plan.summary)}</h3><p>Server: <strong>${escapeHtml(selectedGuildName())}</strong> · Mode: ${state.mode === "replace" ? "Replace existing structure" : "Create structure"}</p></div>
      <div class="sb-summary-grid">
        <div><strong>${plan.roles.length}</strong><span>New roles</span></div>
        <div><strong>${plan.categories.length}</strong><span>Categories</span></div>
        <div><strong>${plan.channels.length}</strong><span>Channels</span></div>
        <div><strong>${oldRoles.length}</strong><span>Existing roles to remove</span></div>
        <div><strong>${oldChannels.length}</strong><span>Existing channels/categories to remove</span></div>
      </div>
      <div class="sb-preview-grid">
        <section><h4>Role hierarchy</h4><div class="sb-role-list">${roleCards || '<p class="sb-muted">No custom roles proposed.</p>'}</div></section>
        <section><h4>Channel structure</h4><div class="sb-channel-tree">${categoryTree || '<p class="sb-muted">No channels proposed.</p>'}</div></section>
      </div>
      <section class="sb-permission-detail"><h4>Channel permission overwrites</h4>${renderOverwrites(plan.channels)}</section>
      <section class="sb-permission-detail"><h4>Built-in Coffee Shop systems</h4><p>${systemsPreview}</p><small>These switches will be applied to this server and its slash commands refreshed when you approve the plan. ${systemsApplyNote}</small>${state.systemPolicy?.unresolved?.length ? `<p class="sb-muted">Unclear preferences were left disabled: ${state.systemPolicy.unresolved.map(escapeHtml).join(", ")}. You can enable them later from the dashboard.</p>` : ""}</section><section class="sb-permission-detail"><h4>Server rules</h4><ol>${(plan.rules || []).map(rule => `<li>${escapeHtml(rule)}</li>`).join("") || "<li>Safe starter rules will be published in #rules.</li>"}</ol></section>
      ${mappingUI}
      ${preflightHtml}
      <div class="sb-refine">
        <label class="sb-field"><span>Refine this plan with AI</span><textarea id="sb-refinement" rows="2" maxlength="2000" placeholder="Example: Add a private events team area and make the announcement channel read-only for members."></textarea></label>
        <button class="button secondary" type="button" data-action="refine">Regenerate with these changes</button>
      </div>
      <div class="sb-danger-note">${state.mode === "replace" ? "FRESH REBUILD: after your final confirmation, eligible existing channels (including their message history), categories, custom roles, and their member assignments will be permanently deleted FIRST, then the new structure will be created. @everyone, managed/bot roles, roles above the bot's highest role, protected system channels and roles used by protected system channels remain. Members and server-wide Discord settings are untouched; the selected Coffee Shop system toggles are updated after the new structure is created. If Discord rejects an item during creation, the old structure will not be restored automatically." : "This creates the proposed roles, categories, channels and permission overwrites without deleting existing resources."}</div>
      <div class="sb-actions">
        ${state.confirmingApply
          ? `<div class="sb-apply-confirm"><strong>Final confirmation</strong><p>${state.mode === "replace" ? "This permanently deletes eligible old channels and their messages, categories, and custom roles with their member assignments before creating the new structure. If creation fails, the old structure will not be restored automatically. Continue only if this is the server you intend to wipe." : "This creates the proposed structure without deleting existing resources."}</p><button class="button" type="button" data-action="confirm-apply">${state.mode === "replace" ? "Yes, wipe and rebuild" : "Yes, create structure"}</button><button class="button secondary" type="button" data-action="cancel-apply">Cancel</button></div>`
          : '<button class="button" type="button" data-action="approve-apply">Review & apply plan</button>'}
        <button class="button secondary" type="button" data-action="reset">Start over</button>
      </div>`;
    ["sb-mode", "sb-description"].forEach((id) => {
      const field = document.getElementById(id);
      if (field) field.disabled = true;
    });
  }

  function renderChannel(channel) {
    const type = channel.type === "voice" ? "🔊" : channel.type === "forum" ? "🧵" : channel.type === "stage" ? "🎙️" : "＃";
    return `<div class="sb-channel"><span>${type} ${escapeHtml(channel.name)}</span><small>${escapeHtml(channel.type)} · ${channel.overwrites.length} overwrites</small></div>`;
  }

  function renderOverwrites(channels) {
    const rows = [];
    channels.forEach((channel) => channel.overwrites.forEach((overwrite) => {
      rows.push(`<div class="sb-overwrite"><strong>#${escapeHtml(channel.name)}</strong><span>${escapeHtml(overwrite.roleKey)}</span><small class="sb-allow">Allow: ${overwrite.allow.length ? overwrite.allow.map(escapeHtml).join(", ") : "—"}</small><small class="sb-deny">Deny: ${overwrite.deny.length ? overwrite.deny.map(escapeHtml).join(", ") : "—"}</small></div>`);
    }));
    return rows.length ? rows.join("") : '<p class="sb-muted">No channel-specific overwrites were proposed.</p>';
  }

  function renderMappings(oldRoles, defaults, proposedRoles) {
    if (!oldRoles.length) return '<section class="sb-mappings"><h4>Existing role migration</h4><p class="sb-muted">No custom existing roles need mapping.</p></section>';
    return `<section class="sb-mappings"><h4>Review existing member roles</h4><p>Choose a new role for each old role, or explicitly decide to leave it untouched or remove it and its assignments. Suggestions are not applied automatically.</p>
      ${oldRoles.map((role) => {
        const suggested = defaults.get(role.id) || "";
        const permissions = Array.isArray(role.permissions) ? role.permissions : [];
        const permissionSummary = permissions.slice(0, 8).map(escapeHtml).join(", ") + (permissions.length > 8 ? `, +${permissions.length - 8} more` : "");
        return `<div class="sb-mapping-row"><div><strong>${escapeHtml(role.name)}</strong><small>Position ${role.position} · ${permissions.length} permissions</small><small>${permissionSummary || "No additional permissions"}</small>${permissions.includes("Administrator") ? '<small class="sb-admin-warning">Administrator permission — mapping this role would remove that privilege</small>' : ""}</div>
          <label><span>New role</span><select data-role-map="${escapeHtml(role.id)}"><option value="">No mapping</option>${proposedRoles.map((target) => `<option value="${escapeHtml(target.key)}" ${suggested === target.key ? "selected" : ""}>${escapeHtml(target.name)}</option>`).join("")}</select></label>
          <label><span>If unmapped</span><select data-unmatched="${escapeHtml(role.id)}"><option value="">Choose…</option><option value="leave">Leave role and assignments untouched</option><option value="remove">Remove role and its assignments</option></select></label>
        </div>`;
      }).join("")}
    </section>`;
  }

  function getMigrationChoices() {
    // Fresh rebuilds intentionally remove eligible old roles rather than migrate assignments.
    return { roleMappings: [], unmatchedDecisions: {}, unresolved: false };
  }

  function canonicalize(value) {
    if (Array.isArray(value)) return value.map(canonicalize);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }

  async function hashPlan(plan) {
    const bytes = new TextEncoder().encode(JSON.stringify(canonicalize(plan)));
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }

  async function refinePlan() {
    const refinement = document.getElementById("sb-refinement")?.value.trim() || "";
    if (!refinement) return setStatus("Enter the changes you want before regenerating.", "warning");
    state.description += "\n\nAdministrator refinement: " + refinement;
    state.plan = null;
    state.sessionId = "";
    state.approvalId = "";
    state.executionState = "";
    state.preflight = null;
    setBusy(true);
    setStatus("Regenerating the plan with your changes…");
    try {
      await generatePlan();
    } finally {
      setBusy(false);
    }
  }

  function requestApplyConfirmation() {
    const readiness = state.preflight?.readiness;
    if (!readiness?.ok) {
      const reasons = readiness?.errors?.length ? readiness.errors.join(" · ") : "Preflight could not verify the bot's permissions.";
      return setStatus("Cannot apply yet: " + reasons, "warning");
    }
    state.confirmingApply = true;
    renderPlan();
    setStatus("Review the destructive-action warning, then confirm the rebuild.", "warning");
  }

  async function approveAndApply() {
    const readiness = state.preflight?.readiness;
    if (!readiness?.ok) return setStatus("Cannot apply yet: " + (readiness?.errors || ["Bot preflight must pass."]).join(" · "), "warning");
    const migration = getMigrationChoices();
    const approvedPlan = { ...state.plan, roleMappings: migration.roleMappings };
    const finalHash = await hashPlan(approvedPlan);
    setBusy(true);
    setStatus("Recording approval for this exact plan revision…");
    try {
      if (!state.approvalId) {
        const approval = await api("approve", {
          guildId: state.guildId, sessionId: state.sessionId, planHash: finalHash,
          roleMappings: migration.roleMappings, unmatchedDecisions: migration.unmatchedDecisions
        });
        if (approval.planHash !== finalHash) throw new Error("The approved plan hash did not match the preview.");
        state.approvalId = approval.approvalId;
      }
      setStatus("Approval recorded. Applying the approved structure…");
      let result;
      try {
        result = await api("execute", {
          guildId: state.guildId, sessionId: state.sessionId,
          planHash: finalHash, approvalId: state.approvalId
        });
      } catch (executionError) {
        const saved = await api("session", { guildId: state.guildId, sessionId: state.sessionId }, "GET").catch(() => null);
        if (saved?.session?.report) result = { ok: saved.session.report.ok, report: saved.session.report };
        else if (saved?.session?.state === "executing") {
          state.executionState = "executing";
          renderExecutionPending();
          setStatus("Discord changes are still being applied. Do not submit another build; check the status below.", "warning");
          return;
        } else if (saved?.session?.state === "approved" && saved.session.approvalId) {
          state.approvalId = saved.session.approvalId;
          throw new Error("Approval is saved, but execution could not be confirmed. Press apply again to resume safely.");
        } else throw executionError;
      }
      state.report = result.report;
      state.executionState = result.report?.ok ? "complete" : "partial";
      renderReport();
      setStatus(result.report?.summary || "Execution finished. Review the operation report.", result.ok ? "success" : "warning");
    } catch (error) {
      const saved = state.sessionId ? await api("session", { guildId: state.guildId, sessionId: state.sessionId }, "GET").catch(() => null) : null;
      if (saved?.session?.state === "approved" && saved.session.approvalId) {
        state.approvalId = saved.session.approvalId;
        setStatus("Approval was saved. Press apply again to resume the approved plan.", "warning");
      } else if (saved?.session?.state === "executing") {
        state.executionState = "executing";
        renderExecutionPending();
        setStatus("Discord changes are still being applied. Check the status below; do not start another build.", "warning");
      } else if (saved?.session?.report) {
        state.report = saved.session.report;
        renderReport();
        setStatus(state.report.summary || "Execution finished. Review the report.", state.report.ok ? "success" : "warning");
      } else setStatus(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function checkExecutionStatus() {
    if (!state.sessionId || !state.guildId || state.busy) return;
    setBusy(true);
    try {
      const saved = await api("session", { guildId: state.guildId, sessionId: state.sessionId }, "GET");
      if (saved.session?.report) {
        state.report = saved.session.report;
        state.executionState = state.report.ok ? "complete" : "partial";
        renderReport();
        setStatus(state.report.summary || "Execution finished. Review the report.", state.report.ok ? "success" : "warning");
      } else if (saved.session?.state === "executing") {
        state.executionState = "executing";
        renderExecutionPending();
        setStatus("Still processing. No second execution was started.", "warning");
      } else if (saved.session?.state === "approved") {
        state.approvalId = saved.session.approvalId || state.approvalId;
        setStatus("Approval is saved and waiting to execute. Press apply to continue.", "warning");
      } else {
        setStatus("No completed execution report is available yet.", "info");
      }
    } catch (error) {
      setStatus(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  function renderExecutionPending() {
    const panel = document.getElementById("sb-report-panel");
    if (!panel) return;
    panel.hidden = false;
    panel.innerHTML = `
      <div class="sb-panel-heading"><span class="eyebrow">EXECUTION IN PROGRESS</span><h3>Discord is applying the approved plan.</h3><p>Do not submit another build. Check this session for the final operation report.</p></div>
      <button class="button secondary" type="button" data-action="check-status">Check execution status</button>`;
  }

  function renderReport() {
    const panel = document.getElementById("sb-report-panel");
    if (!panel || !state.report) return;
    panel.hidden = false;
    const applyButton = document.querySelector("#sb-plan-panel [data-action=approve-apply]");
    if (applyButton) { applyButton.disabled = true; applyButton.dataset.wasDisabled = "1"; }
    panel.innerHTML = `
      <div class="sb-panel-heading"><span class="eyebrow">EXECUTION REPORT</span><h3>${state.report.ok ? "Server structure applied" : "Partial execution — review required"}</h3><p>${escapeHtml(state.report.summary)}</p></div>
      <div class="sb-report-list">${(state.report.operations || []).map((item) => {
        const destination = item.channelId ? '<a href="https://discord.com/channels/' + encodeURIComponent(state.report.guildId) + '/' + encodeURIComponent(item.channelId) + '" target="_blank" rel="noopener noreferrer">Open #' + escapeHtml(item.channelName || "destination") + '</a>' : "";
        return '<div class="sb-report-row"><span class="sb-status-dot" data-status="' + escapeHtml(item.status) + '"></span><strong>' + escapeHtml(item.type) + ' · ' + escapeHtml(item.key) + '</strong><span>' + escapeHtml(item.status) + '</span><small>' + escapeHtml(item.detail) + '</small>' + destination + '</div>';
      }).join("") || '<p class="sb-muted">No Discord operations were performed.</p>'}</div>`;
  }

  function resetBuilder() {
    state.answers = [];
    state.question = null;
    state.sessionId = "";
    state.plan = null;
    state.systemPolicy = null;
    state.preflight = null;
    state.report = null;
    state.approvalId = "";
    state.executionState = "";
    state.confirmingApply = false;
    ["sb-mode", "sb-description"].forEach((id) => { const field = document.getElementById(id); if (field) field.disabled = false; });
    document.getElementById("sb-question-panel").hidden = true;
    document.getElementById("sb-plan-panel").hidden = true;
    document.getElementById("sb-report-panel").hidden = true;
    setStatus("Ready for a new server plan.");
  }

  function bindStart() {
    const root = document.getElementById("server-builder");
    if (!root || root.dataset.startBound) return;
    root.dataset.startBound = "1";
    root.addEventListener("click", (event) => {
      if (event.target.closest("#sb-start") && !state.busy) startPlanning();
    });
  }

  function init() {
    mount();
    bindStart();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  const observer = new MutationObserver(() => { if (host() && !host().dataset.ready) init(); });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
