# AI Discord Server Builder — Design Specification

**Status:** Approved by the product owner on 2026-12-06  
**Repository:** `elyaginnings-cell/Bot-Website` (dashboard integration) and `elyaginnings-cell/Discord-Bot` (execution engine)  
**Architecture choice:** Dedicated Server Builder engine in the bot, exposed to the existing dashboard through authenticated APIs.

## 1. Product goal

Add a website-only AI Server Builder to the existing Discord bot dashboard. It helps an authorized server administrator create a new Discord server structure or replace an existing server structure from a natural-language description. The AI infers the roles, hierarchy, categories, channels, permissions, and visual naming style; the user should not have to design those elements manually.

## 2. User journey

1. The user opens Server Builder in the existing dashboard and selects a Discord server.
2. The server selector exposes only guilds for which the logged-in Discord user currently has the Discord **Administrator** permission. The builder backend independently rechecks this authorization on every operation.
3. The user describes the community and desired features in ordinary language. Optional templates may be used as starting points, but are not required.
4. The AI asks relevant follow-up questions **one at a time**, adapting each question to prior answers and skipping irrelevant questions. Questions may use multiple-choice options, and a free-text field remains available for requirements not covered by those options.
5. The AI generates a structured proposal containing role names, colors, hierarchy, categories, channels, channel types, permission rules, and visual naming conventions.
6. The dashboard displays an interactive Discord-like preview. Users can inspect roles, channels, role permissions, channel permission overwrites, and the proposed changes. Users may request conversational adjustments and regenerate the proposal.
7. For an existing server, the preview identifies creations, modifications/moves, and deletions. It also proposes mappings from old roles to new roles. The administrator can review and edit these mappings before approval.
8. The user receives an explicit final confirmation showing the exact plan and destructive scope. No Discord changes occur before this approval.
9. The bot validates and executes the approved plan, then returns an operation report that distinguishes completed, failed, skipped, and unresolved actions.

## 3. New-server and rebuild behavior

- **New server:** Generate the structure from an empty baseline.
- **Existing server:** The product is intended for a clean-slate rebuild of the server's structure, not merely additive setup.
- Preserve existing member role assignments wherever possible. The AI may suggest old-role-to-new-role mappings, but the administrator must review and approve those mappings before execution.
- Assignments that cannot be mapped must be shown before final approval. The user must be able to choose a clean-slate outcome for those unmatched assignments or revise the mapping.
- Existing Discord-managed/integration roles and protected system resources must not be deleted or modified.
- The builder must not imply that all server content (messages, members, integrations, settings, or bots) is being reset. The exact supported replacement scope must be explicit in the preview.

## 4. AI interaction and styling

- AI-first generation: infer a complete, coherent structure from the user's description.
- Templates are optional presets and may be customized through the same conversation.
- Ask one adaptive question at a time; each question can present choices and allow a free-text answer.
- Example preference areas include role appearance, role colors, emojis, decorative category/channel names, verification, welcome/information channels, and private role-gated areas.
- Discord does not support arbitrary per-role or per-channel font files. “Custom fonts” should be represented only through supported Unicode-styled text where valid; explain limitations and provide a normal-text fallback. Emoji and Unicode choices must respect Discord naming limits.
- Never ask every user the same fixed questionnaire when the description already supplies the information.

## 5. Preview and approval

The preview must expose:
- Role list, hierarchy/order, names, colors, and permissions.
- Category/channel tree, channel types, names, and channel-level permission overwrites.
- Which roles can view, send, manage messages, manage channels, and access private areas.
- Existing custom roles/channels/categories to be removed and proposed new/changed resources.
- Old-to-new role mappings, including unmatched roles and assignment consequences.
- A readable summary of creates, edits/moves, and deletions.

The user can request changes until satisfied. Final approval is an explicit action bound to the exact validated plan/version being previewed; changes after preview invalidate that approval and require a new confirmation.

## 6. Authorization and execution safety

- Dashboard OAuth identity is the source for the human user's guild membership and permissions. The builder requires the Discord **Administrator** permission; Manage Guild alone is insufficient.
- Revalidate the user's Discord OAuth token and current guild Administrator permission for every builder API operation. Do not rely on frontend filtering or a previously cached authorization decision.
- The bot independently verifies it is in the guild, is ready, and has the Discord permissions and role hierarchy required for each operation.
- Authenticate dashboard-to-bot requests with the existing dashboard/bot shared-secret convention; missing configured secrets must fail closed for builder routes.
- AI output is untrusted proposal data. Validate it against a strict, versioned schema and allowlisted Discord operations before execution. Never execute arbitrary AI-generated code, commands, URLs, or permission bitfields.
- Use explicit allow/deny permission rules. Never grant Administrator merely because a role is named owner, admin, moderator, or similar. Any elevated permission requires explicit user intent and a visible preview; Administrator is not granted by generated defaults.
- Respect @everyone, managed roles, roles above the bot, Discord permission dependencies, channel/role limits, and API constraints.
- Do not delete or edit roles the bot cannot manage. Detect all blockers before the destructive phase.
- Execute in a deterministic order with preflight validation and a recorded operation log. If an API operation fails, stop dependent operations, report partial completion accurately, and do not claim full success. Define compensating/rollback behavior for safely reversible operations; destructive Discord deletions may not be fully reversible and must be clearly identified before approval.
- Never claim rollback or completion unless verified by Discord API results.

## 7. Architecture

### Dashboard frontend (Bot-Website)
Owns the Server Builder page, server selection, AI conversation UI, multiple-choice/free-text interaction, preview, role mapping editor, and final approval UI.

### Dashboard API (Bot-Website)
Owns authenticated session handling, Discord OAuth guild authorization, strict Administrator rechecks, builder-session lifecycle, request validation, and authenticated communication with the bot. Existing general-purpose guild listing behavior should not be broadened or silently changed; builder-specific authorization must be strict.

### Dedicated Server Builder engine (Discord-Bot)
A new isolated subsystem owns the versioned plan schema, AI-assisted question/plan generation, validation, Discord preflight, role assignment migration, ordered execution, and execution reporting. It should reuse safe low-level Discord.js helpers where appropriate, but must not route full rebuilds through the existing free-form operator executor.

### Persistence
Persist builder sessions, conversation state, validated plan revisions, explicit approval state, and execution operation logs using the project's existing PostgreSQL conventions where appropriate. Do not store Discord OAuth access tokens in builder records. Store only the minimum identifiers and state needed to resume/audit the workflow.

## 8. Explicit non-goals

- No Discord slash command or in-Discord builder interface.
- No arbitrary AI-generated code execution.
- No automatic Administrator grants.
- No silent destructive changes.
- No promise to migrate messages, member history, integrations, or server settings unless separately specified and supported.
- No arbitrary font uploads or font installation in Discord.

## 9. Acceptance criteria

1. The builder is available from the existing dashboard website.
2. A user with Administrator can select an authorized guild; a user with only Manage Guild cannot access builder data or operations, even by direct API calls.
3. A user whose Administrator permission is revoked mid-session is denied on the next builder operation.
4. The AI can infer a complete structured proposal from a plain-language description.
5. Follow-up questions are asked one at a time, adapt to prior answers, support multiple-choice answers, and always allow free text.
6. The proposal can be previewed and revised without changing Discord.
7. The preview exposes roles, hierarchy, channels, permission rules, replacement scope, and role-migration mappings.
8. Existing member role assignments are preserved when the administrator approves a valid old-to-new role mapping.
9. The final approval is tied to the exact plan revision; a changed plan requires renewed approval.
10. The bot refuses execution when bot permissions, role hierarchy, managed-resource constraints, or schema validation fail.
11. Execution results distinguish full success from partial success and failure.
12. Automated tests cover authorization, schema validation, role mapping, approval invalidation, preflight blockers, ordered execution, and partial failure reporting.

## 10. Product decisions retained for implementation review

- The exact list of Discord resources included in “replace existing structure” must be enumerated in the preview and implementation; the design currently covers roles, categories, channels, and their permissions, not messages, members, integrations, or server-wide settings.
- The user-facing policy for unmatched member role assignments must be finalized in the preview interaction. The design requires disclosure and administrator choice before approval.
- The exact reversible-operation compensation strategy must be chosen based on the Discord API's actual capabilities; irreversible deletions must be delayed until dependent migration steps have succeeded wherever possible.
