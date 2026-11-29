// Ambiente repassado a processos que executam código ou comandos escolhidos pelo agente.
// Allowlist: chaves de API e tokens do processo pai não podem chegar a esses processos. HOME fica de fora, porque
// o diretório home guarda credenciais em arquivo (ex.: ~/.pi/agent/auth.json). Credenciais em arquivo continuam
// alcançáveis por caminho absoluto: isto não é um sandbox de sistema de arquivos.
export const SAFE_ENV_KEYS = [
	"PATH",
	"PATHEXT",
	"SYSTEMROOT",
	"SYSTEMDRIVE",
	"TEMP",
	"TMP",
	"TMPDIR",
	"LANG",
	"LC_ALL",
	"LC_CTYPE",
] as const;

/** Só as variáveis da allowlist que existem em `source`. */
export function safeEnv(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = {};
	for (const key of SAFE_ENV_KEYS) {
		const value = source[key];
		if (value !== undefined) env[key] = value;
	}
	return env;
}
