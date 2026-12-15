  function applyFromConfig() {
    var T = ((window.currentConfig || {}).tickets || {});
    var ai = T.ai && typeof T.ai === "object" ? T.ai : {};
    var en = $("ticket-enabled");
    if (en) en.checked = T.enabled !== false;
    var max = $("ticket-max-open");
    if (max) max.value = T.maxOpenPerUser != null ? T.maxOpenPerUser : 1;
    var naming = $("ticket-naming");
    if (naming) naming.value = T.namingFormat || "{category}-{user}-{n}";
    var title = $("ticket-panel-title");
    if (title) title.value = T.panelTitle || "Support Center";
    var color = $("ticket-panel-color");
    if (color) color.value = T.panelColor != null ? T.panelColor : 5793266;
    var desc = $("ticket-panel-desc");
    if (desc) desc.value = T.panelDescription || "Need help?\n\nSelect a category below to open a private ticket with staff.";
    var welcome = $("ticket-welcome");
    if (welcome) welcome.value = T.welcomeMessage || "Staff will be with you shortly. Please describe your issue.";
    var aiEn = $("ticket-ai-enabled");
    if (aiEn) aiEn.checked = !!ai.enabled;
    var aiNom = $("ticket-ai-nomention");
    if (aiNom) aiNom.checked = ai.respondWithoutMention !== false;
    var aiIgn = $("ticket-ai-ignore-staff");
    if (aiIgn) aiIgn.checked = ai.ignoreStaffMessages !== false;
    var intro = $("ticket-ai-intro");
    if (intro) intro.value = ai.introMessage || DEFAULT_INTRO;
    var escMsg = $("ticket-ai-escalate-msg");
    if (escMsg) escMsg.value = ai.escalateMessage || "Got it — connecting you with a human representative now.";
    var kws = $("ticket-ai-keywords");
    if (kws) {
      kws.value = Array.isArray(ai.autoEscalateKeywords)
        ? ai.autoEscalateKeywords.join(", ")
        : "human, representative, staff please, escalate";
    }
    fillGlobalSelects(T);
    if (T.categoryId && $("ticket-category-id")) $("ticket-category-id").value = T.categoryId;
    if (T.transcriptChannelId && $("ticket-transcript-channel")) $("ticket-transcript-channel").value = T.transcriptChannelId;
    if (T.panelChannelId && $("ticket-panel-channel")) $("ticket-panel-channel").value = T.panelChannelId;
    renderStaff(T.staffRoleIds || []);
    if (!draftCats || !(T.categories && T.categories.length && window.__ticketsKeepDraft)) {
      draftCats = cloneCats(T.categories && T.categories.length ? T.categories.map(normalizeCat) : DEFAULT_CATS);
      var legacyPartnership = T.partnership && typeof T.partnership === "object" ? T.partnership : null;
      if (legacyPartnership && !draftCats.some(function(cat){return cat.type === "partnership" && cat.partnership && (cat.partnership.enabled || cat.partnership.reviewChannelId || cat.partnership.announcementChannelId || (cat.partnership.reviewerRoleIds||[]).length);})) {
        var legacyTarget = draftCats.find(function(cat){return cat.id === "partner" || cat.type === "partnership";});
        if (legacyTarget) { legacyTarget.type = "partnership"; legacyTarget.aiEnabled = false; legacyTarget.partnership = JSON.parse(JSON.stringify(legacyPartnership)); }
      }
    }
    renderCats();
  }

  function collectPayload() {
    var cats = harvestCatsFromDom();
    cats.forEach(function (cat) {
      if (cat.type !== "partnership" || !cat.partnership || cat.partnership.enabled !== true) return;
      if (!cat.partnership.reviewChannelId) throw new Error('Partnership type "' + cat.label + '" needs a review channel.');
      if (!cat.partnership.announcementChannelId) throw new Error('Partnership type "' + cat.label + '" needs an announcement channel.');
      if (!Array.isArray(cat.partnership.reviewerRoleIds) || !cat.partnership.reviewerRoleIds.length) throw new Error('Partnership type "' + cat.label + '" needs at least one reviewer role. Select roles from the reviewer-role dropdown.');
    });
    var staff = ((window.currentConfig || {}).tickets || {}).staffRoleIds || [];
    var catId = "";
    if ($("ticket-category-id") && $("ticket-category-id").value) catId = $("ticket-category-id").value;
    if ($("ticket-category-manual") && $("ticket-category-manual").value.trim()) {
      catId = $("ticket-category-manual").value.trim() || catId;
    }
    var kws = ($("ticket-ai-keywords") && $("ticket-ai-keywords").value) || "";
    return {
      enabled: $("ticket-enabled") ? $("ticket-enabled").checked : true,
      categoryId: catId || null,
      transcriptChannelId: $("ticket-transcript-channel") ? $("ticket-transcript-channel").value || null : null,
      panelChannelId: $("ticket-panel-channel") ? $("ticket-panel-channel").value || null : null,
      panelTitle: $("ticket-panel-title") ? $("ticket-panel-title").value || "Support Center" : "Support Center",
      panelDescription: $("ticket-panel-desc") ? $("ticket-panel-desc").value || "" : "",
      panelColor: $("ticket-panel-color") && $("ticket-panel-color").value ? Number($("ticket-panel-color").value) : 5793266,
      welcomeMessage: $("ticket-welcome") ? $("ticket-welcome").value || DEFAULT_INTRO : DEFAULT_INTRO,
      namingFormat: $("ticket-naming") ? $("ticket-naming").value || "{category}-{user}-{n}" : "{category}-{user}-{n}",
      maxOpenPerUser: Math.max(1, Math.min(10, Number($("ticket-max-open") && $("ticket-max-open").value) || 1)),
      staffRoleIds: staff.map(String),
      categories: cats,
      ai: {
        enabled: $("ticket-ai-enabled") ? $("ticket-ai-enabled").checked : false,
        respondWithoutMention: $("ticket-ai-nomention") ? $("ticket-ai-nomention").checked : true,
        ignoreStaffMessages: $("ticket-ai-ignore-staff") ? $("ticket-ai-ignore-staff").checked : true,
        introMessage: $("ticket-ai-intro") ? $("ticket-ai-intro").value || DEFAULT_INTRO : DEFAULT_INTRO,
        escalateMessage: $("ticket-ai-escalate-msg")
          ? $("ticket-ai-escalate-msg").value || "Got it — connecting you with a human representative now."
          : "Got it — connecting you with a human representative now.",
        autoEscalateKeywords: kws.split(",").map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 40)
      }
    };
  }

  async function saveTickets(ev) {
    if (ev) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    if (!window.saveConfig) { setStatus("Dashboard save is not ready yet. Refresh once.", false); return; }
    try {
      setStatus("Saving…", true);
      window.__ticketsKeepDraft = true;
      var payload = collectPayload();
      var d = await window.saveConfig({ tickets: payload });
      if (!d || d.savedToPostgres !== true || !d.config || !d.config.tickets) {
        throw new Error("The server did not confirm that ticket settings were saved to Postgres. Please retry; your changes have not been verified.");
      }
      var savedTickets = d.config.tickets;
      if (JSON.stringify(savedTickets.categories || []) !== JSON.stringify(payload.categories || [])) {
        throw new Error("The server returned different ticket categories than the ones submitted. The save could not be verified.");
      }
      // Keep the verified response in memory. A full guild reload here used to
      // clear currentConfig and reset the editor if any parallel channel/role
      // request failed, making a successful save appear to vanish.
      if (window.currentConfig) window.currentConfig.tickets = savedTickets;
      draftCats = cloneCats(savedTickets.categories || []);
      renderCats();
      var msg;
      if (d.savedToBot === false) {
        msg = "⚠️ Ticket settings saved and verified on the website, but the live bot did NOT receive them. " + (d.warning || "Check the Railway bot connection.");
        setStatus(msg, false);
      } else {
        msg = "✅ Ticket settings saved and verified on the website and live bot. Run /ticket-panel in Discord to refresh the menu.";
        if (d.warning) msg += " " + d.warning;
        setStatus(msg, !d.warning);
        // A fully successful save closes the Tickets workspace and restores
        // the dashboard section the user came from. Keep the editor open when
        // bot sync reports a warning so the warning remains visible.
        var returnSection = previousSectionBeforeTickets && previousSectionBeforeTickets !== "tickets"
          ? previousSectionBeforeTickets
          : "overview";
        if (typeof window.showSection === "function") window.showSection(returnSection, true);
      }
    } catch (err) {
      setStatus("❌ " + (err && err.message ? err.message : "Save failed"), false);
    }
  }
  window.__ticketSaveNow = saveTickets;

  function addTicketType() {
    try {
      harvestCatsFromDom();
      if (!draftCats || !draftCats.length) draftCats = cloneCats(DEFAULT_CATS);
      if (draftCats.length >= 25) { setStatus("Max 25 ticket types.", false); return; }
      var n = draftCats.length + 1;
      draftCats.push(normalizeCat({
        id: "type" + n,
        label: "New type " + n,
        emoji: "🎫",
        aiEnabled: true,
        questions: [],
        escalateRoleIds: [],
        escalateUserIds: []
      }, draftCats.length));
      renderCats();
      setStatus("Added ticket type (" + draftCats.length + " total). Remember to Save.", true);
      var list = $("ticket-cats-list");
      if (list) list.scrollTop = list.scrollHeight;
    } catch (err) {
      console.error("[tickets] add type", err);
      setStatus("Could not add type: " + (err && err.message ? err.message : err), false);
    }
  }

  function bindGlobal() {
    var addStaff = $("add-ticket-staff");
    if (addStaff && !addStaff.__tv6) {
      addStaff.__tv6 = true;
      addStaff.addEventListener("click", function (e) {
        e.preventDefault(); e.stopImmediatePropagation();
        var sel = $("ticket-staff-role");
        var rid = sel && sel.value;
        if (!rid) return;
        if (!window.currentConfig) window.currentConfig = {};
        if (!window.currentConfig.tickets) window.currentConfig.tickets = {};
        var cur = window.currentConfig.tickets.staffRoleIds || [];
        if (cur.map(String).indexOf(String(rid)) < 0) cur = cur.concat([rid]);
        window.currentConfig.tickets.staffRoleIds = cur;
        renderStaff(cur);
      }, true);
    }
    var addCat = $("ticket-add-cat");
    if (addCat) {
      addCat.onclick = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        addTicketType();
      };
    }
    var saveBtn = $("save-tickets");
    if (saveBtn) {
      var fresh = saveBtn.cloneNode(true);
      fresh.__p26 = 1;
      fresh.__tv6owned = true;
      saveBtn.parentNode.replaceChild(fresh, saveBtn);
      fresh.addEventListener("click", saveTickets, true);
    }
  }

  if (!window.__ticketsAddTypeDelegated) {
    window.__ticketsAddTypeDelegated = true;
    document.addEventListener("click", function (e) {
      var t = e.target && e.target.closest && e.target.closest("#ticket-add-cat");
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      addTicketType();
    }, true);
  }

  function mount(force) {
    var section = $("tickets");
    if (!section) return false;
    var already = section.querySelector('[data-tickets-panel="v6"]');
    if (already && !force) { fillGlobalSelects(); bindGlobal(); return true; }
    section.innerHTML = panelHtml();
    mounted = true;
    applyFromConfig();
    bindGlobal();
    return true;
  }

  function onTicketsTab() {
    mount(false);
    setTimeout(function () {
      fillGlobalSelects();
      if (!draftCats || !draftCats.length) {
        try { applyFromConfig(); } catch (_) {}
      }
      renderCats();
      bindGlobal();
    }, 50);
  }

  var previousSectionBeforeTickets = "overview";

  function wrapShowSection() {
    if (typeof window.showSection !== "function" || window.showSection.__tv6) return;
    var orig = window.showSection;
    window.showSection = function (tab) {
      var currentSection = document.querySelector(".page-section.active")?.id || "overview";
      if (String(tab) === "tickets" && currentSection !== "tickets") {
        previousSectionBeforeTickets = currentSection;
      }
      var r = orig.apply(this, arguments);
      if (String(tab) === "tickets") onTicketsTab();
      return r;
    };
    window.showSection.__tv6 = true;
  }

  function boot(force) {
    wrapShowSection();
    var section = $("tickets");
    if (section) mount(!!force);
    var active = document.querySelector("#tickets.page-section.active, #tickets.active");
    if (active) onTicketsTab();
  }

  window.__featuresTicketsV3Boot = boot;
  window.__featuresTicketsV5Boot = boot;
  window.__featuresTicketsV6Boot = boot;

  document.addEventListener("click", function (ev) {
    var t = ev.target && ev.target.closest && ev.target.closest('[data-tab="tickets"]');
    if (t) setTimeout(onTicketsTab, 40);
  }, true);
  document.addEventListener("tickets:upgrade", function () { setTimeout(function () { boot(true); }, 40); });
  [0, 400, 1200, 3000, 7000].forEach(function (ms) { setTimeout(function () { boot(false); }, ms); });

  // Keep the ticket editor in sync with the actual server-data loading state.
  window.addEventListener("dashboard:guild-loading", function () {
    setStatus("Loading Discord channels, roles, and saved settings…");
  });
  window.addEventListener("dashboard:guild-load-error", function (event) {
    var message = event && event.detail && event.detail.message;
    setStatus("❌ Server data did not finish loading: " + (message || "Unknown error") + " Use Retry server loading, then try again.", false);
  });
  window.addEventListener("dashboard:guild-loaded", function () {
    // The ticket panel may mount before loadGuildData() finishes. In that
    // case applyFromConfig() has already seeded draftCats with DEFAULT_CATS.
    // Rehydrate the editor from the just-loaded server config instead of
    // merely rerendering those stale defaults.
    try {
      window.__ticketsKeepDraft = false;
      applyFromConfig();
      fillGlobalSelects(((window.currentConfig || {}).tickets || {}));
    } catch (error) {
      console.error("[tickets] Could not hydrate saved ticket configuration:", error);
      setStatus("Server data loaded, but saved ticket settings could not be displayed. Reopen the Tickets tab.", false);
      return;
    }
    setStatus("✅ Server data loaded. Saved ticket settings, channels, and roles are ready.", true);
  });
  document.addEventListener("click", function (event) {
    var button = event.target && event.target.closest && event.target.closest("#ticket-retry-load");
    if (!button) return;
    event.preventDefault();
    if (window.guildConfigLoading === false) {
      setStatus("Server data is already loaded.", true);
      return;
    }
    if (typeof window.loadGuildData !== "function") {
      setStatus("The dashboard loader is not available yet. Refresh the page and retry.", false);
      return;
    }
    button.disabled = true;
    setStatus("Retrying Discord server data…");
    Promise.resolve(window.loadGuildData()).finally(function () {
      button.disabled = false;
    });
  }, true);

  console.log("[features-tickets] v6 panel ready");
})();
