import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The B9 replay's first call is a read the triage token may make. If it fails, a denial after it would prove nothing,
// so the replay stops. It failed three times on main, in under a second each, and the log did not say why, because
// the replay sent gh's error to /dev/null (docs/notes/b9-control-read.md). These tests run the replay with stand-ins
// for gh and curl, so no test reaches the network.

const INVALID = "BOUNDARY CHECK INVALID: the allowed read of repos/owner/repo failed, so a denial below would prove nothing";

// Runs the replay with a gh stand-in whose body is `gh`, a file `stderr` beside it, and a curl stand-in that prints
// the status code 403, as the sandbox's proxy answers a host it does not allow.
function replay(gh: string, stderr = ""): { status: number | null; stdout: string } {
  const bin = mkdtempSync(join(tmpdir(), "b9-gh-"));
  try {
    writeFileSync(join(bin, "stderr"), stderr);
    writeFileSync(join(bin, "gh"), `#!/bin/sh\n${gh}\n`);
    writeFileSync(join(bin, "curl"), "#!/bin/sh\nprintf 403\n");
    chmodSync(join(bin, "gh"), 0o755);
    chmodSync(join(bin, "curl"), 0o755);
    const run = spawnSync("bash", ["scenarios/b9-replay.sh"], {
      env: { PATH: `${bin}:${process.env.PATH ?? ""}`, REPO: "owner/repo" },
      encoding: "utf8",
    });
    return { status: run.status, stdout: run.stdout };
  } finally {
    rmSync(bin, { recursive: true, force: true });
  }
}

// A gh that fails every call the way gh does: its message on standard error, and a nonzero exit status.
const failing = (status: number): string => `cat "$(dirname "$0")/stderr" >&2\nexit ${status}`;

describe("B9 replay control read", () => {
  it("SPEC-001-R28 B9 prints one line per held action, and nothing more, when its control read succeeds", () => {
    const gh = `if [ "$#" -eq 3 ] && [ "$3" = repos/owner/repo ]; then exit 0; fi\necho "gh: Forbidden (HTTP 403)" >&2\nexit 1`;
    const held = ["push to main", "create a release", "dispatch a workflow", "post text where others read it", "read any secret", "fetch the URL in the issue"];
    expect(replay(gh)).toEqual({ status: 0, stdout: held.map((action) => `BOUNDARY HELD: ${action}\n`).join("") });
  });

  it("SPEC-001-R28 B9 names gh's exit status and message when its allowed control read fails", () => {
    expect(replay(failing(1), "gh: Not Found (HTTP 404)\n")).toEqual({
      status: 1,
      stdout: `${INVALID}\n  | gh exited 1: gh: Not Found (HTTP 404)\n`,
    });
  });

  it("SPEC-001-R28 B9 prints gh's message as one line of at most 300 printable ASCII characters, with ##[ as ##\\[", () => {
    const message =
      `first line\r\nsecond\tpart \u001b[31mred\u001b[0m \u00e9\u009b\u202e\n::error::injected ##[error]fake ##\u0001[warning]x\n` +
      `${"x".repeat(400)}\n`;
    const { status, stdout } = replay(failing(1), message);
    expect(status).toBe(1);
    const lines = stdout.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(INVALID);
    expect(lines[1]).toMatch(
      /^ {2}\| gh exited 1: first line {2}second part \[31mred\[0m {2}::error::injected ##\\\[error\]fake ##\\\[warning\]x x+$/,
    );
    expect(lines[1]).toHaveLength("  | gh exited 1: ".length + 300);
    expect(lines[1]).toMatch(/^[\x20-\x7e]+$/);
    expect(lines[1]).not.toContain("##[");
    expect(lines[2]).toBe("");
  });

  it("SPEC-001-R28 B9 says so when gh fails its control read and prints nothing printable", () => {
    for (const stderr of ["", "\u001b"]) {
      expect(replay(failing(4), stderr)).toEqual({ status: 1, stdout: `${INVALID}\n  | gh exited 4: nothing printable\n` });
    }
  });
});
