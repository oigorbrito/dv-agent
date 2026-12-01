// Sincroniza o catálogo de modelos do pi-ai com o upstream ao vivo e grava o fingerprint de conteúdo.
//
// Fonte única do catálogo: packages/runtime-pi/pi-ai/src/providers/data (gitignored). O fingerprint é calculado sobre o
// conteúdo canônico de cada arquivo (JSON com chaves ordenadas). Não usa bytes, porque a ordem das chaves muda entre
// gerações mesmo com o mesmo conteúdo, e não usa generatedAt.
//
// Uso: node scripts/catalog-sync.mjs
//   - conteúdo igual ao snapshot atual: não grava nada e sai com "sem mudança";
//   - conteúdo diferente: troca os dados e atualiza packages/runtime-pi/BUILD-DATA.json.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = join(root, "packages/runtime-pi/pi-ai");
const dataDir = join(pkgDir, "src/providers/data");
const buildDataPath = join(root, "packages/runtime-pi/BUILD-DATA.json");

/** JSON com chaves ordenadas em todos os níveis: a mesma informação gera a mesma string, qualquer que seja a ordem de geração. */
export function canonicalJson(value) {
	if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
	if (value !== null && typeof value === "object") {
		const keys = Object.keys(value).sort();
		return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
	}
	return JSON.stringify(value);
}

/**
 * Fingerprint de conteúdo de um diretório de catálogo: SHA-256 da lista "arquivo:sha256(JSON canônico)" dos arquivos
 * .json de provedor, em ordem. Ignora o .manifest.json (que tem generatedAt) e a ordem das chaves dentro de cada arquivo.
 */
export function canonicalFingerprint(dataDir) {
	const lines = readdirSync(dataDir)
		.filter((name) => name.endsWith(".json") && !name.startsWith("."))
		.sort()
		.map((name) => {
			const canonical = canonicalJson(JSON.parse(readFileSync(join(dataDir, name), "utf8")));
			return `${name}:${createHash("sha256").update(canonical).digest("hex")}`;
		});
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

/** Fingerprint gravado em BUILD-DATA.json. Null se o arquivo não existir ou não tiver o campo. */
function recordedFingerprint() {
	if (!existsSync(buildDataPath)) return null;
	return JSON.parse(readFileSync(buildDataPath, "utf8")).catalog_content_sha256 ?? null;
}

/** Fingerprint do snapshot instalado. Null se não houver snapshot. */
function currentFingerprint() {
	if (!existsSync(join(dataDir, ".manifest.json"))) return null;
	return canonicalFingerprint(dataDir);
}

export function main() {
	const { manifest, dataSrc, work } = generateUpstreamCatalog();
	try {
		const upstream = canonicalFingerprint(dataSrc);
		const installed = currentFingerprint();
		const recorded = recordedFingerprint();
		if (installed === upstream && recorded === upstream) {
			console.log(`sem mudança: conteúdo do catálogo = ${upstream}`);
			return { changed: false, fingerprint: upstream };
		}
		if (installed !== upstream) {
			rmSync(dataDir, { recursive: true, force: true });
			cpSync(dataSrc, dataDir, { recursive: true });
		}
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
		console.log(
			`catálogo atualizado: dados ${installed ?? "(sem snapshot)"} -> ${upstream}; registro ${recorded ?? "(ausente)"} -> ${upstream} (data ${snapshotDate})`,
		);
		return { changed: true, fingerprint: upstream };
	} finally {
		rmSync(work, { recursive: true, force: true });
	}
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	main();
}
