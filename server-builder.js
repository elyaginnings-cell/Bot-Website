(function () {
  "use strict";
  if (window.__aiServerBuilderV1) return;
  window.__aiServerBuilderV1 = true;

  const state = {
    guilds: [], guildId: "", mode: "create", description: "", answers: [],
    question: null, sessionId: "", plan: null, planHash: "", preflight: null,
    roleSuggestions: [], report: null, approvalId: "", executionState: "", busy: false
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
          <p>Describe your community, answer a few adaptive questions, then inspect the complete structure and permissions before applying anything.</p>
        </div>
        <div class="sb-setup">
          <label class="sb-field"><span>Discord server</span><select id="sb-guild"><option value="">Loading servers…</option></select></label>
          <label class="sb-field"><span>Build mode</span><select id="sb-mode"><option value="create">Create structure in an empty/new server</option><option value="replace">Replace existing roles, channels and permissions</option></select></label>
          <label class="sb-field sb-full"><span>Describe the server you want</span><textarea id="sb-description" rows="4" maxlength="8000" placeholder="Example: A cozy gaming community with clear staff roles, game-specific channels, a private staff area, welcome and rules channels, and a simple verification flow."></textarea></label>
          <div class="sb-actions sb-full"><button class="button" id="sb-start" type="button">Start with AI</button><span id="sb-status" role="status" aria-live="polite">Nothing changes on Discord until you explicitly approve the final plan.</span></div>
        </div>
        <section id="sb-question-panel" class="sb-panel" hidden></section>
        <section id="sb-plan-panel" class="sb-panel" hidden></section>
        <section id="sb-report-panel" class="sb-panel" hidden></section>
        <div class="sb-footnote">Requires Discord Administrator permission. This builder changes roles, categories, channels and permissions only; it does not change server-wide verification settings, integrations, bots, messages or welcome automation. Discord does not support custom installed fonts; the builder uses supported Unicode styling and emoji. Replacement deletes are irreversible, and partial results are reported honestly.</div>
      </div>`;
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    loadGuilds();
  }

  async function loadGuilds() {
    try {
      // Use the exact same authenticated server source as the working customer server picker.
      // Include already-connected servers as well as servers that are available to connect.
      const response = await fetch("/api/user?resource=customer-servers", {
        method: "GET",
        credentials: "include",
        cache: "no-store"
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not load your Discord servers.");

      const connected = (Array.isArray(data.servers) ? data.servers : [])
        .filter((server) => server.permissionValid && ["owner", "administrator", "manager"].includes(String(server.accessLevel || "").toLowerCase()))
        .map((server) => ({
          id: String(server.guild_id),
          name: String(server.guild_name || server.guildName || "Discord server"),
          icon: server.icon || null
        }));
      const available = (Array.isArray(data.availableServers) ? data.availableServers : [])
        .filter((server) => ["owner", "administrator", "manager"].includes(String(server.accessLevel || "").toLowerCase()))
        .map((server) => ({
          id: String(server.id),
          name: String(server.name || "Discord server"),
          icon: server.icon || null
        }));
      const byId = new Map();
      [...connected, ...available].forEach((guild) => byId.set(guild.id, guild));
      state.guilds = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));

      const select = document.getElementById("sb-guild");
      if (!select) return;
      select.innerHTML = '<option value="">Choose an Administrator-access server…</option>' +
        state.guilds.map((guild) => `<option value="${escapeHtml(guild.id)}">${escapeHtml(guild.name)}</option>`).join("");
      if (!state.guilds.length) {
        const message = data.discordConnected === false
          ? "Connect Discord in your customer settings to load servers for the AI Builder."
          : "No connected servers with Discord Administrator permission were found.";
        setStatus(message, "warning");
      }
    } catch (error) {
      setStatus(error.message, "error");
    }
  }

  function selectedGuildName() {
    return state.guilds.find((guild) => guild.id === state.guildId)?.name || "selected server";
  }

  function handleChange(event) {
    if (event.target.id === "sb-guild") {
      if (state.answers.length || state.sessionId || state.question) resetBuilder();
      state.guildId = event.target.value;
    }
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
    const button = event.target.closest("button[data-action]");
    if (!button || state.busy) return;
    const action = button.dataset.action;
    if (action === "answer") return submitAnswer();
    if (action === "generate") return generatePlan();
    if (action === "refine") return refinePlan();
    if (action === "approve-apply") return approveAndApply();
    if (action === "reset") return resetBuilder();
    if (action === "check-status") return checkExecutionStatus();
  }

  async function startPlanning() {
    state.guildId = document.getElementById("sb-guild")?.value || "";
    state.mode = document.getElementById("sb-mode")?.value || "create";
    state.description = document.getElementById("sb-description")?.value.trim() || "";
    if (!state.guildId) return setStatus("Choose a Discord server first.", "warning");
    if (!state.description) return setStatus("Describe the community you want to build first.", "warning");
    state.answers = [];
    state.sessionId = "";
    state.approvalId = "";
    state.executionState = "";
    state.plan = null;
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
        <div class="sb-panel-heading"><span class="eyebrow">CLARIFICATIONS COMPLETE</span><h3>Ready to draft the server.</h3><p>The AI has enough information to propose a structure. You can still refine it after reviewing the preview.</p></div>
        <button class="button" type="button" data-action="generate">Generate server plan</button>`;
      state.question = null;
      return;
    }
    state.question = data;
    renderQuestion();
  }

  function renderQuestion() {
    const panel = document.getElementById("sb-question-panel");
    if (!panel) return;
    panel.hidden = false;
    panel.innerHTML = `
      <div class="sb-panel-heading"><span class="eyebrow">ONE QUESTION AT A TIME</span><h3>${escapeHtml(state.question.question)}</h3><p>${escapeHtml(state.question.rationale || "Choose the closest answer, or describe what you have in mind.")}</p></div>
      <div class="sb-choice-list">${state.question.choices.map((choice, index) => `
        <label class="sb-choice"><input type="radio" name="sb-answer" value="${escapeHtml(choice.value)}"><span>${escapeHtml(choice.label)}</span></label>`).join("")}</div>
      <label class="sb-field"><span>Or write your own answer</span><textarea id="sb-free-answer" rows="2" maxlength="500" placeholder="Your own answer (optional)"></textarea></label>
      <div class="sb-actions"><button class="button" type="button" data-action="answer">Continue</button><span>Question ${state.answers.length + 1}</span></div>`;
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
    const oldRoles = state.mode === "replace" ? (snapshot.roles || []).filter((role) => !role.managed && role.id !== snapshot.id) : [];
    const oldChannels = state.mode === "replace" ? (snapshot.channels || []).filter((channel) => !channel.isThread) : [];
    const mappingDefaults = new Map(state.roleSuggestions.map((item) => [item.sourceRoleId, item.targetRoleKey || ""]));
    const roleCards = [...plan.roles].sort((a, b) => b.position - a.position).map((role) => `
      <article class="sb-role-card"><span class="sb-role-dot" style="--role-color:${escapeHtml(role.color)}"></span><div><strong>${escapeHtml(role.name)}</strong><small>${escapeHtml(role.key)} · ${role.permissions.length} permissions</small><p>${role.permissions.length ? role.permissions.map(escapeHtml).join(", ") : "No additional role permissions"}</p></div></article>`).join("");
    const categoryTree = [...plan.categories].sort((a, b) => a.position - b.position).map((category) => {
      const channels = plan.channels.filter((channel) => channel.categoryKey === category.key).sort((a, b) => a.position - b.position);
      return `<div class="sb-category"><strong>▾ ${escapeHtml(category.name)}</strong>${channels.map(renderChannel).join("")}</div>`;
    }).join("") + plan.channels.filter((channel) => !channel.categoryKey).map(renderChannel).join("");
    const mappingUI = state.mode === "replace" ? renderMappings(oldRoles, mappingDefaults, plan.roles) : "";
    const readiness = state.preflight?.readiness;
    const preflightHtml = readiness?.ok
      ? '<p class="sb-preflight-ok">Bot preflight passed. The bot can manage the proposed structure.</p>'
      : `<div class="sb-preflight-error"><strong>Preflight needs attention</strong><ul>${(readiness?.errors || ["Preflight could not be completed."]).map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>`;
    panel.innerHTML = `
      <div class="sb-panel-heading"><span class="eyebrow">PLAN PREVIEW</span><h3>${escapeHtml(plan.summary)}</h3><p>Server: <strong>${escapeHtml(selectedGuildName())}</strong> · Mode: ${state.mode === "replace" ? "Replace existing structure" : "Create structure"}</p></div>
      <div class="sb-summary-grid">
        <div><strong>${plan.roles.length}</strong><span>New roles</span></div>
        <div><strong>${plan.categories.length}</strong><span>Categories</span></div>
        <div><strong>${plan.channels.length}</strong><span>Channels</span></div>
        <div><strong>${oldRoles.length}</strong><span>Existing roles to review</span></div>
        <div><strong>${oldChannels.length}</strong><span>Existing channels/categories in scope</span></div>
      </div>
      <div class="sb-preview-grid">
        <section><h4>Role hierarchy</h4><div class="sb-role-list">${roleCards || '<p class="sb-muted">No custom roles proposed.</p>'}</div></section>
        <section><h4>Channel structure</h4><div class="sb-channel-tree">${categoryTree || '<p class="sb-muted">No channels proposed.</p>'}</div></section>
      </div>
      <section class="sb-permission-detail"><h4>Channel permission overwrites</h4>${renderOverwrites(plan.channels)}</section>
      ${mappingUI}
      ${preflightHtml}
      <div class="sb-refine">
        <label class="sb-field"><span>Refine this plan with AI</span><textarea id="sb-refinement" rows="2" maxlength="2000" placeholder="Example: Add a private events team area and make the announcement channel read-only for members."></textarea></label>
        <button class="button secondary" type="button" data-action="refine">Regenerate with these changes</button>
      </div>
      <div class="sb-danger-note">${state.mode === "replace" ? "Replacement deletes eligible old channels and categories and may delete old custom roles after member-role migration succeeds. Protected system resources remain. Discord deletions cannot be rolled back." : "This creates the proposed roles, categories, channels and permission overwrites without deleting existing resources."}</div>
      <div class="sb-actions"><button class="button" type="button" data-action="approve-apply" ${readiness?.ok ? "" : "disabled"}>Approve exact plan & apply</button><button class="button secondary" type="button" data-action="reset">Start over</button></div>`;
    ["sb-guild", "sb-mode", "sb-description"].forEach((id) => {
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
    if (state.mode !== "replace") return { roleMappings: [], unmatchedDecisions: {}, unresolved: false };
    const panel = document.getElementById("sb-plan-panel");
    const roleMappings = [];
    const unmatchedDecisions = {};
    let unresolved = false;
    (state.preflight?.snapshot?.roles || []).filter((role) => !role.managed && role.id !== state.preflight.snapshot.id).forEach((role) => {
      const target = panel.querySelector(`[data-role-map="${CSS.escape(role.id)}"]`)?.value || "";
      if (target) roleMappings.push({ sourceRoleId: role.id, targetRoleKey: target });
      else {
        const decision = panel.querySelector(`[data-unmatched="${CSS.escape(role.id)}"]`)?.value || "";
        if (!decision) unresolved = true;
        else unmatchedDecisions[role.id] = decision;
      }
    });
    return { roleMappings, unmatchedDecisions, unresolved };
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

  async function approveAndApply() {
    const readiness = state.preflight?.readiness;
    if (!readiness?.ok) return setStatus("Bot preflight must pass before approval.", "warning");
    const migration = getMigrationChoices();
    if (migration.unresolved) return setStatus("Choose a mapping or an explicit leave/remove decision for every existing custom role.", "warning");
    const approvedPlan = { ...state.plan, roleMappings: migration.roleMappings };
    const finalHash = await hashPlan(approvedPlan);
    const warning = state.mode === "replace"
      ? "This will replace roles, categories, channels and permissions in " + selectedGuildName() + ". Old channels/categories and eligible custom roles may be permanently deleted. Continue?"
      : "This will create the proposed roles, categories, channels and permissions in " + selectedGuildName() + ". Continue?";
    if (!window.confirm(warning)) return;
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
      <div class="sb-report-list">${(state.report.operations || []).map((item) => `
        <div class="sb-report-row"><span class="sb-status-dot" data-status="${escapeHtml(item.status)}"></span><strong>${escapeHtml(item.type)} · ${escapeHtml(item.key)}</strong><span>${escapeHtml(item.status)}</span><small>${escapeHtml(item.detail)}</small></div>`).join("") || '<p class="sb-muted">No Discord operations were performed.</p>'}</div>`;
  }

  function resetBuilder() {
    state.answers = [];
    state.question = null;
    state.sessionId = "";
    state.plan = null;
    state.preflight = null;
    state.report = null;
    state.approvalId = "";
    state.executionState = "";
    ["sb-guild", "sb-mode", "sb-description"].forEach((id) => { const field = document.getElementById(id); if (field) field.disabled = false; });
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
