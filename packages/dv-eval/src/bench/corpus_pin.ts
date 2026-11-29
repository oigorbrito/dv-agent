// Pin do corpus interno: cada tarefa tem um SHA-256 canônico de todos os seus arquivos (task.json, workspace,
// oracle e offline). Sem o pin, uma tarefa editada depois de medida muda o benchmark sem deixar rastro.
// O pin fica em experiments/p1 (fora de corpus/), para que editar a tarefa e o pin não aconteça no mesmo gesto.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { computeManifestSha256, hashTaskFiles } from "../intake/intake_gate.ts";

export const CORPUS_PINS_SCHEMA = "dv-corpus-pins-v1";
export const CORPUS_PINS_PATH = "experiments/p1/corpus-pins-v1.json";

export interface CorpusPins {
	schema: typeof CORPUS_PINS_SCHEMA;
	tasks: Record<string, string>;
}

export interface CorpusPinCheck {
	ok: boolean;
	changed: string[];
	missing_from_corpus: string[];
	not_pinned: string[];
}

/** Tarefas do corpus: pastas com task.json. Ordenadas para o pin ser estável. */
function taskIds(corpusDir: string): string[] {
	return readdirSync(corpusDir)
		.filter((name) => {
			const dir = join(corpusDir, name);
			return statSync(dir).isDirectory() && existsSync(join(dir, "task.json"));
		})
		.sort();
}

/** Calcula o pin de todas as tarefas do corpus. */
export function computeCorpusPins(corpusDir: string): CorpusPins {
	const tasks: Record<string, string> = {};
	for (const id of taskIds(corpusDir)) {
		tasks[id] = computeManifestSha256(hashTaskFiles(join(corpusDir, id)));
	}
	return { schema: CORPUS_PINS_SCHEMA, tasks };
}

/** Compara o corpus atual com o pin registrado. Qualquer diferença é reportada, não corrigida. */
export function verifyCorpusPins(corpusDir: string, pinsPath: string): CorpusPinCheck {
	const pins = JSON.parse(readFileSync(pinsPath, "utf8")) as CorpusPins;
	if (pins.schema !== CORPUS_PINS_SCHEMA) throw new Error(`pin do corpus com schema inesperado: ${pins.schema}`);
	const current = computeCorpusPins(corpusDir).tasks;
	const changed: string[] = [];
	const missing_from_corpus: string[] = [];
	for (const [id, sha] of Object.entries(pins.tasks)) {
		if (!(id in current)) missing_from_corpus.push(id);
		else if (current[id] !== sha) changed.push(id);
	}
	const not_pinned = Object.keys(current).filter((id) => !(id in pins.tasks));
	return {
		ok: changed.length === 0 && missing_from_corpus.length === 0 && not_pinned.length === 0,
		changed,
		missing_from_corpus,
		not_pinned,
	};
}
