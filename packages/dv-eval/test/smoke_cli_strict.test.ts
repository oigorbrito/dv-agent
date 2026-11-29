// CLI do smoke: flag com erro de digitação não pode ser ignorada, porque trocaria um parâmetro experimental em silêncio.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { test } from "node:test";

const ROOT = resolve(import.meta.dirname, "../../..");

test("dv-smoke: flag desconhecida (ex.: --max-cots) é erro, não é ignorada", () => {
	const run = spawnSync(
		process.execPath,
		["--experimental-strip-types", join(ROOT, "scripts/dv-smoke.ts"), "--policy", "single", "--max-cots", "0.01"],
		{ encoding: "utf8", timeout: 120_000 },
	);
	assert.notEqual(run.status, 0, "flag desconhecida foi aceita");
	assert.match(`${run.stdout}${run.stderr}`, /flag desconhecida: --max-cots/);
});
