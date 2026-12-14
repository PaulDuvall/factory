# factory-doc: this repository's documentation names it factory

Backlog item `factory-doc`, priority 0, asked for by the owner on 2026-12-14. Batch `factory-identity` (backlog `factory-idn`) already changed the badges, clone commands, footer and setup line. This item covers the prose that names this repository.

## What changed

| File | Line | Before | After |
|---|---|---|---|
| `README.md` | 1 | `# who-gets-the-keys` | `# factory` |
| `README.md` | 284 | Name `who-gets-the-keys (personal)` | Name `WGTK Environment (personal)`, the name the cloud environment holds on 2026-12-14 |

Neither path is protected, and no test reads either line.

## Left for the owner

The README's opening paragraph, line 14, still calls this repository the talk's companion repo. The owner writes that prose (2026-12-13). It must state these facts:

1. This repository is the factory (decision 0011). An AI agent writes the code in a tenant repository, and the factory holds the keys.
2. It was copied on 2026-12-13 from `PaulDuvall/who-gets-the-keys`.
3. who-gets-the-keys is the first tenant and the reference tenant. Until backlog `factory-mov`, this repository still holds that tenant's export app (`src/`, `infra/sandbox/`).
4. Until `factory-mov`, it also holds the companion material for the talk "Who Gets the Keys?": 22 deliberately bad changes, each stopped before it ships.
5. The "Watch the factory video" links open `https://paulduvall.github.io/who-gets-the-keys/`, which serves the other repository's build (commit `e0b5e6d` on 2026-12-14). This repository's own build is at `https://paulduvall.github.io/factory/` (commit `2e5d1c1` on 2026-12-14). See "Found outside this item".

`factory-doc` stays open until that paragraph lands.

## Mentions that stay

Reader-facing files only, as of `214d202`. Batch `proposals/factory-doc/` changes the Pages, run and command rows when it lands ("The Pages batch"). Dated records stay unchanged: `docs/notes/`, `docs/decisions/`, `docs/verification.md` and `docs/factory-log.md`.

| File | Lines | Why it stays |
|---|---|---|
| `README.md` | 3, 16, 18, 20, 23, 24, 299, 305 | The Pages address. SPEC-001-R235 and R236 name it, and `test/factory-pages.test.ts` checks it, so it changes only in a signed spec change |
| `README.md` | 306, 311 | The runs and the download command for the builds that address serves. They move with the address |
| `README.md` | 165, 171 | Backlog IDs |
| `README.md` | 258, 265, 266, 271 | The tenant's IAM user and CLI profiles in the sandbox account. Backlog `factory-stk` splits that stack |
| `docs/factory-map.md` | 54 | Backlog IDs |
| `docs/factory-map.html` | 21 | The talk's name |
| `docs/deviations.md` | 15 | The tenant's OIDC trust. Backlog `factory-vrf` moves the trust |
| `practices-carousel/README.md` | 39 | The carousel's file name, which `render.mjs` writes. It names the talk |
| `practices-carousel/README.md` | 46 | The Pages address |
| `factory-video/README.md` | 5, 35, 41 | The Pages address |
| `factory-video/README.md` | 42, 47, 51 | The runs, the download command and the rebuild command for the builds that address serves |
| `factory-video/README.md` | 194, 276, 305, 337 | The video kit's history |
| `factory-video/spec-sync-prompt.md` | 1, 3, 5 | A prompt dated 2026-11-06, kept as a record |
| `practices-carousel/prompt.md` | 10, 12, 51, 120 | A prompt dated 2026-11-14, kept as a record |

`SECURITY.md` names no repository.

## Found outside this item

- **The video link plays the other repository's build.** This repository publishes its own Pages site. Its three newest `github-pages` deployments are from 2026-12-14, the latest from `2e5d1c1`. The README links `/who-gets-the-keys/` because SPEC-001-R235 says it must. Pointing it at `/factory/` takes a signed change to R235 and R236, `test/factory-pages.test.ts`, `test/site-pages.test.ts`, the three workflows that name the address, and the 17 Pages, run and command lines above. The backlog item gave the address to `factory-mov`, but that item was written before this repository published its own site. The owner moved it into this item on 2026-12-14.
- **The cloud environment's setup script is not the README's line.** The environment holds a loop that runs `cloud-session-setup.sh` from `factory/` or from `who-gets-the-keys/`, whichever is present. The README gives the one line from the script's header, as SPEC-001-R211 requires, and that line runs it only from `factory/`. Both work for a factory session.

## The Pages batch

The owner asked on 2026-12-14 to stage it now. `proposals/factory-doc/` points every live mention of the site, and of the video's runs and commands, at this repository:

| File | Change |
|---|---|
| `specs/SPEC-001-delivery-pipeline.md` | R235: the README links `https://paulduvall.github.io/factory/`. R236: the deploy job publishes there. Each row says what it named until the amendment |
| `.github/workflows/factory-video.yml`, `pages.yml`, `practices-carousel.yml` | The comment that names the site |
| `README.md` | 14 site links, the factory-video runs link, and `gh run download --repo PaulDuvall/factory` |
| `factory-video/README.md` | 4 site links, the runs link, and the download and rebuild commands |
| `practices-carousel/README.md` | The poster's site link |
| `test/factory-pages.test.ts`, `test/site-pages.test.ts` | The address they expect in the README |

The README and test copies move in the same signed commit as the spec, so the test check passes on every commit. Nothing deployable changes (SPEC-001-R232).

What still names who-gets-the-keys after it lands, and why: the receipt predicate type and the checks' local fallback repository (backlog `factory-vrf`); the deploy job's repository condition (`factory-vrf`, which rewrites the deploy's admission); the tenant's AWS names (`factory-stk`); backlog IDs; the talk's name; and dated records. The redirect page in who-gets-the-keys stays with `factory-mov`.

The only other staged copy of SPEC-001 is `proposals/video-alignment/`. It already lacks SPEC-001-R239 to R241, and its `requires:` lines name test files that do not exist, so it cannot land as staged. This batch does not change that.

### Preflight, 2026-12-14

In a scratch worktree of `main` at `214d202` with the batch's files at their paths, on the Mac stand-in: Homebrew-style `node@24` under `/opt/homebrew/opt/`, a `seq` that prints `1` and `0` for `seq 0` first on PATH, and a short symlinked `TMPDIR`.

| Step | Result |
|---|---|
| `tsc --noEmit` | pass |
| ESLint on the two changed tests | pass |
| manifest, secrets, workflows, trace, slides and sast checks | pass. Trace passes with the `Spec:` trailers that land.sh writes |
| Vitest | 29 files, 468 tests pass |
| `npm run progress` | no change |
| Scenario patches that touch a moved file | none |

### Independent review, 2026-12-14

A validator subagent read the diff, the changed tree, SPEC-001-R235 and R236 and the backlog items, without the author's conclusions. It found nothing high or medium, and confirmed that no live mention of the old site or of the old repository's runs remains.

| Severity | Finding | Outcome |
|---|---|---|
| low | R235's "it named" could be read as the README's old text | Fixed: "this row named", as R236 says |
| low | The date 2026-12-14 in the signed rows may not be the day the commit lands | Not fixed. It is the date of the owner's decision, as the spec's other amendments are dated |
| note | The diff showed no LAND.txt | `proposals/factory-doc/LAND.txt` stages it; the reviewer saw only the diff |
| note | The backlog still gave the Pages address to factory-mov | Already recorded in both items on 2026-12-14 |

### Landed

The owner landed the batch on 2026-12-14 as `a713bbb`, signed. Candidate run 49351335304 on `candidate/land-factory-doc` and main run 49352120266 passed, and main's deploy was skipped. Each landed file equals the preflighted copy. `factory-doc` stays open until the owner's README opening paragraph lands.
