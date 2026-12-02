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

## Revisit after the trial

Use reviewed Dependabot PRs to refresh the image digests.
The build uses Debian’s signed package repositories and resolves package versions at build time.
If you need to rebuild the exact package set, evaluate a Debian snapshot.
The launcher downloads the pinned Obsidian release and does not enforce an expected checksum.
Revisit checksum enforcement when we can verify the original assets through the launcher.
Keep the image local and the current Xvfb CI job in place during the trial.
When another machine needs the image, revisit registry publication, build provenance, and image checks in CI.
