# tenant-deps: drop the tenant's unused dependencies

The owner chose "Drop unused deps" on 2026-12-17. It is the first part of tracer rule 5 in `docs/notes/factory-tenant-tracer.md`: the tenant's `package.json` and `package-lock.json` were the factory's, so the tenant carried two dependencies it does not use and the factory's SCA exceptions with them.

## Change

Tenant commit `e82535d` on `PaulDuvall/factory-tenant-export`, approver-signed:

| File | Change |
|---|---|
| `package.json` | Drops the dev dependencies `@anthropic-ai/sandbox-runtime` 0.0.79 and `yaml` 2.9.1 |
| `package-lock.json` | Drops six packages: `@anthropic-ai/sandbox-runtime` 0.0.79, `@pondwader/socks5-server` 1.0.10, commander 12.1.0, node-forge 1.4.4, yaml 2.9.1 and zod 3.25.76. zod 4.6.7 stays, under mutation-server-protocol |
| `allowed-deps.txt` | Drops the same two names, so either comes back only through a signed change to it |
| `specs/sca-exceptions.toml` | 11 entries to 2: minimatch GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 |
| `specs/sca-exceptions.md` | The nine removed advisories lose their sections and summary rows, and a section "Changes on 2026-12-17" records the checks below |

Why each exception went:

- zod GHSA-mrhx-c7xc-m3w5: its only dependent was sandbox-runtime.
- The five mcp, two opentelemetry-api and one wcmatch exceptions: they cover `scripts/ci/requirements.txt`, which the tenant never held. They came with the factory's copy of the file on 2026-12-15. The factory itself dropped the two opentelemetry-api ones in `951a691`.

## How it was made

1. `git grep` of the tenant found the two names only in `allowed-deps.txt`, `package.json`, `package-lock.json` and the exceptions' text. No code, test, configuration or workflow uses either; `srt` ran only in the factory's B9 replay.
2. The agent ran `npm uninstall @anthropic-ai/sandbox-runtime yaml --package-lock-only --ignore-scripts`, with npm 11.19.1 and Node.js 24.22.2, in a scratch copy, to predict the owner's result. It pushed the three other files as an unsigned draft, `86965c4` on `draft/drop-unused-deps`.
3. The owner ran the same npm command, restored the three files from the draft, and signed only after `shasum -a 256 -c` matched both package files to the prediction. The signed commit's files equal the draft's and the prediction's byte for byte.

## Checks

| Check | Result |
|---|---|
| manifest, allowlist and sca at factory `main` `337f477`, run on the predicted tree | Pass, with no warning |
| sca with the exceptions file removed, as a negative control | `CHECK sca FAILED: GHSA-g3hv-75wg-m249` |
| OSV-Scanner with an empty `--config` on the new lockfile | Two advisories, the minimatch pair |
| `npm audit` on the owner's machine | 11 moderate, down from 11 moderate and 2 high |
| Candidate run 49953075209 and main run 49953383628 | `checks / verify`, build and attest passed |

The tenant's own runs then used the factory at `e39e386`, its pin, which predates the unused-exception warning (`2166669`). The sca run at `337f477` above has that warning and printed none. From `341d372` the tenant calls the factory at `51ae9db`, which has it (`docs/notes/tenant-repin.md`).

## Not done

- The tenant's `package.json` still carried the factory's name and scripts. Done in `4dd06c1`, below.
- The `overrides` entry for qs stays: qs is still in the lockfile.
- The evidence file keeps the factory's history and probe code, as the factory's own file did when it dropped exceptions.
- Dependabot's alerts answer this session with HTTP 403. The tenant's pushes reported 2 moderate before and after. Inference, not checked: they are the minimatch pair.

## The package's name and scripts, tenant `4dd06c1`

The owner asked on 2026-12-17 to finish rule 5 in the tenant's `package.json`.

| Field | Before | After | Why |
|---|---|---|---|
| `name` | `who-gets-the-keys` | `factory-tenant-export`, the repository's name | The tenant's own manifest |
| `scripts` | The factory's 23 | None | Each named a factory file the tenant does not hold, such as `scripts/checks.ts` or `video/build.ts`, except `build`. Nothing ran them: the build job of `factory.yml` runs `node_modules/.bin/tsc` itself and writes its own `{"type":"module"}` into the zip, and the checks run the commands in `tenant.json` |
| `engines` | `>=24.11.0 <25` | Unchanged | `setup-node` reads it, through `node-version-file: package.json` |
| `overrides` | qs 6.16.1 | Unchanged | qs still comes in, through typed-rest-client |

`package-lock.json` changes only its two `name` fields.

The owner ran `npm pkg set name=factory-tenant-export`, `npm pkg delete scripts` and `npm install --package-lock-only --ignore-scripts`, and signed only after `shasum -a 256 -c` matched both files to the agent's prediction. The `package.json` prediction is npm's own output, from the same `npm pkg` commands in a scratch copy. The session's rules deny the agent `npm install`, so the lockfile prediction changed the two fields with Python, whose serializer reproduced npm's bytes for the unchanged lockfile. The signed files equal both predictions byte for byte.

| Check | Result |
|---|---|
| Candidate run 50119605346 and main run 50123040151 | `checks / verify`, build and attest passed. So `npm ci` accepted the renamed lockfile, and `setup-node` still read `engines` |

Not done: the tenant's `infra/sandbox/` still names its AWS resources `who-gets-the-keys-*`. Renaming them would replace live resources, and the tenant's deploy is on hold.
