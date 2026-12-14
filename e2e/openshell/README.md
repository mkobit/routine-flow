# Run the end-to-end tests in OpenShell

Build the local Linux x86-64 image from a committed Routine Flow checkout.
Use the project policy and a disposable guest with no providers or host mounts.

```bash
git archive HEAD | docker build --platform linux/amd64 \
    -f e2e/openshell/Dockerfile -t routine-flow-e2e:local -
openshell sandbox create --from routine-flow-e2e:local \
    --policy e2e/openshell/policy.yaml --no-auto-providers --no-keep -- sh -ec '
    git clone https://github.com/mkobit/routine-flow.git /var/tmp/routine-flow
    cd /var/tmp/routine-flow
    git checkout --detach "$1"
    bash e2e/openshell/test.sh
' sh "$(git rev-parse HEAD)"
```

Use a commit that is available from the public repository.
Pass Playwright arguments to `test.sh` to select a smaller test run.
The script installs locked Bun dependencies and starts and stops Weston.
When the Obsidian pin changes, update the release path in `policy.yaml` with it.

## Interface

- [Dockerfile](Dockerfile) builds a `debian:bookworm-slim` runtime image (`runtime-base`) with Bun (`1.4.5`), Weston, Wayland/Chromium shared libraries, a non-root `sandbox` user (`HOME=/sandbox`), and a pre-seeded `/sandbox/.obsidian-cache` layer (`obsidian-cache`).
- [policy.yaml](policy.yaml) defines OpenShell sandbox `filesystem_policy` (`include_workdir: false`, `read_only`, `read_write`), `landlock` (`compatibility: hard_requirement`), and `network_policies` (`project_clone` for `/usr/bin/git`, `project_dependencies` for `/usr/local/bin/bun`).
- [test.sh](test.sh) installs dependencies (`bun install --frozen-lockfile`), starts headless Weston via [weston-env.sh:start_weston](weston-env.sh), and executes `bun run test:e2e "$@"`.
- [weston-env.sh](weston-env.sh) provides [weston-env.sh:start_weston](weston-env.sh) and [weston-env.sh:stop_weston](weston-env.sh) (`--backend=headless-backend.so`, `--shell=kiosk-shell.so`, `--use-pixman`, `2560x1440`).

## Invariants

- [Dockerfile](Dockerfile) downloads the Obsidian release pinned in [../obsidian-version.json:appVersion](../obsidian-version.json) and [../obsidian-version.json:installerVersion](../obsidian-version.json) using `obsidian-launcher@3.5.0`.
- [policy.yaml:network_policies.project_dependencies](policy.yaml) restricts `github.com` downloads to `/obsidianmd/obsidian-releases/releases/download/v1.15.1/**` alongside `registry.npmjs.org`, `raw.githubusercontent.com`, and `release-assets.githubusercontent.com`.
- [weston-env.sh:start_weston](weston-env.sh) sets `XDG_SESSION_TYPE=wayland`, unsets `DISPLAY`, and verifies the compositor with `wayland-info` before returning.
- [test.sh:cleanup](test.sh) traps `EXIT`, `INT`, and `TERM` to call [weston-env.sh:stop_weston](weston-env.sh) and remove its temporary scratch directory.

## Side Effects

- [test.sh](test.sh) creates a scratch directory under `/var/tmp/routine-flow-e2e.XXXXXXXX`, copies `/sandbox/.obsidian-cache` to `/var/tmp/obsidian-cache` when absent, sets `TMPDIR`, `BUN_INSTALL_CACHE_DIR`, and `OBSIDIAN_CACHE_DIR`, runs `bun install --frozen-lockfile`, and spawns a background `weston` process.
- [weston-env.sh:start_weston](weston-env.sh) creates `$runtime_root/run` and `$runtime_root/cache` (`chmod 700`) and writes compositor logs to `$runtime_root/weston.log`.

## Revisit after the trial

Use reviewed Dependabot PRs to refresh the image digests.
The build uses Debian’s signed package repositories and resolves package versions at build time.
If you need to rebuild the exact package set, evaluate a Debian snapshot.
The launcher downloads the pinned Obsidian release and does not enforce an expected checksum.
Revisit checksum enforcement when we can verify the original assets through the launcher.
Keep the image local and the current Xvfb CI job in place during the trial.
When another machine needs the image, revisit registry publication, build provenance, and image checks in CI.
