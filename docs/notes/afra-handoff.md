# AFRA 0.1.0 handoff

Use this page to see how the Agentic Factory Reference Architecture (AFRA) 0.1.0 handoff landed in this repository, and where each baseline gap is tracked. AFRA is at github.com/PaulDuvall/agentic-factory-reference-architecture. Its conformance file, `conformance/factory.yaml`, maps this repository at `80df813`.

## Handoff items

| Item | Change | Where it stands |
|---|---|---|
| H1 | Name AFRA 0.1.0 in the README and link the conformance file | Done on 2026-12-18 |
| H2 | Name each practice's slots in `practices.yaml`, and check them | Data done on 2026-12-18. The check is `factory-sls`, since `scripts/checks.ts` is protected |
| H4 | Record the model on the receipt | Filed as `factory-mdl` on 2026-12-18, when the owner chose to revisit D05 (`docs/deviations.md`). It covers producer commits only. Interactive sessions cannot report the model, so their receipts keep `not recorded` |
| H5 | One form for protected paths in `tenant.json` and `floors.json` | Withdrawn by AFRA as a misread. `tenant.json` names the file that holds the list; `floors.json` sets the paths that list must cover |

## Baseline gaps

AFRA's baseline profile has 49 MUST slots. This repository leaves 20 unfilled at `80df813`. Each maps to an open backlog item.

| Slot | Status | Backlog item |
|---|---|---|
| `z2-agent-sandbox` | partial | `who-gets-the-keys-s3p` |
| `z3-check-runner` | partial | `who-gets-the-keys-s3p` |
| `z3-permission-diff` | gap | `factory-pmd` (new) |
| `z3-scope` | partial | `who-gets-the-keys-x2r` |
| `z3-dependency-stockroom` | partial | `factory-dsr` (new) |
| `z4-check-attestations` | partial | `who-gets-the-keys-e6r` |
| `z4-receipt` | partial | `who-gets-the-keys-e6r`; the model, `factory-mdl` (new) |
| `z4-signer-isolation` | partial | `factory-sgn` (new) |
| `z5-deploy-admission` | partial | `who-gets-the-keys-e6r`, then `who-gets-the-keys-g4e` |
| `z5-release-approval-tiers` | partial | `who-gets-the-keys-g4e` |
| `z6-redacted-telemetry` | gap | `factory-fld` (new), after `who-gets-the-keys-p5d` |
| `z6-sandboxed-diagnosis` | gap | `factory-fld` (new), after `who-gets-the-keys-p5d` |
| `z6-findings-schema` | partial | `factory-fld` (new), after `who-gets-the-keys-p5d` |
| `z6-automatic-rollback` | gap | `factory-fld` (new), after `who-gets-the-keys-p5d` |
| `z7-security-account` | gap | `factory-sec` (new) |
| `z7-factory-pipeline` | partial | `factory-vrf` |
| `z7-drift-detection` | partial | `factory-dft` (new) |
| `z7-break-glass` | partial | `factory-bgx` (new) |
| `z7-factory-change-approval` | partial | `who-gets-the-keys-m8d` |
| `z7-factory-release` | partial | `factory-vrf`, then `factory-rel` |

`main` has moved past `80df813`. AFRA re-pins its conformance file in a later version, and these statuses may change then.
