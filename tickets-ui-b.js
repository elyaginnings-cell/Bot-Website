  function renderQuestions(cat, idx) {
    var qs = cat.questions || [];
    if (!qs.length) return '<p class="form-hint">No questions — ticket opens immediately.</p>';
    return qs.map(function (q, qi) {
      return '<div class="level-role-row" style="flex-wrap:wrap;gap:6px;align-items:flex-end">' +
        '<input data-q-label type="text" maxlength="45" value="' + esc(q.label) + '" placeholder="Question">' +
        '<input data-q-ph type="text" maxlength="100" value="' + esc(q.placeholder || "") + '" placeholder="Placeholder">' +
        '<label class="toggle" style="margin:0"><input data-q-req type="checkbox"' + (q.required !== false ? " checked" : "") + '> required</label>' +
        '<label class="toggle" style="margin:0"><input data-q-para type="checkbox"' + (q.paragraph ? " checked" : "") + '> long answer</label>' +
        '<button type="button" class="button" data-rm-q="' + qi + '">Remove</button></div>';
    }).join("");
  }

  function renderCatCard(cat, idx) {
    cat = normalizeCat(cat, idx);
    return '<div class="card" data-cat-i="' + idx + '" data-percat-esc="1" data-esc-roles="' + esc((cat.escalateRoleIds || []).join(",")) + '" data-esc-users="' + esc((cat.escalateUserIds || []).join(",")) + '" style="margin:0 0 12px;padding:12px;border:1px solid rgba(128,128,128,.28);border-radius:12px">' +
      '<div class="config-grid">' +
      '<div class="input-group"><label>Emoji</label><input data-cat-emoji type="text" maxlength="16" value="' + esc(cat.emoji) + '"></div>' +
      '<div class="input-group"><label>Name</label><input data-cat-label type="text" maxlength="80" value="' + esc(cat.label) + '"></div>' +
      '<div class="input-group"><label>ID (used in channel names as {category})</label><input data-cat-id type="text" maxlength="40" value="' + esc(cat.id) + '"></div>' +
      '<div class="input-group"><label>Short description</label><input data-cat-desc type="text" maxlength="100" value="' + esc(cat.description || "") + '"></div>' +
      '<div class="input-group"><label>Ticket type</label><select data-cat-type><option value="support"' + (cat.type !== "partnership" ? " selected" : "") + '>Support ticket</option><option value="partnership"' + (cat.type === "partnership" ? " selected" : "") + '>Partnership application</option></select></div>' +
      '</div>' +
      (cat.type === "partnership" ? (function () { var p = cat.partnership || {}; return '<div data-partnership-settings><strong>Partnership application settings</strong><label class="toggle"><input data-partner-enabled type="checkbox"' + (p.enabled === true ? " checked" : "") + '> <span>Accept applications</span></label><div class="config-grid"><div class="input-group"><label>Review channel</label><select data-partner-review>' + channelOptions(textChannels(), p.reviewChannelId, "Select review channel…") + '</select></div><div class="input-group"><label>Announcement channel</label><select data-partner-announcement>' + channelOptions(textChannels(), p.announcementChannelId, "Select announcement channel…") + '</select></div><div class="input-group"><label>Partnership ad channel (linked in acceptance DM)</label><select data-partner-ad-channel>' + channelOptions(textChannels(), p.adChannelId, "Select ad channel…") + '</select><p class="form-hint">Accepted applicants will be directed here to find your server advertisement.</p></div><div class="input-group"><label>Reviewer roles</label><details data-partner-role-picker style="border:1px solid rgba(128,128,128,.45);border-radius:8px;padding:8px"><summary data-partner-role-summary style="cursor:pointer;user-select:none">Choose reviewer roles (' + (p.reviewerRoleIds||[]).length + ' selected)</summary><div data-partner-role-options style="max-height:190px;overflow:auto;margin-top:8px;display:grid;gap:6px">' + roles().map(function(r){return '<label style="display:flex;align-items:center;gap:8px"><input data-partner-role type="checkbox" value="' + esc(r.id) + '"' + ((p.reviewerRoleIds||[]).map(String).indexOf(String(r.id))>=0?" checked":"") + '> ' + esc(r.name||r.id) + '</label>';}).join("") + '</div></details></div><div class="input-group"><label>Partner role color</label><input data-partner-color type="color" value="' + esc(p.roleColor || "#5865f2") + '"></div></div><div class="input-group full"><label>Announcement banner (optional)</label><div data-partner-banner-drop style="border:1px dashed rgba(128,128,128,.5);border-radius:12px;padding:14px;text-align:center;background:rgba(128,128,128,.05)"><strong>Drop an image here</strong><p class="form-hint">PNG, JPG, GIF, or WebP · up to 3 MB</p><input data-partner-banner-file type="file" accept="image/png,image/jpeg,image/gif,image/webp" style="max-width:100%"><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px"><button type="button" class="button" data-partner-banner-upload>Save banner image</button><button type="button" class="button secondary" data-partner-banner-clear>Remove banner</button></div><p class="form-hint" data-partner-banner-status role="status">Drop or choose an image, then save it here. It will be hosted by your bot.</p><img data-partner-banner-preview src="' + esc(p.announcementImageUrl || "") + '" alt="Partnership banner preview" style="max-width:100%;max-height:150px;object-fit:contain;border-radius:8px;margin:8px auto;' + (p.announcementImageUrl ? "display:block" : "display:none") + '"></div><input data-partner-image type="hidden" value="' + esc(p.announcementImageUrl || "") + '"></div><div class="input-group"><label>Partnership ping role (optional)</label><select data-partner-ping-role><option value="">No ping role</option>' + roles().map(function(r){return '<option value="' + esc(r.id) + '"' + (String(p.partnershipPingRoleId || "") === String(r.id) ? " selected" : "") + '>' + esc(r.name || r.id) + '</option>';}).join("") + '</select><p class="form-hint">Members with this role will be pinged when a partnership is accepted.</p></div><h4 class="subhead">Extra application questions (up to 3)</h4><p class="form-hint">Server Name and Server Invite Link are always required.</p>' + [1,2,3].map(function(n){var q=(p.customQuestions||[])[n-1]||{};return '<div class="config-grid" style="margin:8px 0"><div class="input-group"><label>Question ' + n + '</label><input data-partner-q-label="' + n + '" maxlength="45" value="' + esc(q.label||"") + '" placeholder="Optional question"></div><div class="input-group"><label>Placeholder</label><input data-partner-q-placeholder="' + n + '" maxlength="100" value="' + esc(q.placeholder||"") + '"></div><label class="toggle"><input data-partner-q-required="' + n + '" type="checkbox"' + (q.required !== false ? " checked" : "") + '> Required</label><label class="toggle"><input data-partner-q-paragraph="' + n + '" type="checkbox"' + (q.paragraph ? " checked" : "") + '> Long answer</label></div>';}).join("") + '</div></div>'; })() : '') +
      '<label class="toggle"><input data-cat-ai type="checkbox"' + (cat.aiEnabled !== false ? " checked" : "") + '> <span>AI handles this type</span></label>' +
      '<div class="input-group"><label>AI notes for this type (optional)</label><textarea data-cat-ai-notes rows="2" maxlength="800">' + esc(cat.aiInstructions || "") + '</textarea></div>' +
      '<strong>Questions</strong><div data-q-wrap>' + renderQuestions(cat, idx) + '</div>' +
      '<button type="button" class="button" data-add-q>Add question</button>' +
      '<div style="margin-top:10px;padding:10px;border:1px solid rgba(128,128,128,.25);border-radius:10px">' +
      '<strong>Escalate to (this type only)</strong>' +
      '<p class="form-hint" style="margin:4px 0 8px">Report → support role. Partnership → owner user. If AI is off, these are pinged immediately.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select data-esc-role>' + roleOptions("") + '</select> <button type="button" class="button" data-add-esc-role>Add role</button></div>' +
      '<div data-esc-role-list class="level-roles-list">' + chipList(cat.escalateRoleIds, "role") + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px"><input data-esc-user type="text" placeholder="User ID (owner, etc.)"> <button type="button" class="button" data-add-esc-user>Add user</button></div>' +
      '<div data-esc-user-list class="level-roles-list">' + chipList(cat.escalateUserIds, "user") + '</div></div>' +
      '<button type="button" class="button" data-rm-cat style="margin-top:10px">Delete type</button></div>';
  }

  function harvestCatsFromDom() {
    var list = $("ticket-cats-list");
    if (!list) return draftCats || [];
    var next = [];
    list.querySelectorAll("[data-cat-i]").forEach(function (card, i) {
      var prev = (draftCats && draftCats[i]) || {};
      var qs = [];
      card.querySelectorAll("[data-q-wrap] .level-role-row").forEach(function (row, qi) {
        var lab = row.querySelector("[data-q-label]");
        if (!lab || !lab.value.trim()) return;
        qs.push(normalizeQuestion({ id: (prev.questions && prev.questions[qi] && prev.questions[qi].id) || "q" + qi, label: lab.value, placeholder: (row.querySelector("[data-q-ph]") || {}).value || "", required: !!(row.querySelector("[data-q-req]") && row.querySelector("[data-q-req]").checked), paragraph: !!(row.querySelector("[data-q-para]") && row.querySelector("[data-q-para]").checked) }, qi));
      });
      var type = (card.querySelector("[data-cat-type]") || {}).value || prev.type || "support";
      var p = prev.partnership || {};
      if (type === "partnership") {
        var selectedRoles = card.querySelectorAll("[data-partner-role]:checked");
        var customQuestions = [1,2,3].map(function(n){var label=card.querySelector('[data-partner-q-label="' + n + '"]');if(!label || !label.value.trim())return null;return {id:"custom_"+n,label:label.value.trim(),placeholder:(card.querySelector('[data-partner-q-placeholder="' + n + '"]')||{}).value||"",required:!!(card.querySelector('[data-partner-q-required="' + n + '"]')||{}).checked,paragraph:!!(card.querySelector('[data-partner-q-paragraph="' + n + '"]')||{}).checked};}).filter(Boolean);
        p = { enabled: !!(card.querySelector("[data-partner-enabled]") || {}).checked, reviewChannelId: (card.querySelector("[data-partner-review]") || {}).value || null, announcementChannelId: (card.querySelector("[data-partner-announcement]") || {}).value || null, adChannelId: (card.querySelector("[data-partner-ad-channel]") || {}).value || null, reviewerRoleIds: Array.from(selectedRoles).map(function(o){return String(o.value);}), roleColor: (card.querySelector("[data-partner-color]") || {}).value || "#5865f2", announcementImageUrl: (card.querySelector("[data-partner-image]") || {}).value || "", partnershipPingRoleId: (card.querySelector("[data-partner-ping-role]") || {}).value || null, customQuestions: customQuestions };
      }
      next.push(normalizeCat({ id: (card.querySelector("[data-cat-id]") || {}).value || prev.id, type: type, partnership: p, label: (card.querySelector("[data-cat-label]") || {}).value || prev.label, emoji: (card.querySelector("[data-cat-emoji]") || {}).value || "🎫", description: (card.querySelector("[data-cat-desc]") || {}).value || "", aiEnabled: type === "partnership" ? false : !!(card.querySelector("[data-cat-ai]") && card.querySelector("[data-cat-ai]").checked), aiInstructions: (card.querySelector("[data-cat-ai-notes]") || {}).value || "", questions: qs, staffRoleIds: prev.staffRoleIds || [], escalateRoleIds: (card.getAttribute("data-esc-roles") || "").split(",").filter(Boolean), escalateUserIds: (card.getAttribute("data-esc-users") || "").split(",").filter(Boolean) }, i));
    });
    draftCats = next;
    return next;
  }

  function renderCats() {
    var list = $("ticket-cats-list");
    if (!list) return;
    if (!draftCats) draftCats = cloneCats(DEFAULT_CATS);
    list.innerHTML = draftCats.map(renderCatCard).join("") || '<p class="form-hint">No ticket types yet.</p>';
    bindCatEvents();
  }

  function bindCatEvents() {
    var list = $("ticket-cats-list");
    if (!list) return;
    list.querySelectorAll("[data-cat-i]").forEach(function (card) {
      var idx = Number(card.getAttribute("data-cat-i"));
      function refreshChips() {
        var cat = draftCats[idx];
        if (!cat) return;
        card.setAttribute("data-esc-roles", (cat.escalateRoleIds || []).join(","));
        card.setAttribute("data-esc-users", (cat.escalateUserIds || []).join(","));
        var rl = card.querySelector("[data-esc-role-list]");
        var ul = card.querySelector("[data-esc-user-list]");
        if (rl) rl.innerHTML = chipList(cat.escalateRoleIds, "role");
        if (ul) ul.innerHTML = chipList(cat.escalateUserIds, "user");
        bindChipRemoves(card, idx);
      }
      var partnerRolePicker = card.querySelector("[data-partner-role-picker]");
      if (partnerRolePicker && !partnerRolePicker.__bound) {
        partnerRolePicker.__bound = true;
        partnerRolePicker.addEventListener("change", function () {
          var count = partnerRolePicker.querySelectorAll("[data-partner-role]:checked").length;
          var summary = partnerRolePicker.querySelector("[data-partner-role-summary]");
          if (summary) summary.textContent = "Choose reviewer roles (" + count + " selected)";
        });
      }
      var bannerDrop = card.querySelector("[data-partner-banner-drop]");
      var bannerFile = card.querySelector("[data-partner-banner-file]");
      var bannerUpload = card.querySelector("[data-partner-banner-upload]");
      var bannerClear = card.querySelector("[data-partner-banner-clear]");
      var bannerStatus = card.querySelector("[data-partner-banner-status]");
      var bannerPreview = card.querySelector("[data-partner-banner-preview]");
      var bannerValue = card.querySelector("[data-partner-image]");
      function choosePartnerBanner(file) {
        if (!file) return;
        if (!/^image\/(png|jpeg|gif|webp)$/i.test(file.type)) {
          if (bannerStatus) bannerStatus.textContent = "Choose a PNG, JPG, GIF, or WebP image.";
          if (bannerFile) bannerFile.value = "";
          card.__partnerBannerFile = null;
          return;
        }
        if (file.size > 3 * 1024 * 1024) {
          if (bannerStatus) bannerStatus.textContent = "That image is larger than 3 MB.";
          if (bannerFile) bannerFile.value = "";
          card.__partnerBannerFile = null;
          return;
        }
        card.__partnerBannerFile = file;
        if (bannerPreview) {
          if (card.__partnerBannerPreviewUrl) URL.revokeObjectURL(card.__partnerBannerPreviewUrl);
          card.__partnerBannerPreviewUrl = URL.createObjectURL(file);
          bannerPreview.src = card.__partnerBannerPreviewUrl;
          bannerPreview.style.display = "block";
        }
        if (bannerStatus) bannerStatus.textContent = file.name + " is ready. Select Save banner image to upload it.";
      }
      if (bannerDrop && !bannerDrop.__bound) {
        bannerDrop.__bound = true;
        ["dragenter", "dragover"].forEach(function (name) {
          bannerDrop.addEventListener(name, function (event) {
            event.preventDefault(); event.stopPropagation();
            bannerDrop.style.borderColor = "#a78bfa";
            bannerDrop.style.background = "rgba(167,139,250,.12)";
          });
        });
        ["dragleave", "dragend"].forEach(function (name) {
          bannerDrop.addEventListener(name, function (event) {
            event.preventDefault();
            if (!bannerDrop.contains(event.relatedTarget)) {
              bannerDrop.style.borderColor = "rgba(128,128,128,.5)";
              bannerDrop.style.background = "rgba(128,128,128,.05)";
            }
          });
        });
        bannerDrop.addEventListener("drop", function (event) {
          event.preventDefault(); event.stopPropagation();
          bannerDrop.style.borderColor = "rgba(128,128,128,.5)";
          bannerDrop.style.background = "rgba(128,128,128,.05)";
          choosePartnerBanner(event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]);
        });
      }
      if (bannerFile && !bannerFile.__bound) {
        bannerFile.__bound = true;
        bannerFile.addEventListener("change", function () { choosePartnerBanner(bannerFile.files && bannerFile.files[0]); });
      }
      if (bannerUpload && !bannerUpload.__bound) {
        bannerUpload.__bound = true;
        bannerUpload.addEventListener("click", function () {
          var file = card.__partnerBannerFile;
          if (!file) { if (bannerStatus) bannerStatus.textContent = "Drop or choose an image first."; return; }
          var reader = new FileReader();
          bannerUpload.disabled = true;
          bannerUpload.textContent = "Uploading…";
          reader.onload = async function () {
            try {
              var response = await fetch("/api/config?resource=partnership-banner", {
                method: "POST", credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ imageBase64: String(reader.result || ""), contentType: file.type }),
                cache: "no-store"
              });
              var data = await response.json().catch(function () { return {}; });
              if (!response.ok || !data.imageUrl) throw new Error(data.error || "The banner upload failed.");
              if (bannerValue) bannerValue.value = data.imageUrl;
              if (bannerPreview) { bannerPreview.src = data.imageUrl; bannerPreview.style.display = "block"; }
              card.__partnerBannerFile = null;
              if (bannerFile) bannerFile.value = "";
              if (bannerStatus) bannerStatus.textContent = "Banner uploaded! Now click the main Save button to apply it to partnership announcements.";
            } catch (error) {
              if (bannerStatus) bannerStatus.textContent = error.message || "The banner upload failed.";
            } finally {
              bannerUpload.disabled = false;
              bannerUpload.textContent = "Save banner image";
            }
          };
          reader.onerror = function () {
            if (bannerStatus) bannerStatus.textContent = "Could not read that image.";
            bannerUpload.disabled = false;
            bannerUpload.textContent = "Save banner image";
          };
          reader.readAsDataURL(file);
        });
      }
      if (bannerClear && !bannerClear.__bound) {
        bannerClear.__bound = true;
        bannerClear.addEventListener("click", function () {
          if (bannerValue) bannerValue.value = "";
          if (bannerPreview) { bannerPreview.removeAttribute("src"); bannerPreview.style.display = "none"; }
          if (bannerFile) bannerFile.value = "";
          card.__partnerBannerFile = null;
          if (bannerStatus) bannerStatus.textContent = "Banner removed. Click the main Save button to apply the change.";
        });
      }
      var addRole = card.querySelector("[data-add-esc-role]");
      if (addRole && !addRole.__bound) {
        addRole.__bound = true;
        addRole.addEventListener("click", function () {
          harvestCatsFromDom();
          var sel = card.querySelector("[data-esc-role]");
          var v = sel && sel.value;
          if (!v) return;
          draftCats[idx] = draftCats[idx] || normalizeCat({}, idx);
          if (draftCats[idx].escalateRoleIds.indexOf(v) < 0) draftCats[idx].escalateRoleIds.push(v);
          refreshChips();
        });
      }
      var addUser = card.querySelector("[data-add-esc-user]");
      if (addUser && !addUser.__bound) {
        addUser.__bound = true;
        addUser.addEventListener("click", function () {
          harvestCatsFromDom();
          var inp = card.querySelector("[data-esc-user]");
          var v = inp && String(inp.value || "").trim();
          if (!v) return;
          draftCats[idx] = draftCats[idx] || normalizeCat({}, idx);
          if (draftCats[idx].escalateUserIds.indexOf(v) < 0) draftCats[idx].escalateUserIds.push(v);
          if (inp) inp.value = "";
          refreshChips();
        });
      }
      bindChipRemoves(card, idx);
      var addQ = card.querySelector("[data-add-q]");
      if (addQ && !addQ.__bound) {
        addQ.__bound = true;
        addQ.addEventListener("click", function () {
          harvestCatsFromDom();
          var cat = draftCats[idx];
          if (!cat) return;
          if (cat.questions.length >= 5) { setStatus("Discord only allows 5 questions per type.", false); return; }
          cat.questions.push(normalizeQuestion({ id: "q" + cat.questions.length, label: "New question", required: true }, cat.questions.length));
          renderCats();
        });
      }
      card.querySelectorAll("[data-rm-q]").forEach(function (btn) {
        if (btn.__bound) return;
        btn.__bound = true;
        btn.addEventListener("click", function () {
          harvestCatsFromDom();
          var qi = Number(btn.getAttribute("data-rm-q"));
          if (draftCats[idx] && draftCats[idx].questions) draftCats[idx].questions.splice(qi, 1);
          renderCats();
        });
      });
      var typeSelect = card.querySelector("[data-cat-type]");
      if (typeSelect && !typeSelect.__bound) {
        typeSelect.__bound = true;
        typeSelect.addEventListener("change", function () { harvestCatsFromDom(); if (draftCats[idx]) { draftCats[idx].type = typeSelect.value; if (typeSelect.value === "partnership") draftCats[idx].aiEnabled = false; } renderCats(); });
      }
      var rm = card.querySelector("[data-rm-cat]");
      if (rm && !rm.__bound) {
        rm.__bound = true;
        rm.addEventListener("click", function () {
          harvestCatsFromDom();
          draftCats.splice(idx, 1);
          renderCats();
        });
      }
    });
  }

  function bindChipRemoves(card, idx) {
    card.querySelectorAll("[data-rm-chip]").forEach(function (btn) {
      if (btn.__bound) return;
      btn.__bound = true;
      btn.addEventListener("click", function () {
        harvestCatsFromDom();
        var kind = btn.getAttribute("data-rm-chip");
        var id = btn.getAttribute("data-rm-id");
        var cat = draftCats[idx];
        if (!cat) return;
        if (kind === "role") cat.escalateRoleIds = (cat.escalateRoleIds || []).filter(function (x) { return String(x) !== String(id); });
        if (kind === "user") cat.escalateUserIds = (cat.escalateUserIds || []).filter(function (x) { return String(x) !== String(id); });
        card.setAttribute("data-esc-roles", (cat.escalateRoleIds || []).join(","));
        card.setAttribute("data-esc-users", (cat.escalateUserIds || []).join(","));
        var rl = card.querySelector("[data-esc-role-list]");
        var ul = card.querySelector("[data-esc-user-list]");
        if (rl) rl.innerHTML = chipList(cat.escalateRoleIds, "role");
        if (ul) ul.innerHTML = chipList(cat.escalateUserIds, "user");
        bindChipRemoves(card, idx);
      });
    });
  }

  function fillGlobalSelects(cfg) {
    cfg = cfg || ((window.currentConfig || {}).tickets || {});
    var catSel = $("ticket-category-id");
    var trans = $("ticket-transcript-channel");
    var panel = $("ticket-panel-channel");
    var staff = $("ticket-staff-role");
    if (catSel) catSel.innerHTML = channelOptions(categoryChannels(), cfg.categoryId, "Select a category…");
    if (trans) trans.innerHTML = channelOptions(textChannels(), cfg.transcriptChannelId, "None");
    if (panel) panel.innerHTML = channelOptions(textChannels(), cfg.panelChannelId, "None");
    if (staff) staff.innerHTML = roleOptions("");
    var man = $("ticket-category-manual");
    if (man && cfg.categoryId && catSel && !catSel.value) man.value = cfg.categoryId;
  }

  function renderStaff(ids) {
    var list = $("ticket-staff-list");
    if (!list) return;
    ids = ids || ((window.currentConfig || {}).tickets || {}).staffRoleIds || [];
    list.innerHTML = chipList(ids, "role");
    list.querySelectorAll("[data-rm-chip]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var rid = btn.getAttribute("data-rm-id");
        var cur = ((window.currentConfig || {}).tickets || {}).staffRoleIds || [];
        var next = cur.filter(function (x) { return String(x) !== String(rid); });
        if (!window.currentConfig) window.currentConfig = {};
        if (!window.currentConfig.tickets) window.currentConfig.tickets = {};
        window.currentConfig.tickets.staffRoleIds = next;
        renderStaff(next);
      });
    });
  }
