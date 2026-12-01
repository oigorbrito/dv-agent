// Catálogo fixo para os testes de sessão. Não vem do upstream (que muda entre dias): o modelo aqui é uma cópia controlada.
import type { Model } from "@earendil-works/pi-ai";

export const FIXTURE_SONNET: Model<string> = {
	id: "claude-sonnet-4-5",
	name: "Claude Sonnet 4.5 (fixture)",
	api: "anthropic-messages",
	provider: "anthropic",
	baseUrl: "https://api.anthropic.com",
	reasoning: false,
	input: ["text"],
	cost: { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 },
	contextWindow: 200000,
	maxTokens: 8192,
} as Model<string>;

export function fixtureCatalog(provider: string, modelId: string): Model<string> | undefined {
	return provider === "anthropic" && modelId === FIXTURE_SONNET.id ? FIXTURE_SONNET : undefined;
}
