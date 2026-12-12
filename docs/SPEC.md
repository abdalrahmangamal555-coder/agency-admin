# Agency Admin — build spec (Prompts 2–10, Cloudflare edition)

Source: the user's "Base44 Rebuild Pack". Every "Base44" mention maps to Cloudflare (Workers + Hono + D1 + KV). No R2 (not enabled) — store images in KV.
Reply to the user in Arabic. Build in order; commit + push after each prompt (Workers Builds auto-deploys, runs `npm run cf:deploy` = remote D1 migrations + deploy).

## Global rules
- GRACEFUL DEGRADATION for every AI/API feature: show the section, with message "This tool will be available once you connect your API key" + expandable "Here's how" box pointing to Settings. Works automatically once key is added.
- LONG vs SHORT: video ≥ 4 minutes = long-form; < 4 min = short-form. Never use the Shorts tab as the definition. Collect short-form data but classify by the 4-minute rule.
- Design: Apple visionOS liquid glass (already in src/styles.css). Accents: green paid/connected, orange pending, red overdue/error.

## Prompt 2 — Clients + AI channel analysis
- Clients list: searchable/filterable; shows channel thumbnail, name, plan type, current production stage (color pill), MRR contribution (monthlyFee).
- "Add Client" modal: paste YouTube channel URL → AI analyzes channel and auto-populates channelSummary, content style analysis, offers, contentStrategy recommendations, growth opportunities. Plan details set in same modal.
- Edit mode on list: edit client, delete churned clients.
- Plan types: TEAM_ONLY, PERSONAL_INVOLVED, CUSTOM (number wheel/stepper for monthly fee, step 1000 up to 20000, free-text label e.g. "$3000 — only ideation and channel management"). Client details + fee editable any time.
- Client detail page: overview card (channel info + AI summary); Strategy section = one-sentence bullets ("change X to Y"), click bullet expands full reasoning; production pipeline tracker WAITING_FOR_FOOTAGE → FILMING → EDITING_SHORT_FORM → EDITING_LONG_FORM → DESIGNING_THUMBNAIL → IN_REVIEW → UPLOADING → PUBLISHED from ClientProgress; assigned team members; payment history + upcoming; performance metrics (if analytics); notes.
- "Refresh Analysis": re-analyze, pull latest uploads (not cached ones).

## Prompt 3 — Money (single source of truth from Client/Payment/TeamMember)
- Cards: total revenue, current MRR (sum active monthlyFee), projected annual revenue.
- MRR breakdown: each active client, plan type, monthly fee, setup-fee status (paid/outstanding).
- Payment tracker table: client, amount, due date, status Paid/Pending/Overdue, button mark paid (sets paidDate, flips status).
- Cost tracking: client TeamMember costs → profit margin per client and overall.
- Charts: MRR growth over time, revenue vs costs, payment collection rate.

## Prompt 4 — Ideation (ChatGPT/Grok style)
- Empty state: centered greeting + glass input bar. Thread auto-created on first message.
- Thread list in collapsible panel on the RIGHT. Searchable, optionally tagged to a client.
- Persist IdeationThread/IdeationMessage; full history sent each message.
- Shift+Enter newline, Enter sends.
- System prompt: "You are an expert content strategist specializing in personal-brand growth on YouTube and social media. You help ideate video titles, thumbnail concepts, content angles, hooks, and growth strategies. You remember everything in this thread and build on previous insights. When given a YouTube URL, analyze its content strategy and extract learnings."
- Agent can look things up (web search/fetch) and read the app's Client database.
- Channel video analysis for ideation: long-form only (4-min rule).
- Uses global VIDEO knowledge (Prompt 6), not client-specific.

## Prompt 5 — Thumbnails (chat + inline image generation)
- Chat view, glass input pinned bottom, placeholder "Describe a thumbnail or paste a video topic..."
- Client selector pill top-right (every generation tagged to a client).
- Collapsible session panel on RIGHT, sessions grouped by client, searchable. Persist ThumbnailSession/ThumbnailMessage.
- Flow: user bubble → send msg + THUMBNAIL_GLOBAL knowledge + history to AI → AI bubble explaining creative direction and why → simultaneously generate image via backend calling Higgsfield (model nano-banana-pro, aspect_ratio 16:9, resolution 4K) with stored Higgsfield key + secret; shimmer placeholder while generating; render image bubble.
- Under each image: Regenerate, Try 3 variations (inline horizontal carousel), Download, Rate 1–5 stars, Add text overlay.
- Text overlay: canvas editor over image — add bold text, font/size/color, drag to position, save composite.
- Contextual conversation ("make background darker", etc.). Save image URLs + ratings to DB so AI remembers what worked.
- No Higgsfield key → chat usable, show "connect your API key / Here's how".

## Prompt 6 — AI Training (Settings)
- Two training chats (Ideation-style layout): "Thumbnail Training" and "Video & Ideation Training".
- User pastes examples/principles; AI confirms and restates extracted principle. Each exchange saved as KnowledgeEntry (THUMBNAIL_GLOBAL / VIDEO_GLOBAL) with userInput, learnedPrinciple, timestamp.
- "View Current Knowledge": AI summarizes all entries for the scope grouped by topic (composition, color theory, text rules, emotional triggers, etc.).
- "Reset Knowledge" with confirmation modal clears that scope.
- Very large inputs (tens of thousands of lines) must be stored and retrievable.
- INJECTION: every Ideation call prepends all VIDEO_GLOBAL knowledge to system prompt; every Thumbnail call prepends THUMBNAIL_GLOBAL. Thumbnail system prompt also: explain creative direction based on training, then produce an optimized nano-banana-pro prompt targeting 16:9, 4K, bold/readable at small sizes, high contrast, emotionally compelling.

## Prompt 7 — Per-client Suggested Titles & Ideas
- On client detail page. Long-form only.
- Suggested Titles: for each of the client's last 5 long-form uploads, 3 alternative titles (15 total, grouped by original video).
- Suggested Ideas: fresh long-form ideas tailored to client.
- Results persist; only regenerate on explicit "Regenerate".
- Per-client training chat/critique box under each tool → KnowledgeEntry CLIENT_TITLES / CLIENT_IDEAS for that client. Tools read global VIDEO knowledge + that client's knowledge.

## Prompt 8 — Analytics
- Field to connect a YouTube channel by URL or channel ID.
- Per-client dashboard: subscribers, total views, views-over-time chart, top videos, average CTR, watch-time trends from AnalyticsSnapshot.
- All-clients comparison view + per-client view (same layout).
- Pull via YouTube Data API v3 with stored key; store each pull as AnalyticsSnapshot. No key → manual data entry + "connect your API key / Here's how".
- Same glass cards/charts as Money.

## Prompt 9 — Calendar, Dashboard, Team, Leads, Onboarding
- CALENDAR: monthly calendar marking when to collect each payment, from whom, how much. Click client name on a payment day toggles GREEN (collected) and "cash collected" total at top increases.
- DASHBOARD: top cards total MRR, total clients, revenue this month, outstanding payments. Glass card per client with production stage pill. BOTTOM: "Daily Objectives" to-do list, pre-seeded with rule: full refund if client doesn't see a views increase in first 30 days — track each active client's day-count toward 30, flag those approaching. NO upcoming payments widget.
- TEAM: lane per client; members show role + monthly cost (no email). Total team cost per client. Capacity tracker: how many clients each editor/manager handles, flag overloaded.
- LEADS: prospects with status To Contact → Contacted → In Talks → Closed/Lost; upfront cash + monthly recurring fields; pipeline totals for each.
- ONBOARDING: general written guide on how to onboard a new client (not a per-client checklist). Downloadable client agreement document with download button.

## Prompt 10 — Integrations, setup guides, team logins, Discord agent
- Settings Integrations card grid: Claude/AI API, Higgsfield, YouTube Data API, Discord bot, Notion (optional). Icon, name, status badge (green Connected / gray Not configured / red Error), last-tested time, buttons Setup Guide / Test / Disconnect (confirm). Keys in AppSetting. Inputs save reliably and stay populated.
- Reusable SetupGuide slide-over: numbered steps, click-to-copy code blocks, completion checklist, estimated-time badge, "Test Connection" that really verifies. Guides: Claude (~2 min, "set this up first — it powers ideation, thumbnails, channel analysis, and the Discord agent"), Higgsfield key+secret (~3 min), Discord bot with MESSAGE CONTENT INTENT + read-only perms (~5 min), YouTube Data API v3 key (~5 min), Notion token (~4 min, optional).
- First launch with nothing configured: full-screen "Welcome to Agency Admin" modal listing integrations in order (Claude = Required, Higgsfield, YouTube, Discord, Notion), "Get Started" opens Claude guide, "Skip for now".
- On any tab whose integration isn't configured: small banner "This feature requires [Integration] to be configured. Set it up now →".
- TEAM ACCESS: login so team can access from anywhere. Team management area to create logins and view login list. "Super Admin Access" button on login screen: asks password; correct password grants full owner access. Password set in Settings (not hard-coded).
- DISCORD AGENT: scheduled ~every 30 min (Cron Trigger), reads recent messages from each connected Discord server (read-only, never sends). Match server NAME to client name. For each matched client send messages to AI: "Based on these team Discord messages, determine the current production stage for this client. Stages: WAITING_FOR_FOOTAGE, FILMING, EDITING_SHORT_FORM, EDITING_LONG_FORM, DESIGNING_THUMBNAIL, IN_REVIEW, UPLOADING, PUBLISHED. Return only the stage name and brief reasoning." Write ClientProgress (source AI_DISCORD); can move to ANY stage. UI notes it's read-only and runs every ~30 minutes.
