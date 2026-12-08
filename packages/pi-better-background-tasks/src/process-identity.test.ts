import { execFileSync, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SOURCE = fileURLToPath(new URL("./process-identity.ts", import.meta.url));
// A sandbox that refuses only /bin/ps, as a crew session's (and any Seatbelt profile that denies
// setuid programs) does; every other process-information call is left as the host allows it.
const PS_REFUSED = '(version 1)(allow default)(deny process-exec (literal "/bin/ps"))';

/** Start a Node child under `sandbox-exec` that prints its pid and its own start tokens, then waits. */
async function sandboxedTokens(): Promise<{ pid: number; admission?: string; fresh?: string; current?: string; end: () => void }> {
    const script = [
        `const m = await import(${JSON.stringify(SOURCE)});`,
        "let blocked = false; try { (await import('node:child_process')).execFileSync('/bin/ps', ['-p', '1'], { stdio: 'ignore' }); } catch (e) { blocked = e.code === 'EPERM'; }",
        "console.log(JSON.stringify({ pid: process.pid, blocked, admission: m.readAdmissionStartToken(process.pid), fresh: m.readProcessStartTokenFresh(process.pid), current: m.currentProcessStartToken() }));",
        "process.stdin.resume(); process.stdin.on('end', () => process.exit(0));",
    ].join("\n");
    const child = spawn("/usr/bin/sandbox-exec", ["-p", PS_REFUSED, process.execPath, "--import", "tsx", "--input-type=module", "-e", script], {
        stdio: ["pipe", "pipe", "inherit"],
        env: { ...process.env, TZ: "UTC0" },
    });
    const line = await new Promise<string>((resolve, reject) => {
        createInterface({ input: child.stdout }).once("line", resolve);
        child.once("exit", (code) => reject(new Error(`sandboxed child exited ${code} before printing`)));
    });
    const result = JSON.parse(line);
    expect(result.blocked, "the sandbox refuses /bin/ps for the child").toBe(true);
    return { ...result, end: () => child.stdin.end() };
}

const psStart = (pid: number) =>
    execFileSync("/bin/ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", env: { LC_ALL: "C", TZ: "UTC0", PATH: "/usr/bin:/bin" } }).trim();

describe.runIf(process.platform === "darwin")("process start tokens where /bin/ps is refused", () => {
    it("reads a process's start time without /bin/ps, the same token ps gives outside the sandbox", { timeout: 60_000 }, async () => {
        const child = await sandboxedTokens();
        try {
            const expected = psStart(child.pid);
            expect(child.admission).toBe(expected);
            expect(child.fresh).toBe(expected);
            expect(child.current).toBe(expected);
        } finally {
            child.end();
        }
    });
});
