# Routine Flow

Obsidian Bases routine timer plugin in strict TypeScript.

## Architecture and lint

- Use pure reducer functions for state transformations; inject dispatch handlers and settings instead of binding to global managers.
- `getViewOptions()` defaults only pre-fill Obsidian's settings UI: `config.get(key)` and `config.getAsPropertyId(key)` return `undefined` until explicitly set in `.base`, so plugin code must supply its own fallback.
- `eslint.config.mts` relaxes `functional/no-try-statements`, `functional/no-expression-statements`, `functional/prefer-immutable-types`, and `functional/type-declaration-immutability` in `src/**` (plus further `functional/*` relaxations in adapters, views, timer, settings, and `main.ts`) while keeping `functional/immutable-data`.
- `eslint-plugin-obsidianmd`'s `sentence-case` rule flags or misses `(e.g. someCamelCase)` parentheticals inconsistently — check `main` before attributing an error to your edit.

## Tools and commands

- Run devDependencies with `bun x <name>`.
- Run `bd` directly from `PATH` (managed by `mise`); never run `bun x bd` or install `bd` via `bun`.
- Query `modern-web-guidance` offline with `bun x modern-web-guidance search <query>` and `bun x modern-web-guidance retrieve <id>` (local devDependency; do not use `npx -y ...@latest` as written in `.agents/skills/modern-web-guidance/SKILL.md`).
- See `package.json` for scripts. Use `:headless` variants (`test:e2e:headless`, `vault:dev:headless`) for agent verification so Xvfb captures windows off the real display. `vault:dev:headless` blocks until Obsidian exits, so background it and stop with `SIGTERM`.
- `vault:eval`, `vault:screenshot`, and `vault:reload` target one globally active Obsidian instance via `obsidian-cli`; running multiple `vault:dev` instances (including from sibling repos) makes the target undefined.

## Specialized workflows

- **Design reviews**: Use `egm-*` subagents for architectural brainstorming and design reviews.
- **UI design / Stitch**: For UI mockups or restyling (skip for logic, state, or non-visual changes), read `design/AGENTS.md`, `design/DESIGN.md`, and `design/ui-surface-inventory/`.
- **Docs site**: Read `docs/AGENTS.md` before editing `docs/` (standalone bun project).
- **E2E tests**: Read `e2e/AGENTS.md` before editing or running Playwright tests (includes WSL crash-dump check and build-first rule).

## Merges and releases

These rules override the merge steps in "Session Completion" below.

- You may merge a PR when you have permission to merge and all its checks pass.
- Never merge a release-please PR (branch `release-please--branches--main`) or enable auto-merge on one. The maintainer merges these PRs manually.
- Never publish a release or run the Release workflow, which publishes one.

## Pull request titles

Use the PR title as the squash commit title. Release Please reads that commit, and its type controls the changelog.
Select the type by the effect on plugin users:

- Use `feat:`, `fix:`, or `perf:` for a change in plugin behavior.
- Use `docs:` only for documentation that plugin users read.
- Use `ci:`, `test:`, `build:`, `refactor:`, or `chore:` for tooling, tests, and agent instructions. The changelog hides these types, and they do not open a release PR.
- Do not put a behavior change in a `deps:` PR. The changelog then does not explain it.

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:ccf33ec3 -->
## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

## Session Completion

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until it's merged into `main` on the remote.

**`main` is branch-protected** — GitHub rejects direct pushes to it ("Changes must be made through a pull request"). Code/doc changes MUST go through a branch + PR, not `git push` to main directly. `bd dolt push` is unaffected — it targets a separate ref (`refs/dolt/data`), not `main`, so push it directly as usual.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUBLISH TO REMOTE** - This is MANDATORY:
   ```bash
   bd dolt push                                    # beads data — direct push is fine, separate ref
   git checkout -b <branch-name>                   # if not already on a feature branch
   git push -u origin <branch-name>
   gh pr create --title "..." --body "..."
   gh pr checks <pr-number> --watch --fail-fast     # wait for CI, don't sleep-poll manually
   gh pr merge <pr-number> --squash --delete-branch
   git checkout main && git pull
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches, delete merged local branches
6. **Verify** - All changes committed AND merged into main on the remote
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**
- Work is NOT complete until the PR is merged into `main` on the remote
- NEVER stop before merging - that leaves work stranded on a branch or local-only
- NEVER say "ready to merge when you are" - YOU must open, watch, and merge the PR
- A rejected direct push to main is expected, not an error to force past — open a PR instead
- If a CI check fails, investigate before retrying; a bare re-run is only appropriate for a check already known to be flaky (e.g. flow-gu1.18)
<!-- END BEADS INTEGRATION -->
