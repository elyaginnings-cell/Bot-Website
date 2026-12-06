# AI Discord Server Builder Implementation Plan

> **For agentic workers:** Use the host's available task-by-task implementation workflow. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a website-only AI Discord Server Builder that safely generates, previews, approves, and executes new or replacement server structures while preserving reviewed member role assignments.

**Architecture:** The dashboard owns the guided conversation, plan preview, role-mapping review, and explicit approval. A dedicated `systems/serverBuilder` subsystem in the Discord bot owns AI planning, schema validation, preflight, migration, execution, and reporting; the dashboard calls it through authenticated HTTP endpoints and independently revalidates the user's Discord Administrator permission for each request.

**Tech Stack:** Dashboard: Node.js 24, ESM, Vercel-style API routes, browser JavaScript/CSS. Bot: Node.js, CommonJS, discord.js 14.21, existing AI provider service, PostgreSQL via `utils/db.js`. Tests: Node built-in `node:test`.

## Global Constraints

- Website-only; no slash command or in-Discord builder.
- Only a currently verified Discord Administrator may access builder data or perform builder actions. Manage Guild alone is insufficient.
- Revalidate the user's Discord OAuth token and Administrator permission on every dashboard builder API request; frontend filtering is not authorization.
- The bot independently validates guild availability, its own permissions, role hierarchy, Discord resource limits, and managed-resource restrictions.
- AI output is proposal data only. Strictly validate a versioned schema and allowlisted operations; never execute arbitrary model output.
- Do not grant Administrator by default or infer elevated permissions from role names.
- No server changes before explicit approval of the exact plan revision shown in the preview.
- Existing member role assignments should be preserved through administrator-reviewed old-role-to-new-role mappings. Unmatched assignments and consequences must be visible before approval.
- Existing managed/integration roles, @everyone, roles above the bot, and protected Discord resources must not be deleted or modified.
- Preview and report must distinguish create, update/move, delete, skipped, failed, and unresolved operations. Do not claim full success after partial execution.
- The builder's replacement scope is roles, categories, channels, and their permissions. It does not reset messages, members, integrations, bots, or server-wide settings.
- Discord does not support arbitrary installed fonts for role/channel names. Offer supported Unicode styling and emoji with plain-text fallback.
- Builder-to-bot requests fail closed if the shared secret is missing or invalid. OAuth tokens are not persisted in builder session records.
- Keep the existing general-purpose dashboard guild-access behavior unchanged; enforce strict Administrator checks specifically on builder routes.

---

### Task 1: Dedicated bot builder core and validated plan contract

**Files:**
- Create: `systems/serverBuilder/schema.js`
- Create: `systems/serverBuilder/planner.js`
- Create: `systems/serverBuilder/validation.js`
- Create: `systems/serverBuilder/index.js`
- Test: `systems/serverBuilder/schema.test.js`
- Test: `systems/serverBuilder/validation.test.js`

**Interfaces:**
- `schema.js` exports `PLAN_VERSION`, `validatePlanShape(input)`, and the documented plan object contract.
- `planner.js` exports `generateQuestion({ description, answers, guildSnapshot })` and `generatePlan({ description, answers, guildSnapshot })`; both call the existing AI provider and parse JSON responses.
- `validation.js` exports `validatePlan(plan, guildSnapshot)`, returning `{ ok: true, plan }` or `{ ok: false, errors }`.
- `index.js` exports the public builder service functions and keeps internal planner/validation modules isolated from other AI operator paths.

- [ ] **Step 1: Add focused failing tests**

Test a valid plan containing roles, ordered categories/channels, explicit permission allow/deny lists, role mappings, and replacement summary. Test rejection of unknown operation types, unsupported permission names, duplicate identifiers, invalid channel types, attempts to grant Administrator implicitly, malformed mapping targets, and unsupported plan versions. Test that AI text wrapped around JSON or invalid JSON is rejected with a safe error rather than executed.

- [ ] **Step 2: Verify the relevant failure**

Run: `node --test systems/serverBuilder/schema.test.js systems/serverBuilder/validation.test.js`

Expected: tests fail because the builder contract and validators do not exist.

- [ ] **Step 3: Implement the minimum behavior**

Define a versioned JSON contract for roles, role permissions, categories, channels, channel overwrites, old-to-new role mapping proposals, and replacement operations. Permission names must be selected from discord.js `PermissionFlagsBits` keys; the contract must represent explicit allow and deny lists instead of raw bitfields. Reject unknown fields/operations and unsafe permission combinations. Planner prompts must request one adaptive question at a time, with answer choices plus a free-text path; planning output must be JSON-only and treated as untrusted. Use the existing AI service's exported generation interface after verifying its export name in the source. Include the guild snapshot as context without exposing secrets or OAuth tokens.

- [ ] **Step 4: Verify the focused pass**

Run: `node --test systems/serverBuilder/schema.test.js systems/serverBuilder/validation.test.js`

Expected: valid plan fixtures pass; invalid and unsafe fixtures are rejected with actionable validation errors.

- [ ] **Step 5: Run the affected integration check**

Run: `node --test`

Expected: all bot tests pass, including existing operator tests.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add systems/serverBuilder/schema.js systems/serverBuilder/planner.js systems/serverBuilder/validation.js systems/serverBuilder/index.js systems/serverBuilder/schema.test.js systems/serverBuilder/validation.test.js
git commit -m "feat: add validated server builder planning core"
```

### Task 2: Bot preflight, role migration, execution, and authenticated API

**Files:**
- Create: `systems/serverBuilder/preflight.js`
- Create: `systems/serverBuilder/roleMigration.js`
- Create: `systems/serverBuilder/executor.js`
- Create: `systems/serverBuilder/http.js`
- Modify: `utils/dashboardHttpPatch.js`
- Test: `systems/serverBuilder/preflight.test.js`
- Test: `systems/serverBuilder/roleMigration.test.js`
- Test: `systems/serverBuilder/executor.test.js`

**Interfaces:**
- `preflight.js` exports `buildGuildSnapshot(guild)` and `validateExecutionReadiness(guild, plan)`.
- `roleMigration.js` exports `proposeRoleMappings(existingRoles, proposedRoles)` and `validateRoleMappings(mappings, existingRoles, proposedRoles)`.
- `executor.js` exports `executeApprovedPlan({ client, guildId, plan, approvalId })`.
- `http.js` exports `handleServerBuilderRequest({ method, pathname, headers, body })`; route results use `{ status, body }`.
- The HTTP patch mounts `/api/server-builder/*` and retains the existing dashboard shared-secret authentication convention.

- [ ] **Step 1: Add focused failing tests**

Use mocked guild, member, role, and channel managers to test missing Manage Roles/Manage Channels/Manage Permissions, bot role below/above target roles, managed roles, @everyone protection, deleted or inaccessible channels, invalid overwrite targets, and resource limits. Test mapping suggestions by normalized role name and permission similarity, administrator correction of mappings, duplicate mapping rejection, and unmatched-role reporting. Test execution ordering: create new roles, create channels/categories and permissions, transfer member assignments, verify migrated assignments, then delete only eligible obsolete custom roles. Test that a failure blocks dependent destructive operations and the result reports completed/failed/skipped actions accurately.

- [ ] **Step 2: Verify the relevant failure**

Run: `node --test systems/serverBuilder/preflight.test.js systems/serverBuilder/roleMigration.test.js systems/serverBuilder/executor.test.js`

Expected: tests fail because preflight, migration, executor, and builder HTTP routing are not implemented.

- [ ] **Step 3: Implement the minimum behavior**

Build a live guild snapshot from Discord.js caches/fetches. Preflight all required permissions and hierarchy before destructive work. Exclude managed roles and @everyone from mutation. Generate role mapping suggestions but require explicit reviewed mappings in the approved plan; preserve member assignments by adding the new role, fetching/verifying the member's resulting roles, and only then removing the old role. Delay irreversible deletions until dependent work has succeeded. Execute only validated allowlisted operations. Return per-operation status and do not claim rollback for irreversible deletions. Persist builder sessions, plan revisions, approval state, and operation logs using the bot's existing PostgreSQL pool; never persist OAuth bearer tokens. Require a non-empty matching shared secret and fail closed when the secret is unset.

- [ ] **Step 4: Verify the focused pass**

Run: `node --test systems/serverBuilder/preflight.test.js systems/serverBuilder/roleMigration.test.js systems/serverBuilder/executor.test.js`

Expected: preflight blocks unsafe guild states; mappings preserve assignments in mocks; injected API failures produce partial reports and prevent later destructive steps.

- [ ] **Step 5: Run the affected integration check**

Run: `node --test`

Expected: all bot tests pass; HTTP route tests confirm unauthorized requests are rejected and builder endpoints do not interfere with existing dashboard routes.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add systems/serverBuilder utils/dashboardHttpPatch.js
git commit -m "feat: add safe server builder execution API"
```

### Task 3: Dashboard API with per-request Administrator authorization

**Files:**
- Create: `api/server-builder.js`
- Create: `lib/serverBuilderAuth.js`
- Test: `api/server-builder.test.js`
- Test: `lib/serverBuilderAuth.test.js`

**Interfaces:**
- `serverBuilderAuth.js` exports `requireBuilderAdministrator(req, guildId)`; it loads the customer session and performs a fresh Discord OAuth `/users/@me/guilds` lookup, requiring the Administrator permission bit for the requested guild.
- `api/server-builder.js` exposes builder actions for list/select guild, begin/resume session, ask next question, submit answer, generate/update plan, fetch preview, and approve/execute the exact plan revision. It forwards validated requests to the bot API using the configured shared secret.

- [ ] **Step 1: Add focused failing tests**

Test a user with Administrator allowed, a user with only Manage Guild denied, a user whose permission is revoked between requests denied, expired/missing OAuth token denied, non-member guild denied, malformed guild IDs rejected, missing shared secret rejected, and approval rejected if the plan revision differs from the previewed revision. Verify the existing customer/staff/owner account rules do not bypass the Discord Administrator requirement for this builder.

- [ ] **Step 2: Verify the relevant failure**

Run: `node --test api/server-builder.test.js lib/serverBuilderAuth.test.js`

Expected: tests fail because the dedicated authorization helper and builder API route do not exist.

- [ ] **Step 3: Implement the minimum behavior**

Use the existing `requireCustomerAccount` and `readSession` conventions, but do not use `requireManagedGuild` because it permits Manage Guild and staff bypasses. Fetch Discord guild permissions fresh for every operation and require the Administrator bit. Handle Discord 401/429/5xx as fail-closed errors with appropriate status and user-facing messages. Validate action names and body sizes, pass only required identifiers and payloads to the bot, and bind approval to an immutable plan revision/hash. Keep OAuth tokens only in the existing encrypted session flow; do not forward them to or store them in the bot.

- [ ] **Step 4: Verify the focused pass**

Run: `node --test api/server-builder.test.js lib/serverBuilderAuth.test.js`

Expected: Administrator-only access and plan-revision checks pass, while Manage Guild-only and revoked-permission cases fail closed.

- [ ] **Step 5: Run the affected integration check**

Run: `node --test`

Expected: all dashboard tests pass; existing guild, channels, and user routes retain their prior behavior.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add api/server-builder.js lib/serverBuilderAuth.js api/server-builder.test.js lib/serverBuilderAuth.test.js
git commit -m "feat: add administrator-gated server builder API"
```

### Task 4: Dashboard builder interface, interactive preview, and end-to-end verification

**Files:**
- Create: `server-builder.js`
- Create: `server-builder.css`
- Modify: `dashboard.html`
- Test: `server-builder.test.js` (browser-independent rendering/state helpers where practical)

**Interfaces:**
- The dashboard UI calls `/api/server-builder` with the selected guild and action payloads; it never calls the bot API directly.
- The builder page exposes UI state for current session, one-at-a-time question, answer options/free text, current plan revision, role mapping review, preview, and execution report.

- [ ] **Step 1: Add focused failing tests**

Test question rendering with multiple-choice plus free text, custom free-text answers, next-question progression, plan revision replacement, stale approval invalidation, role-mapping review display, and partial execution report display. Confirm no execution request is sent until the user explicitly confirms.

- [ ] **Step 2: Verify the relevant failure**

Run: `node --test server-builder.test.js`

Expected: tests fail because the builder UI/state module does not exist.

- [ ] **Step 3: Implement the minimum behavior**

Add a dashboard navigation entry and page section. Build a responsive guided interface that asks one question at a time, renders model-supplied choices, always provides free text, and shows optional template/description entry. Render a Discord-like tree preview with inspectable roles, hierarchy, channels, permission allow/deny details, old-to-new role mapping controls, and create/update/delete summary. Support conversational plan adjustments. The final confirmation must name the selected guild and destructive scope, and execute only the currently displayed plan revision. Show per-operation results and explicit partial-success messaging. Use Unicode styling and emoji where supported; explain unsupported arbitrary fonts with a plain-text fallback.

- [ ] **Step 4: Verify the focused pass**

Run: `node --test server-builder.test.js`

Expected: UI state and rendering helpers pass; approval cannot be triggered by question/preview interactions.

- [ ] **Step 5: Run affected integration checks**

Run dashboard: `node --test`  
Run bot: `node --test`

Expected: both repositories' test suites pass. Perform a manual staging test with a test Discord guild: verify Administrator vs Manage Guild access, question flow, plan generation, preview-only revisions, role mapping, explicit approval, bot preflight rejection, successful execution, and injected partial failure. Do not run destructive tests against a production guild.

- [ ] **Step 6: Commit the passing deliverable**

```bash
git add dashboard.html server-builder.js server-builder.css server-builder.test.js
git commit -m "feat: add AI server builder dashboard experience"
```

---

## Unresolved externally observable decisions

1. **Unmatched role assignments:** Before final approval, the interface must offer the administrator an explicit choice for each unmatched existing role: leave it untouched (and therefore do not complete a clean-slate removal of that role) or remove it and its member assignments. The design requires this choice but the default selection is intentionally not predetermined.
2. **Irreversible deletion behavior:** The executor should delay role/channel/category deletion until all possible dependent operations and verification have succeeded. Discord does not offer a general rollback for deleted resources; the final confirmation must state this limitation and the implementation must report any partially completed rebuild.
3. **AI model/provider availability:** If the existing AI provider is unconfigured or unavailable, the builder should return a clear unavailable state rather than silently substituting a static template as though it were AI-generated.
