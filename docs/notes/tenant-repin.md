# tenant-repin: the tenant calls the factory at 51ae9db

The owner asked on 2026-12-17 to repin the tenant to the factory's current `main`. Tenant commit `341d372`, approver-signed, changes one line of `.github/workflows/factory.yml`: `verify.yml@e39e386` to `verify.yml@51ae9db`, the factory's `main` that day. Tracer rule 3, a release in place of a commit, stays open: this repin moved the commit by hand, as that rule describes.

## What the tenant picks up

| Factory change between the pins | Effect on the tenant's run |
|---|---|
| `2166669`, the sca check's unused-exception warning (SPEC-001-R233) | The tenant's sca check warns about an exception OSV-Scanner did not use. Its two minimatch exceptions are both used |
| `e1f0c75`, vite 8.4.4 in the factory's `package-lock.json` | The verify job installs the patched vite in the factory's checkout |

`verify.yml`, `scripts/ci/`, `floors.json`, `.gitleaks.toml`, `.semgrepignore` and `.tflint.hcl` did not change, so the call still reports `checks / verify`, the name the tenant's ruleset requires. The other 21 commits between the pins change only `docs/`, `proposals/`, the factory's own specs and its tests.

## Checks

| Check | Result |
|---|---|
| The 16 ordered checks, `node ../factory/scripts/checks.ts` in the tenant with the factory at `51ae9db`, laid out as `verify.yml` lays them out, with HEAD at the signed `4dd06c1` and the new pin in the working tree | All passed, manifest through mutation, with no sca warning |
| The draft, `8b1f321` on `draft/repin` | Unsigned, so not run whole: the signatures check would refuse it, as it should. The signed commit's tree equals it, and the owner signed only after `shasum -a 256 -c` matched the file |
| Candidate runs 50135699143 (`candidate/repin`) and 50136184912 (`candidate/repinclear`), and main run 50136818553 | `checks / verify`, build and attest passed. GitHub records each as calling `verify.yml` at `51ae9db` |

## Push refused once

The owner's push of `341d372` to `candidate/repin` was followed by one to `candidate/repinclear`: `clear` was typed onto the end of the push command. That started a second run on the same commit. The first push to `main`, while it ran, was refused: `Required status check "checks / verify" is in progress`. So the ruleset judged the newest check run of that name on the commit, even though an older one had passed. After that run passed, the same push landed. Nothing was changed to fix it.
