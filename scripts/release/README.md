# Release scripts

Helpers for validating release version tags and keeping plugin version metadata aligned.

## Interface

- [sync-versions.ts](sync-versions.ts): Bun script supporting [sync-versions.ts:--check](sync-versions.ts); exports [sync-versions.ts:ManifestSummary](sync-versions.ts), [sync-versions.ts:VersionsMap](sync-versions.ts), [sync-versions.ts:parseManifestSummary](sync-versions.ts), [sync-versions.ts:parseVersionsMap](sync-versions.ts), [sync-versions.ts:syncVersionsMap](sync-versions.ts), and [sync-versions.ts:syncVersionsFiles](sync-versions.ts).
- [validate-calver.sh](validate-calver.sh): Bash script taking positional argument `version` (`${1:?Provide a release version}`) and exiting 0 when it is a valid UTC `YYYY.M.D` date.

## Invariants

- [sync-versions.ts:parseManifestSummary](sync-versions.ts) requires `manifest.json` to be a JSON object with non-empty string `version` and `minAppVersion` fields, and [sync-versions.ts:parseVersionsMap](sync-versions.ts) requires every `versions.json` value to be a non-empty string.
- [sync-versions.ts:syncVersionsMap](sync-versions.ts) maps `manifest.version` to `manifest.minAppVersion` while preserving existing entries in `versions.json`.
- [validate-calver.sh:canonical](validate-calver.sh) rejects zero-padded month or day components and invalid calendar dates by comparing the input against `date -u --date="$iso_date" +'%Y.%-m.%-d'`.

## Side Effects

- [sync-versions.ts:syncVersionsFiles](sync-versions.ts) reads `manifest.json` and `versions.json` from `rootDir` and overwrites `versions.json` with 2-space indented JSON when `changed` is true and [sync-versions.ts:--check](sync-versions.ts) is not set; `--check` exits with code 1 on mismatch without modifying disk.
- [validate-calver.sh](validate-calver.sh) performs no filesystem mutations and writes errors to stderr on invalid input.
