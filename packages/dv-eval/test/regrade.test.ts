// Regrade: snapshot do workspace final por degrau e reavaliação com o oráculo atual, sem modelo.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { regradeRunDir, regradeStep, WORKSPACE_SNAPSHOT_DIR } from "../src/bench/regrade.ts";
import { runSmoke } from "../src/smoke/runner.ts";

// Oráculo sintético em Python, como os oráculos do corpus: PASS (0) se ../work/answer.txt contiver "ok".
const ORACLE = ["python3", "check.py"];
const ORACLE_SCRIPT = `import os, sys\np = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "work", "answer.txt")\nsys.exit(0 if open(p).read().strip() == "ok" else 1)\n`;

function makeTask(root: string): string {
	const taskDir = join(root, "task");
	mkdirSync(join(taskDir, "oracle"), { recursive: true });
	mkdirSync(join(taskDir, "workspace"), { recursive: true });
	writeFileSync(join(taskDir, "oracle", "check.py"), ORACLE_SCRIPT);
	writeFileSync(
		join(taskDir, "task.json"),
		JSON.stringify({
			schema: "dv-eval-task-v1",
			id: "synthetic-regrade",
			prompt: "responda ok em answer.txt",
			workspace_dir: "workspace",
			oracle: { dir: "oracle", command: ORACLE, timeout_ms: 10_000 },
		}),
	);
	return taskDir;
}

function makeStep(runDir: string, name: string, opts: { answer?: string; recorded?: string }): void {
	const stepDir = join(runDir, name);
	mkdirSync(stepDir, { recursive: true });
	if (opts.answer !== undefined) {
		mkdirSync(join(stepDir, WORKSPACE_SNAPSHOT_DIR), { recursive: true });
		writeFileSync(join(stepDir, WORKSPACE_SNAPSHOT_DIR, "answer.txt"), opts.answer);
	}
	if (opts.recorded !== undefined) {
		writeFileSync(join(stepDir, "result.json"), JSON.stringify({ verdict: opts.recorded }));
	}
}

test("regrade: detecta inversão, confirma veredito igual e pula degrau sem snapshot ou sem result", async () => {
	const root = mkdtempSync(join(tmpdir(), "dv-regrade-"));
	try {
		const taskDir = makeTask(root);
		const runDir = join(root, "run");
		makeStep(runDir, "step-0-executor", { answer: "errado", recorded: "PASS" }); // inverte para FAIL
		makeStep(runDir, "step-1-executor", { answer: "ok", recorded: "PASS" }); // confirma
		makeStep(runDir, "step-2-executor", { recorded: "PASS" }); // sem snapshot
		makeStep(runDir, "step-3-executor", { answer: "ok" }); // sem result.json
		const outRoot = join(root, "regrade");
		const report = await regradeRunDir({ runDir, taskDir, outRoot });

		assert.equal(report.regraded, 2);
		assert.equal(report.flipped, 1);
		assert.equal(report.skipped, 2);
		const byStep = Object.fromEntries(report.entries.map((e) => [e.step_dir, e]));
		assert.deepEqual(byStep["step-0-executor"], {
			step_dir: "step-0-executor",
			status: "regraded",
			recorded_verdict: "PASS",
			regraded_verdict: "FAIL",
			flipped: true,
		});
		assert.equal(byStep["step-1-executor"]?.status, "regraded");
		assert.equal((byStep["step-1-executor"] as { flipped: boolean }).flipped, false);
		assert.equal(byStep["step-2-executor"]?.status, "skipped");
		assert.equal(byStep["step-3-executor"]?.status, "skipped");

		// O original não é sobrescrito: o regrade grava em outRoot.
		const original = JSON.parse(readFileSync(join(runDir, "step-0-executor", "result.json"), "utf8")) as {
			verdict: string;
		};
		assert.equal(original.verdict, "PASS");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("regradeStep: degrau sem snapshot nunca recebe veredito inventado", async () => {
	const root = mkdtempSync(join(tmpdir(), "dv-regrade-skip-"));
	try {
		const taskDir = makeTask(root);
		makeStep(join(root, "run"), "step-0-executor", { recorded: "FAIL" });
		const entry = await regradeStep({
			taskDir,
			stepDir: join(root, "run", "step-0-executor"),
			outRoot: join(root, "out"),
		});
		assert.equal(entry.status, "skipped");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("runSmoke grava snapshot do workspace final e o regrade reproduz o veredito gravado", async () => {
	const root = mkdtempSync(join(tmpdir(), "dv-regrade-e2e-"));
	try {
		const outdir = join(root, "run");
		const summary = await runSmoke({
			taskDir: resolve("packages/dv-eval/corpus/easy-01-calc"),
			policy: "single",
			authMode: "offline-faux",
			outdir,
			maxCostUsd: 1,
			probesDir: resolve("packages/dv-eval/probe-results"),
		});
		const step = summary.steps[0];
		assert.ok(step !== undefined);
		const stepDir = join(outdir, `step-0-${step.role}`);
		assert.ok(
			readFileSync(join(stepDir, WORKSPACE_SNAPSHOT_DIR, "calc.py"), "utf8").length > 0,
			"snapshot do workspace final ausente",
		);
		const report = await regradeRunDir({
			runDir: outdir,
			taskDir: resolve("packages/dv-eval/corpus/easy-01-calc"),
			outRoot: join(root, "regrade"),
		});
		assert.equal(report.regraded, 1);
		assert.equal(report.flipped, 0, "regrade com o mesmo oráculo não deve inverter veredito");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
