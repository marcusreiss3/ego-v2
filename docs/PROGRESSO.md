# Progresso do trabalho autônomo

Branch: `madrugada/motor-v2` (sem push). Roteiro: `docs/PLANO.md` seção 14.

## Como testar
```
corepack pnpm install
corepack pnpm typecheck
corepack pnpm test
corepack pnpm dev        # Activity em http://localhost:5173 (com ACTIVITY_DEV_LOGIN=1: ?dev=Nome)
```

## Fase 0 — Base ✅
- Criados `packages/rules`, `packages/content`, `packages/db` (workspace pnpm).
- Protótipo antigo movido para `packages/rules/src/legacy/game.ts` (import `@ego/rules/legacy`); a Activity continua usando ele até a fase 5.
- Vitest na raiz; `corepack pnpm test` roda os testes de todos os pacotes.
- Verificado: typecheck limpo em todos os pacotes, teste do legado passando, Activity servindo em localhost:5173.

## Fase 1 — Motor v2 ✅
- `packages/content`: modos 3v3/4v4/5v5 (campos, áreas, faixas de ponta, alcances, duração, formações) e todos os números das regras em `rules.ts`.
- `packages/rules`:
  - `dice.ts`: d20 com vantagem/desvantagem, perfis de dado por raridade (crítico 19–20, mítica sem falha crítica), teto de modificadores por fonte e total +6, checagens limitadas a 5%–95% com dado mostrado coerente com o resultado.
  - `actions.ts`: passe rasteiro/alto/no espaço com interceptação em ordem, cruzamento, disputa aérea (goleiro entra na própria área), cabeçada automática de quem ganha no alto dentro da área, chute com 6 zonas e leitura do goleiro, bloqueio, espalmada, 6 dribles, desarme (Físico +3 contra quem protege), críticos.
  - `turn.ts`: turno = mover → ação (Fluxo opcional), validação (inválido vira "ficar parado"), corrida, bola solta pega no caminho, goleiros bot acompanhando a bola, tempos, intervalo, fim por tempo ou por N gols.
  - `state.ts`: montagem, saída de bola, estados (caído, desequilibrado, fora de posição, marcado, humilhado, embalado, em fluxo, protegendo, pedindo, tabela, reposição, comandado), ordem de turno (foco/rodízio, goleiro humano entra no rodízio).
  - `chances.ts`: chances para a tela e a IA (passe, chute por zona, drible, desarme).
  - `ai.ts` (versão básica) e `bots.ts` (atributos de bot por posição, nível e raridade).
- Testes: 34 passando (dado, tetos, movimento, passe, chute, drible, estados, partidas completas nos 3 modos).
- Simulador: `corepack pnpm sim [partidas] [modo]`. Primeira medição (60 partidas, bots nível 20 épicos): 3v3 4,3 gols · 4v4 4,0 · 5v5 3,0; zero erros de regra. Metas de chutes por posse e turnos mínimos por jogador ainda fora — ajuste na fase 4 (IA).

## Fase 2 — Peças de efeito + técnicas ✅
- `packages/content/src/techniques.ts`: formato de dados (efeitos, condições, regras ignoráveis, técnicas com evoluções/variantes, passivas, árvore, linhagem). `registry.ts`: registro de linhagens/técnicas.
- `packages/rules/src/effects.ts`: interpretador das peças — bônus e vantagem com condição, desvantagem do adversário, estados, mover, ignorar regra (distância, canto, zona do goleiro, bloqueio, interceptação, dificuldade do passe, Caído, Pressão, meia Pressão, Marcado), alcances extras (movimento, linha reta, passe, reação, área do goleiro), rerrolagem de falha crítica, aura para aliados, efeitos ao acertar/errar, casa marcada, regras únicas (copiar técnica, ritmo, zona oposta, primeira...). Bônus do mesmo tipo vindos de linhagens diferentes não somam (vale o maior).
- Turno com técnicas: apoio (junto da ação), técnica de ação (apoiada em chute/passe/cruzamento/drible/desarme), reação armada (dispara sozinha; devolve metade do fôlego se não disparar), Despertar (Fluxo cheio, 1 por tempo, sem gastar a ação). Recarga, custo, alvo e alcance validados (`techProblem`).
- Goleiro com linhagem de linha (ou o contrário): só passivas de passe/físico valem.
- Testes: 44 passando (10 novos de passivas e técnicas de cada tipo).

## Decisões tomadas pelo agente
- **Modelo de rolagem**: quem age rola o d20; quem defende faz uma checagem contra o total (empate = defesa), limitada a 5%–95%. Numa disputa, a chance final fica entre ~4% e ~96% (desvantagem pode puxar um pouco abaixo de 5%).
- **Distância e canto** do chute e a distância do passe ficam fora do teto de modificadores (fazem parte da base/dificuldade), senão chute de longe ficaria forte demais.
- **Duração**: "turnos de time" = turnos de CADA time por tempo (5v5: 20 de cada time por tempo).
- **Cabeçada e defesa aérea** são automáticas (a IA de quem ganha a disputa decide), porque acontecem no turno de outro jogador.
- **Goleiro humano** marca a zona com a ação "Ler"; sem isso, a leitura é automática.

- (nenhuma nova nesta fase)
