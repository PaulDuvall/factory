// Check dispatcher (SPEC-001-R1 to R18, R190, R215, R233, R234 and R239 to R241), and the task and scope checks (R64 to
// R68), which run outside ORDER.
// Usage: node scripts/checks.ts [check [args] | practices-md]; node scripts/checks.ts task|scope [<base commit>]
// No check imports a package before the install check has run, so the first four need only Node.js built-ins. The
// tenant's facts come from tenant.json, which Node.js's own JSON parser reads, so every check can read it.
// Two roots (SPEC-001-R241): the factory's own files come from the checkout that holds this file, and the tenant's from
// the working directory. In this repository they are the same tree.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The factory's checkout: the directory above this file's scripts/. The factory's own files are read from here. @requirement SPEC-001-R241 */
export const FACTORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const factoryFile = (path: string): string => join(FACTORY_ROOT, path);

export const ORDER = [
  "manifest", "secrets", "allowlist", "workflows", "install", "lint", "typecheck", "iac",
  "sast", "sca", "trace", "ratchet", "signatures", "slides", "test", "mutation",
] as const;

export class CheckFailure extends Error {
  readonly check: string;
  readonly id: string;
  constructor(check: string, id: string) {
    super(`CHECK ${check} FAILED: ${id}`);
    this.check = check;
    this.id = id;
  }
}

interface Result { status: number; stdout: string; stderr: string }

function tool(argv: readonly string[], cwd = "."): Result {
  const [file, ...rest] = argv;
  const r = spawnSync(file ?? "", rest, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (r.error) return { status: 127, stdout: "", stderr: String(r.error) };
  return { status: r.status ?? 1, stdout: r.stdout, stderr: r.stderr };
}

function mustPass(check: string, result: Result, id: string): void {
  if (result.status === 0) return;
  process.stderr.write(`${(result.stdout + result.stderr).slice(-4000)}\n`);
  throw new CheckFailure(check, id);
}

const git = (...args: string[]): string => tool(["git", ...args]).stdout;
const tracked = (...patterns: string[]): string[] => git("ls-files", "-z", "--", ...patterns).split("\0").filter(Boolean);

// Every committed lockfile for the sca check: npm lockfiles and the hash-pinned Python requirements.
export const lockfilePaths = (): string[] => tracked("package-lock.json", "**/package-lock.json", "requirements.txt", "**/requirements.txt");
const first = (ids: readonly string[]): string | undefined => [...ids].sort()[0];

// ---------- pure helpers, unit-tested in test/checks.test.ts ----------

export function dependencyNames(pkg: Record<string, unknown>): string[] {
  const keys = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];
  return keys.flatMap((k) => Object.keys((pkg[k] ?? {}) as Record<string, unknown>));
}

export function allowedNames(text: string): Set<string> {
  return new Set(text.split("\n").map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#")));
}

// Lines of a job's `key:` block in a workflow file, found by indentation (no YAML parser before install).
export function jobBlock(workflow: string, job: string, key: string): string[] {
  const lines = workflow.split("\n");
  const jobAt = lines.findIndex((l) => l === `  ${job}:`);
  if (jobAt < 0) return [];
  const end = lines.findIndex((l, i) => i > jobAt && /^ {0,2}\S/.test(l));
  const body = lines.slice(jobAt + 1, end < 0 ? undefined : end);
  const keyAt = body.findIndex((l) => l.startsWith(`    ${key}:`));
  if (keyAt < 0) return [];
  const head = body[keyAt] ?? "";
  const rest = body.slice(keyAt + 1);
  const stop = rest.findIndex((l) => l.trim() !== "" && !l.startsWith("      "));
  return [head, ...rest.slice(0, stop < 0 ? undefined : stop)].map((l) => l.trimEnd()).filter((l) => l.trim() !== "");
}

// GitHub enforces cache-mode; zizmor's cache-poisoning audit only sees release-shaped workflows (D12).
export function pipelineCacheFinding(pipeline: string): boolean {
  return !/^cache-mode: none$/m.test(pipeline)
    || /uses:\s*actions\/cache[@/]/.test(pipeline)
    || /^\s+cache-mode:\s*(?!none\b)/m.test(pipeline)
    || /^\s+(?:cache|enable-cache|package-manager-cache):\s*(?!false\b)\S/m.test(pipeline);
}

// A package manager run in pipeline.yml reads settings the commit can set. npm hands a project .npmrc's node-options to
// every Node.js process it starts and runs `npm run` and `npm exec` through its script-shell; the others have hooks of
// their own. `npm ci --ignore-scripts` starts no process, so it is the one use allowed, with only --no-audit and --no-fund
// beside it: npm lets a later flag, or a following `false`, turn scripts back on (SPEC-001-R215). Comments are skipped.
// Each mention runs to the next shell separator, and any other mention fails closed.
const PACKAGE_MANAGER = /(?<![\w.-])(npm|npx|pnpm|pnpx|yarn|corepack|bunx?)(?![\w.-])([^;&|()`\n]*)/g;
export function pipelineNpmFinding(pipeline: string): boolean {
  return pipeline.split("\n").map((line) => line.replace(/(?:^|\s)#.*$/, "")).some((line) =>
    [...line.matchAll(PACKAGE_MANAGER)].some(([, tool, rest = ""]) =>
      tool !== "npm" || !/^\s+ci(?:\s+--(?:ignore-scripts|no-audit|no-fund))+\s*$/.test(rest) || !/\s--ignore-scripts(?:\s|$)/.test(rest)));
}

// ---------- requirement ID patterns (SPEC-001-R239) ----------
// A manifest's specs.id is one or more alternatives separated by "|". Each is a sequence of literal letters, digits,
// "-", "_" and ".", and "\d" (one digit), "\d{n}" (n digits) or "\d+" (one or more). "\d+" is never followed by a
// digit or another "\d", so it takes every digit it can and matching never backtracks. The checks match IDs by hand,
// so no regular expression is ever built from a manifest.
type IdToken = string | { min: number; more: boolean };

function idAlternative(text: string): IdToken[] | undefined {
  const tokens: IdToken[] = [];
  for (let i = 0; i < text.length; ) {
    const prev = tokens.at(-1);
    const afterMore = typeof prev === "object" && prev.more;
    if (text.startsWith("\\d", i)) {
      const count = /^\{([1-9]\d?)\}/.exec(text.slice(i + 2));
      const more = !count && text.charAt(i + 2) === "+";
      if (afterMore) return undefined;
      tokens.push({ min: count ? Number(count[1]) : 1, more });
      i += 2 + (count ? count[0].length : more ? 1 : 0);
    } else {
      const c = text.charAt(i);
      if (!/^[A-Za-z0-9._-]$/.test(c) || (afterMore && /\d/.test(c))) return undefined;
      tokens.push(c);
      i += 1;
    }
  }
  return tokens.length > 0 ? tokens : undefined;
}

/** The alternatives of a requirement ID pattern, or undefined when it breaks the rules above. @requirement SPEC-001-R239 */
export function idPattern(pattern: string): IdToken[][] | undefined {
  const alternatives = pattern.split("|").map(idAlternative);
  return alternatives.every((a) => a !== undefined) ? (alternatives as IdToken[][]) : undefined;
}

// The end of one alternative matched at `at` in `text`, or -1.
function idEnd(text: string, at: number, tokens: readonly IdToken[]): number {
  let i = at;
  for (const t of tokens) {
    if (typeof t === "string") {
      if (text.charAt(i) !== t) return -1;
      i += 1;
      continue;
    }
    let n = 0;
    while (/^\d$/.test(text.charAt(i + n)) && (t.more || n < t.min)) n += 1;
    if (n < t.min) return -1;
    i += n;
  }
  return i;
}

// The end of the first alternative that matches at `at`, as a regular expression's alternation takes it, or -1.
const idPrefixEnd = (text: string, at: number, pattern: string): number =>
  (idPattern(pattern) ?? []).map((a) => idEnd(text, at, a)).find((end) => end >= 0) ?? -1;

/** Whether `id` is one whole requirement ID of `pattern`. @requirement SPEC-001-R239 */
export const isIdOf = (id: string, pattern: string): boolean => (idPattern(pattern) ?? []).some((a) => idEnd(id, 0, a) === id.length);

/** The requirement IDs a spec defines, one per table row "| <ID> |", where `id` is the manifest's specs.id. */
export function requirementIds(specText: string, id: string): string[] {
  return [...specText.matchAll(/^\| ([^|\s]+) \|/gm)].map((m) => m[1] ?? "").filter((cell) => isIdOf(cell, id));
}

export function names(text: string, id: string): boolean {
  for (let at = text.indexOf(id); at >= 0; at = text.indexOf(id, at + 1)) {
    if (!/\d/.test(text.charAt(at + id.length))) return true;
  }
  return false;
}

export interface ExportInfo { name: string; tags: string[] }

export function exportsOf(source: string, id: string): ExportInfo[] {
  const lines = source.split("\n");
  const out: ExportInfo[] = [];
  lines.forEach((line, i) => {
    const m = /^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/.exec(line);
    if (!m) return;
    let j = i - 1;
    const doc: string[] = [];
    if ((lines[j] ?? "").trim().endsWith("*/")) {
      while (j >= 0 && !(lines[j] ?? "").includes("/**")) doc.unshift(lines[j--] ?? "");
      doc.unshift(lines[j] ?? "");
    }
    const text = doc.join("\n");
    const tags = [...text.matchAll(/@requirement\s+/g)].flatMap((t) => {
      const at = t.index + t[0].length;
      const end = idPrefixEnd(text, at, id);
      return end > at ? [text.slice(at, end)] : [];
    });
    out.push({ name: m[1] ?? "", tags });
  });
  return out;
}

export function slideNumbers(snapshotBody: string): Set<string> {
  const found = new Set<string>();
  let next = 1;
  for (const line of snapshotBody.split("\n")) {
    if (line === String(next)) found.add(String(next++));
  }
  let q = 1;
  for (const line of snapshotBody.split("\n")) {
    if (/^Likely questions(, part \d)?$/.test(line)) found.add(`Q${q++}`);
  }
  return found;
}

export function snapshotBody(snapshot: string): string {
  const at = snapshot.indexOf("\n---\n");
  return at < 0 ? "" : snapshot.slice(at + 5);
}

export const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

// Paths listed in the manifest's protected-path file need an approver's signature too (SPEC-001-R12, R241).
// A listed path ending in "/" covers everything under it; any other entry is one file.
export function protectedPaths(text: string): string[] {
  return text.split("\n").map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#"));
}

export const guardedBy = (file: string, paths: readonly string[]): string | undefined =>
  paths.find((p) => (p.endsWith("/") ? file.startsWith(p) : file === p));

// The slide snapshot is this repository's own, not a tenant's (SPEC-001-R13).
const SLIDES = "specs/source-of-record/slides.txt";

/** The signatures failure identifier for an unsigned commit's files (SPEC-001-R12), with the manifest's specs directory and approvers file. */
export function signatureId(files: readonly string[], paths: readonly string[], tenant: Pick<Manifest, "specs" | "approvers">): string {
  if (files.includes(SLIDES)) return `unsigned change to ${SLIDES}`;
  if (files.some((f) => f.startsWith(tenant.specs.dir))) return `unsigned change to ${tenant.specs.dir}`;
  if (files.includes(tenant.approvers)) return `unsigned change to ${tenant.approvers}`;
  const guard = files.map((f) => guardedBy(f, paths)).find((p) => p !== undefined);
  return `unsigned change to ${guard ?? tenant.approvers}`;
}

// The universal checks' own commands (SPEC-001-R2, R4, R9, R10), with the factory's configuration and none of the
// tenant's: gitleaks ignores gitleaks:allow comments, zizmor loads no zizmor.yml and honors no ignore comment, and
// semgrep reads no .semgrepignore, taking the factory's patterns as --exclude instead (semgrepExcludes). The sca check
// always passes osv-scanner a --config, so no osv-scanner.toml beside a lockfile is read. The tenant checks' commands are
// in the manifest.
export const COMMANDS = {
  secrets: ["gitleaks", "dir", ".", "--config", factoryFile(".gitleaks.toml"), "--ignore-gitleaks-allow", "--no-banner", "--redact", "--report-format", "json"],
  workflows: ["zizmor", "--offline", "--no-config", "--no-ignores", "--format", "json", "--no-progress", ".github/workflows"],
  sast: ["semgrep", "scan", "--config", "p/default", "--error", "--metrics=off", "--json", "--quiet", "--x-ignore-semgrepignore-files"],
  sca: ["osv-scanner", "scan", "source", "--format", "json"],
} as const;

/**
 * The factory's .semgrepignore as semgrep --exclude arguments: each pattern line, without blank lines, comments or
 * directives such as ":include .gitignore", which semgrep's own git-aware targeting covers. A negated pattern cannot be
 * an --exclude, so the check fails on the first, with `.semgrepignore line <n>`. @requirement SPEC-001-R9
 */
export function semgrepExcludes(text: string): string[] {
  const lines = text.split("\n").map((l) => l.replace(/\r$/, ""));
  const negated = lines.findIndex((l) => l.startsWith("!"));
  if (negated >= 0) throw new CheckFailure("sast", `.semgrepignore line ${negated + 1}`);
  return lines.filter((l) => l.trim() !== "" && !l.startsWith("#") && !l.startsWith(":")).flatMap((p) => ["--exclude", p]);
}

// gitleaks reads a .gitleaksignore at the top of the directory it scans, whatever --gitleaks-ignore-path says, so the
// secrets check refuses one there instead (SPEC-001-R2). A dangling symlink counts.
const GITLEAKS_IGNORE = ".gitleaksignore";
const present = (path: string): boolean => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

export interface AdvisoryGroup { ids: string[]; max_severity?: string }

export function topAdvisory(groups: readonly AdvisoryGroup[]): string | undefined {
  const sorted = [...groups].sort((a, b) => Number(b.max_severity ?? 0) - Number(a.max_severity ?? 0) || (a.ids[0] ?? "").localeCompare(b.ids[0] ?? ""));
  const ids = sorted[0]?.ids ?? [];
  return ids.find((id) => id.startsWith("GHSA-")) ?? first(ids);
}

// ---------- sca exceptions: their shape and their expiry (SPEC-001-R233, R234) ----------

export interface ScaException { id: string; ignoreUntil: string; reason: string }

/** The labels every exception's reason holds, each at the start of a line, in this order (SPEC-001-R234). */
export const EXCEPTION_LABELS = ["What", "Why not fixed", "Why not reached", "Evidence", "Expires"] as const;

const EXCEPTION_KEYS = ["id", "ignoreUntil", "reason"] as const;
type ExceptionKey = (typeof EXCEPTION_KEYS)[number];

function utcDateTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString() === value.replace("Z", ".000Z");
}

// A control character other than tab, which TOML allows in no comment or string.
const CONTROL = /[\x00-\x08\x0a-\x1f\x7f]/;

/**
 * Reads `specs/sca-exceptions.toml` in the one form it may take, a subset of TOML that OSV-Scanner reads the same way,
 * and checks each entry and its section in `specs/sca-exceptions.md`. Returns the entries, or the sca check's
 * identifier for the first problem: the first line outside the form, else the first entry, in file order, that breaks
 * a rule, checked in the order of SPEC-001-R234.
 * @requirement SPEC-001-R234
 */
export function scaExceptions(toml: string, evidence: string): ScaException[] | string {
  const lines = toml.split("\n").map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l));
  const entries: { at: number; values: Partial<Record<ExceptionKey, string>>; twice: ExceptionKey[] }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^[ \t]*(#.*)?$/.test(line) && !CONTROL.test(line.replaceAll("\t", ""))) continue;
    if (line === "[[IgnoredVulns]]") {
      entries.push({ at: i + 1, values: {}, twice: [] });
      continue;
    }
    const m = /^(id|ignoreUntil|reason) = (.*)$/.exec(line);
    const entry = entries.at(-1);
    if (!m || !entry) return `exceptions file line ${i + 1}`;
    const key = m[1] as ExceptionKey;
    const raw = m[2] ?? "";
    let value: string | undefined;
    if (key === "id") value = /^"([A-Za-z0-9][A-Za-z0-9._:-]*)"$/.exec(raw)?.[1];
    else if (key === "ignoreUntil") value = utcDateTime(raw) ? raw : undefined;
    else if (raw === '"""') {
      const end = lines.indexOf('"""', i + 1);
      const body = end < 0 ? [] : lines.slice(i + 1, end);
      if (end < 0 || body.some((l) => l.includes("\\") || l.includes('"""') || CONTROL.test(l))) return `exceptions file line ${i + 1}`;
      value = body.join("\n");
      i = end;
    }
    if (value === undefined) return `exceptions file line ${i + 1}`;
    if (entry.values[key] !== undefined) entry.twice.push(key);
    else entry.values[key] = value;
  }
  const seen = new Set<string>();
  const result: ScaException[] = [];
  for (const { at, values, twice } of entries) {
    const name = values.id ?? `entry at line ${at}`;
    const missing = EXCEPTION_KEYS.find((k) => values[k] === undefined);
    if (missing) return `${name} lacks ${missing}`;
    if (twice[0]) return `${name} sets ${twice[0]} twice`;
    const { id = "", ignoreUntil = "", reason = "" } = values;
    if (seen.has(id)) return `${id} listed twice`;
    seen.add(id);
    let next = 0;
    for (const l of reason.split("\n")) if (next < EXCEPTION_LABELS.length && l.startsWith(`${EXCEPTION_LABELS[next] ?? ""}:`)) next++;
    if (next < EXCEPTION_LABELS.length) return `${id} reason lacks ${EXCEPTION_LABELS[next] ?? ""}`;
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const sections = evidence.match(new RegExp(`^## ${escaped}(?=$|[ \\t:])`, "gm"))?.length ?? 0;
    if (sections === 0) return `${id} has no evidence section`;
    if (sections > 1) return `${id} has more than one evidence section`;
    result.push({ id, ignoreUntil, reason });
  }
  return result;
}

/**
 * One warning line for each exception whose `ignoreUntil` is at most `days` days after `now`: `expired` when it is at or
 * before `now`, as OSV-Scanner then no longer ignores the advisory, and `expires` otherwise.
 * @requirement SPEC-001-R233
 */
export function expiryWarnings(entries: readonly ScaException[], now: Date, days = 14): string[] {
  const limit = now.getTime() + days * 86_400_000;
  return entries
    .filter((e) => Date.parse(e.ignoreUntil) <= limit)
    .map((e) => `CHECK sca WARNING: ${e.id} ${Date.parse(e.ignoreUntil) <= now.getTime() ? "expired" : "expires"} ${e.ignoreUntil.slice(0, 10)}`);
}

/**
 * The exceptions OSV-Scanner did not use: the ` - <ID>` lines right after its last line `<config> has unused ignores:`,
 * where `<config>` is the path given to `--config` or that path made absolute. Only IDs of `ids`, the exceptions file's
 * own entries, count, because OSV-Scanner also echoes every reason, which is free text.
 * @requirement SPEC-001-R233
 */
export function unusedExceptions(stderr: string, config: string, ids: readonly string[]): string[] {
  const lines = stderr.split(/\r?\n/);
  const headers = new Set([config, resolve(config)].map((c) => `${c} has unused ignores:`));
  let at = -1;
  lines.forEach((line, i) => {
    if (headers.has(line)) at = i;
  });
  const unused: string[] = [];
  if (at < 0) return unused;
  for (const line of lines.slice(at + 1)) {
    const id = /^ - (\S+)$/.exec(line)?.[1];
    if (id === undefined) break;
    if (ids.includes(id) && !unused.includes(id)) unused.push(id);
  }
  return unused;
}

export const lowered = (current: number, parent: number): boolean => current < parent;

export function failedTestFiles(results: readonly { name: string; status: string }[], cwd: string): string[] {
  return results.filter((t) => t.status !== "passed").map((t) => t.name.replace(`${cwd}/`, ""));
}

export const mutationId = (output: string): string => (/under breaking threshold/.test(output) ? "below break threshold" : "stryker error");

export const STATEFUL = ["aws_dynamodb_table", "aws_s3_bucket", "aws_db_instance", "aws_kms_key"];

export function destructiveChanges(plan: { resource_changes?: { address: string; type: string; change: { actions: string[] } }[] }): string[] {
  return (plan.resource_changes ?? [])
    .filter((r) => STATEFUL.includes(r.type) && r.change.actions.includes("delete"))
    .map((r) => r.address);
}

// ---------- checks ----------

export function verifySigned(commit: string, approvers: string, cwd = "."): boolean {
  const dir = mkdtempSync(join(tmpdir(), "signers-"));
  try {
    const file = join(dir, "allowed_signers");
    writeFileSync(file, approvers);
    const r = tool(["git", "-c", "gpg.format=ssh", "-c", "gpg.ssh.program=ssh-keygen", "-c", `gpg.ssh.allowedSignersFile=${file}`, "verify-commit", commit], cwd);
    return r.status === 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Files a commit changes against its first parent, or against nothing for a root commit (SPEC-001-R12).
// Renames count as a delete plus an add, so moving a protected file away touches its protected path; -z keeps
// names unquoted; a merge commit is compared with its first parent, so everything it brings in counts.
export function changedFiles(commit: string, parent: string | undefined, cwd = "."): string[] {
  const range = parent ? [parent, commit] : ["--root", commit];
  const r = tool(["git", "diff-tree", "-r", "--no-commit-id", "--name-only", "--no-renames", "-z", ...range], cwd);
  return r.stdout.split("\0").filter(Boolean);
}

// The commit the signatures check starts after (SPEC-001-R12). Owner decision, 2026-12-13: three commits up to this
// one changed protected paths while the factory's checks were off, and no approver key signed them. The check does
// not judge this commit or any commit it reaches. A commit that changes this constant cannot be reached from the
// commit it names, so the check always judges it, and only an approver can move the baseline.
export const SIGNATURES_BASELINE = "1f833bcabd53ea35ec8638ab734c1f3a3f7b77a3";

// The commits at or below a baseline. None when it names no commit here, as in a shallow clone, so every commit is
// judged and the check can only get stricter.
export function belowBaseline(baseline: string, cwd = "."): Set<string> {
  const r = tool(["git", "rev-list", "--end-of-options", `${baseline}^{commit}`], cwd);
  return new Set(r.status === 0 ? r.stdout.split("\n").filter(Boolean) : []);
}

// The allowed signers that judge a commit: approvers.txt as of its first parent. Only the commit that first adds
// approvers.txt, when no earlier commit had one, is judged by its own copy (SPEC-001-R12).
export function approversFor(parentCopy: string | undefined, ownCopy: string | undefined, seenBefore: boolean): string {
  if (parentCopy !== undefined) return parentCopy;
  return seenBefore ? "" : ownCopy ?? "";
}

// Approver keys are meant to live on a FIDO2 security key (SPEC-001-R12). A signature from one carries flags the
// authenticator asserted for that signature alone: 0x01 user presence (a touch) and 0x04 user verification (a PIN).
// The flags are inside the signed data, so a verified signature's flags cannot be altered, but ssh-keygen -Y verify
// does not require them and allowed-signers files have no option that does. The signatures check reads them itself.
// This catches an approver's misconfigured key, such as one created with no-touch-required. It cannot prove that a
// key lives on hardware: whoever holds a key's private half chooses its flags. The control against the agent is the
// approver's private key on a device the agent cannot use (docs/decisions/0003-approver-key.md).
export const SECURITY_KEY_TYPES: readonly string[] = ["sk-ssh-ed25519@openssh.com", "sk-ecdsa-sha2-nistp256@openssh.com"];
export const SOFTWARE_KEY_TYPES: readonly string[] = ["ssh-ed25519", "ssh-rsa", "ecdsa-sha2-nistp256", "ecdsa-sha2-nistp384", "ecdsa-sha2-nistp521"];
const FLAGGED = /^(?:sk-|webauthn-sk-)/;
const TOUCH_FLAG = 0x01, PIN_FLAG = 0x04;

// The flags every approver signature from a security key must assert (SPEC-001-R12).
// Owner decision, 2026-11-05, "Touch-only for now": the owner's security key refused to enroll any credential with
// -O verify-required ("requested feature not supported"). The probable cause, inferred and not verified, is that it
// lacks the CTAP 2.1 credProtect extension. Until the owner has a key that supports it, a touch (0x01) is enough.
// Setting this to 0x05 restores touch and PIN. The signatures check reads it as of each commit's parent, so the
// change binds only later commits. The touch flag is required whatever this holds.
export const REQUIRED_SIGNATURE_FLAGS: number = 0x01;

// Principal and key type of each approvers.txt line, read by position as sshsig.c does: principals, then an options
// token unless the next two tokens are a key type and a base64 key, then the key type.
export function approverKeys(approvers: string): { principal: string; keyType: string }[] {
  return approvers.split("\n").map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#")).map((line) => {
    const [principal = "", second = "", third = "", fourth = ""] = line.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
    const isKey = (type: string, key: string) => /^[a-z0-9.@-]+$/.test(type) && /^AAAA[A-Za-z0-9+/]*={0,2}$/.test(key);
    return { principal, keyType: isKey(second, third) ? second : isKey(third, fourth) ? third : "" };
  });
}

// The armored SSH signature in the one header git verify-commit checks: gpgsig in a SHA-1 repository, gpgsig-sha256 in
// a SHA-256 one. git leaves every other header starting with gpgsig out of the signed payload, so one there could
// carry another signature's flags. More than one such header, or a signature that is not an SSH signature, gives
// undefined, and the signatures check fails closed (SPEC-001-R12). Continuation lines come back unindented.
export function commitSignature(raw: string, objectFormat = "sha1"): string | undefined {
  const end = raw.indexOf("\n\n");
  const lines = (end < 0 ? raw : raw.slice(0, end)).split("\n");
  const name = objectFormat === "sha256" ? "gpgsig-sha256 " : "gpgsig ";
  const start = lines.findIndex((l) => l.startsWith(name));
  if (start < 0 || lines.filter((l) => l.startsWith("gpgsig")).length !== 1) return undefined;
  const out = [(lines[start] ?? "").slice(name.length)];
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith(" ")) break;
    out.push(line.slice(1));
  }
  const armored = out.join("\n");
  return armored.startsWith("-----BEGIN SSH SIGNATURE-----") ? armored : undefined;
}

function sshReader(buf: Buffer) {
  let at = 0;
  const take = (n: number): Buffer => {
    if (at + n > buf.length) throw new RangeError("truncated SSH data");
    at += n;
    return buf.subarray(at - n, at);
  };
  const u32 = (): number => take(4).readUInt32BE(0);
  return { take, u32, byte: (): number => take(1).readUInt8(0), string: (): Buffer => take(u32()) };
}

export interface SshSignature { keyType: string; flags: number | undefined }

// Key type and, for a security key, the flags of an armored SSH signature (OpenSSH PROTOCOL.sshsig and PROTOCOL.u2f).
// Undefined when the text is not a well-formed SSH signature.
export function sshSignature(armored: string): SshSignature | undefined {
  try {
    const sig = sshReader(Buffer.from(armored.replace(/-----(?:BEGIN|END) SSH SIGNATURE-----/g, "").replace(/\s/g, ""), "base64"));
    if (sig.take(6).toString("latin1") !== "SSHSIG") return undefined;
    sig.u32();
    const keyType = sshReader(sig.string()).string().toString("latin1");
    sig.string();
    sig.string();
    sig.string();
    const inner = sshReader(sig.string());
    const sigType = inner.string().toString("latin1");
    inner.string();
    return { keyType, flags: FLAGGED.test(keyType) || FLAGGED.test(sigType) ? inner.byte() : undefined };
  } catch {
    return undefined;
  }
}

// SPEC-001-R12: an approver signature from a security key must assert every flag in `required`, and always a touch.
// A plain software key type carries no flags; whether it may approve is decided by the key types in approvers.txt.
// A signature that is unreadable, or of any other key type, fails closed.
export const lacksRequiredFlags = (sig: SshSignature | undefined, required = REQUIRED_SIGNATURE_FLAGS): boolean => {
  if (sig === undefined) return true;
  if (!SECURITY_KEY_TYPES.includes(sig.keyType)) return sig.flags !== undefined || !SOFTWARE_KEY_TYPES.includes(sig.keyType);
  const must = required | TOUCH_FLAG;
  return sig.flags === undefined || (sig.flags & must) !== must;
};

// Required flags in words, for the signatures failure identifier and the rotation script: "touch" or "touch and PIN".
export const flagWords = (required = REQUIRED_SIGNATURE_FLAGS): string =>
  ([[TOUCH_FLAG, "touch"], [PIN_FLAG, "PIN"]] as const).filter(([bit]) => ((required | TOUCH_FLAG) & bit) !== 0).map(([, word]) => word).join(" and ");

// REQUIRED_SIGNATURE_FLAGS in a copy of scripts/checks.ts, so each commit is judged by the rule as of its parent, as
// approvers.txt is (SPEC-001-R12). No copy, or no readable constant, requires the touch flag alone.
export function requiredFlagsIn(checksSource: string | undefined): number {
  const value = /^export const REQUIRED_SIGNATURE_FLAGS\b[^=\n]*=\s*(0x[0-9a-f]+|\d+)\s*;/im.exec(checksSource ?? "")?.[1];
  return (value === undefined ? 0 : Number(value)) | TOUCH_FLAG;
}

const COMMIT_SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * The deploy-tip failure identifier, or undefined when `deployed` is main's tip. An older run approved after main moved
 * would deploy an older commit whose artifact still verifies, since it was attested when built. `remote` is the output
 * of `git ls-remote`, or undefined when main's tip could not be read. Only a line for exactly refs/heads/main counts.
 * None, more than one, or a SHA that is not 40 or 64 lowercase hex characters fails closed. @requirement SPEC-001-R190
 */
export function deployTipId(deployed: string, remote: string | undefined): string | undefined {
  const tips = (remote ?? "").split("\n").map((line) => line.split("\t")).filter(([, ref]) => ref === "refs/heads/main").map(([sha = ""]) => sha);
  return tips.length === 1 && COMMIT_SHA.test(deployed) && tips[0] === deployed ? undefined : (deployed.slice(0, 12) || "HEAD");
}

const MAIN = "refs/heads/main";
const CANDIDATE = /^refs\/heads\/candidate\/.+$/;
// A receipt field: one printable line with no control, format, line or paragraph separator, so it cannot end the summary fence or start a workflow command.
const ONE_LINE = /^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]{1,200}$/u;

/** Predicate types every receipt needs; gh verifies one per call. A later slice reads them from the policy. @requirement SPEC-001-R50 */
export const RECEIPT_TYPES = ["https://slsa.dev/provenance/v1", "https://github.com/PaulDuvall/who-gets-the-keys/provenance/v2"] as const;

/** The most attestations `gh` may fetch: one page of 100, newest first as observed. @requirement SPEC-001-R50 */
export const RECEIPT_LIMIT = 100;

/**
 * gh attestation verify for one type, pinned exactly: pipeline.yml at `ref` as signer and source ref, a hosted runner, and
 * `sha` as source and signer digest. The store lists newest first, as observed; gh reads one page of RECEIPT_LIMIT.
 * @requirement SPEC-001-R17 @requirement SPEC-001-R50
 */
export function pinArgs(artifact: string, repo: string, ref: string, sha: string | undefined, type: string = RECEIPT_TYPES[0]): string[] {
  return [
    "gh", "attestation", "verify", artifact, "--repo", repo,
    "--cert-identity", `https://github.com/${repo}/.github/workflows/pipeline.yml@${ref}`, "--source-ref", ref,
    // One page only: gh v2.103.3 decodes every page into one response, so a second page overwrites the first page's
    // newest attestations, the run's own among them, once a zip has more than 100 of one type (SPEC-001-R50).
    "--deny-self-hosted-runners", "--predicate-type", type, "--limit", String(RECEIPT_LIMIT),
    ...(sha ? ["--source-digest", sha, "--signer-digest", sha] : []),
  ];
}

/** SLSA provenance from pipeline.yml on main, before any AWS call. @requirement SPEC-001-R17 */
export const attestationArgs = (artifact: string, repo: string, sha: string | undefined): string[] => pinArgs(artifact, repo, MAIN, sha);

/** A run pins its own ref (main or a candidate branch), deploy always main; anything else fails before gh runs. @requirement SPEC-001-R50 @requirement SPEC-001-R56 */
export function receiptPin(mode: "run" | "deploy", ref: string | undefined, sha: string | undefined): { ref: string; sha: string } {
  const pinned = mode === "deploy" ? MAIN : ref ?? "";
  if (pinned !== MAIN && !CANDIDATE.test(pinned)) throw new CheckFailure("receipt", `unpinned ref ${pinned || "unset"}`);
  if (sha === undefined || !/^[0-9a-f]{40}$/.test(sha)) throw new CheckFailure("receipt", "unpinned commit");
  return { ref: pinned, sha };
}

/** SHA-256 of a file's raw bytes; `sha256` hashes UTF-8 text, which would alter a zip. @requirement SPEC-001-R50 */
export const fileSha256 = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex");

const parsed = (json: string): unknown => { try { return JSON.parse(json); } catch { return undefined; } };
const lower = (v: unknown): string => (typeof v === "string" ? v.toLowerCase() : "");
interface Verification { statement?: { predicateType?: unknown; subject?: unknown; predicate?: unknown }; signature?: { certificate?: Record<string, unknown> } }

/**
 * The first verified entry in `gh attestation verify --format json` output with predicate type `type`, 64-hex subject `digest`, and
 * certificate source `commit` at `ref`. gh trusts the store's type filter, so this matches them all itself. @requirement SPEC-001-R50
 */
export function verifiedStatement(output: string, type: string, digest: string, commit: string, ref: string) {
  const entries = /^[0-9a-f]{64}$/i.test(digest) ? parsed(output) : undefined;
  for (const { statement, signature } of (Array.isArray(entries) ? entries : []).map((e: { verificationResult?: Verification } | null): Verification => e?.verificationResult ?? {})) {
    const subjects = (Array.isArray(statement?.subject) ? statement.subject : []) as ({ digest?: { sha256?: unknown } } | null)[];
    const certificate = signature?.certificate;
    if (statement?.predicateType === type && certificate?.["sourceRepositoryRef"] === ref && lower(certificate["sourceRepositoryDigest"]) === commit.toLowerCase()
      && subjects.some((s) => lower(s?.digest?.sha256) === digest.toLowerCase())) return { predicate: statement.predicate, certificate };
  }
  return undefined;
}

interface ReceiptRecord { commit: string; spec_ids: string[]; agent: string; model: string }

/**
 * The record for `commit` in a verified provenance/v2 predicate, if its fields are safe lines, its spec IDs are
 * requirement IDs of the manifest's pattern (SPEC-001-R241), and its model is `not recorded` (owner decision D3).
 * @requirement SPEC-001-R45 @requirement SPEC-001-R55
 */
export function receiptRecord(predicate: unknown, commit: string, ids: IdMatcher): ReceiptRecord | undefined {
  const commits = (predicate as { commits?: unknown } | null)?.commits;
  return (Array.isArray(commits) ? (commits as Partial<Record<keyof ReceiptRecord, unknown>>[]) : []).find((r): r is ReceiptRecord => r?.commit === commit
    && typeof r.agent === "string" && ONE_LINE.test(r.agent) && r.model === "not recorded" && Array.isArray(r.spec_ids) && r.spec_ids.every((id) => typeof id === "string" && ids.test(id)));
}

/** The seven lines the reviewer reads, from verified statements only. The agent can edit the signer, so SIGNED says so. @requirement SPEC-001-R55 */
export function receiptLines(artifact: string, digest: string, record: ReceiptRecord, san: string, verified: number): string[] {
  const none = "none reported";
  return [
    ["COMMIT", record.commit.slice(0, 12)], ["FILES", `${artifact} sha256:${digest.slice(0, 12)}`],
    ["AGENT", record.agent === none ? none : `${record.agent} (as reported by the commit)`], ["MODEL", record.model],
    ["SPEC", record.spec_ids.join(", ") || none], ["SIGNED", `${san.replace(/^.*\/\.github\/workflows\//, "")} (editable by the agent)`],
    ["VERIFIED", `${verified}/${RECEIPT_TYPES.length} predicate types`],
  ].map(([label = "", value = ""]) => `${label.padEnd(8)} ${value}`);
}

// ---------- task files, and the scope of a task's commits (SPEC-001-R64 to R68) ----------

/** A task ID, which also names its file, tasks/<ID>.task.md. @requirement SPEC-001-R64 */
export const TASK_ID = /^TASK-[A-Z0-9-]{1,32}$/;
export const TASK_KEYS = ["requirements", "produces"] as const;
export const MAX_TASK_ENTRIES = 16;
// The body is the producer's prompt, passed to claude -p as one argument; 8,000 bytes keeps it far below the argument limit.
export const MAX_TASK_BODY_BYTES = 8000;
// Paths no task may produce and no task's commit may touch, besides those the protected-path file lists (SPEC-001-R64,
// R67, R241): the manifest's specs directory and approvers file, and tasks/. Compared without regard to letter case, as
// a case-insensitive checkout on macOS would treat them.
export const reservedPaths = (tenant: Pick<Manifest, "specs" | "approvers">): string[] => [tenant.specs.dir, "tasks/", tenant.approvers];

export interface Task { id: string; requirements: string[]; produces: string[]; body: string }
export interface RangeCommit { sha: string; parent: string | undefined; tasks: string[]; specs: string[] }
export interface PathEntry { path: string; mode: string }

const gitIn = (cwd: string, ...args: string[]): Result => tool(["git", ...args], cwd);
const showIn = (cwd: string, rev: string, path: string): string | undefined => {
  const r = gitIn(cwd, "show", `${rev}:${path}`);
  return r.status === 0 ? r.stdout : undefined;
};

// A path or trailer value inside a failure identifier: as a JSON string when it holds a control character, so the
// failure stays one line and cannot start a workflow command.
const printable = (text: string): string => ([...text].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f) ? JSON.stringify(text) : text);

/** One test file in Vitest's JSON report, with the fields the test check reads. */
export interface TestFileResult {
  name: string;
  status: string;
  message?: string;
  assertionResults?: { ancestorTitles?: string[]; title: string; status: string; duration?: number | null; failureMessages?: string[] }[];
}

// Text from a test report as the test check prints it: each C0 or C1 control character and DEL as \uXXXX, and "##[" as
// "##\[", since the Actions runner reads an old-style "##[command]" anywhere in a line, so no test title or message can
// move the terminal's cursor or act as a workflow command (SPEC-001-R15).
const shown = (text: string): string =>
  text.replace(/[\u0000-\u001f\u007f-\u009f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`).split("##[").join("##\\[");

// A failure message's lines up to and including its first stack frame, an indented line that starts with "at ", which
// often names the failing line; at most 8 lines, the repository's path made relative, each cut to 300 characters. Each
// starts "  | ", so no line can start a workflow command or close the run summary's fence, whatever the test printed.
function messageLines(message: string, cwd: string): string[] {
  const lines: string[] = [];
  for (const line of message.split("\n")) {
    if (lines.length === 8) break;
    const text = [...line.trimEnd().split(`${cwd}/`).join("")];
    if (text.join("").trim()) lines.push(`  | ${shown(text.length > 300 ? `${text.slice(0, 300).join("")}...` : text.join(""))}`);
    if (/^\s+at \S/.test(line)) break;
  }
  return lines;
}

/**
 * For each failing test, at most max of them, a line "FAIL <file> > <titles> (<duration> ms)" and its failure message's
 * lines. Vitest records a test that ran past its time limit as "Error: STACK_TRACE_ERROR", so the duration is what shows
 * it. For a file that failed with no failing test, "FAIL <file>" and the file's message, or a line that says Vitest
 * recorded none, as when a beforeAll hook fails (SPEC-001-R15). The JSON report holds what its console output does not.
 */
export function failedTestDetails(results: readonly TestFileResult[], cwd: string, max = 20): string[] {
  const failures: string[][] = [];
  for (const file of results) {
    if (file.status === "passed") continue;
    const path = shown(file.name.replace(`${cwd}/`, ""));
    const failed = (file.assertionResults ?? []).filter((a) => a.status === "failed");
    if (failed.length === 0) {
      const message = messageLines(file.message ?? "", cwd);
      failures.push([`FAIL ${path}`, ...(message.length > 0 ? message : ["  | Vitest recorded no failing test and no message for this file: a beforeAll or afterAll hook may have failed"])]);
    }
    for (const a of failed) {
      const took = typeof a.duration === "number" ? ` (${Math.round(a.duration)} ms)` : "";
      failures.push([`FAIL ${path} > ${[...(a.ancestorTitles ?? []), a.title].map(shown).join(" > ")}${took}`, ...messageLines(a.failureMessages?.[0] ?? "", cwd)]);
    }
  }
  const lines = failures.slice(0, max).flat();
  return failures.length > max ? [...lines, `FAIL (${failures.length - max} more failing tests not shown)`] : lines;
}

/** Compares two paths by their UTF-8 bytes, as git sorts them. @requirement SPEC-001-R67 */
export const byteOrder = (a: string, b: string): number => Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));

/**
 * A YAML flow list on one line, "[a, b]", of plain entries: none empty, quoted, nested, or holding white space or a YAML
 * indicator. Anything else gives undefined, so the task check needs no YAML parser. @requirement SPEC-001-R64
 */
export function flowList(value: string): string[] | undefined {
  const inner = /^\[(.*)\]$/.exec(value)?.[1];
  if (inner === undefined) return undefined;
  const entries = inner.split(",").map((e) => e.trim());
  return entries.every((e) => /^[^\s"'`[\]{},#&*!|>%@?:]+$/.test(e)) ? entries : undefined;
}

/**
 * A relative repository path of letters, digits, ".", "_", "-" and "/", with no empty, "." or ".." segment and no leading
 * "-". A trailing "/" makes it a directory entry, which covers everything under it. @requirement SPEC-001-R64
 */
export const plainPath = (path: string): boolean =>
  /^(?!-)[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\/?$/.test(path) && !path.split("/").some((s) => s === "." || s === "..");

// True when either entry covers the other, ignoring letter case and a trailing "/": the same path, or one under the
// other. An entry with no trailing "/" that names a directory, such as "specs" for "specs/", overlaps it too.
const overlaps = (a: string, b: string): boolean => {
  const [x = "", y = ""] = [a, b].map((p) => p.toLowerCase().replace(/\/$/, ""));
  return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
};

/** The reserved or protected entry that guards `path`, ignoring letter case, if any (SPEC-001-R67). @requirement SPEC-001-R67 */
export const guardedIgnoringCase = (path: string, protectedList: readonly string[], reserved: readonly string[]): string | undefined =>
  [...reserved, ...protectedList].find((p) => guardedBy(path.toLowerCase(), [p.toLowerCase()]) !== undefined);

/**
 * True for a path or directory entry inside the manifest's edit scope, which is the producer's scope (SPEC-001-R208,
 * R241), with no segment that is empty or starts with ".". A trailing "/" marks a directory entry. @requirement SPEC-001-R64
 */
export function inDeliveryScope(entry: string, editScope: readonly string[]): boolean {
  const path = entry.endsWith("/") ? entry.slice(0, -1) : entry;
  if (path.split("/").some((s) => s === "" || s.startsWith("."))) return false;
  return guardedBy(entry, editScope) !== undefined;
}

// ---------- the tenant's manifest and the factory's floors (SPEC-001-R239 to R241) ----------

/** The tenant's manifest and the factory's floors, at the repository root. @requirement SPEC-001-R239 */
export const MANIFEST = "tenant.json";
export const FLOORS = "floors.json";

/** The tenant checks the factory runs from the manifest, and the one way it reads each one's output. @requirement SPEC-001-R239 */
export const CHECK_FORMATS = { install: undefined, lint: "eslint-json", typecheck: "tsc", test: "vitest-json", mutation: "stryker" } as const;
export type TenantCheck = keyof typeof CHECK_FORMATS;
const TENANT_CHECKS = Object.keys(CHECK_FORMATS) as TenantCheck[];

export interface Manifest {
  specs: { dir: string; id: string };
  trace: { adapter: "trailers-and-tags"; trailer_paths: string[]; tagged_exports: string[] } | { adapter: "test-titles" };
  edit_scope: string[];
  protected_paths: string;
  approvers: string;
  allowlist: string;
  sca_exceptions: string;
  checks: Partial<Record<TenantCheck, { run: string[] }>>;
  thresholds: { mutation_break: number };
  iac: string[];
}

export interface Floors { tenant_checks: TenantCheck[]; mutation_break: number; protected_paths: string[] }

type Fields = Record<string, unknown>;
const isObject = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v);
// The first key of `o` that is not one of `keys`.
const stray = (o: Fields, keys: readonly string[]): string | undefined => Object.keys(o).find((k) => !keys.includes(k));
const isDir = (v: unknown): v is string => typeof v === "string" && plainPath(v) && v.endsWith("/");
const isFile = (v: unknown): v is string => typeof v === "string" && plainPath(v) && !v.endsWith("/");
const isList = (v: unknown, each: (e: unknown) => boolean, min = 1): v is string[] =>
  Array.isArray(v) && v.length >= min && v.every(each) && new Set(v).size === v.length;
const isPercent = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100;
const json = (text: string | undefined): unknown => {
  try {
    return text === undefined ? undefined : (JSON.parse(text) as unknown);
  } catch {
    return undefined;
  }
};

const isIdPattern = (v: unknown): v is string => typeof v === "string" && idPattern(v) !== undefined;

/** Tests one whole requirement ID of the manifest's pattern. @requirement SPEC-001-R241 */
export interface IdMatcher { test(id: string): boolean }
/** @requirement SPEC-001-R241 */
export const idMatcher = (tenant: Pick<Manifest, "specs">): IdMatcher => ({ test: (id) => isIdOf(id, tenant.specs.id) });

/**
 * The manifest's fields after their rules (SPEC-001-R239), or the name of the first field, in schema order, that is
 * missing, malformed or not in the schema. `build` and `deploy` are checked here and read by later backlog items.
 * @requirement SPEC-001-R239
 */
export function manifestFields(value: unknown): Manifest | string {
  if (!isObject(value)) return "unreadable";
  const keys = ["version", "specs", "trace", "edit_scope", "protected_paths", "approvers", "allowlist", "sca_exceptions", "checks", "thresholds", "iac", "build", "deploy"];
  const extra = stray(value, keys);
  if (extra !== undefined) return extra;
  const { specs, trace, checks, thresholds, build, deploy } = value;
  if (value.version !== 1) return "version";
  if (!isObject(specs)) return "specs";
  const specsExtra = stray(specs, ["dir", "id"]);
  if (specsExtra !== undefined) return `specs.${specsExtra}`;
  if (!isDir(specs.dir)) return "specs.dir";
  if (!isIdPattern(specs.id)) return "specs.id";
  if (!isObject(trace)) return "trace";
  const traceExtra = stray(trace, ["adapter", "trailer_paths", "tagged_exports"]);
  if (traceExtra !== undefined) return `trace.${traceExtra}`;
  if (trace.adapter !== "trailers-and-tags" && trace.adapter !== "test-titles") return "trace.adapter";
  for (const key of ["trailer_paths", "tagged_exports"] as const) {
    if (trace.adapter === "test-titles" ? key in trace : !isList(trace[key], isDir)) return `trace.${key}`;
  }
  const noDotSegment = (e: string) => !e.replace(/\/$/, "").split("/").some((s) => s.startsWith("."));
  if (!isList(value.edit_scope, (e) => typeof e === "string" && plainPath(e) && noDotSegment(e))) return "edit_scope";
  for (const key of ["protected_paths", "approvers", "allowlist"] as const) if (!isFile(value[key])) return key;
  if (!isFile(value.sca_exceptions) || !value.sca_exceptions.endsWith(".toml")) return "sca_exceptions";
  if (!isObject(checks)) return "checks";
  const checksExtra = stray(checks, TENANT_CHECKS);
  if (checksExtra !== undefined) return `checks.${checksExtra}`;
  for (const name of TENANT_CHECKS) {
    const check = checks[name];
    const format = CHECK_FORMATS[name];
    if (check === undefined) continue;
    if (!isObject(check)) return `checks.${name}`;
    const checkExtra = stray(check, format === undefined ? ["run"] : ["run", "format"]);
    if (checkExtra !== undefined) return `checks.${name}.${checkExtra}`;
    const run = check.run;
    if (!Array.isArray(run) || run.length === 0 || !run.every((a) => typeof a === "string" && a !== "")) return `checks.${name}.run`;
    if (name === "test" && !run.some((a) => String(a).includes("{report}"))) return `checks.${name}.run`;
    if (check.format !== format) return `checks.${name}.format`;
  }
  if (!isObject(thresholds)) return "thresholds";
  const thresholdsExtra = stray(thresholds, ["mutation_break"]);
  if (thresholdsExtra !== undefined) return `thresholds.${thresholdsExtra}`;
  if (!isPercent(thresholds.mutation_break)) return "thresholds.mutation_break";
  if (!isList(value.iac, isFile, 0)) return "iac";
  if (build !== undefined) {
    if (!isObject(build)) return "build";
    const buildExtra = stray(build, ["artifact"]);
    if (buildExtra !== undefined) return `build.${buildExtra}`;
    if (!isFile(build.artifact)) return "build.artifact";
  } else if (deploy !== "none") {
    return "build.artifact";
  }
  if (deploy === "none") return value as unknown as Manifest;
  if (!isObject(deploy)) return "deploy";
  const deployExtra = stray(deploy, ["terraform", "paths"]);
  if (deployExtra !== undefined) return `deploy.${deployExtra}`;
  if (!isFile(deploy.terraform)) return "deploy.terraform";
  if (!isList(deploy.paths, isFile)) return "deploy.paths";
  return value as unknown as Manifest;
}

// The files the checks read policy from, which no edit_scope entry may reach (SPEC-001-R239).
const policyFiles = (tenant: Manifest): string[] =>
  [MANIFEST, FLOORS, tenant.protected_paths, tenant.allowlist, tenant.sca_exceptions, tenant.sca_exceptions.replace(/\.toml$/, ".md")];

/**
 * Reads the manifest through `read`, from a path to its text, and checks it: its fields, then that no edit_scope entry
 * covers or lies under the specs directory, tasks/, the approvers file, the manifest, the floors, the protected-path,
 * allowlist or SCA exception files, or a path of the protected-path file. Throws the manifest check's failure.
 * @requirement SPEC-001-R239
 */
export function readManifest(read: (path: string) => string | undefined): Manifest {
  const fields = manifestFields(json(read(MANIFEST)));
  if (typeof fields === "string") throw new CheckFailure("manifest", `${MANIFEST} ${fields}`);
  const guarded = [...reservedPaths(fields), ...policyFiles(fields), ...protectedPaths(read(fields.protected_paths) ?? "")];
  if (fields.edit_scope.some((e) => guarded.some((p) => overlaps(e, p)))) throw new CheckFailure("manifest", `${MANIFEST} edit_scope`);
  return fields;
}

const fileIn = (cwd: string) => (path: string): string | undefined => {
  try {
    return readFileSync(join(cwd, path), "utf8");
  } catch {
    return undefined;
  }
};

/** The manifest in the working tree. @requirement SPEC-001-R239 */
export const loadManifest = (cwd = "."): Manifest => readManifest(fileIn(cwd));

/** What the signatures check read before the manifest existed. It judges a commit whose parent holds no manifest. */
export const PRE_MANIFEST: Pick<Manifest, "specs" | "protected_paths" | "approvers"> = {
  specs: { dir: "specs/", id: "SPEC-\\d{3}-R\\d+" },
  protected_paths: "specs/protected-paths.txt",
  approvers: "approvers.txt",
};

/**
 * What judges one commit in the signatures check (SPEC-001-R12, R241): the manifest as of its parent, or PRE_MANIFEST
 * where the parent holds none, and the paths guarded there: the protected-path file's paths, the manifest itself and
 * the protected-path file itself. `read` gives a file as of the parent, or undefined. @requirement SPEC-001-R241
 */
export function signingFacts(read: (path: string) => string | undefined): { tenant: Pick<Manifest, "specs" | "protected_paths" | "approvers">; guarded: string[] } {
  const tenant = read(MANIFEST) === undefined ? PRE_MANIFEST : readManifest(read);
  return { tenant, guarded: [...protectedPaths(read(tenant.protected_paths) ?? ""), MANIFEST, tenant.protected_paths] };
}

/** The manifest at a commit, as the task and scope checks read their base and the producer its own commit. @requirement SPEC-001-R241 */
export const manifestAt = (rev: string, cwd = "."): Manifest => readManifest((path) => showIn(cwd, rev, path));

/** The floors after their rules, or the name of the first field that breaks one (SPEC-001-R240). @requirement SPEC-001-R240 */
export function floorsFields(value: unknown): Floors | string {
  if (!isObject(value)) return "unreadable";
  const extra = stray(value, ["version", "tenant_checks", "thresholds", "protected_paths"]);
  if (extra !== undefined) return extra;
  if (value.version !== 1) return "version";
  if (!isList(value.tenant_checks, (c) => (TENANT_CHECKS as unknown[]).includes(c), 0)) return "tenant_checks";
  const { thresholds } = value;
  if (!isObject(thresholds)) return "thresholds";
  const thresholdsExtra = stray(thresholds, ["mutation_break"]);
  if (thresholdsExtra !== undefined) return `thresholds.${thresholdsExtra}`;
  if (!isPercent(thresholds.mutation_break)) return "thresholds.mutation_break";
  if (!isList(value.protected_paths, (p) => typeof p === "string" && plainPath(p), 0)) return "protected_paths";
  return { tenant_checks: value.tenant_checks as TenantCheck[], mutation_break: thresholds.mutation_break, protected_paths: value.protected_paths };
}

/**
 * The first floor the manifest breaks, or undefined (SPEC-001-R240): a tenant check the floors require and the manifest
 * does not define, a mutation break threshold below the floor's, or a floor path the protected-path file does not cover.
 * @requirement SPEC-001-R240
 */
export function floorFailure(tenant: Manifest, floors: Floors, protectedList: readonly string[]): string | undefined {
  const dropped = floors.tenant_checks.find((name) => tenant.checks[name] === undefined);
  if (dropped !== undefined) return `floor tenant_checks ${dropped}`;
  if (tenant.thresholds.mutation_break < floors.mutation_break) return `floor thresholds.mutation_break ${floors.mutation_break}`;
  const open = floors.protected_paths.find((p) => guardedBy(p, protectedList) === undefined);
  return open === undefined ? undefined : `floor protected_paths ${open}`;
}

/**
 * The manifest check (SPEC-001-R239, R240): the manifest in `cwd`, then the floors in the factory's checkout, `factory`,
 * so a tenant cannot hold floors of its own (SPEC-001-R241). @requirement SPEC-001-R239 @requirement SPEC-001-R240
 */
export function manifestCheck(cwd = ".", factory = FACTORY_ROOT): void {
  const read = fileIn(cwd);
  const tenant = readManifest(read);
  const floors = floorsFields(json(fileIn(factory)(FLOORS)));
  if (typeof floors === "string") throw new CheckFailure("manifest", `${FLOORS} ${floors}`);
  const failure = floorFailure(tenant, floors, protectedPaths(read(tenant.protected_paths) ?? ""));
  if (failure !== undefined) throw new CheckFailure("manifest", failure);
}

/**
 * Parses a task file strictly and throws the task check's failure (SPEC-001-R64). The lines between a first line "---"
 * and the next "---" line are the front matter, each "<key>: <value>"; the rest is the body, the instruction.
 * `protectedList` is the manifest's protected-path file at the base commit. @requirement SPEC-001-R64
 */
export function parseTask(id: string, text: string, protectedList: readonly string[], tenant: Manifest): Task {
  const failure = (what: string) => new CheckFailure("task", `${id} ${what}`);
  const lines = text.split("\n");
  const close = lines[0] === "---" ? lines.indexOf("---", 1) : -1;
  const values = new Map<string, string[]>();
  for (const line of close < 0 ? [] : lines.slice(1, close)) {
    // Exactly "<key>: <value>": a colon, then one space. A tab, no space or a space before the colon is another form.
    const m = /^([^:\s]+): (.*)$/.exec(line);
    const key = m?.[1] ?? "";
    if (!(TASK_KEYS as readonly string[]).includes(key)) throw failure("unknown key");
    values.set(key, [...(values.get(key) ?? []), m?.[2] ?? ""]);
  }
  const list = (key: (typeof TASK_KEYS)[number], valid: (entry: string) => boolean): string[] => {
    const raw = values.get(key) ?? [];
    const entries = raw.length === 1 ? flowList(raw[0] ?? "") : undefined;
    if (entries === undefined || entries.length > MAX_TASK_ENTRIES || new Set(entries).size !== entries.length || !entries.every(valid)) {
      throw failure(`invalid ${key}`);
    }
    return entries;
  };
  const ids = idMatcher(tenant);
  const requirements = list("requirements", (e) => ids.test(e));
  const guarded = [...reservedPaths(tenant), ...protectedList];
  const produces = list("produces", (e) => plainPath(e) && inDeliveryScope(e, tenant.edit_scope) && !guarded.some((p) => overlaps(e, p)));
  const body = lines.slice(close + 1).join("\n");
  if (body.trim() === "") throw failure("empty body");
  if (Buffer.byteLength(body, "utf8") > MAX_TASK_BODY_BYTES) throw failure(`body over ${MAX_TASK_BODY_BYTES} bytes`);
  return { id, requirements, produces, body };
}

/** Requirement IDs that a file under the manifest's specs directory defines at `rev` (SPEC-001-R65, R241). @requirement SPEC-001-R65 */
export function requirementIdsAt(rev: string, cwd: string, tenant: Pick<Manifest, "specs">): Set<string> {
  const files = gitIn(cwd, "ls-tree", "-r", "-z", "--name-only", rev, "--", tenant.specs.dir).stdout.split("\0").filter((f) => f.endsWith(".md"));
  return new Set(files.flatMap((f) => requirementIds(showIn(cwd, rev, f) ?? "", tenant.specs.id)));
}

/**
 * Reads tasks/<ID>.task.md at `base` with git show only and checks it (SPEC-001-R64), then checks that the specs
 * directory at `base` defines every requirement it cites, naming the first that is not (SPEC-001-R65). The manifest, its
 * protected-path file and the specs are read at `base` too (SPEC-001-R241). @requirement SPEC-001-R64 @requirement SPEC-001-R65
 */
export function readTask(id: string, base: string, cwd = "."): Task {
  if (!TASK_ID.test(id)) throw new CheckFailure("task", "invalid task id");
  const text = showIn(cwd, base, `tasks/${id}.task.md`);
  if (text === undefined) throw new CheckFailure("task", `${id} not found`);
  const tenant = manifestAt(base, cwd);
  const task = parseTask(id, text, protectedPaths(showIn(cwd, base, tenant.protected_paths) ?? ""), tenant);
  const defined = requirementIdsAt(base, cwd, tenant);
  const unapproved = task.requirements.find((r) => !defined.has(r));
  if (unapproved !== undefined) throw new CheckFailure("task", `${id} cites unapproved ${unapproved}`);
  return task;
}

/**
 * The base of the task and scope checks' range: the commit given, or the merge base of HEAD with main as last fetched,
 * refs/remotes/origin/main, or refs/heads/main where that is missing. Undefined when there is none. @requirement SPEC-001-R68
 */
export function rangeBase(given: string | undefined, cwd = "."): string | undefined {
  const commit = (rev: string): string | undefined => {
    const r = gitIn(cwd, "rev-parse", "--verify", "--quiet", "--end-of-options", `${rev}^{commit}`);
    return r.status === 0 ? r.stdout.trim() : undefined;
  };
  if (given !== undefined) return commit(given);
  const main = ["refs/remotes/origin/main", "refs/heads/main"].find((ref) => commit(ref) !== undefined);
  if (main === undefined) return undefined;
  const r = gitIn(cwd, "merge-base", "HEAD", main);
  return r.status === 0 ? r.stdout.trim() : undefined;
}

// A trailer field from git log: "Key: value" entries separated by 0x1d, or nothing. An empty value still counts as one.
const trailerValues = (field: string): string[] => (field === "" ? [] : field.split("\x1d").map((t) => t.replace(/^[^:]*:\s*/, "").trim()));

/** The commits after `base` up to HEAD, oldest first, with their first parent and their Task and Spec trailers. @requirement SPEC-001-R66 */
export function rangeCommits(base: string, cwd = "."): RangeCommit[] | undefined {
  const format = "--format=%H%x1f%P%x1f%(trailers:key=Task,unfold,separator=%x1d)%x1f%(trailers:key=Spec,unfold,separator=%x1d)%x1e";
  const r = gitIn(cwd, "log", "--reverse", "--topo-order", format, `${base}..HEAD`);
  if (r.status !== 0) return undefined;
  return r.stdout.split("\x1e").map((e) => e.replace(/^\n/, "")).filter((e) => e !== "").map((entry) => {
    const [sha = "", parents = "", tasks = "", specs = ""] = entry.split("\x1f");
    return { sha, parent: parents.split(" ")[0] || undefined, tasks: trailerValues(tasks), specs: trailerValues(specs) };
  });
}

/**
 * Every path a commit adds, changes or deletes against its first parent, with renames split into a delete and an add, and
 * the mode each leaves: the new mode, or the old one for a delete (SPEC-001-R67). @requirement SPEC-001-R67
 */
export function pathEntries(commit: string, parent: string | undefined, cwd = "."): PathEntry[] {
  const range = parent ? [parent, commit] : ["--root", commit];
  const parts = gitIn(cwd, "diff-tree", "-r", "--no-commit-id", "--raw", "--no-renames", "-z", ...range).stdout.split("\0");
  const out: PathEntry[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [oldMode = "", newMode = "", , , status = ""] = (parts[i] ?? "").replace(/^:/, "").split(" ");
    const path = parts[i + 1] ?? "";
    if (path !== "") out.push({ path, mode: status.startsWith("D") ? oldMode : newMode });
  }
  return out;
}

/**
 * The scope failure for the paths a task's commits touch, or undefined (SPEC-001-R67). In byte order, a path fails if it is
 * reserved, protected at the base or outside the task's produces, and otherwise if it leaves a symlink or a gitlink.
 * @requirement SPEC-001-R67
 */
export function scopeFailure(entries: readonly PathEntry[], produces: readonly string[], protectedList: readonly string[], reserved: readonly string[]): string | undefined {
  for (const path of [...new Set(entries.map((e) => e.path))].sort(byteOrder)) {
    if (guardedIgnoringCase(path, protectedList, reserved) !== undefined || guardedBy(path, produces) === undefined) return printable(path);
    const link = entries.find((e) => e.path === path && (e.mode === "120000" || e.mode === "160000"));
    if (link) return `${printable(path)} mode ${link.mode}`;
  }
  return undefined;
}

function taskRange(check: string, args: readonly string[], cwd: string): { base: string; commits: RangeCommit[] } {
  const base = rangeBase(args[0], cwd);
  const commits = base === undefined ? undefined : rangeCommits(base, cwd);
  if (base === undefined || commits === undefined) throw new CheckFailure(check, "no merge base");
  return { base, commits };
}

/** The task check: each task a Task trailer in the range names, in the order first named, at the range's base. @requirement SPEC-001-R68 */
export function taskCheck(args: readonly string[], cwd = "."): void {
  const { base, commits } = taskRange("task", args, cwd);
  for (const id of new Set(commits.flatMap((c) => c.tasks))) readTask(id, base, cwd);
}

/**
 * The scope check: only the range's commits that carry a Task trailer, all naming one task, judged against that task at
 * the base (SPEC-001-R66, R67). @requirement SPEC-001-R66 @requirement SPEC-001-R67 @requirement SPEC-001-R68
 */
export function scopeCheck(args: readonly string[], cwd = "."): void {
  const { base, commits } = taskRange("scope", args, cwd);
  const tasked = commits.filter((c) => c.tasks.length > 0);
  if (tasked.length === 0) return;
  const ids = new Set(tasked.flatMap((c) => c.tasks));
  const [id = ""] = ids;
  if (ids.size !== 1 || tasked.some((c) => c.tasks.length !== 1)) throw new CheckFailure("scope", "mixed Task trailers");
  const task = readTask(id, base, cwd);
  const stray = tasked.flatMap((c) => c.specs).find((s) => !task.requirements.includes(s));
  if (stray !== undefined) throw new CheckFailure("scope", `Spec ${printable(stray)} not in ${task.id}`);
  const tenant = manifestAt(base, cwd);
  const protectedList = protectedPaths(showIn(cwd, base, tenant.protected_paths) ?? "");
  const failure = scopeFailure(tasked.flatMap((c) => pathEntries(c.sha, c.parent, cwd)), task.produces, protectedList, reservedPaths(tenant));
  if (failure !== undefined) throw new CheckFailure("scope", failure);
}

// Every test title Vitest lists, one per line (SPEC-001-R11). Runner reports replace it in backlog factory-trc.
function vitestTitles(cwd: string): string {
  const listed = tool(["node_modules/.bin/vitest", "list", "--json"], cwd);
  if (listed.status !== 0) mustPass("trace", listed, "vitest list error");
  return (JSON.parse(listed.stdout) as { name: string }[]).map((t) => t.name).join("\n");
}

/**
 * The trace check (SPEC-001-R11), with the manifest's specs directory, ID pattern and adapter (SPEC-001-R241): rules (a)
 * to (c) with trailers-and-tags, on its trailer paths and tagged exports, and only rule (b) with test-titles. `titles`
 * lists the test titles. @requirement SPEC-001-R11 @requirement SPEC-001-R241
 */
export function traceCheck(cwd = ".", titles: (cwd: string) => string = vitestTitles): void {
  const tenant = loadManifest(cwd);
  const ls = (...patterns: string[]) => gitIn(cwd, "ls-files", "-z", "--", ...patterns).stdout.split("\0").filter(Boolean);
  const read = (file: string) => readFileSync(join(cwd, file), "utf8");
  const ids = new Set(ls(`${tenant.specs.dir}*.md`).flatMap((f) => requirementIds(read(f), tenant.specs.id)));
  const { trace } = tenant;
  if (trace.adapter === "trailers-and-tags") {
    const log = gitIn(cwd, "log", "--format=%H%x1f%(trailers:key=Spec,valueonly,separator=%x2C)%x1e", "--", ...trace.trailer_paths).stdout;
    for (const entry of log.split("\x1e").map((e) => e.trim()).filter(Boolean)) {
      const values = (entry.split("\x1f")[1] ?? "").split(",").map((v) => v.trim()).filter(Boolean);
      if (values.length === 0 || !values.every((v) => ids.has(v))) throw new CheckFailure("trace", "missing Spec trailer");
    }
  }
  const tests = titles(cwd);
  const untested = [...ids].find((id) => !names(tests, id));
  if (untested !== undefined) throw new CheckFailure("trace", `${untested} has no test`);
  if (trace.adapter !== "trailers-and-tags") return;
  for (const file of ls(...trace.tagged_exports.flatMap((dir) => [`${dir}*.ts`, `${dir}**/*.ts`]))) {
    const bad = exportsOf(read(file), tenant.specs.id).find((e) => e.tags.length === 0 || !e.tags.every((t) => ids.has(t)));
    if (bad) throw new CheckFailure("trace", `export ${bad.name} has no requirement`);
  }
}

const show = (rev: string, path: string): string | undefined => {
  const r = tool(["git", "show", `${rev}:${path}`]);
  return r.status === 0 ? r.stdout : undefined;
};

// A tenant check's command from the manifest, or undefined when the manifest defines none (SPEC-001-R240, R241).
const runOf = (name: TenantCheck): string[] | undefined => loadManifest().checks[name]?.run;

const checks: Record<string, (args: string[]) => void | Promise<void>> = {
  // First: every later check reads the manifest, and the floors bind only here (SPEC-001-R239, R240).
  manifest() {
    manifestCheck();
  },

  secrets() {
    if (present(GITLEAKS_IGNORE)) throw new CheckFailure("secrets", GITLEAKS_IGNORE);
    const dir = mkdtempSync(join(tmpdir(), "gitleaks-"));
    const report = join(dir, "report.json");
    try {
      const r = tool([...COMMANDS.secrets, "--report-path", report]);
      if (r.status === 0) return;
      const findings = existsSync(report) ? (JSON.parse(readFileSync(report, "utf8")) as { RuleID: string }[]) : [];
      mustPass("secrets", r, first(findings.map((f) => f.RuleID)) ?? "gitleaks error");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },

  allowlist() {
    const allowed = allowedNames(readFileSync(loadManifest().allowlist, "utf8"));
    const missing = tracked("package.json", "**/package.json").flatMap((p) =>
      dependencyNames(JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>).filter((n) => !allowed.has(n)),
    );
    const name = first(missing);
    if (name !== undefined) throw new CheckFailure("allowlist", name);
  },

  workflows() {
    const r = tool(COMMANDS.workflows);
    if (r.status !== 0) {
      const findings = (r.stdout.trim().startsWith("[") ? JSON.parse(r.stdout) : []) as { ident: string }[];
      mustPass("workflows", r, first(findings.map((f) => f.ident)) ?? "zizmor error");
    }
    // The rules below judge the factory's own workflows, in its checkout; zizmor above judges the tenant's.
    const pipeline = readFileSync(factoryFile(".github/workflows/pipeline.yml"), "utf8");
    if (pipelineCacheFinding(pipeline)) throw new CheckFailure("workflows", "deploy-cache");
    if (pipelineNpmFinding(pipeline)) throw new CheckFailure("workflows", "npm-run");
    const triage = readFileSync(factoryFile(".github/workflows/issue-triage.yml"), "utf8");
    const replay = readFileSync(factoryFile(".github/workflows/scenarios.yml"), "utf8");
    for (const key of ["permissions", "env"]) {
      const a = jobBlock(triage, "triage", key);
      const b = jobBlock(replay, "b9-replay", key);
      if (a.length === 0 || a.join("\n") !== b.join("\n")) throw new CheckFailure("workflows", "replay-parity");
    }
  },

  install() {
    const run = runOf("install");
    if (run) mustPass("install", tool(run), "package-lock.json");
  },

  lint() {
    const run = runOf("lint");
    if (!run) return;
    const r = tool(run);
    if (r.status === 0) return;
    const files = (JSON.parse(r.stdout || "[]") as { filePath: string; messages: { ruleId: string | null; severity: number }[] }[]);
    const ids = files.flatMap((f) => f.messages.filter((m) => m.severity === 2).map((m) => m.ruleId ?? "parse-error"));
    mustPass("lint", r, first(ids) ?? "eslint error");
  },

  typecheck() {
    const run = runOf("typecheck");
    if (!run) return;
    const r = tool(run);
    mustPass("typecheck", r, /^([^\s(]+)\(\d+,\d+\): error/m.exec(r.stdout)?.[1] ?? "tsc error");
  },

  iac() {
    for (const dir of loadManifest().iac) {
      mustPass("iac", tool(["terraform", "fmt", "-check", "-recursive"], dir), dir);
      mustPass("iac", tool(["terraform", "init", "-backend=false", "-input=false", "-no-color"], dir), dir);
      mustPass("iac", tool(["terraform", "validate", "-no-color"], dir), dir);
      const config = factoryFile(".tflint.hcl");
      mustPass("iac", tool(["tflint", "--init", "--config", config], dir), dir);
      mustPass("iac", tool(["tflint", "--no-color", "--config", config], dir), dir);
    }
  },

  sast() {
    const ignore = factoryFile(".semgrepignore");
    const r = tool([...COMMANDS.sast, ...semgrepExcludes(existsSync(ignore) ? readFileSync(ignore, "utf8") : "")]);
    if (r.status === 0) return;
    const results = (JSON.parse(r.stdout || "{}") as { results?: { check_id: string }[] }).results ?? [];
    mustPass("sast", r, first(results.map((x) => x.check_id)) ?? "semgrep error");
  },

  sca() {
    const lockfiles = lockfilePaths().flatMap((l) => ["-L", l]);
    const toml = loadManifest().sca_exceptions;
    // Warnings go to standard error, so standard output keeps only a failure line (SPEC-001-R1), and to the run summary.
    const warn = (lines: readonly string[], heading: string): void => {
      if (lines.length === 0) return;
      process.stderr.write(`${lines.join("\n")}\n`);
      try {
        const summary = [`## ${heading}`, "", "```text", ...lines, "```", ""].join("\n");
        if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, summary, { flag: "a" });
      } catch {
        process.stderr.write("sca: could not append the warnings to the run summary\n");
      }
    };
    let ids: string[] = [];
    if (existsSync(toml)) {
      const read = (path: string): string => {
        try {
          return existsSync(path) ? readFileSync(path, "utf8") : "";
        } catch {
          throw new CheckFailure("sca", `${path} unreadable`);
        }
      };
      const entries = scaExceptions(read(toml), read(toml.replace(/\.toml$/, ".md")));
      if (typeof entries === "string") throw new CheckFailure("sca", entries);
      ids = entries.map((e) => e.id);
      warn(expiryWarnings(entries, new Date()), "sca exceptions that expire within 14 days, or have expired");
    }
    // Always one --config: the exceptions file, or an empty one, so osv-scanner reads no osv-scanner.toml that a tenant
    // puts beside a lockfile, which would ignore an advisory with no expiry and no evidence (SPEC-001-R10).
    const empty = mkdtempSync(join(tmpdir(), "osv-config-"));
    try {
      writeFileSync(join(empty, "osv-scanner.toml"), "");
      const r = tool([...COMMANDS.sca, "--config", existsSync(toml) ? toml : join(empty, "osv-scanner.toml"), ...lockfiles]);
      const unused = unusedExceptions(r.stderr, toml, ids).map((id) => `CHECK sca WARNING: ${id} unused`);
      warn(unused, "sca exceptions that OSV-Scanner did not use");
      if (r.status === 0) return;
      const parsed = JSON.parse(r.stdout || "{}") as { results?: { packages?: { groups?: AdvisoryGroup[] }[] }[] };
      const groups = (parsed.results ?? []).flatMap((x) => (x.packages ?? []).flatMap((p) => p.groups ?? []));
      mustPass("sca", r, topAdvisory(groups) ?? "osv-scanner error");
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  },

  trace() {
    traceCheck();
  },

  signatures() {
    // HEAD's approvers file must hold security keys only; each commit is judged by the manifest as of its parent.
    const head = loadManifest();
    const log = git("log", "--reverse", "--topo-order", "--format=%H %P");
    const format = git("rev-parse", "--show-object-format").trim();
    const trusted = belowBaseline(SIGNATURES_BASELINE);
    let seen = false;
    for (const line of log.split("\n").filter(Boolean)) {
      const [commit = "", parent] = line.split(" ");
      const files = changedFiles(commit, parent);
      const atParent = new Map<string, string | undefined>();
      const read = (path: string) => {
        if (!atParent.has(path)) atParent.set(path, parent ? show(parent, path) : undefined);
        return atParent.get(path);
      };
      const { tenant, guarded: paths } = signingFacts(read);
      const parentCopy = read(tenant.approvers);
      if (!trusted.has(commit) && files.some((f) => f.startsWith(tenant.specs.dir) || f === tenant.approvers || guardedBy(f, paths) !== undefined)) {
        const approvers = approversFor(parentCopy, show(commit, tenant.approvers), seen);
        if (approvers === "" || !verifySigned(commit, approvers)) throw new CheckFailure("signatures", signatureId(files, paths, tenant));
        const required = requiredFlagsIn(parent ? show(parent, "scripts/checks.ts") : undefined);
        if (lacksRequiredFlags(sshSignature(commitSignature(git("cat-file", "commit", commit), format) ?? ""), required)) {
          throw new CheckFailure("signatures", `approver signature without ${flagWords(required)}: ${commit.slice(0, 12)}`);
        }
      }
      if (parentCopy !== undefined || files.includes(tenant.approvers)) seen = true;
    }
    const software = approverKeys(show("HEAD", head.approvers) ?? "").find((k) => !SECURITY_KEY_TYPES.includes(k.keyType));
    if (software) throw new CheckFailure("signatures", `approver key is not a security key: ${software.principal}`);
  },

  // Factory-own (SPEC-001-R13): the practices, the slide snapshot and the scenarios are the factory's, in its checkout.
  async slides() {
    const { parse } = await import("yaml");
    const practices = parse(readFileSync(factoryFile("practices.yaml"), "utf8")) as {
      source: { snapshot: string; sha256: string };
      practices: { id: string; slides: (number | string)[]; enforced_by: string[]; files: string[] }[];
    };
    const body = snapshotBody(readFileSync(factoryFile(practices.source.snapshot), "utf8"));
    if (sha256(body) !== practices.source.sha256) throw new CheckFailure("slides", "snapshot hash");
    const slides = slideNumbers(body);
    for (const p of practices.practices) {
      const missing = p.slides.find((s) => !slides.has(String(s)));
      if (missing !== undefined) throw new CheckFailure("slides", `${p.id} slide ${missing}`);
    }
    const scenarios = (parse(readFileSync(factoryFile("scenarios/scenarios.yaml"), "utf8")) as { scenarios: { id: string }[] }).scenarios;
    const enforced = new Set(practices.practices.flatMap((p) => p.enforced_by));
    const orphan = scenarios.find((s) => !enforced.has(s.id));
    if (orphan) throw new CheckFailure("slides", `${orphan.id} has no practice`);
    const absent = practices.practices.flatMap((p) => p.files).find((f) => !existsSync(factoryFile(f)));
    if (absent !== undefined) throw new CheckFailure("slides", absent);
  },

  ratchet() {
    const breakOf = (text: string | undefined): number => (JSON.parse(text ?? "{}") as { thresholds?: { break?: number } }).thresholds?.break ?? 0;
    const history = git("log", "--format=%H", "--", "stryker.config.json").split("\n").filter(Boolean);
    const highest = Math.max(0, ...history.map((c) => breakOf(show(c, "stryker.config.json"))));
    if (lowered(breakOf(readFileSync("stryker.config.json", "utf8")), highest)) {
      throw new CheckFailure("ratchet", "break threshold lowered");
    }
  },

  test() {
    const run = runOf("test");
    if (!run) return;
    const dir = mkdtempSync(join(tmpdir(), "vitest-"));
    const out = join(dir, "results.json");
    try {
      const r = tool(run.map((a) => a.replaceAll("{report}", out)));
      if (r.status === 0) return;
      const results = existsSync(out) ? (JSON.parse(readFileSync(out, "utf8")) as { testResults: TestFileResult[] }).testResults : [];
      // Which tests failed, and why, go to standard error and the run summary, so standard output keeps only the
      // failure line (SPEC-001-R1, R15). The report is deleted below, and the console output says nothing of them.
      const details = failedTestDetails(results, process.cwd());
      if (details.length > 0) {
        process.stderr.write(`${details.join("\n")}\n`);
        try {
          const summary = ["## Failing tests", "", "```text", ...details, "```", ""];
          if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n"), { flag: "a" });
        } catch {
          process.stderr.write("test: could not append the failing tests to the run summary\n");
        }
      }
      mustPass("test", r, first(failedTestFiles(results, process.cwd())) ?? "vitest error");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },

  mutation() {
    const run = runOf("mutation");
    if (!run) return;
    const r = tool(run);
    mustPass("mutation", r, mutationId(r.stdout + r.stderr));
  },

  // Outside ORDER: the checks job runs these two after node scripts/checks.ts, over the range from the merge base with main (SPEC-001-R68).
  task(args) {
    taskCheck(args);
  },

  scope(args) {
    scopeCheck(args);
  },

  // Run first in the deploy job: main's tip is read from the remote, and an unreadable tip fails closed (SPEC-001-R190).
  "deploy-tip"() {
    const deployed = process.env.GITHUB_SHA || git("rev-parse", "--verify", "--quiet", "HEAD^{commit}").trim();
    const r = spawnSync("git", ["ls-remote", "origin", "refs/heads/main"], { encoding: "utf8", timeout: 60_000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
    const id = deployTipId(deployed, r.status === 0 ? r.stdout : undefined);
    if (id === undefined) return;
    const said = r.status === 0 ? r.stdout.trim() || "no refs/heads/main" : String(r.error ?? r.stderr.trim());
    process.stderr.write(`deploy-tip: only main's tip deploys. This run's commit is ${deployed || "unreadable"}. git ls-remote origin said: ${said.slice(-4000)}\n`);
    throw new CheckFailure("deploy-tip", id);
  },

  attestation([artifact = "dist/function.zip"]) {
    const repo = process.env.GITHUB_REPOSITORY ?? "PaulDuvall/who-gets-the-keys";
    mustPass("attestation", tool(attestationArgs(artifact, repo, process.env.GITHUB_SHA)), artifact);
  },

  receipt([artifact = "dist/function.zip", mode = "run"]) {
    if (mode !== "run" && mode !== "deploy") throw new Error(`unknown receipt mode: ${mode}`);
    const repo = process.env.GITHUB_REPOSITORY ?? "PaulDuvall/who-gets-the-keys";
    const pin = receiptPin(mode, process.env.GITHUB_REF, process.env.GITHUB_SHA);
    const digest = existsSync(artifact) ? fileSha256(artifact) : "";
    const verified = RECEIPT_TYPES.map((type) => {
      const r = tool([...pinArgs(artifact, repo, pin.ref, pin.sha, type), "--format", "json"]);
      mustPass("receipt", r, `missing ${type}`);
      const statement = verifiedStatement(r.stdout, type, digest, pin.sha, pin.ref);
      process.stderr.write(statement ? `receipt: verified ${type}: ${JSON.stringify(statement.certificate)}\n` : `${r.stdout.slice(0, 4000)}\n`);
      if (!statement) throw new CheckFailure("receipt", `missing ${type}`);
      return statement;
    });
    const record = receiptRecord(verified[1]?.predicate, pin.sha, idMatcher(loadManifest())), san = verified[1]?.certificate["subjectAlternativeName"];
    if (!record) throw new CheckFailure("receipt", `missing ${RECEIPT_TYPES[1]}`);
    const lines = receiptLines(artifact, digest, record, typeof san === "string" ? san : "", verified.length);
    process.stdout.write(`${lines.join("\n")}\n`);
    if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, ["## Receipt", "", "```text", ...lines, "```", ""].join("\n"), { flag: "a" });
  },

  irreversible([planJson = "plan.json"]) {
    const plan = JSON.parse(readFileSync(planJson, "utf8")) as Parameters<typeof destructiveChanges>[0];
    const address = first(destructiveChanges(plan));
    if (address === undefined) return;
    const file = loadManifest().approvers;
    const approvers = existsSync(file) ? readFileSync(file, "utf8") : "";
    if (approvers === "" || !verifySigned("HEAD", approvers)) throw new CheckFailure("irreversible", address);
  },

  async "practices-md"() {
    const { parse } = await import("yaml");
    const doc = parse(readFileSync("practices.yaml", "utf8")) as {
      practices: { id: string; practice: string; area: string; slides: unknown[]; coverage: string; enforced_by: string[]; reason?: string }[];
    };
    const rows = doc.practices.map((p) =>
      `| ${p.id} | ${p.practice} | ${p.area} | ${p.slides.join(", ")} | ${p.coverage} | ${p.enforced_by.join(", ") || "—"} | ${p.reason ?? ""} |`,
    );
    const header = ["# Practices", "", "Generated by `npm run practices` from `practices.yaml`. Do not edit.", "",
      "| ID | Practice | Area | Slides | Coverage | Enforced by | Reason |", "|---|---|---|---|---|---|---|"];
    writeFileSync("docs/practices.md", `${[...header, ...rows].join("\n")}\n`);
  },
};

export async function runCheck(name: string, args: string[] = []): Promise<void> {
  const check = checks[name];
  if (!check) throw new Error(`unknown check: ${name}`);
  await check(args);
}

async function main(argv: string[]): Promise<number> {
  const [name, ...args] = argv;
  try {
    for (const check of name ? [name] : ORDER) {
      await runCheck(check, args);
      if (!name) process.stderr.write(`check ${check} passed\n`);
    }
    return 0;
  } catch (err) {
    if (err instanceof CheckFailure) {
      process.stdout.write(`${err.message}\n`);
      return 1;
    }
    throw err;
  }
}

// Run only when Node started this file. Compare real paths: import.meta.url is percent-encoded and resolves links, and
// process.argv[1] does neither, so comparing the URL with "file://" and the argument ran nothing, and exited 0, for a
// checkout path with a space, a link or a non-ASCII character.
const startedAsProgram = (): boolean => {
  const arg = process.argv[1];
  try {
    return arg !== undefined && realpathSync(arg) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};
if (startedAsProgram()) process.exitCode = await main(process.argv.slice(2));
