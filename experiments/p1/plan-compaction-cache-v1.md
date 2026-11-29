# Plano pré-registrado: compactação por porte de modelo × custo de cache

Status: **RASCUNHO, NÃO EXECUTADO**. Aguarda (1) orçamento, (2) registro em `claim-experiment-registry-v1.json` com o gate de claim, (3) escolha da margem de não inferioridade.

## Origem da hipótese

Relato de novembro de 2026 (tabela de descobertas filtrada pelo Gate de Evidência) afirma que, em traços reais, leituras de cache chegam a 73% do custo, e que compactar cedo demais prejudica o modelo. A verificação das fontes deu resultado parcial: o artigo sobre custo de harness existe (arXiv 2611.12122) e os números exatos vêm de fonte secundária. Por isso a hipótese é testada aqui, e não adotada.

## Pergunta

Para o harness do dv-agent, a compactação intra-degrau por porte de modelo (`--compaction by_model`) reduz o custo por tarefa resolvida sem reduzir a taxa de resolução?

## Mecanismo a medir

Compactar resultados antigos de ferramenta reduz o prefill, mas altera o prefixo já enviado. Se a alteração invalidar o cache, o custo sobe. O experimento mede os dois efeitos, em vez de assumir qual vence.

## Braços

- **Controle:** `--compaction off` (padrão atual).
- **Tratamento:** `--compaction by_model`, com a regra de `COMPACTION_RULES` do porte do modelo.

O modo já é gravado em `harness_variant` (`execute_rung.ts`), então os dois braços ficam separados no ledger.

## Desenho

- **Modelo:** um só, fixo, em modo `api-key`. No modo `subscription` o custo USD é `null` (basis `subscription_session`), e a métrica principal ficaria sem valor. Essa restrição é obrigatória.
- **Tarefas:** as 19 do corpus, com o pin verificado antes de cada rodada (`experiments/p1/corpus-pins-v1.json`).
- **Trials:** 5 por tarefa e por braço (regra de mínimo do `dv-bench`, padrão 5).
- **Execuções:** 19 × 5 × 2 = **190**, emparelhadas por tarefa e réplica.
- **Temperatura:** fixa e registrada no resumo.

## Métricas

- **Primária de custo:** `cost_usd` por tarefa resolvida, a partir do ledger.
- **Primária de qualidade:** taxa de resolução (`solve_rate`), com `solve_rate_se` agrupado por tarefa.
- **Mecanismo:** parcela de `cache_read` e de `cache_write` no total de tokens de entrada.
- **Secundária:** total de tokens.

## Análise (decidida antes de rodar)

- Diferença pareada por tarefa com bootstrap (`paired_bootstrap.ts`, 10.000 reamostragens, seed fixa).
- **Adotar `by_model` só se as duas condições valerem:**
  1. o IC 95% da diferença de custo por tarefa resolvida fica abaixo de zero;
  2. o IC 95% da diferença de `solve_rate` fica acima da **margem de não inferioridade**.
- **Margem proposta: −0,05.** É uma escolha minha, não validada. Precisa da sua confirmação antes da rodada.
- Se a diferença de custo não for conclusiva, o resultado é "sem evidência de ganho", e o padrão `off` permanece.

## Controles e riscos

- Verificar o pin do corpus antes de cada rodada e gravar o hash no resumo.
- Snapshot do workspace final já é gravado (`workspace-final`), então o regrade pode reavaliar cada degrau.
- Falha de provedor ou orçamento estourado não entram como erro de tarefa: entram como `INCONCLUSIVE` (contrato v4), e a taxa é calculada sobre execuções válidas, com o número de inconclusivas reportado.
- Um braço com muitas execuções inconclusivas invalida a comparação.

## Custo

Não estimado em valor. O custo real depende do modelo escolhido, do número de tokens por tarefa e da proporção de escalação. A estimativa precisa vem de uma rodada piloto de 1 tarefa × 1 trial × 2 braços, que também valida o pipeline.

## O que este plano não cobre

- Outros modelos. O resultado vale só para o modelo escolhido.
- Outros limiares de compactação. O limiar de 85% da tabela não existe no nosso código: a compactação é por regra, sem ocupação.
- Afirmações sobre Claude Code, Codex ou Luna. Não encontrei fontes verificadas sobre esses harnesses.
