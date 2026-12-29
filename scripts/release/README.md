# Release scripts

Helpers for calculating and validating release versions, running Release Please, and keeping plugin version metadata aligned.

## Interface

- [calver-versioning-strategy.ts](calver-versioning-strategy.ts): exports [calver-versioning-strategy.ts:createCalverVersioningStrategy](calver-versioning-strategy.ts), the Release Please versioning strategy for UTC CalVer.
- [run-release-please.ts](run-release-please.ts): Bun script that runs Release Please with the `calver` strategy. It requires `GITHUB_REPOSITORY`, `RELEASE_PLEASE_TOKEN`, and `GITHUB_OUTPUT`.
- [sync-versions.ts](sync-versions.ts): Bun script supporting [sync-versions.ts:--check](sync-versions.ts); exports [sync-versions.ts:ManifestSummary](sync-versions.ts), [sync-versions.ts:VersionsMap](sync-versions.ts), [sync-versions.ts:parseManifestSummary](sync-versions.ts), [sync-versions.ts:parseVersionsMap](sync-versions.ts), [sync-versions.ts:syncVersionsMap](sync-versions.ts), and [sync-versions.ts:syncVersionsFiles](sync-versions.ts).
- [validate-calver.sh](validate-calver.sh): Bash script taking positional argument `version` (`${1:?Provide a release version}`) and exiting 0 when it is a valid UTC `YYYY.M.D` date with an optional `-beta.N` suffix.

## Invariants

- [calver-versioning-strategy.ts:createCalverVersioningStrategy](calver-versioning-strategy.ts) returns `YYYY.M.D-beta.N` when `prerelease` is true in `release-please-config.json`, and `YYYY.M.D` when it is false. `N` increases only when the current version has the same UTC date.
- Release Please applies a `Release-As` trailer before it calls the versioning strategy.
- [sync-versions.ts:parseManifestSummary](sync-versions.ts) requires `manifest.json` to be a JSON object with non-empty string `version` and `minAppVersion` fields, and [sync-versions.ts:parseVersionsMap](sync-versions.ts) requires every `versions.json` value to be a non-empty string.
- [sync-versions.ts:syncVersionsMap](sync-versions.ts) maps `manifest.version` to `manifest.minAppVersion` while preserving existing entries in `versions.json`.
- [validate-calver.sh:canonical](validate-calver.sh) rejects SemVer values, zero-padded components, and invalid calendar dates by comparing the date part against `date -u --date="$iso_date" +'%Y.%-m.%-d'`.

## Side Effects

- [run-release-please.ts](run-release-please.ts) writes to GitHub: it opens or updates the release PR, or creates a tag and a draft release. It appends `release_created` and `tag_name` to the `GITHUB_OUTPUT` file. Do not run it locally.
- [sync-versions.ts:syncVersionsFiles](sync-versions.ts) reads `manifest.json` and `versions.json` from `rootDir` and overwrites `versions.json` with 2-space indented JSON when `changed` is true and [sync-versions.ts:--check](sync-versions.ts) is not set; `--check` exits with code 1 on mismatch without modifying disk.
- [validate-calver.sh](validate-calver.sh) performs no filesystem mutations and writes errors to stderr on invalid input.
