// Sincroniza o catálogo de modelos do pi-ai com o upstream ao vivo e grava o fingerprint de conteúdo.
//
// Fonte única do catálogo: packages/runtime-pi/pi-ai/src/providers/data (gitignored). O fingerprint é o SHA-256 da lista
// "arquivo:sha256" dos arquivos do manifesto, em ordem. Não inclui generatedAt, que muda a cada geração mesmo quando o
// conteúdo não muda.
//
// Uso: node scripts/catalog-sync.mjs
//   - conteúdo igual ao snapshot atual: não grava nada e sai com "sem mudança";
//   - conteúdo diferente: troca os dados e atualiza packages/runtime-pi/BUILD-DATA.json.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = join(root, "packages/runtime-pi/pi-ai");
const dataDir = join(pkgDir, "src/providers/data");
const buildDataPath = join(root, "packages/runtime-pi/BUILD-DATA.json");

/** Fingerprint de conteúdo: ignora generatedAt e qualquer outro campo que não seja o hash de cada arquivo. */
export function contentFingerprint(manifest) {
	const lines = Object.entries(manifest.files)
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([name, sha]) => `${name}:${sha}`);
	return createHash("sha256").update(lines.join("\n")).digest("hex");
}

/** Gera o catálogo do upstream numa cópia temporária do pacote, sem tocar no diretório de trabalho. */
function generateUpstreamCatalog() {
	const work = mkdtempSync(join(tmpdir(), "catalog-sync-"));
	try {
		cpSync(pkgDir, work, {
			recursive: true,
			filter: (src) => !src.includes("node_modules") && !src.includes(`${pkgDir}/dist`),
		});
		execFileSync(process.execPath, ["catalog/generate.ts", "--strict", "--data-only"], {
			cwd: work,
			stdio: "inherit",
		});
		const manifestPath = join(work, "src/providers/data/.manifest.json");
		if (!existsSync(manifestPath)) throw new Error("geração do catálogo não produziu .manifest.json");
		const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
		return { manifest, dataSrc: join(work, "src/providers/data"), work };
	} catch (error) {
		rmSync(work, { recursive: true, force: true });
		throw error;
	}
}

/** Fingerprint do snapshot instalado, lido do manifesto em disco. Null se não houver snapshot. */
function currentFingerprint() {
	const manifestPath = join(dataDir, ".manifest.json");
	if (!existsSync(manifestPath)) return null;
	return contentFingerprint(JSON.parse(readFileSync(manifestPath, "utf8")));
}

export function main() {
	const { manifest, dataSrc, work } = generateUpstreamCatalog();
	try {
		const upstream = contentFingerprint(manifest);
		const installed = currentFingerprint();
		if (installed === upstream) {
			console.log(`sem mudança: conteúdo do catálogo = ${upstream}`);
			return { changed: false, fingerprint: upstream };
		}
		rmSync(dataDir, { recursive: true, force: true });
		cpSync(dataSrc, dataDir, { recursive: true });
		const snapshotDate = manifest.generatedAt.slice(0, 10);
		writeFileSync(
			buildDataPath,
			`${JSON.stringify(
				{
					schema: "dv-runtime-build-v2",
					catalog_content_sha256: upstream,
					catalog_snapshot_date: snapshotDate,
					catalog_source:
						"upstream ao vivo (models.dev v2, OpenRouter, Vercel AI Gateway, NVIDIA NIM, Radius) via catalog/generate.ts --strict --data-only",
					note: "fingerprint de conteúdo dos arquivos do catálogo; o snapshot em src/providers/data é gitignored e não é reproduzível sem a fonte de rede na data indicada",
				},
				null,
				2,
			)}\n`,
		);
		console.log(`catálogo atualizado: ${installed ?? "(sem snapshot)"} -> ${upstream} (data ${snapshotDate})`);
		return { changed: true, fingerprint: upstream };
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	main();
}
