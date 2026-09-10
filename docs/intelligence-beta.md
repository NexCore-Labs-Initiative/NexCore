# NexCore Intelligence Beta

The existing English/Arabic pages share a small vanilla-JavaScript search engine and controller. Search is explicit (submit or select a capability), with no requests on page load and no automatic Gemini calls. NexCore navigation is resolved locally. Related actions are deterministic suggestions, not ML recommendations.

## Public discovery

`GET /api/ai?discover=1&q=...&locale=en&filter=all` returns `{ intent, results, sources, aiSuggested, mode }`. Filters: `all`, `study`, `project`, `explore`. Queries are limited to 500 characters and results to 12. An existing per-IP limiter protects the route.

- Static knowledge is curated from existing NexCore pages in `assets/js/intelligence-core.js`; update it when those pages change.
- Projects use a dedicated anonymous Supabase client, existing RLS, `published=true`, and only `name,slug,card_description,category,published`. A normalized keyword query selects up to 60 recent candidates, then scores them locally. This is a bounded Beta search, not an exhaustive export.
- Study Hub publishes its approved catalogue at `https://nexcore-study-hub.vercel.app/assets/data/catalogue.json`. The adapter searches course codes/titles, resource titles/descriptions and bilingual topics. Links open Study Hub's supported `q` filter. It does not ingest applicants, submissions or contributor details.
- Public feed reads are cached for five minutes; project queries for one minute, with concurrent identical reads deduplicated. Cache maps are bounded. Failed reads are not cached internally. Each source reports unavailable/empty independently; local links remain usable if the entire endpoint fails.

On 2026-09-08 the live anonymous project query succeeded (two published projects). The Study Hub feed was reachable but contained zero courses and resources. Do not add invented resources to hide this; populate the source catalogue through Study Hub's existing publishing process.

## Optional generation

`POST /api/ai?chat=1` accepts `{ message, locale, filter }` using the existing bearer authentication. Search is repeated server-side so browser-supplied context is never trusted. Known navigation/discovery returns structured results without using allowance; questions without supporting evidence also skip Gemini. Explicit requests for explanation, comparison or synthesis use at most five relevant public results and a single generation call. Embeddings and tool loops have been removed from this route; dashboard AI assist is unchanged.

Use existing `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GEMINI_CHAT_API_KEY` (or `GEMINI_API_KEY`), `GEMINI_CHAT_MODEL`, `AI_CHAT_DAILY_LIMIT`, and `AI_CHAT_MINUTE_LIMIT`. `AI_CHAT_DISABLED=true` disables only generation. Missing Gemini credentials do not disable discovery. No new environment variables, migrations or packages are required for discovery.

The existing `consume_ai_chat_use` RPC remains the durable daily allowance gate and is called before generation, so a failed generation attempt still uses an allowance, as before. A short per-user burst limit, per-user five-minute response cache and in-flight deduplication reduce repeat requests. Responses are `private, no-store`; prompts/answers are not persisted. These in-memory optimizations apply per warm serverless instance, not globally. A 60-second quota cooldown (15 seconds for other generation failures) prevents rapid retries. No automatic retry loop is used.

The UI keeps results, links and controls usable for 401/429/5xx, malformed responses and network timeouts. Only the AI area shows a localized availability or sign-in message. API keys stay server-side; no service-role client, schema or RLS changes were introduced.

## Verification

Run `npm run intelligence:test` for bilingual matching, filtering, public-field allowlisting, feed integration, duplicate suppression, usage limits and provider failure contracts. It is included in `npm test`. Run `npm run browser:test -- tests/browser/intelligence.spec.js` for English/Arabic search, sign-in, quota/server/network failures, source links, 320px/390px layouts and accessibility. Provider calls are mocked in tests; no live Gemini quota is spent. After deploying this branch, verify the actual authenticated generation route with configured credentials.
