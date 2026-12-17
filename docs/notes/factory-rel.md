# factory-rel, tracer: release v0.1.0

The owner asked on 2026-12-17 to start rule 3 of the tenant tracer (`docs/notes/factory-tenant-tracer.md`): pin a factory release instead of a commit. Backlog `factory-rel` releases 1.0.0 after `factory-scn`. This tracer releases v0.1.0 first, by hand, and lists each rule it loosens.

Owner choices on 2026-12-17:

| Question | Choice |
|---|---|
| First version | v0.1.0. 1.0.0 stays item I of decision 0011, after `factory-exe`, `factory-trc` and `factory-scn`, any of which may change the manifest schema |
| Release immutability | Off for now |

## The release

v0.1.0 tags `51ae9db`, the commit that the tenant `PaulDuvall/factory-tenant-export` already calls, from `341d372`. So decision 0011's point 10, "before a release ships, each tenant runs it against its own main", is met by runs that already passed: candidate runs 50135699143 and 50136184912 and main run 50136818553. `main` holds only docs after `51ae9db`. The notes are `docs/releases/v0.1.0.md`.

The owner created the release on 2026-12-17 at 18:13:59 UTC. The agent read back the tag: `v0.1.0`, a lightweight tag, names `51ae9db44a03a8fde8e051293d5f21c7560857ca`. A second run of the same command was refused with HTTP 422, `tag_name already exists`, and created nothing.

Step 6 is tenant `40fbd97`: line 14 of `.github/workflows/factory.yml` ends `verify.yml@51ae9db44a03a8fde8e051293d5f21c7560857ca # v0.1.0`. Candidate run 50160653494 and main run 50161443619 passed `checks / verify`, build and attest, each calling `verify.yml` at `51ae9db`.

## Process, as run for v0.1.0

| Step | Who | What |
|---|---|---|
| 1 | Agent | Picks a `main` commit whose pipeline run passed, and lists what changed since the last release |
| 2 | Owner, agent | The compatibility run: a signed tenant commit that pins that commit, pushed to a candidate branch, passes `checks / verify` |
| 3 | Agent | Lands `docs/releases/v<version>.md` |
| 4 | Owner | `gh release create v<version> --target <full SHA> --title v<version> --notes-file docs/releases/v<version>.md`, which makes the tag on GitHub |
| 5 | Agent | Checks that the tag names the commit |
| 6 | Owner | A signed tenant commit adds `# v<version>` to the pin, and lands as any tenant change does |

`gh release create --help`, gh 2.89.0, read 2026-12-17: `--target` takes a "Target branch or full commit SHA", and gh creates the tag when it does not exist.

## Version policy

From 1.0.0, decision 0011's point 10: the contract is the manifest schema and the reusable workflows' inputs and outputs; a new feature is a minor release, and a breaking change a major one. Under 0.x, a breaking change raises the minor version and any other change the patch version. A tenant opts in by moving its pin in a signed commit.

## Loosened for the tracer, to tighten

| # | Loosened | What it allows now | To tighten |
|---|---|---|---|
| 1 | Release immutability is off, by the owner's choice | The tag can be moved or deleted. The tenant pins the SHA, so what it runs cannot change, but its `# v0.1.0` comment could then name a tag that points elsewhere | Turn on immutable releases, a repository setting: then the tag stays on its commit while the release exists, the name is never reused, and GitHub attests the release (https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases, read 2026-12-17) |
| 2 | Nothing checks that a pin is a release | A signed tenant commit can pin any factory commit, as `341d372` did before v0.1.0 existed | A check that refuses a call of `verify.yml` at a commit that no release names |
| 3 | The tag is made by the owner's `gh`, not signed | The release's author is the only record of who named it | A tag signed by an approver key, or the immutable release's attestation |
| 4 | The compatibility run is by hand | A release could ship without a tenant run if step 2 is skipped | A scripted run, the "tested" part of backlog `factory-rel` |
| 5 | The reference tenant, who-gets-the-keys, does not call the factory | Only the tracer tenant ran v0.1.0 | Backlog `factory-mov` |
