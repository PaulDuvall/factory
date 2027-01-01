# post-alignment: follow the updated posts

Owner request of 2027-01-01: bring this repository in line with the owner's post `https://www.paulmduvall.com/the-7-stages-of-securing-the-agentic-software-factory/`, read on 2027-01-01. The reference architecture, `PaulDuvall/agentic-factory-reference-architecture` at commit `a0afd3b`, lists the changes in `notes/handoff.md` rows H10, H11 and H12. Its `OPEN-QUESTIONS.md` rows C8 and C9 record the owner's answers of 2027-01-01.

The post's zone 6 now reads: "Every failure first gets a new check or a tighter spec. Add a human reviewer only where failures keep occurring and the automated checks do not cover them yet." Zones 2, 3, 5 and 7 are now named Authoring, Verification, Release and Security.

## What changes

| Item | File | Before | After |
|---|---|---|---|
| H11 | `docs/decisions/0004-factory-model.md`, target state | "Every failure is fixed with a new check or a tighter spec, never another reviewer" | Every failure first gets a new check or a tighter spec. A human reviewer is added only where failures keep occurring and the checks do not cover them yet |
| H11 | `docs/decisions/0004-factory-model.md`, principle "Fix the factory, not the change" | "It never adds a reviewer" | The same rule as the target state |
| H12 | `docs/decisions/0010-approval-policy.md`, section 4, Tighten | An escaped defect moves its class up one tier | A class moves up one tier only where escaped defects keep occurring and no check covers them yet, not after one escape |
| H12 | `docs/decisions/0010-approval-policy.md`, Context | Add an approval back "when a defect gets through" | Only where defects keep getting through and no check covers them yet. The owner chose to reword it too, on 2027-01-01 |
| H12 | `README.md`, Approvals | "An escaped defect moves it up one tier" and "Add it back when a defect gets past it" | The trend rule, in both places |
| H12 | `docs/factory-log.md`, Tighten | An escaped defect moves its class up one tier | The trend rule |
| H12 | `CLAUDE.md`, "Questions and approvals" | "moves up one tier after an escaped defect" | The trend rule. Protected, so it lands with this batch, signed |
| H10 | `docs/factory-map.md`, `.html`, `.png` | Families Stations and Plant security; a box Head of the line | Verification, Security and Authoring. The owner chose "Rename to the post" on 2027-01-01 |

No sentence names a number of escapes. C9 says no source states how many escapes make a trend.

## What does not change

- The dated table of the owner's 2026-11-16 decisions in 0010, which records what was decided then.
- 0004's decision 16, which logs each failure with the check or spec change that answers it. The new rule keeps that first step.
- The rows already in `docs/factory-log.md`.
- Slot IDs such as `z3-dependency-stockroom`, identifiers such as `checkStations` in `factory-video/`, and `specs/source-of-record/`.
- The check tiles keep "Station 1" to "Station 8": the post calls each check a station.

## The map

The PNG was rendered at 1920 by 1080, device scale 2, in Playwright's Chromium, after Barlow, Barlow Condensed and IBM Plex Mono had loaded. The same method, run on main's unchanged HTML, reproduced the committed PNG except for its footer. The committed PNG still said `github.com/PaulDuvall/who-gets-the-keys`: `1f833bc` changed the footer in the HTML to `github.com/PaulDuvall/factory` without a rebuild. This rebuild carries that change too.

`docs/factory-map-prompt.md` records the owner's 2027-01-01 instruction and adds rule 11, so a later rebuild keeps the post's names.

## Preflight and review

The `CLAUDE.md` batch moves one Markdown file, so it needs no agent preflight or review (CLAUDE.md, "Batches"). No test or script reads the text of any file this change touches. The map had the independent review that step 6 of `docs/factory-map-prompt.md` asks for; its findings are below.

### Review findings, not fixed

A subagent reviewed the rebuilt PNG, `docs/factory-map.md` and the rules table, as step 6 of `docs/factory-map-prompt.md` asks. It found nothing wrong with the three renamed labels. Nothing below is fixed: the owner's request of 2027-01-01 leaves alone anything that H10, H11 and H12 do not name.

| Finding | Why it stays |
|---|---|
| The legend and the colour table have no entry for the Authoring box or the Release box | The legend had no entry for Head of the line either. H10 renames labels; it adds no legend entry |
| The three dashed zone outlines have no names, and the orange one also holds Hooks and Agent | Older than this change. H10 does not name them |
| `factory-map.md` says a change travels "to shipping and the release dock", and Shipping is not one of the post's zones | Prose, not a family or a box. H10 does not name it |
| The signatures, receipt, attestation and irreversible checks print failure lines but have no station number | Older than this change |
| The map is older than backlog `factory-mov`. The Provenance, Attestation, Receipt, Release dock and Irreversible rows describe jobs and deploys that `pipeline.yml` no longer runs (SPEC-001's "Checks before `main`" puts them on hold). B10 is not in `scenarios/scenarios.yaml`. `test/export.property.test.ts` and SPEC-014 moved to the reference tenant. The Spec drawing says R7, while the kanban card, build record and receipt say R1 | A map update for factory-mov, with the owner's choice of tiles to drop or mark (step 2 of the prompt), is separate work |
| Labels inside the drawings are about 6.5 to 8.7 px at 1920 px wide | Older than this change |
| Software words on factory parts ("BUG", "rows", a USB key, a till receipt beside barriers that read as gates) | Older than this change |

## Landed

`main` could not take this change until `sca-2027-01-01` landed: from 2026-12-30 new advisories failed the sca check on every push, first in the candidate run 53172122121 of `ddabb8a`. The owner's signed `f6db91c` sat on top of this change's four commits, so `main` took them with it on 2027-01-01. The owner then landed the `CLAUDE.md` batch with `land.sh`.

| Commit | What | Runs |
|---|---|---|
| `7f9bad2` | H11, decision 0004 | Landed with `f6db91c`, main run 53174929058 |
| `c05015f` | H12 outside `CLAUDE.md`, and this batch staged | The same |
| `ddabb8a` | H10, the factory map | The same |
| `527aced` | H12 in `CLAUDE.md`, signed | Candidate run 53175972621 and main run 53176205839 passed |

Main's scenarios run 53176205701 on `527aced` failed: `BOUNDARY CHECK INVALID: the allowed read of repos/PaulDuvall/factory failed, so a denial below would prove nothing`. Its second attempt passed. The same control read failed once before, on `00196ce` on 2026-12-20, and passed on the next push. The replay prints no HTTP status for that read, so the cause is not known.
