// Texto de fonte externa gravado em markdown: escapa sintaxe para não virar link, HTML ou formatação injetada.

const SPECIAL = /[\\`*_{}[\]()#+\-!|<>~]/g;

/** Escapa caracteres de markdown e HTML em texto livre (título, autores). */
export function escapeMarkdownText(text: string): string {
	return text.replace(/\r?\n/g, " ").replace(SPECIAL, (c) => `\\${c}`);
}

/** URL só com esquema http(s). Parênteses são codificados para não fechar o destino do link. Devolve null se inválida. */
export function safeUrl(url: string): string | null {
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		return null;
	}
	if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
	return parsed.toString().replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/ /g, "%20");
}
