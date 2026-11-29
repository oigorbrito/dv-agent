// Validação do corpus sem modelo: cada tarefa precisa ser resolvível pela referência (offline/strong) e reprovar
// na versão com bug (offline/cheap), com veredito estável em repetições. A tarefa negativa precisa nunca passar.
// Isto mede a tarefa e o oráculo, não o agente.
import { cpSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadTask, runOracle } from "../oracle/verifier.ts";

export type FixtureKind = "strong" | "cheap";
export type Expectation = "PASS" | "FAIL" | "NOT_PASS";

export interface FixtureCheck {
	task_id: string;
	fixture: FixtureKind;
	expected: Expectation;
	verdicts: string[];
	ok: boolean;
	reason?: string;
}

function matches(verdict: string, expected: Expectation): boolean {
	if (expected === "NOT_PASS") return verdict !== "PASS";
	return verdict === expected;
}

/** Aplica um fixture sobre uma cópia do workspace e roda o oráculo, `repeats` vezes. */
async function runFixture(taskDir: string, fixtureDir: string, repeats: number): Promise<string[]> {
	const task = loadTask(taskDir);
	const verdicts: string[] = [];
	for (let i = 0; i < repeats; i += 1) {
		const root = mkdtempSync(join(tmpdir(), "dv-validate-"));
		try {
			const candidate = join(root, "candidate");
			cpSync(join(taskDir, task.workspace_dir), candidate, { recursive: true });
			cpSync(fixtureDir, candidate, { recursive: true });
			const result = await runOracle({ taskDir, candidateDir: candidate, outdir: join(root, "out") });
			verdicts.push(result.verdict);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	}
	return verdicts;
}

/** Valida os fixtures de uma tarefa. Retorna uma linha por fixture aplicável. */
export async function validateTaskFixtures(taskDir: string, repeats = 5): Promise<FixtureCheck[]> {
	if (!Number.isInteger(repeats) || repeats < 1) throw new Error(`repeats deve ser inteiro >= 1: ${repeats}`);
	const task = loadTask(taskDir);
	const isNegative = task.id.startsWith("negative-");
	const plan: { fixture: FixtureKind; expected: Expectation }[] = isNegative
		? [{ fixture: "strong", expected: "NOT_PASS" }]
		: [
				{ fixture: "strong", expected: "PASS" },
				{ fixture: "cheap", expected: "FAIL" },
			];
	const out: FixtureCheck[] = [];
	for (const { fixture, expected } of plan) {
		const fixtureDir = join(taskDir, "offline", fixture);
		if (!isDir(fixtureDir)) {
			out.push({ task_id: task.id, fixture, expected, verdicts: [], ok: false, reason: "fixture ausente" });
			continue;
		}
		const verdicts = await runFixture(taskDir, fixtureDir, repeats);
		const stable = verdicts.every((v) => v === verdicts[0]);
		const correct = verdicts.every((v) => matches(v, expected));
		out.push({
			task_id: task.id,
			fixture,
			expected,
			verdicts,
			ok: stable && correct,
			...(stable ? {} : { reason: "veredito instável entre repetições" }),
		});
	}
	return out;
}

/** Valida todas as tarefas de um diretório de corpus (pastas com task.json). */
export async function validateCorpus(corpusDir: string, repeats = 5): Promise<FixtureCheck[]> {
	const ids = readdirSync(corpusDir)
		.filter((name) => isDir(join(corpusDir, name)) && isDir(join(corpusDir, name, "offline")))
		.sort();
	const checks: FixtureCheck[] = [];
	for (const id of ids) checks.push(...(await validateTaskFixtures(join(corpusDir, id), repeats)));
	return checks;
}

function isDir(path: string): boolean {
	try {
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
}
