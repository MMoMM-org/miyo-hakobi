# Context Memory

## Current focus (2026-11-30)
- Released 0.4.0–0.4.3 on 2026-11-30: declarative settings (#33), export editor separators (#37), import all-skipped run is `rule-ok` (#23), audit-log docs match `AuditEntry` (#22), explicit fs/env types for the scorecard (#25), PRIVACY.md "Filesystem access" (#27). #26 was already fixed by #36 and closed.
- No open issues or PRs. Next step: re-run the community scorecard (`/obsidian-eval`) to confirm #25/#26/#27 no longer show up.
- Remaining moderate minimatch Dependabot alerts come from npm's bundled deps (semantic-release) and eslint-plugin-n (via eslint-plugin-obsidianmd); wait for upstream.
- `main` requires an approving review from someone other than the last pusher (ruleset, 2026-11-30); `gh pr merge --admin` is refused too (verified on PR #39). PRs need an approval from another account before they can merge.
