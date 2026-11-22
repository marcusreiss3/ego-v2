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

## Decisões tomadas pelo agente
- (nenhuma nova nesta fase)
