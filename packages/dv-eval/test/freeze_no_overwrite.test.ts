// Congelar fatia não pode sobrescrever um manifesto congelado com conteúdo diferente.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const ROOT = resolve(import.meta.dirname, "../../..");
const SLICE = join(ROOT, "experiments/p1/external-terminal-bench-slice-v1");
const SCRIPT = join(ROOT, "scripts/dv-freeze-external-slice.ts");

test("freeze: manifesto congelado com conteúdo diferente não é sobrescrito", () => {
	const tmp = mkdtempSync(join(tmpdir(), "dv-freeze-"));
	try {
		const slice = join(tmp, "slice");
		cpSync(SLICE, slice, { recursive: true });
		const manifest = join(tmp, "slice.json");
		cpSync(`${SLICE}.json`, manifest);
		// Manifesto já congelado com outro dataset_sha256: a nova congelagem não pode trocá-lo em silêncio.
		const frozen = JSON.parse(readFileSync(manifest, "utf8")) as Record<string, unknown>;
		frozen.dataset_sha256 = "f".repeat(64);
		writeFileSync(manifest, JSON.stringify(frozen, null, 2));
		const before = readFileSync(manifest, "utf8");
		const run = spawnSync(
			process.execPath,
			["--experimental-strip-types", SCRIPT, "--slice-dir", slice, "--manifest", manifest],
			{
				encoding: "utf8",
				timeout: 120_000,
			},
		);
		assert.equal(run.status, 1, `esperado recusar; saída: ${run.stdout} ${run.stderr}`);
		assert.match(run.stderr, /já existe|sobrescrever|--force/);
		assert.equal(readFileSync(manifest, "utf8"), before, "manifesto congelado foi alterado");
	} finally {
		rmSync(tmp, { recursive: true, force: true });
	}
});

test("freeze: recongelar com conteúdo idêntico é idempotente", () => {
	const tmp = mkdtempSync(join(tmpdir(), "dv-freeze-same-"));
	try {
		// O nome da pasta da fatia entra no slice_id: mantém o nome real para o manifesto ser idêntico.
		const sliceName = "external-terminal-bench-slice-v1";
		mkdirSync(join(tmp, "x"));
		cpSync(SLICE, join(tmp, "x", sliceName), { recursive: true });
		const manifest = join(tmp, "x", `${sliceName}.json`);
		cpSync(`${SLICE}.json`, manifest);
		const run = spawnSync(
			process.execPath,
			["--experimental-strip-types", SCRIPT, "--slice-dir", join(tmp, "x", sliceName), "--manifest", manifest],
			{
				encoding: "utf8",
				timeout: 120_000,
			},
		);
		assert.equal(run.status, 0, `recongelar idêntico deveria passar: ${run.stderr}`);
	} finally {
		rmSync(tmp, { recursive: true, force: true });
	}
});
