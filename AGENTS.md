# Regras de trabalho do dv-agent

Este arquivo é a fonte das regras para agentes de código neste repositório. O `CLAUDE.md` importa este arquivo.

Cada regra traz a **fonte** (de onde ela vem) e a **verificação** (como confirmar que foi cumprida). Regra sem fonte não entra aqui. Regra que a evidência não sustenta fica fora, e vai para `docs/architecture/SPEC-ESCADA-HARNESS.md` como lacuna declarada.

## 1. Verificação antes de declarar algo pronto

**1.1 Ordem de verificação antes de commit.** Rode, nesta ordem, o mesmo que o CI roda:

```
npm ci
npm run hydrate:pi-ai-data   # só se os dados do pi-ai não existirem
npm run build:runtime
npm run typecheck
npm run lint
npm test
```

- *Fonte:* `.github/workflows/ci.yml`, passos de 29 a 46.
- *Verificação:* todos os comandos saem com código 0.

**1.2 `npm run lint` é a verificação de lint.** Não substitua por `biome lint`. `lint` roda `biome check`, que inclui formatação e ordem de imports. `biome lint` não cobre isso.

- *Fonte:* o CI do PR #30 falhou com seis erros de formatação e ordem de imports, em arquivos que tinham passado no `biome lint` local. Log do job `141447722669`.
- *Verificação:* `npm run lint` com saída "Found 0 errors" (os avisos de `biome.json` já existiam antes e não são erros).

**1.3 Simule o merge com a base antes de declarar CI verde.** O CI de um PR roda sobre o merge do head com a base atual, não sobre o branch isolado.

- *Fonte:* o log do CI mostrou `HEAD is now at 9c948fb Merge ... into 4eb308b`, ou seja, a base trouxe arquivos que não estavam no branch do PR.
- *Verificação:* crie um worktree a partir do branch do PR, faça `git merge` da base e rode os passos de 1.1.

**1.4 Teste de regressão tem que falhar sem a correção.** Antes de afirmar que um teste cobre um bug, desligue a correção e confirme que o teste falha com a mensagem do bug.

- *Fonte:* o teste de lock do credential store passou por essa verificação. Sem a checagem do dono, falhou com "o dono antigo apagou o lock de outro processo".
- *Verificação:* registre no commit a mensagem da falha sem a correção.

**1.5 Checkout limpo para afirmações sobre artefatos ignorados pelo git.** Um teste que passa só porque um arquivo ignorado existe na sua máquina não prova nada para outros.

- *Fonte:* a issue #26. Dois testes liam `runs/`, que é ignorado pelo git. Passavam localmente e falhavam em qualquer clone.
- *Verificação:* crie um `git worktree` do branch, sem `runs/`, rode `npm ci`, `hydrate:pi-ai-data`, `build:runtime` e `npm test`.

## 2. Evidência e números

**2.1 Não cite número de artigo que não foi lido no texto.** Use os níveis da especificação: A (lido no texto), B (parcial ou resumo), C (sem evidência). Só A pode ser citado como fato.

- *Fonte:* ao verificar o AgentRouter, os números 96,8% e 44,1% da busca estavam atribuídos ao AgentRouter. Na tabela do artigo, pertencem ao FrugalGPT. O resumo da busca tinha misturado as duas linhas.
- *Verificação:* para cada número citado em documento, indique a seção ou tabela de onde saiu.

**2.2 N pequeno não sustenta conclusão de economia.** Uma execução por par modelo-tarefa não basta para afirmar diferença.

- *Fonte:* o estudo de escalonamento (`docs/research/STUDY-ADAPTIVE-HARNESS-SCALING.md` §8.6) mostrou que o mesmo braço variou quase três vezes em tokens entre execuções idênticas. Os próprios autores do timeout cascade (arXiv 2611.24324) ressalvam que uma execução por par confunde variação com diferença real.
- *Verificação:* use reamostragem pareada por tarefa e declare o número de tarefas e de réplicas. Mínimo de 5 réplicas por tarefa para comparações, conforme o `SUBMIT.md` do Terminal-Bench 2.1.

**2.3 `null` nunca vira zero.** Custo desconhecido é `null`. Tokens não informados são `null`. Quando o total de uma linha depende de um valor `null`, a linha é reportada à parte.

- *Fonte:* `contracts/run-accounting-contract-v4.json` (regra de contabilidade do projeto); `FREE != ZERO_COST`.
- *Verificação:* `npm test` cobre o contrato em `packages/dv-core/test/ledger_contract.test.ts`.

**2.4 Erro conta como falha, não sai da métrica.** Trial com erro entra no denominador como não resolvido.

- *Fonte:* o `SUBMIT.md` do Terminal-Bench 2.1: "Errored trials count as reward 0 — they are not excluded from the metric."
- *Verificação:* o `solve_rate` do relatório é `solved / runs`, com `runs` incluindo os erros.

**2.5 Assinatura não gera custo em USD.** No modo de assinatura o custo fica `null` com a base `subscription_session`. Não reporte USD para essas execuções.

- *Fonte:* `docs/research/STUDY-ADAPTIVE-HARNESS-SCALING.md` §8.9 (`cost_usd: null`); `packages/dv-core/src/ledger/prices.ts`.
- *Verificação:* `packages/dv-core/test/prices.test.ts`.

**2.6 Unidade de custo declarada.** Tokens, USD, tempo de parede e horas de GPU não se comparam entre si. Cada relatório declara a unidade.

- *Fonte:* o estudo da Berkeley (arXiv 2611.12122) mede em USD por chamada; o timeout cascade mede em horas de GPU (nível A para os dois, lidos no texto).

## 3. Protocolos e experimentos

**3.1 Protocolo é escrito antes de rodar.** A pergunta, os braços, as tarefas, a métrica e a regra de decisão ficam no documento antes da coleta.

- *Fonte:* `docs/research/CASCADE-FREE-TIER-PROTOCOL.md` §1 e §7, e a prática do próprio repositório.
- *Verificação:* o documento tem data e commit de registro.

**3.2 Mudar regra depois de ver resultado invalida o protocolo.** Qualquer mudança em critério, margem ou tarefa exige nova versão do documento, com data.

- *Fonte:* o próprio protocolo da cascata, §0.

**3.3 Oráculo validado antes de medir.** Antes de comparar agentes, a solução de referência passa, a versão com erro reprova e o veredito é estável.

- *Fonte:* validação do corpus desta rodada: 37 de 37 verificações com 5 repetições.
- *Verificação:* `node scripts/dv-validate-corpus.ts --repeats 5` sai com código 0.

**3.4 Verificador alterado exige reavaliar execuções salvas.** Se o verificador muda, as execuções antigas são reavaliadas com o verificador novo antes de qualquer comparação.

- *Fonte:* Terminal-Bench 4.1, via página do Snorkel (nível B): reavaliar 4.0 com os verificadores 4.1 inverteu cerca de 1% das recompensas.
- *Verificação:* `scripts/dv-regrade.ts` reavalia um run gravado e grava o relatório num diretório separado.

## 4. Mudanças no harness

**4.1 Mudança no harness passa por regressão em tarefas antigas.** Uma alteração de prompt, de lógica de execução ou de ferramenta só é aceita depois de rodar um conjunto fixo de tarefas anteriores.

- *Fonte:* arXiv 2611.03219 (nível A, lido no texto). Um harness evoluído em SWE-Bench, depois evoluído em FeatureBench, caiu de 94,0% para 32,0% em SWE-Bench.
- *Ressalva:* o artigo não testa nenhum gate. A eficácia do gate é hipótese, não fato.

**4.2 Harness não se reescreve sozinho.** Nenhum processo automático altera o código do harness sem revisão humana.

- *Fonte:* a mesma ressalva acima; o artigo mostra o risco de esquecimento sem mostrar que o controle automático o evita.

## 5. Segurança do workspace e dos subprocessos

**5.1 Caminhos do agente são confinados ao workspace.** Caminhos absolutos, `..` que escapam e links cujo destino real fica fora são recusados.

- *Fonte:* `packages/dv-core/src/tools/confinement.ts`; correção de link quebrado registrada no histórico.
- *Verificação:* `packages/dv-core/test/workspace_tools.test.ts`.

**5.2 Subprocessos do agente recebem ambiente filtrado.** Variáveis sensíveis do processo pai não chegam ao código do agente.

- *Fonte:* `packages/dv-core/src/util/env.ts` (`safeEnv`); teste de vazamento.
- *Verificação:* `packages/dv-eval/test/oracle_exec.test.ts`.

**5.3 Isolamento do verificador é opt-in e declarado.** Quando `verifierIdentity` ou `networkIsolation` não estiverem ativos, o relatório declara a ausência.

- *Fonte:* `packages/dv-eval/src/oracle/verifier.ts`; testes em `verifier_identity.test.ts`.

## 6. Processo com o repositório

**6.1 Não criar pull request sem pedido explícito.**

**6.2 Não fazer push para branch que não seja o de desenvolvimento, sem pedido explícito.** O branch de desenvolvimento deste repositório está indicado nas instruções do ambiente.

**6.3 Não alterar `AGENTS.md` nem `CLAUDE.md` por conta própria.** Mudança nessas regras passa pelo responsável do projeto, com a fonte que a justifica.

## 7. Lacunas declaradas

As regras sem evidência suficiente não entram aqui. A lista atual está na seção 4 de `docs/architecture/SPEC-ESCADA-HARNESS.md`: roteamento entre harnesses, limiar de compactação de 85%, orçamento pré-chamada baseado em autorização e eficácia do gate de regressão.
