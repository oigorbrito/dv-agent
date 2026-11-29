// Valida o corpus sem modelo: a referência precisa passar, a versão com bug precisa reprovar, e o veredito precisa
// ser estável em repetições. Uso: node scripts/dv-validate-corpus.ts [--repeats N] [--corpus DIR]
import { resolve } from "node:path";
import { validateCorpus } from "../packages/dv-eval/src/bench/corpus_validation.ts";

const args = process.argv.slice(2);
function flag(name: string, fallback: string): string {
	const i = args.indexOf(`--${name}`);
	if (i === -1) return fallback;
	const value = args[i + 1];
	if (value === undefined || value.startsWith("--")) throw new Error(`--${name} exige um valor`);
	return value;
}

const repeats = Number(flag("repeats", "5"));
const corpus = resolve(flag("corpus", "packages/dv-eval/corpus"));
const checks = await validateCorpus(corpus, repeats);
const bad = checks.filter((c) => !c.ok);
for (const c of bad)
	console.log(
		`FALHA ${c.task_id} [${c.fixture}] esperado=${c.expected} veredictos=${c.verdicts.join(",")} ${c.reason ?? ""}`,
	);
console.log(
	`validação do corpus: ${checks.length - bad.length}/${checks.length} verificações ok, repetições=${repeats}`,
);
process.exit(bad.length === 0 ? 0 : 1);
