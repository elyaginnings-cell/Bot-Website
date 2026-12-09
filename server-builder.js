(function () {
  "use strict";
  if (window.__aiServerBuilderV2) return;
  window.__aiServerBuilderV2 = true;

  const WAIT_PUZZLE_DELAY_MS = 30000;
  const AUTOMATIC_RETRY_DELAYS_MS = [60000];
  const PUZZLE_API_BASE = "https://chess.mauriulloa.com/v1/puzzles";
  const CHESS_PUZZLES = [
    { prompt: "White to move: find checkmate in one.", pieces: { h8: "♚", f6: "♔", g6: "♕" }, puzzleSolution: { from: "g6", to: "g7" } },
    { prompt: "White to move: find checkmate in one.", pieces: { a8: "♚", c6: "♔", b6: "♕" }, puzzleSolution: { from: "b6", to: "b7" } },
    { prompt: "White to move: find checkmate in one.", pieces: { h1: "♚", f3: "♔", g3: "♕" }, puzzleSolution: { from: "g3", to: "g2" } },
    { prompt: "White to move: find checkmate in one.", pieces: { a1: "♚", c3: "♔", b3: "♕" }, puzzleSolution: { from: "b3", to: "b2" } },
    { prompt: "White to move: find checkmate in one.", pieces: { h8: "♚", f7: "♔", g6: "♕" }, puzzleSolution: { from: "g6", to: "g7" } },
    { prompt: "White to move: find checkmate in one.", pieces: { a8: "♚", c7: "♔", b6: "♕" }, puzzleSolution: { from: "b6", to: "b7" } },
    { prompt: "White to move: find checkmate in one.", pieces: { h1: "♚", f2: "♔", g3: "♕" }, puzzleSolution: { from: "g3", to: "g2" } },
    { prompt: "White to move: find checkmate in one.", pieces: { a1: "♚", c2: "♔", b3: "♕" }, puzzleSolution: { from: "b3", to: "b2" } }
  ];
  if (CHESS_PUZZLES.length < 8) throw new Error("The waiting chess puzzle pool is incomplete.");
  let waitPuzzleTimerSequence = 0;
  let waitPuzzleStartedAt = 0;
  let waitPuzzleElapsedTimer = 0;
  let waitPuzzleIndex = 0;
  let waitPuzzleHasAppeared = false;
  let selectedPuzzleSquare = "";
  let currentPuzzlePieces = null;
  let puzzleSolved = false;
  let currentPuzzle = null;
  let puzzleSolutionMoves = [];
  let puzzleSolutionIndex = 0;
  let puzzleSolverColor = "white";
  let puzzleOrientation = "white";
  let puzzleEnPassantSquare = null;
  let puzzleLoading = false;
  let puzzleRequestSequence = 0;

  const state = {
    guildId: "", mode: "replace", builderPath: "guided", description: "", answers: [],
    question: null, sessionId: "", plan: null, planHash: "", preflight: null, confirmingApply: false,
    roleSuggestions: [], report: null, approvalId: "", executionState: "", busy: false
  };

  const BUILDER_TEMPLATES = [
    { id: "gaming-community", name: "Gaming Community", description: "A welcoming gaming community for people who play different games together. Include a friendly member area, game discussion spaces, LFG and voice areas, events, announcements, and a sensible staff structure. Keep the layout flexible so the community can grow." },
    { id: "roleplay-rpg", name: "Roleplay / RPG Community", description: "A roleplay and RPG community built around collaborative storytelling and organized play. Include spaces for character creation, lore and world information, roleplay scenes, campaigns or sessions, party coordination, creative sharing, and staff moderation. Keep in-character and out-of-character discussion clearly separated." },
    { id: "general-community", name: "General Community", description: "A welcoming general-purpose community server focused on conversation and making friends. Include clear welcome and rules areas, introductions, general chat, topic-based discussion, media sharing, events, suggestions, and private staff spaces. Keep the structure approachable rather than overwhelming." },
    { id: "creator-streamer", name: "Creator / Streamer", description: "A community server for a content creator or streamer. Include announcements and content updates, community discussion, media and fan creations, stream notifications, event coordination, feedback, and private creator/moderator workspaces. Make it easy for members to find new content and participate." },
    { id: "school-study", name: "School / Study", description: "A school and study community for students to learn and work together. Include subject-based study spaces, homework help, resource sharing, study groups, productivity and focus rooms, academic announcements, and carefully permissioned staff or organizer areas. Keep expectations and community guidelines easy to find." },
    { id: "support-ticket", name: "Support / Ticket Server", description: "A support-focused Discord server where members can request help and staff can manage cases. Include a clear start-here and FAQ area, support ticket entry points, status or updates, private staff triage and discussion spaces, escalation workflows, and concise rules. Prioritize privacy and make it obvious where users should ask for help." }
  ];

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
      error.status = response.status;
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



  async function retryTemporaryRequest(request) {
    let attempt = 0;
    while (true) {
      try {
        return await request();
      } catch (error) {
        attempt += 1;
        const message = String(error?.message || error);
        const status = Number(error?.status);
        const hardCredentialFailure = /invalid api key|credentials|HTTP 401|HTTP 403/i.test(message);
        const temporary = ([429, 502, 503, 504].includes(status)
            && (/rate.?limit|quota|temporarily unavailable|HTTP 429/i.test(message) || status >= 502))
          || [502, 503, 504].includes(status)
          || /temporarily unavailable|HTTP 502|HTTP 503|HTTP 504|network|fetch failed|failed to fetch|networkerror|load failed|socket|timeout/i.test(message);
        if (hardCredentialFailure || !temporary) throw error;
        setStatus("AI provider is temporarily unavailable. Retrying automatically…", "warning");
        const delay = AUTOMATIC_RETRY_DELAYS_MS[Math.min(attempt - 1, AUTOMATIC_RETRY_DELAYS_MS.length - 1)];
        await new Promise((resolve) => window.setTimeout(resolve, delay));
      }
    }
  }

  function runWithWaitPuzzle(request) {
    const sequence = ++waitPuzzleTimerSequence;
    waitPuzzleStartedAt = Date.now();
    const timer = window.setTimeout(() => {
      if (sequence === waitPuzzleTimerSequence) showWaitPuzzle();
    }, WAIT_PUZZLE_DELAY_MS);
    return Promise.resolve().then(request).finally(() => {
      window.clearTimeout(timer);
      if (sequence === waitPuzzleTimerSequence) hideWaitPuzzle();
    });
  }

  function showWaitPuzzle() {
    const modal = document.getElementById("sb-wait-puzzle");
    if (!modal) return;
    if (waitPuzzleHasAppeared) waitPuzzleIndex = (waitPuzzleIndex + 1) % CHESS_PUZZLES.length;
    waitPuzzleHasAppeared = true;
    if (!currentPuzzlePieces) loadCurrentPuzzle();
    modal.hidden = false;
    const puzzleRequest = ++puzzleRequestSequence;
    void loadRandomPuzzle(puzzleRequest);
    updateWaitElapsed();
    window.clearInterval(waitPuzzleElapsedTimer);
    waitPuzzleElapsedTimer = window.setInterval(updateWaitElapsed, 1000);
  }

  function updateWaitElapsed() {
    const target = document.getElementById("sb-wait-elapsed");
    if (!target || !waitPuzzleStartedAt) return;
    const seconds = Math.max(0, Math.floor((Date.now() - waitPuzzleStartedAt) / 1000));
    const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
    const remainder = String(seconds % 60).padStart(2, "0");
    target.textContent = `Elapsed: ${minutes}:${remainder}`;
  }

  function hideWaitPuzzle() {
    const modal = document.getElementById("sb-wait-puzzle");
    if (modal) modal.hidden = true;
    window.clearInterval(waitPuzzleElapsedTimer);
    waitPuzzleElapsedTimer = 0;
    selectedPuzzleSquare = "";
    currentPuzzlePieces = null;
    puzzleSolved = false;
    puzzleRequestSequence += 1;
    puzzleLoading = false;
  }

  function loadCurrentPuzzle() {
    const puzzle = CHESS_PUZZLES[waitPuzzleIndex];
    currentPuzzle = puzzle;
    currentPuzzlePieces = { ...puzzle.pieces };
    puzzleSolutionMoves = [puzzle.puzzleSolution.from + puzzle.puzzleSolution.to];
    puzzleSolutionIndex = 0;
    puzzleSolverColor = "white";
    puzzleOrientation = "white";
    puzzleEnPassantSquare = null;
    selectedPuzzleSquare = "";
    puzzleSolved = false;
    const prompt = document.getElementById("sb-puzzle-prompt");
    const feedback = document.getElementById("sb-puzzle-feedback");
    if (prompt) prompt.textContent = puzzle.prompt;
    if (feedback) feedback.textContent = "Select the side-to-move piece, then its destination.";
    renderPuzzleBoard();
  }

  function parsePuzzleFen(fen) {
    const rows = String(fen || "").split(" ")[0].split("/");
    if (rows.length !== 8) throw new Error("Puzzle position has an invalid FEN board.");
    const glyphs = { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙", k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
    const pieces = {};
    rows.forEach((row, rowIndex) => {
      let file = 0;
      for (const symbol of row) {
        if (/^[1-8]$/.test(symbol)) file += Number(symbol);
        else {
          if (!glyphs[symbol] || file > 7) throw new Error("Puzzle FEN contains an invalid piece.");
          pieces["abcdefgh"[file] + (8 - rowIndex)] = glyphs[symbol];
          file += 1;
        }
      }
      if (file !== 8) throw new Error("Puzzle FEN row is incomplete.");
    });
    return pieces;
  }

  async function loadRandomPuzzle(requestId) {
    if (puzzleLoading) return;
    puzzleLoading = true;
    const nextButton = document.querySelector('[data-action="puzzle-next"]');
    if (nextButton) nextButton.disabled = true;
    const feedback = document.getElementById("sb-puzzle-feedback");
    if (feedback) feedback.textContent = "Finding a fresh advanced puzzle…";
    try {
      const response = await fetch(PUZZLE_API_BASE + "/random?ratingMin=1800&ratingMax=2600", {
        headers: { Accept: "application/json" }, cache: "no-store"
      });
      if (!response.ok) throw new Error("Puzzle service returned HTTP " + response.status + ".");
      const puzzle = await response.json();
      if (!puzzle?.id || !puzzle?.positionFen || !["white", "black"].includes(puzzle.solverColor)) {
        throw new Error("Puzzle service returned an incomplete position.");
      }
      const solutionResponse = await fetch(PUZZLE_API_BASE + "/" + encodeURIComponent(puzzle.id) + "/solution", {
        headers: { Accept: "application/json" }, cache: "no-store"
      });
      if (!solutionResponse.ok) throw new Error("Puzzle solution returned HTTP " + solutionResponse.status + ".");
      const solution = await solutionResponse.json();
      if (!Array.isArray(solution?.solution) || !solution.solution.length ||
          solution.solution.some((move) => !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))) {
        throw new Error("Puzzle service returned an invalid solution line.");
      }
      if (requestId !== puzzleRequestSequence) return;
      currentPuzzle = { ...puzzle, solution: solution.solution, solutionSan: solution.solutionSan || [] };
      currentPuzzlePieces = parsePuzzleFen(puzzle.positionFen);
      puzzleSolutionMoves = [...solution.solution];
      puzzleSolutionIndex = 0;
      puzzleSolverColor = puzzle.solverColor;
      puzzleOrientation = puzzle.solverColor;
      puzzleEnPassantSquare = String(puzzle.positionFen).split(" ")[3] || null;
      selectedPuzzleSquare = "";
      puzzleSolved = false;
      const prompt = document.getElementById("sb-puzzle-prompt");
      if (prompt) {
        const themes = (puzzle.themes || []).slice(0, 3).join(" / ") || "Tactics";
        prompt.textContent = "Advanced puzzle · " + puzzle.rating + " rating · " + themes + " · " + puzzle.solverColor + " to move. Find the best continuation.";
      }
      if (feedback) feedback.textContent = "Select your side's piece, then its destination.";
      renderPuzzleBoard();
    } catch (error) {
      if (requestId === puzzleRequestSequence && feedback) {
        feedback.textContent = "Couldn't fetch a fresh puzzle right now — the current puzzle is still playable.";
      }
    } finally {
      if (requestId === puzzleRequestSequence) {
        puzzleLoading = false;
        if (nextButton) nextButton.disabled = false;
        renderPuzzleBoard();
      }
    }
  }

  function pieceColor(piece) {
    return ["♚", "♛", "♜", "♝", "♞", "♟"].includes(piece) ? "black" : piece ? "white" : null;
  }

  function renderPuzzleBoard() {
    const board = document.getElementById("sb-puzzle-board");
    if (!board || !currentPuzzlePieces) return;
    const files = "abcdefgh";
    const ranks = puzzleOrientation === "black" ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    const fileOrder = puzzleOrientation === "black" ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    let html = "";
    ranks.forEach((rank, rowIndex) => {
      fileOrder.forEach((file) => {
        const square = files[file] + rank;
        const light = (file + rank) % 2 === 0;
        const piece = currentPuzzlePieces[square] || "";
        const selected = selectedPuzzleSquare === square;
        const side = pieceColor(piece) || "empty";
        const coordinate = (file === fileOrder[0] || rowIndex === 7) ? square : "";
        html += '<button type="button" class="sb-puzzle-square ' + (light ? "is-light" : "is-dark") +
          (selected ? " is-selected" : "") + '" data-puzzle-square="' + square + '" data-side="' + side +
          '" aria-label="' + square + (piece ? " " + piece : "") + '"' +
          (puzzleSolved || puzzleLoading ? " disabled" : "") + '><span class="sb-puzzle-piece">' + piece +
          '</span>' + (coordinate ? '<span class="sb-puzzle-coordinate" data-puzzle-coordinate>' + square + '</span>' : "") + '</button>';
      });
    });
    board.innerHTML = html;
  }

  function applyPuzzleMove(uci) {
    const from = uci.slice(0, 2), to = uci.slice(2, 4), promotion = uci[4];
    const piece = currentPuzzlePieces[from];
    if (!piece) return;
    const fromFile = "abcdefgh".indexOf(from[0]), toFile = "abcdefgh".indexOf(to[0]);
    const fromRank = Number(from[1]), toRank = Number(to[1]);
    if ((piece === "♙" || piece === "♟") && fromFile !== toFile && !currentPuzzlePieces[to]) {
      delete currentPuzzlePieces[to[0] + (toRank + (piece === "♙" ? -1 : 1))];
    }
    if ((piece === "♔" || piece === "♚") && Math.abs(toFile - fromFile) === 2) {
      const rank = from[1];
      const rookFrom = toFile > fromFile ? "h" + rank : "a" + rank;
      const rookTo = toFile > fromFile ? "f" + rank : "d" + rank;
      if (currentPuzzlePieces[rookFrom]) {
        currentPuzzlePieces[rookTo] = currentPuzzlePieces[rookFrom];
        delete currentPuzzlePieces[rookFrom];
      }
    }
    delete currentPuzzlePieces[from];
    if (promotion) {
      const white = pieceColor(piece) === "white";
      const promoted = { q: white ? "♕" : "♛", r: white ? "♖" : "♜", b: white ? "♗" : "♝", n: white ? "♘" : "♞" }[promotion];
      currentPuzzlePieces[to] = promoted || piece;
    } else currentPuzzlePieces[to] = piece;
    puzzleEnPassantSquare = null;
  }

  function handlePuzzleSquare(square) {
    if (!currentPuzzlePieces || puzzleSolved || puzzleLoading) return;
    const piece = currentPuzzlePieces[square];
    const feedback = document.getElementById("sb-puzzle-feedback");
    if (!selectedPuzzleSquare) {
      if (!piece || pieceColor(piece) !== puzzleSolverColor) {
        if (feedback) feedback.textContent = "Choose a " + puzzleSolverColor + " piece first.";
        return;
      }
      selectedPuzzleSquare = square;
      renderPuzzleBoard();
      return;
    }
    if (square === selectedPuzzleSquare) {
      selectedPuzzleSquare = "";
      renderPuzzleBoard();
      return;
    }
    const expected = puzzleSolutionMoves[puzzleSolutionIndex];
    if (expected && selectedPuzzleSquare === expected.slice(0, 2) && square === expected.slice(2, 4)) {
      applyPuzzleMove(expected);
      puzzleSolutionIndex += 1;
      selectedPuzzleSquare = "";
      if (puzzleSolutionIndex < puzzleSolutionMoves.length) {
        applyPuzzleMove(puzzleSolutionMoves[puzzleSolutionIndex]);
        puzzleSolutionIndex += 1;
      }
      if (puzzleSolutionIndex >= puzzleSolutionMoves.length) {
        puzzleSolved = true;
        if (feedback) feedback.textContent = "Solved! The full tactical line is yours. The builder is still working.";
      } else if (feedback) feedback.textContent = "Correct — now find the next move in the line.";
      renderPuzzleBoard();
      return;
    }
    selectedPuzzleSquare = "";
    if (feedback) feedback.textContent = "Not that move — try another line.";
    renderPuzzleBoard();
  }

  function nextPuzzle() {
    waitPuzzleIndex = (waitPuzzleIndex + 1) % CHESS_PUZZLES.length;
    loadCurrentPuzzle();
    const requestId = ++puzzleRequestSequence;
    void loadRandomPuzzle(requestId);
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
          <div class="sb-field"><span>Selected dashboard server</span><div id="sb-selected-guild" class="sb-selected-guild" role="status">Select a server using the dashboard's Server button.</div></div>
          <label class="sb-field"><span>Build mode</span><select id="sb-mode"><option value="replace">Fresh rebuild — clear eligible existing structure first</option><option value="create">Add structure without deleting existing resources</option></select></label>
          <label class="sb-field sb-full"><span>How would you like to build?</span><select id="sb-start-method"><option value="guided">Guided AI — answer questions together</option><option value="templates">Premade template — choose a starting layout</option><option value="auto">AI Auto-Build — one prompt, no follow-up questions</option></select></label>
          <label class="sb-field sb-full" id="sb-template-field" hidden><span>Choose a template</span><select id="sb-template"><option value="">Select a server type…</option>${BUILDER_TEMPLATES.map((template) => `<option value="${template.id}">${template.name}</option>`).join("")}</select><small class="sb-muted">The template fills in a starting description. You can edit it before generating the plan.</small></label>
          <label class="sb-field sb-full"><span>Describe the server you want</span><textarea id="sb-description" rows="4" maxlength="8000" placeholder="Example: A cozy gaming community with clear staff roles, game-specific channels, a private staff area, welcome and rules channels, and a simple verification flow."></textarea></label>
          <div class="sb-actions sb-full"><button class="button" id="sb-start" type="button">Continue with guided questions</button><span id="sb-status" role="status" aria-live="polite">Nothing changes on Discord until you explicitly approve the final plan.</span></div>
        </div>
        <section id="sb-question-panel" class="sb-panel" hidden></section>
        <section id="sb-plan-panel" class="sb-panel" hidden></section>
        <section id="sb-report-panel" class="sb-panel" hidden></section>
        <section id="sb-wait-puzzle" class="sb-wait-puzzle" hidden role="dialog" aria-modal="true" aria-labelledby="sb-wait-title">
          <div class="sb-wait-card">
            <div class="sb-wait-top"><span class="eyebrow">A LITTLE CHESS BREAK</span><button type="button" class="sb-wait-close" data-keep-enabled data-action="puzzle-close" aria-label="Hide chess puzzle">×</button></div>
            <div class="sb-wait-heading"><h3 id="sb-wait-title">Still thinking…</h3><span id="sb-wait-elapsed" class="sb-wait-elapsed" aria-live="off">Elapsed: 00:30</span></div>
            <p id="sb-puzzle-prompt" class="sb-puzzle-prompt"></p>
            <div id="sb-puzzle-board" class="sb-puzzle-board" role="group" aria-label="Interactive chess puzzle board"></div>
            <div class="sb-puzzle-footer"><span id="sb-puzzle-feedback" aria-live="polite">Select the side-to-move piece, then its destination.</span><button type="button" class="button secondary" data-keep-enabled data-action="puzzle-next">Next puzzle</button></div>
            <p class="sb-wait-note">The server builder is still working in the background. This puzzle won't interrupt or restart it.</p>
          </div>
        </section>
        <div class="sb-footnote">Requires Discord Administrator permission. This builder creates roles, categories, channels and permissions, then applies the selected built-in Coffee Shop system toggles and refreshes this server’s slash commands. It does not install external bots or change server-wide Discord verification settings, integrations or messages. Discord does not support custom installed fonts; the builder uses supported Unicode styling and emoji. Replacement deletes are irreversible, and partial results are reported honestly.</div>
      </div>`;
    root.addEventListener("click", handleClick);
    root.addEventListener("change", handleChange);
    window.addEventListener("dashboard:server-changed", syncSelectedGuild);
    syncSelectedGuild();
  }

  function updateStartModeUI() {
    const path = document.getElementById("sb-start-method")?.value || "guided";
    const templateField = document.getElementById("sb-template-field");
    const startButton = document.getElementById("sb-start");
    if (templateField) templateField.hidden = path !== "templates";
    if (startButton) startButton.textContent = path === "guided" ? "Continue with guided questions"
      : path === "templates" ? "Generate from template" : "Auto-build my server";
    state.builderPath = path;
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
    if (event.target.id === "sb-start-method") {
      resetBuilder();
      state.builderPath = event.target.value;
      updateStartModeUI();
    }
    if (event.target.id === "sb-template") {
      const template = BUILDER_TEMPLATES.find((item) => item.id === event.target.value);
      if (state.answers.length || state.sessionId) resetBuilder();
      if (template) {
        document.getElementById("sb-description").value = template.description;
        state.description = template.description;
      }
    }
    if (event.target.id === "sb-description") {
      if (state.answers.length || state.sessionId) resetBuilder();
      state.description = event.target.value.trim();
    }
  }

  async function handleClick(event) {
    const squareButton = event.target?.closest?.("button[data-puzzle-square]");
    if (squareButton) {
      event.preventDefault();
      handlePuzzleSquare(squareButton.dataset.puzzleSquare);
      return;
    }
    const button = event.target?.closest?.("button[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "puzzle-next") { event.preventDefault(); nextPuzzle(); return; }
    if (action === "puzzle-close") { event.preventDefault(); document.getElementById("sb-wait-puzzle").hidden = true; return; }
    if (state.busy && !action.startsWith("puzzle-")) return;
    event.preventDefault();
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
    state.builderPath = document.getElementById("sb-start-method")?.value || "guided";
    if (!state.guildId) return setStatus("Choose a Discord server first.", "warning");
    if (state.builderPath === "templates" && !document.getElementById("sb-template")?.value) return setStatus("Choose a server template first.", "warning");
    if (!state.description) return setStatus("Describe the community you want to build first.", "warning");
    state.answers = [];
    state.sessionId = "";
    state.approvalId = "";
    state.executionState = "";
    state.confirmingApply = false;
    state.plan = null;
    state.report = null;
    document.getElementById("sb-question-panel").hidden = true;
    document.getElementById("sb-plan-panel").hidden = true;
    document.getElementById("sb-report-panel").hidden = true;
    setBusy(true);
    setStatus(state.builderPath === "guided" ? "Thinking through the server structure…" : "Designing your server from the prompt…");
    try {
      if (state.builderPath === "guided") await askNextQuestion();
      else await generatePlan();
    } catch (error) {
      setStatus(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function askNextQuestion() {
    const data = await runWithWaitPuzzle(() => retryTemporaryRequest(() => api("question", {
      guildId: state.guildId, mode: state.mode,
      description: state.description, answers: state.answers
    })));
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
    setStatus("Question ready — choose an answer to continue.", "success");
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
      const data = await runWithWaitPuzzle(() => retryTemporaryRequest(() => api("plan", {
        guildId: state.guildId, mode: state.mode,
        description: state.description, answers: state.answers
      })));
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
      <section class="sb-permission-detail"><h4>Server identity</h4>${plan.serverIdentity ? `${plan.serverIdentity.name ? `Proposed name: <strong>${escapeHtml(plan.serverIdentity.name)}</strong>` : "Current server name will be preserved."}<br>${plan.serverIdentity.avatarUrl ? `Proposed avatar:<br><img src="${escapeHtml(plan.serverIdentity.avatarUrl)}" alt="Proposed server avatar" style="width:88px;height:88px;object-fit:cover;border-radius:18px">` : "Current server avatar will be preserved."}` : "The current server name and avatar will both be preserved."}</section>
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
      <section class="sb-permission-detail"><h4>Built-in Coffee Shop systems</h4><p>${systemsPreview}</p><small>These switches will be applied to this server and its slash commands refreshed when you approve the plan. ${systemsApplyNote}</small></section>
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
    state.confirmingApply = false;
    ["sb-mode", "sb-start-method", "sb-template", "sb-description"].forEach((id) => { const field = document.getElementById(id); if (field) field.disabled = false; });
    updateStartModeUI();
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
