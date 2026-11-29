// Validação de fixtures do corpus: o validador tem de aceitar o caso bom e reprovar um fixture errado.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { validateTaskFixtures } from "../src/bench/corpus_validation.ts";

const CORPUS = resolve(import.meta.dirname, "../corpus");

test("validação aceita o caso bom: strong passa e cheap reprova, estáveis em 2 repetições", async () => {
	const checks = await validateTaskFixtures(join(CORPUS, "easy-01-calc"), 2);
	assert.deepEqual(
		checks.map((c) => [c.fixture, c.expected, c.ok]),
		[
			["strong", "PASS", true],
			["cheap", "FAIL", true],
		],
	);
});

test("validação reprova um fixture 'cheap' que na verdade passa (o validador não aceita qualquer coisa)", async () => {
	const root = mkdtempSync(join(tmpdir(), "dv-validate-neg-"));
	try {
		const task = join(root, "easy-01-calc");
		cpSync(join(CORPUS, "easy-01-calc"), task, { recursive: true });
		// Substitui o cheap pela referência: agora 'cheap' passa, e o validador tem de marcar como erro.
		cpSync(join(task, "offline", "strong"), join(task, "offline", "cheap"), { recursive: true });
		const checks = await validateTaskFixtures(task, 1);
		const cheap = checks.find((c) => c.fixture === "cheap");
		assert.ok(cheap !== undefined);
		assert.equal(cheap.ok, false);
		assert.deepEqual(cheap.verdicts, ["PASS"]);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("validação reprova tarefa cujo fixture de referência não passa", async () => {
	const root = mkdtempSync(join(tmpdir(), "dv-validate-ref-"));
	try {
		const task = join(root, "easy-01-calc");
		cpSync(join(CORPUS, "easy-01-calc"), task, { recursive: true });
		writeFileSync(join(task, "offline", "strong", "calc.py"), "def nada():\n    pass\n", "utf8");
		const checks = await validateTaskFixtures(task, 1);
		const strong = checks.find((c) => c.fixture === "strong");
		assert.ok(strong !== undefined);
		assert.equal(strong.ok, false);
		assert.notEqual(strong.verdicts[0], "PASS");
		assert.ok(readFileSync(join(task, "offline", "strong", "calc.py"), "utf8").includes("nada"));
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
