// CLIs de probe e de ingestão: flag com erro de digitação é erro, não é ignorada.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { test } from "node:test";

const ROOT = resolve(import.meta.dirname, "../../..");

test("probe: flag desconhecida (ex.: --max-tokn) é erro", () => {
	const run = spawnSync(
		process.execPath,
		[
			"--experimental-strip-types",
			join(ROOT, "packages/dv-eval/src/probe/cli.ts"),
			"--provider",
			"anthropic",
			"--max-tokn",
			"5",
		],
		{ encoding: "utf8", timeout: 120_000 },
	);
	assert.notEqual(run.status, 0, "flag desconhecida foi aceita");
	assert.match(`${run.stdout}${run.stderr}`, /flag desconhecida: --max-tokn/);
});

test("ingestão: flag desconhecida (ex.: --live-feed) é erro", () => {
	const run = spawnSync(
		process.execPath,
		["--experimental-strip-types", join(ROOT, "scripts/dv-ingest-studies.ts"), "--live-feed"],
		{ encoding: "utf8", timeout: 120_000 },
	);
	assert.notEqual(run.status, 0, "flag desconhecida foi aceita");
	assert.match(`${run.stdout}${run.stderr}`, /flag desconhecida: --live-feed/);
});
