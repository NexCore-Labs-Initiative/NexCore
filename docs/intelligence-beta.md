# NexCore Intelligence search

The English and Arabic pages use a shared vanilla JavaScript matcher and submit to `GET /api/ai?discover=1&q=…&locale=en&filter=all`. No discovery request runs on page load or while typing. All searches both public catalogues and the directory. The `project`, `study`, and `explore` filters opt into only that source. The exact normalized FAQ allowlist works in every filter. The legacy Intelligence `chat=1` lane returns 410. Dashboard and project assist keep their existing API behavior.

## Public sources

- **Projects** — anonymous `public.projects` reads with `published=true`, matching Project Hub. Read only public card metadata and link to each localized project page.
- **Study Hub** — anonymous `public.study_hub_resources` reads with `status=published` and the existing `study_hub_courses!inner` relationship. Read only allowlisted display fields from the approved JSON and course titles/code. Each result links to the localized Study Hub catalogue with its canonical resource title in `q`. The retired static JSON feed is no longer used.
- **Directory** — curated bilingual pages in the matcher. Add Community, Explorer or What Matters when their canonical public routes are verified. Browse links are always curated and restricted rows are never used to calculate displayed counts or suggestions.

The server uses the existing `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`), without forwarding visitor credentials. Source adapters check publication status again after reading. No database changes are required.

## Ranking and response

Exact normalized course codes rank first, then exact resource/course/page titles, verified title aliases and whole-word keywords. Numeral aliases are derived from each course's own verified titles. Complete normalized project submission variants return a localized FAQ with the appropriate Dashboard link. Unknown questions return results or an empty state without an answer.

The response includes `status` (`ok`, `no_match`, `partial`, `unavailable`), optional `answer`, typed `results`, and per-source states. Empty successful sources remain healthy. An outage or incomplete scan is distinct from no-match. The endpoint reads up to 201 rows per selected live source and ranks at most the first 200. The extra row marks incomplete coverage. Keep the PostgREST maximum rows above 200 to retain that overflow check. Responses have at most 12 results and use `no-store`. The existing per-instance limiter returns 429 with `Retry-After`. Concurrent reads share only in-flight requests.

## Verification and rollback

Run `npm test`, `npm run routes:test`, and `npm run browser:test -- tests/browser/intelligence.spec.js`. The tests drive the actual discovery handler with synthetic published and restricted records. For live acceptance on an approved preview, check a real project and an approved Study Hub resource through the same search path. The live Study Hub catalogue was empty during planning, so synthetic coverage and anonymous access verification do not establish a live resource match.

Roll back the frontend and search API together to the prior known-good release, with a fresh service-worker cache build. No database rollback is needed.
