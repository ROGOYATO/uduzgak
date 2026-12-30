---
name: verify-uduzgak
description: Verify real uduzgak browser behavior after UI, persistence, backup, Board, search, encrypted staging, or remote preview changes. Launch an isolated Vite instance, drive user journeys with Playwright, and retain evidence. Use for runtime proof rather than code-only assertions.
---

# Verify uduzgak

Primary surface: React/Vite browser application. The optional durable server and temporary relay are separate HTTP surfaces; this harness deliberately proves local-first UI behavior without connecting them; the remote-preview journey intercepts a synthetic encrypted download locally. Never use real room IDs, keys, accounts, or existing browser storage in a run.

## Launch

From the repository root, use Node 24 and Python 3.10+:

```sh
npm ci --include=dev --no-audit --no-fund
python -m pip install playwright==1.62.0
python -m playwright install chromium
python .cursor/skills/verify-uduzgak/scripts/verify.py --feature workspace
```

Chromium is the default. For an additional engine, install its Playwright build and use the same journeys:

```sh
python -m playwright install firefox webkit
python .cursor/skills/verify-uduzgak/scripts/verify.py --browser firefox --feature all
python .cursor/skills/verify-uduzgak/scripts/verify.py --browser webkit --feature all
```

To use an existing compatible build, set the corresponding executable path in `VERIFY_CHROMIUM`, `VERIFY_FIREFOX` or `VERIFY_WEBKIT`. Only the selected engine's variable applies. Use disposable profiles. Report launch failures for that engine. Linux WebKit coverage does not establish Safari or iOS compatibility.

The script starts the repository's Vite executable (the same command as `npm run dev`) on a free `127.0.0.1` port with strict-port enforcement. Each mapped journey gets a new disposable browser context. No seed, migration setup, or remote server is required. It prints the evidence directory and a `PASS` line only after the observable assertions succeed. Two runs may use separate ports and fresh contexts; never share the same user profile.

## Doctor

The harness automatically runs a read-only doctor before driving: check the Vite process is alive and its locally owned port serves the document titled `uduzgak`, then check the actual rendered heading and empty Workspace. Failure stops the journey. Consult `vite.log` and `result.json` in the printed evidence directory. Never attach the script to an arbitrary running local port.

## Drive

Use `--feature workspace`, `accounts`, `board`, `gantt`, `search`, `backup`, `staging`, `remote-preview`, or `all`. Read [features/README.md](features/README.md) to choose the user journey. The harness is executable Python, not a test-only application endpoint. It uses visible roles, labels, actual clicks and inputs, reloads, downloads and imports. Extend the closest feature map and journey when a feature changes; failures must not be hidden by a weakened assertion.

```sh
python .cursor/skills/verify-uduzgak/scripts/verify.py --feature all --evidence-dir /tmp/verification-evidence
```

## Evidence

The printed `uduzgak-verify-*` directory contains `result.json` (browser, version after launch, checked-out commit, URL, feature outcome, Vite termination), `vite.log`, before/after screenshots, ARIA snapshots, request logs, page errors, and the synthetic backup file when exporting. Board and search capture intermediate states as well. Do not treat screenshots alone as proof: inspect the result and observable state; workspace reload reads the persisted document only to confirm the effect, and staging checks the actual encrypted queue without external writes. Any real external network request in staging fails verification. Never publish the synthetic evidence as live-user data.

## Cleanup

The script closes only its own browser contexts and browser, terminates its own Vite process, then verifies screenshots and result evidence still exist. It records `vite_stopped` even on failure. Do not kill other browser or Vite processes, and do not delete the evidence directory as part of teardown.

## Helpers

[scripts/verify.py](scripts/verify.py) implements launch, doctor, real browser drive, evidence, and cleanup.
