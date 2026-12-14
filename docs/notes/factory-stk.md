# factory-stk: a factory stack and a tenant stack

**Do not approve yet.** Approve no `sandbox` deploy, in this repository or in who-gets-the-keys, until `scripts/bootstrap/split-stacks.sh` has run and both of its plans show nothing created or deleted. `LAND.txt` declares `owner-apply: scripts/bootstrap/split-stacks.sh`, so `land.sh` says the same when it moves `main` (SPEC-001-R221).

In this repository the deploy job runs only when `github.repository` is `PaulDuvall/who-gets-the-keys` (`pipeline.yml`, job `deploy`), so main's run here skips it. Every AWS role still trusts who-gets-the-keys only, until backlog `factory-vrf`.

Backlog `factory-stk`, item D of decision 0011. Read on 2026-12-14 at `main` = `e353442`.

## What moves

`infra/sandbox` held one stack. This batch splits it in two, by file, and changes no AWS resource.

| Stack | Directory | State key | Holds |
|---|---|---|---|
| Factory | `infra/factory` | `sandbox/terraform.tfstate`, the key the one stack had | The deploy, triage, probe, producer and break-glass roles; the break-glass user; the sandbox KMS key and its alias; the break-glass alarm's key, topic, rule and target; all eight outputs |
| Tenant | `infra/sandbox` | `sandbox/tenant/terraform.tfstate` | `aws_dynamodb_table.export_jobs`, `aws_cloudwatch_log_group.export`, `aws_iam_role.export_lambda`, `aws_iam_role_policy.export_lambda_logs`, `aws_iam_role_policy_attachment.export_lambda_xray`, `aws_iam_policy.export_lambda_boundary`, `aws_lambda_function.export` |

This repository's deploy job, once `factory-vrf` lets it run, plans and applies `infra/sandbox`, now the tenant stack only. Its state grant, `sandbox/*` in statement `State`, already covers the new key and its lock file.

The factory's policies named the export Lambda's role and boundary through resource attributes. They now build the same ARNs from the names, `local.workload.lambda_role` and `local.workload.boundary` in `infra/factory/iam.tf`, so each policy document renders the same JSON.

## Which stack owns the sandbox KMS key, and why

The factory stack owns `aws_kms_key.sandbox` and `aws_kms_alias.sandbox`. The owner chose this on 2026-12-14. The tenant stack reads the key with `data "aws_kms_alias" "sandbox"`, by the name `alias/who-gets-the-keys-sandbox`.

| Reason | Evidence |
|---|---|
| The deploy role applies the tenant stack, and it may not administer keys | Statement `NoKeyAdministration` in `infra/factory/iam.tf` denies it `kms:CreateKey`, `kms:ScheduleKeyDeletion`, `kms:PutKeyPolicy` and eight more. A tenant stack that owned the key could not change it through the pipeline |
| The key stays where its state already is | It is in the state object the factory stack keeps, so `split-stacks.sh` does not move it |
| A tenant cannot delete the factory's key | Destroying the tenant stack leaves the key; only the factory stack can schedule its deletion |
| The deploy role can read the alias | `kms:ListAliases` in statement `ReadAccountWide`, and `kms:Describe*` on the key in statement `ReadKeyAndAlarm` |

The tradeoff: a second tenant would share this key unless the factory stack makes one per tenant. Backlog `factory-mov` decides that.

## The move

`scripts/bootstrap/split-stacks.sh` moves the seven with `terraform state mv`, one state file to the other, and pushes the tenant's state first, so no resource is ever in neither state. It saves both states first, in a directory only the owner can read, and keeps it. It then plans both stacks and applies nothing. If either plan creates or deletes a resource, it puts both states back. A rerun after a good split moves nothing and only plans.

It does not import. An import would leave the Lambda's `filename` empty in state, so the next plan would show a code update. It would also make `aws-setup.sh`'s "no changes" read of a plan count the imports as changes.

### Rehearsal

On 2026-12-14, with Terraform 1.16.6 and local state files, not AWS:

| Case | Result |
|---|---|
| First split | The seven left the factory state and joined the tenant's; both serials went up; the tenant kept its lineage |
| Rerun | "already split, nothing moved" |
| A plan that creates, so the move is undone | The factory state came back at its saved serial with `state push -force`; the tenant held no resource |
| Split after the undo | The same as the first split; the tenant's lineage stayed the same |

`test/split-stacks.test.ts` runs the script's 14 cases against stand-ins for `aws` and `terraform`. No plan in this batch has run against the sandbox account. The owner's run of `split-stacks.sh` is the first.

## Expected plans

Lesson L21: list each data source that depends on a changed resource. No AWS resource changes, and none of these data sources depends on a resource that the plans change.

| Stack | Data sources | Depend on |
|---|---|---|
| Factory | `aws_caller_identity.current`, `aws_iam_openid_connect_provider.github`, the policy documents | Names, the key and alarm resources, none of which change |
| Tenant | `aws_kms_alias.sandbox`, the boundary and log policy documents | The alias, read at plan time; the documents use its `target_key_arn`, the same ARN as before |

Expected: no change in either stack. One exception is possible. If the Lambda's `filename` in state differs from `../../dist/function.zip`, the tenant plan shows one in-place update. `split-stacks.sh` reports that as "update(s), nothing created or deleted" and applies nothing; `aws-setup.sh` applies it, as no pipeline deploys the tenant until `factory-vrf`.

## The window between landing and the split

| What | Before `split-stacks.sh` | After |
|---|---|---|
| `infra/factory` plan | Deletes the seven: its state holds them, its files do not | No change |
| `infra/sandbox` plan | Creates the seven: its state is empty | No change, or the update above |
| `aws-setup.sh` | Do not run it: its plan of `infra/factory` would delete the seven if the typed confirm were given | Plans both stacks |
| On-demand B14 | Shows creates, not a replace | Shows the replace |

### Who-gets-the-keys's deploys stop working

The who-gets-the-keys repository's pipeline holds the deploy role's trust. It plans its own one-stack `infra/sandbox` against `sandbox/terraform.tfstate`, the factory stack's state after the split. Its plan then creates the seven. Its apply fails on those creates, because each resource exists, so it changes nothing, but no pipeline can deploy the export app again until `factory-vrf` moves the trust to this repository. Do not approve a `sandbox` deploy there after the split. Until then, `aws-setup.sh` in this repository applies both stacks.

## Owner steps after landing

1. Land the batch with `land.sh`. Main's run here skips the deploy job.
2. Run `SANDBOX_PROFILE=<profile> scripts/bootstrap/split-stacks.sh` and paste its summary.
3. If a plan shows an update, the agent says whether to apply it with `aws-setup.sh`.

## Review

The validator's findings, and what was not fixed, follow once the review has run.
