// Consulta HTTP com prazo: feed externo que não responde não pode bloquear a ingestão indefinidamente.

/** fetch com tempo limite (ms). Estourar o prazo rejeita a promise, como qualquer erro de rede. */
export function fetchWithTimeout(url: string, headers: Record<string, string>, timeoutMs: number): Promise<Response> {
	return fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
}
