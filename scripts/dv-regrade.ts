// Regrade de uma execução salva, sem chamar modelo.
// Uso: node scripts/dv-regrade.ts --run-dir <outdir da execução> --task-dir <pasta da tarefa> --out <novo diretório>
// Reavalia cada degrau com o oráculo atual e grava o relatório em <out>/regrade-report.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { regradeRunDir } from "../packages/dv-eval/src/bench/regrade.ts";

const args = process.argv.slice(2);
function flag(name: string): string | undefined {
	const i = args.indexOf(`--${name}`);
	if (i === -1) return undefined;
	const value = args[i + 1];
	if (value === undefined || value.startsWith("--")) throw new Error(`--${name} exige um valor`);
	return value;
}

const runDir = flag("run-dir");
const taskDir = flag("task-dir");
const out = flag("out");
if (runDir === undefined || taskDir === undefined || out === undefined) {
	console.error("uso: dv-regrade --run-dir <execução> --task-dir <tarefa> --out <novo diretório>");
	process.exit(2);
}

const outRoot = resolve(out);
mkdirSync(outRoot, { recursive: true });
const report = await regradeRunDir({ runDir: resolve(runDir), taskDir: resolve(taskDir), outRoot });
writeFileSync(`${outRoot}/regrade-report.json`, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(
	`regrade: ${report.regraded} degrau(s) reavaliado(s), ${report.flipped} invertido(s), ${report.skipped} pulado(s)`,
);
