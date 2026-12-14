# Docs site guidelines

`docs/` is a standalone Docusaurus 3 + React bun project (`docs/package.json`, `docs/bun.lock`, `docs/bunfig.toml`), not part of a bun workspace with the plugin root. Run `bun install` inside `docs/` before the first local dev (`bun run docs:dev`) or build (`bun run docs:build`).

## Adding a page

- `docs/sidebars.ts` autogenerates the sidebar from `docs/docs/*.md` ordered by `sidebar_position` frontmatter.
- Do not add regular docs pages to `themeConfig.navbar.items` in `docs/docusaurus.config.ts` — reserve the top navbar for genuine top-level links.

## Lint carve-out

Root `bun run lint` (`eslint.config.mts`) lints `docs/` with `functional/*`, `@stylistic`, `obsidianmd/prefer-file-manager-trash-file`, and `@typescript-eslint/no-unsafe-*` disabled; general hygiene rules in `eslint.config.mts` still apply.

## Known gotchas

- `docs/bunfig.toml` sets `[run] bun = true`, forcing node-shebang binaries (such as `docusaurus`) to run under Bun instead of system Node.
