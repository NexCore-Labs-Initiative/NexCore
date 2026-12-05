# Release process

1. Create the milestone and scoped issues with acceptance criteria, commands, rollback notes, dependencies, and exclusions.
2. Implement on a short-lived branch and keep English/Arabic changes paired.
3. Run `npm.cmd run shell:sync`, `npm.cmd run assets:build`, `npm.cmd run ci`, and `npm.cmd run browser:test`.
4. Run the Supabase access matrix and advisors for database releases.
5. Run `npm.cmd run release -- 3.3.0` only after release contents are final.
6. Confirm `version.js`, `package.json`, lockfile, service-worker cache, release data, changelogs, sitemap, and evidence agree.
7. Merge through protected `main`, verify Vercel production, and confirm GitHub Pages remains disabled.

Release gates are documented in [roadmap.md](roadmap.md). Claims without repository evidence fail `npm.cmd run release:evidence`.

## v3.5.0 release candidate

Recommended version is `v3.5.0`. The public bilingual history page is a backward-compatible feature addition. Keep both changelogs under their unreleased headings until the final candidate passes Preview and the release version is approved. Then add the matching dated entries and release-data record before running the version synchronization command. Leave the existing production version in place during QA.

Merge through the protected branch only after the approved candidate passes CI and the replacement Preview passes the bilingual playback, keyboard, contrast, and offline checks. Verify the hosted media separately from the local export. Check Core menu parity and keyboard access to the authenticated Study Hub shortcut in both languages. The website deployment publishes neither the Google Apps Script file nor its trigger settings. If the intake fix is scheduled for rollout, validate the deployed script against a staging form and synthetic responses before updating the production script. Keep the generated video outside the release source.

Before the merge, record the current production deployment ID and its Git SHA. After Vercel builds the approved merge, verify the canonical history routes, consent revocation, offline pages, and representative Labs and Study Hub routes. Keep production verification read-only.

If the deployment fails or introduces a regression, record the failing deployment, routes, and evidence and request approval before rollback. With approval, roll back to the recorded known-good deployment and rerun production smoke checks. If a code revert is needed, use a reviewed revert pull request. A follow-up release must use a fresh service-worker cache build and preserve the network-only rules for private Study Hub routes. No database rollback is required for this feature.
