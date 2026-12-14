#!/usr/bin/env bash
# Moves the export app's seven resources from infra/factory's Terraform state to infra/sandbox's, once, after the
# factory-stk batch split one stack into two (SPEC-001-R242). It changes no AWS resource: it rewrites the two state
# objects in the sandbox state bucket, then plans both stacks and applies nothing. A rerun moves nothing and only plans.
# Runs on macOS's bash 3.2 and on Linux: no mapfile, no associative arrays, no case-changing expansions.
set -euo pipefail

region="us-east-1"
moved="aws_dynamodb_table.export_jobs aws_cloudwatch_log_group.export aws_iam_role.export_lambda
aws_iam_role_policy.export_lambda_logs aws_iam_role_policy_attachment.export_lambda_xray
aws_iam_policy.export_lambda_boundary aws_lambda_function.export"

usage() {
  echo "usage: SANDBOX_PROFILE=<profile> scripts/bootstrap/split-stacks.sh"
  echo "  SANDBOX_PROFILE  admin profile for the sandbox account, as for aws-setup.sh"
  echo "  Saves both stacks' state, moves these resources from infra/factory's state to infra/sandbox's, then plans"
  echo "  both stacks and applies nothing:"
  printf '    %s\n' $moved
  echo "  If a plan creates, deletes or replaces anything, it plans no further and puts both states back as they were."
  echo "  When infra/sandbox's state already holds all seven, it moves nothing and only plans."
}

say() { printf '%s\n' "$@"; }
summary_result=""
summary_head=""
summary_state="not changed"
summary_factory="not planned"
summary_tenant="not planned"
backup=""
fail() { summary_result="stopped: $1"; printf '%s\n' "$@" >&2; exit 1; }
refuse() { summary_result="refused, nothing changed: $1"; printf '%s\n' "$@" "Nothing changed." >&2; exit 1; }

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  "") [ $# -eq 0 ] || { usage >&2; exit 2; } ;;
  *) usage >&2; exit 2 ;;
esac
profile="${SANDBOX_PROFILE:-}"
[ -n "$profile" ] || { usage >&2; exit 2; }

unset AWS_PROFILE AWS_DEFAULT_PROFILE
export AWS_PAGER="" AWS_REGION="$region" AWS_DEFAULT_REGION="$region"
sandbox() { env AWS_PROFILE="$profile" "$@"; }

# print_summary: at most 10 lines for the owner to paste to the agent, as SPEC-001-R225 says for aws-setup.sh. It names
# no AWS account: twelve digits that stand alone are replaced.
print_summary() {
  {
    say "--- split-stacks.sh summary: paste this to the agent ---" "result: ${summary_result:-ended}"
    [ -z "$summary_head" ] || say "commit: ${summary_head}"
    say "state: ${summary_state}" "infra/factory plan: ${summary_factory}" "infra/sandbox plan: ${summary_tenant}"
    [ -z "$backup" ] || say "saved states: ${backup}"
    say "---"
  } | tr -d '\000-\010\013-\037\177' | sed -E -e 's/(^|[^0-9A-Za-z])[0-9]{12}([^0-9A-Za-z]|$)/\1<account>\2/g' \
    -e 's/(^|[^0-9A-Za-z])[0-9]{12}([^0-9A-Za-z]|$)/\1<account>\2/g' | cut -c1-200 > "$work/summary"
  say ""
  cat "$work/summary"
  if [ "$(uname -s 2>/dev/null || true)" = Darwin ] && { [ -t 1 ] || [ "${OWNER_SCRIPT_DESKTOP:-}" = always ]; } &&
    command -v pbcopy >/dev/null 2>&1; then
    pbcopy < "$work/summary" 2>/dev/null && say "(copied to the clipboard)" || true
  fi
}

# Absolute, because terraform -chdir reads a relative path from the stack's directory.
work="$(mktemp -d "${TMPDIR:-/tmp}/split-stacks.XXXXXX")"
work="$(cd "$work" && pwd -P)"
cleanup() {
  local status=$?
  case "$status" in
    0) [ -n "$summary_result" ] || summary_result="done" ;;
    130|143) summary_result="interrupted" ;;
  esac
  [ "$status" -eq 0 ] || [ -n "$summary_result" ] || summary_result="stopped with status ${status}: read the lines above the summary"
  print_summary || true
  rm -rf "$work"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# ---------- Checks. Nothing changes until the confirm. ----------

for tool in terraform jq aws git; do
  command -v "$tool" >/dev/null 2>&1 || refuse "This needs ${tool}. Install it, then run this again."
done
if [ -n "${AWS_ACCESS_KEY_ID:-}${AWS_SECRET_ACCESS_KEY:-}${AWS_SESSION_TOKEN:-}" ]; then
  refuse "AWS credentials are set in the environment, and they override profile ${profile}." \
    "Unset AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and AWS_SESSION_TOKEN, then run this again."
fi
tf_env="$(compgen -e | grep -E '^(TF_VAR_.+|TF_WORKSPACE|TF_CLI_ARGS|TF_CLI_ARGS_.+)$' || true)"
[ -z "$tf_env" ] || refuse "These environment variables change what Terraform plans:" "$tf_env" "Unset them, then run this again."

top="$(git rev-parse --show-toplevel 2>/dev/null)" || refuse "Run this inside the repository."
cd "$top"
[ -z "$(git status --porcelain)" ] || refuse "The working tree is not clean. Commit, stash or remove the changes first."
git fetch -q origin 2>"$work/err" || refuse "git fetch origin failed: $(tail -n 1 "$work/err")"
head="$(git rev-parse HEAD)"
summary_head="${head:0:10}"
[ "$head" = "$(git rev-parse -q --verify refs/remotes/origin/main || true)" ] ||
  refuse "HEAD is not origin/main. Check out main and pull it, then run this again."
[ -f infra/factory/versions.tf ] || refuse "This checkout has no infra/factory, so the stacks are not split here yet."

account="$(sandbox aws sts get-caller-identity --query Account --output text 2>"$work/err")" ||
  refuse "Profile ${profile} has no working credentials: $(tail -n 1 "$work/err")" "Sign in to it, then run this again."
grep -Eq '^[0-9]{12}$' <<<"$account" || refuse "Profile ${profile} returned no account ID."
bucket="who-gets-the-keys-tfstate-${account}-${region}-an"

# tf <dir> <args...>: Terraform in one stack, as the sandbox profile, reading nothing from standard input.
tf() { local dir="$1"; shift; sandbox terraform -chdir="infra/${dir}" "$@" </dev/null; }
for dir in factory sandbox; do
  tf "$dir" init -input=false -reconfigure -lockfile=readonly -backend-config="bucket=${bucket}" >"$work/init.log" 2>&1 ||
    { cat -v "$work/init.log"; refuse "terraform init failed in infra/${dir}."; }
done

# The saved states stay after the run, readable only by you, so a state can be put back by hand.
backup="$(umask 077 && mktemp -d "${TMPDIR:-/tmp}/split-stacks-saved.XXXXXX")"
backup="$(cd "$backup" && pwd -P)"
tf factory state pull > "$backup/factory.tfstate" 2>"$work/err" || refuse "Cannot read infra/factory's state: $(tail -n 1 "$work/err")"
tf sandbox state pull > "$backup/sandbox.tfstate" 2>"$work/err" || refuse "Cannot read infra/sandbox's state: $(tail -n 1 "$work/err")"

# managed <state file>: the address of each resource in the state, outside modules.
managed() { jq -r '.resources[]? | select(.mode == "managed" and (.module // "") == "") | "\(.type).\(.name)"' "$1"; }
# count_moved <state file>: how many of the seven it holds.
count_moved() { managed "$1" | grep -cxF -f <(printf '%s\n' $moved) || true; }
in_factory="$(count_moved "$backup/factory.tfstate")"
in_tenant="$(count_moved "$backup/sandbox.tfstate")"
tenant_all="$(managed "$backup/sandbox.tfstate" | grep -c . || true)"

if [ "$in_factory" = 7 ] && [ "$tenant_all" = 0 ]; then
  split="yes"
elif [ "$in_factory" = 0 ] && [ "$in_tenant" = 7 ]; then
  split=""
  summary_state="already split, nothing moved"
  say "infra/sandbox's state already holds the seven resources, and infra/factory's none. Nothing to move."
else
  summary_state="infra/factory holds ${in_factory} of the seven; infra/sandbox ${in_tenant}, of ${tenant_all} in all"
  say "infra/factory's state holds ${in_factory} of the seven, and infra/sandbox's ${in_tenant}, of ${tenant_all} in all."
  refuse "The states are neither before nor after the split, so this moves nothing." \
    "Both states are saved in ${backup}. Paste the summary to the agent."
fi

if [ -n "$split" ]; then
  say "" "Account ${account}, profile ${profile}, state bucket ${bucket}." \
    "Both states are saved in ${backup}." \
    "This moves these resources from infra/factory's state (sandbox/terraform.tfstate)" \
    "to infra/sandbox's (sandbox/tenant/terraform.tfstate). No AWS resource changes:"
  printf '  %s\n' $moved
  printf 'Go ahead? [y/N] '
  IFS= read -r answer || answer=""
  [ -t 0 ] || printf '\n'
  case "$answer" in
    y|Y|yes|Yes|YES) ;;
    *) refuse "You chose not to go ahead." ;;
  esac

  # Both states are rewritten in a private copy, then pushed: the tenant's first, so the seven never leave both.
  mkdir "$work/mv"
  cp "$backup/factory.tfstate" "$work/mv/factory.tfstate"
  [ ! -s "$backup/sandbox.tfstate" ] || cp "$backup/sandbox.tfstate" "$work/mv/sandbox.tfstate"
  for address in $moved; do
    (cd "$work/mv" && terraform state mv -state=factory.tfstate -state-out=sandbox.tfstate "$address" "$address" \
      </dev/null >/dev/null 2>"$work/err") || fail "terraform state mv failed for ${address}: $(tail -n 1 "$work/err")"
  done
  tf sandbox state push "$work/mv/sandbox.tfstate" 2>"$work/err" ||
    refuse "Cannot write infra/sandbox's state: $(tail -n 1 "$work/err")"
  # Until the factory's push succeeds, both states hold the seven; the summary says so if the run stops here.
  summary_state="stopped between the two writes; the saved states are below"
  if ! tf factory state push "$work/mv/factory.tfstate" 2>"$work/err"; then
    say "Cannot write infra/factory's state: $(tail -n 1 "$work/err")"
    tf sandbox state rm $moved >/dev/null 2>&1 ||
      fail "Could not take the seven out of infra/sandbox's state again. Both are in ${backup}. Paste the summary to the agent."
    summary_state="not moved: infra/factory's state was not written, and the seven left infra/sandbox's again"
    fail "infra/factory's state was not written, so the seven were taken out of infra/sandbox's state again."
  fi
  summary_state="moved the seven to infra/sandbox"
  say "Moved the seven to infra/sandbox's state."
fi

# ---------- Plans. Nothing is applied. ----------

# plan <dir> [plan options]: plans one stack and prints "<creates and deletes> <updates>" of its resource changes.
plan() {
  local dir="$1"
  shift
  say "" "Planning infra/${dir}." >&2
  tf "$dir" plan -input=false -out="$work/${dir}.tfplan" "$@" >"$work/plan.log" 2>&1 || { cat -v "$work/plan.log" >&2; return 1; }
  tf "$dir" show "$work/${dir}.tfplan" >&2
  tf "$dir" show -json "$work/${dir}.tfplan" | jq -r '[.resource_changes[]?.change.actions] |
    "\(map(select(any(. == "create" or . == "delete"))) | length) \(map(select(. == ["update"])) | length)"'
}
# judge <counts>: the summary text for one plan.
judge() {
  case "$1" in
    "0 0") printf 'no changes' ;;
    "0 "*) printf '%s update(s), nothing created or deleted' "${1#0 }" ;;
    *) printf '%s create(s) or delete(s)' "${1%% *}" ;;
  esac
}

# undo: a plan creates or deletes a resource. After a move in this run, it puts both states back; either way it exits 1
# and plans nothing more.
undo() {
  [ -n "$split" ] || fail "A plan creates or deletes resources, so the split is not complete. Nothing was applied."
  say "" "A plan creates or deletes resources, so the move is undone. Nothing was applied."
  tf factory state push -force "$backup/factory.tfstate" 2>"$work/err" ||
    fail "Could not put infra/factory's state back: $(tail -n 1 "$work/err")" "It is saved in ${backup}/factory.tfstate."
  summary_state="infra/factory's state put back; the seven are still in infra/sandbox's too"
  tf sandbox state rm $moved >/dev/null 2>"$work/err" ||
    fail "Could not take the seven out of infra/sandbox's state: $(tail -n 1 "$work/err")"
  summary_state="moved, then put back as it was"
  fail "A plan creates or deletes resources, so both states were put back as they were."
}

hash="$(jq -r '.resources[]? | select(.type == "aws_lambda_function" and .name == "export") |
  .instances[0].attributes.source_code_hash // empty' "$backup/factory.tfstate" "$backup/sandbox.tfstate" | head -n 1)"
factory_counts="$(plan factory)" || { summary_factory="failed"; fail "terraform plan failed in infra/factory. Run this again to plan again."; }
summary_factory="$(judge "$factory_counts")"
[ "${factory_counts%% *}" = 0 ] || undo
# The function's code hash as the state holds it, so a plan made here shows no code change.
tenant_counts="$(plan sandbox -var "artifact_sha256=${hash}")" ||
  { summary_tenant="failed"; fail "terraform plan failed in infra/sandbox. Run this again to plan again."; }
summary_tenant="$(judge "$tenant_counts")"
[ "${tenant_counts%% *}" = 0 ] || undo

say "" "Neither plan creates or deletes anything. Nothing was applied."
[ "$factory_counts $tenant_counts" = "0 0 0 0" ] || say "Review the updates above: this run applied none of them."
