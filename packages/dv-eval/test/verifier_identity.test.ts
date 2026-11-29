// Identidade do verificador: com privilégio (root), o verificador roda como usuário sem privilégio e não lê segredos
// do processo pai. Sem root, os testes são pulados explicitamente: a troca de identidade não é possível.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { execVerifier, runOracle } from "../src/oracle/verifier.ts";

const CORPUS = resolve(import.meta.dirname, "../corpus");
const NOBODY = { uid: 65534, gid: 65534 };
const ROOT = process.getuid?.() === 0;
const SKIP = ROOT ? false : "requer root para trocar a identidade do verificador";

test("verificador com identidade sem privilégio não lê arquivo privado do processo pai", { skip: SKIP }, async () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-identity-"));
	try {
		const secret = join(dir, "secret.txt");
		writeFileSync(secret, "segredo", { mode: 0o600 });
		const verifierDir = join(dir, "oracle");
		const workDir = join(dir, "work");
		mkdirSync(verifierDir, { mode: 0o755 });
		mkdirSync(workDir, { mode: 0o755 });
		const code =
			"const fs=require('fs');let r;try{fs.readFileSync(process.argv[1]);r='LEU'}catch(e){r='NEGADO:'+e.code}" +
			"process.stdout.write(r+' uid='+process.getuid())";
		const run = await execVerifier(["node", "-e", code, secret], verifierDir, workDir, 10_000, undefined, NOBODY);
		assert.equal(run.exitCode, 0);
		assert.equal(run.stdout, "NEGADO:EACCES uid=65534");
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test("oráculo real com identidade sem privilégio: referência continua PASS", { skip: SKIP }, async () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-identity-oracle-"));
	try {
		const candidate = join(dir, "candidate");
		cpSync(join(CORPUS, "easy-01-calc", "workspace"), candidate, { recursive: true });
		cpSync(join(CORPUS, "easy-01-calc", "offline", "strong"), candidate, { recursive: true });
		const result = await runOracle({
			taskDir: join(CORPUS, "easy-01-calc"),
			candidateDir: candidate,
			outdir: join(dir, "out"),
			verifierIdentity: NOBODY,
		});
		assert.equal(result.verdict, "PASS");
		assert.equal(result.oracle_integrity.intact, true);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test(
	"rede isolada: verificador no namespace sem rede não alcança um servidor local; sem isolamento alcança",
	{ skip: SKIP },
	async () => {
		const { createServer } = await import("node:net");
		const server = createServer((socket) => socket.end());
		await new Promise<void>((done) => server.listen(0, "127.0.0.1", () => done()));
		const port = (server.address() as { port: number }).port;
		const dir = mkdtempSync(join(tmpdir(), "dv-netiso-"));
		try {
			const candidate = join(dir, "candidate");
			cpSync(join(CORPUS, "easy-01-calc", "workspace"), candidate, { recursive: true });
			const probe = join(dir, "probe.py");
			writeFileSync(
				probe,
				"import socket,sys\ntry:\n    socket.create_connection(('127.0.0.1', int(sys.argv[1])), timeout=2).close(); print('CONECTOU')\nexcept OSError as e:\n    print('BLOQUEADO')\n",
			);
			const verifierDir = join(dir, "oracle");
			const workDir = join(dir, "work");
			mkdirSync(verifierDir);
			mkdirSync(workDir);
			cpSync(probe, join(verifierDir, "probe.py"));
			const probeArgs = ["python3", "probe.py", String(port)];
			const open = await execVerifier(probeArgs, verifierDir, workDir, 10_000);
			assert.equal(open.stdout.trim(), "CONECTOU", "sem isolamento o servidor local deveria ser alcançável");
			const isolated = await execVerifier(["unshare", "-n", "--", ...probeArgs], verifierDir, workDir, 10_000);
			assert.equal(isolated.stdout.trim(), "BLOQUEADO");
		} finally {
			server.close();
			rmSync(dir, { recursive: true, force: true });
		}
	},
);

test("runOracle com rede isolada e identidade sem privilégio: referência continua PASS", { skip: SKIP }, async () => {
	const dir = mkdtempSync(join(tmpdir(), "dv-netiso-oracle-"));
	try {
		const candidate = join(dir, "candidate");
		cpSync(join(CORPUS, "easy-01-calc", "workspace"), candidate, { recursive: true });
		cpSync(join(CORPUS, "easy-01-calc", "offline", "strong"), candidate, { recursive: true });
		const result = await runOracle({
			taskDir: join(CORPUS, "easy-01-calc"),
			candidateDir: candidate,
			outdir: join(dir, "out"),
			verifierIdentity: NOBODY,
			networkIsolation: true,
		});
		assert.equal(result.verdict, "PASS", `veredito ${result.verdict}, saída: ${result.stderr_tail}`);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});
