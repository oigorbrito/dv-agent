// Regrade: reavalia execuções salvas com o oráculo atual, sem chamar modelo. Usa o snapshot do workspace final
// que o runner grava em cada degrau. Compara o veredito novo com o gravado e reporta as inversões (flips).
// Um degrau sem snapshot ou sem result.json é reportado como pulado: nunca recebe veredito inventado.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { runOracle } from "../oracle/verifier.ts";

export const WORKSPACE_SNAPSHOT_DIR = "workspace-final";
export const REGRADE_SCHEMA = "dv-regrade-v1";

export type RegradeEntry =
	| {
			step_dir: string;
			status: "regraded";
			recorded_verdict: string;
			regraded_verdict: string;
			flipped: boolean;
	  }
	| { step_dir: string; status: "skipped"; reason: string };

export interface RegradeReport {
	schema: typeof REGRADE_SCHEMA;
	task_dir: string;
	entries: RegradeEntry[];
	regraded: number;
	flipped: number;
	skipped: number;
}

/** Reavalia um degrau. Grava o novo result.json em outRoot/<nome do degrau>, sem tocar no original. */
export async function regradeStep(input: {
	taskDir: string;
	stepDir: string;
	outRoot: string;
}): Promise<RegradeEntry> {
	const name = input.stepDir.split(/[\\/]/).filter(Boolean).pop() ?? input.stepDir;
	const snapshot = join(input.stepDir, WORKSPACE_SNAPSHOT_DIR);
	const recordedPath = join(input.stepDir, "result.json");
	if (!existsSync(snapshot) || !statSync(snapshot).isDirectory()) {
		return { step_dir: name, status: "skipped", reason: "sem snapshot do workspace" };
	}
	if (!existsSync(recordedPath)) {
		return { step_dir: name, status: "skipped", reason: "sem result.json gravado (degrau sem oráculo)" };
	}
	const recorded = JSON.parse(readFileSync(recordedPath, "utf8")) as { verdict: string };
	const regraded = await runOracle({
		taskDir: input.taskDir,
		candidateDir: snapshot,
		outdir: join(input.outRoot, name),
	});
	return {
		step_dir: name,
		status: "regraded",
		recorded_verdict: recorded.verdict,
		regraded_verdict: regraded.verdict,
		flipped: recorded.verdict !== regraded.verdict,
	};
}

/** Reavalia todos os degraus de uma execução (pastas step-*). */
export async function regradeRunDir(input: {
	runDir: string;
	taskDir: string;
	outRoot: string;
}): Promise<RegradeReport> {
	const steps = readdirSync(input.runDir)
		.filter((name) => name.startsWith("step-") && statSync(join(input.runDir, name)).isDirectory())
		.sort();
	const entries: RegradeEntry[] = [];
	for (const step of steps) {
		entries.push(
			await regradeStep({ taskDir: input.taskDir, stepDir: join(input.runDir, step), outRoot: input.outRoot }),
		);
	}
	const regraded = entries.filter((e) => e.status === "regraded");
	return {
		schema: REGRADE_SCHEMA,
		task_dir: input.taskDir,
		entries,
		regraded: regraded.length,
		flipped: regraded.filter((e) => e.status === "regraded" && e.flipped).length,
		skipped: entries.length - regraded.length,
	};
}
