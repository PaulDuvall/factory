# process-trim: tracer first, and ceremony only where it pays

Owner choices of 2026-12-15: "Tracer, then trim", after the estimate of 25 to 45 agent hours for the rest of decision 0011, and then "Hold off AWS". The tenant reached 16 passing checks in 7 minutes with loosened rules (`docs/notes/factory-tenant-tracer.md`); vrf-1, which changed no behavior, took about 5 hours with the full process.

## What changes in CLAUDE.md

| Rule | Before | After |
|---|---|---|
| Tracers | Not stated | The default: smallest working form, loosened rules listed, then one rule tightened per batch. No design for tenants or cases that do not exist |
| Spec rows | Not stated; rows such as SPEC-001-R243 list steps, flags and history | A new or amended row states behavior and its failure line. The rest goes in code, tests and `docs/notes/` |
| Agent preflight and review | Every batch | Only a batch that changes check code, a workflow, Terraform, a hook or a bootstrap script. Other batches rely on their candidate run and `land.sh`'s preflight (SPEC-001-R213) |
| Mac stand-in | Every batch's first landing step | Only a batch that changes a bootstrap script or a test's shell stand-in |
| Owner commands | Not stated | Fail safe: save a value, check it is not empty, then pass it on. From the empty `DEPLOY_ROLE_ARN` of 2026-12-15 (`docs/notes/tenant-deploy.md`) |

## What does not change

- The owner's signature on specs, the check code and every other protected path, and the checks themselves. The tenant-deploy review found one medium issue (`docs/notes/tenant-deploy.md`, "Review"), so reviews stay for the kinds of change where they found something.
- The existing 97 rows of SPEC-001. Each is cut to behavior only when a later batch amends it.
- CLAUDE.md grows by about 110 words, to about 2,760. Most of the process cost is in the spec rows, about 14,200 words in SPEC-001, which this batch does not rewrite.

## Preflight and review

None, by the rule this batch adds: it moves one Markdown file. No test or script reads CLAUDE.md's text; the secrets check passed on the staged tree.

The owner's first `land.sh` run stopped on 2026-12-16: `LAND.txt has no spec line`. `land.sh` needs at least one. The batch now names SPEC-001-R213, the preflight that other batches rely on; the CLAUDE.md change of 2026-11-16, `1b89747`, named SPEC-001-R12. The staged CLAUDE.md gains one sentence, so the agent checks this before it stages a batch.
