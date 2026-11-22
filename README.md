# EGO — Activity 3D

Futebol 5v5 em grid, por turnos, em 3D, rodando como Activity do Discord (abre direto no chat, sem call).

## Rodar (testes, de graça)

```
corepack pnpm install
corepack pnpm dev      # servidor + front na porta 5173
corepack pnpm tunnel   # outro terminal: túnel público do cloudflared
```

Copie o endereço `xxxx.trycloudflare.com` que o túnel mostrar e cole em
Developer Portal → Activities → URL Mappings → `/` → Alvo. O endereço muda toda vez que o túnel reinicia.

Precisa de `DISCORD_CLIENT_ID` e `DISCORD_CLIENT_SECRET` no `.env` (veja `.env.example`).

## Estrutura

- `apps/activity/shared/game.ts` — regras e IA dos bots (puro, usado pelo servidor e pelo cliente)
- `apps/activity/server/index.ts` — HTTP + Vite + troca de token OAuth + WebSocket, uma partida por instância
- `apps/activity/client/` — cena 3D (three.js), HUD e controles
- `apps/activity/scripts/sim.ts` — simula partidas só com bots (`corepack pnpm sim`)
- `apps/activity/scripts/wsbot.ts` — cliente de teste que joga contra o servidor
