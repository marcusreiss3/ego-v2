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

## Fase 3 — Conteúdo ✅
- `packages/content/src/lineages/`: as 21 linhagens (18 de linha + Fukaku, Renoir e Gagamaru no gol) com passivas, técnicas, Despertares (lendária/mítica), evoluções I/II, variantes A ("Econômica") e B ("Potente"), talentos e árvore gerada. Nomes e efeitos das técnicas são originais, inspirados só no estilo de jogo de cada linhagem.
- Montador `lineage()`: gera tetos por raridade, evoluções/variantes padrão e a árvore (Técnica 3 · Evolução 2 · Talento 1 · Despertar 5).
- Tamanho das árvores: comum 6 · rara 15 · épica 23 · lendária 30 · mítica 28 pontos.
- Bots usam linhagens: escolhidas por raridade e posição, atributos até os tetos da linhagem, técnicas montadas por nível (espaços 1/5/15/25, Despertar a partir do 20, evoluções no 10 e no 30).
- Testes: 150 passando (validação de cada linhagem + uma partida completa com o time todo de cada uma).

## Fase 4 — IA dos bots ✅
- `packages/rules/src/ai.ts` reescrita: avalia mover + ação juntos (até 4 posições candidatas), escolhe zona de chute, tipo de drible, passe rasteiro/alto, cruzamento para quem está na área; usa técnicas de ação quando compensam o fôlego, técnicas de apoio ligadas à jogada, arma reações na defesa e usa Despertar/Estado de Fluxo com o Fluxo cheio. Goleiro bot repõe e arma reação.
- Dificuldades: Fácil (ruído alto, sem técnicas), Normal, Difícil, Infernal (sem ruído, mais ambição e leitura). Deslocamento de nível por dificuldade para Regional/treinos: Fácil −8, Normal 0, Difícil +5, Infernal +10.
- Desempenho: cache das chances de checagem → ~0,2 ms por turno de bot.
- Ajustes de regra a partir do simulador: goleiro +2 de base na linha do gol (+1 extra no 3v3), alcance de chute do 3v3 = 5, tempos de 13/18/24 turnos de cada time (3v3/4v4/5v5), turno de foco a cada 3 turnos do time (na defesa alterna entre os 2 mais perto da bola), fila do rodízio não reinicia a cada gol, bola não fica parada em casa de jogador caído.
- Medições (`corepack pnpm sim`, bots nível 20 épicos, linhagens espelhadas):
  - Gols por partida: 3v3 3,2 · 4v4 3,4 · 5v5 2,0 (meta 2–4 ✅).
  - Turnos por jogador de linha: média 11; mínimo 5–7 em casos raros (meta ≥ 8 na média ✅, no mínimo ainda não).
  - Chutes por posse: 0,55–0,74 (meta 0,25–0,45 ❌ — as posses são longas; fica para ajuste fino com jogadores reais).
  - Infernal × Fácil: vence 92–97% (meta > 80% ✅). Normal × Normal: equilibrado.
  - Zero erros de regra em 200+ partidas.
- Testes: 150 passando.

## Fase 5 — Activity v2 ✅
- Servidor (`apps/activity/server`) roda o motor v2: uma partida por sala, modo escolhido ao criar (`?mode=3v3|4v4|5v5`), humanos ocupam os lugares de linha (A1, B1, A2…), turno humano de 20 s (depois a IA joga por ele), ritmo dos bots pelo tempo de animação dos eventos (`client/timing.ts`), revanche escolhendo o modo.
- Cliente:
  - Campo por modo (tamanho, áreas, faixas de ponta, gols).
  - Montagem do turno em passos: mover (com Corrida) → ação → confirmar; submenus de passe (rasteiro/alto/no espaço), cruzamento para a área, drible (alvo + tipo com %), chute com seletor de 6 zonas e %, desarme/marcar/pedir/proteger/ficar, goleiro (repor/comandar/ler o chute), técnicas de ação, técnica de apoio, reação armada, Estado de Fluxo e Despertar. Chances calculadas a partir da casa planejada.
  - Dado animado com a conta completa (`client/dice.ts`), cut-in de técnica/Despertar (`client/cutin.ts`) com imagens de `public/cutins/cutins.json` e silhueta genérica original quando não houver imagem, estados no token (Caído, Marcado, Embalado, FLUXO…), barras de fôlego e Fluxo, tela final com estatísticas e drops de teste.
- Telas de demonstração para capturas: `?dev=Nome&demo=zones|menu|dice|cutin|end` (só com o login de teste local).
- Capturas em `docs/screens/`: turno-5v5, zonas, tecnicas, dado, cutin, despertar, fim, campo-3v3, celular.
- Verificado: typecheck limpo, 150 testes, cliente automático (`scripts/wsbot.ts`) jogando 34 lances contra o servidor sem erro.

## Fase 6 — Banco + ficha ✅
- `packages/db`: SQLite embutido do Node (`node:sqlite`, sem dependência nativa) com migração automática. Tabelas: `account`, `character` (ficha em JSON + nível), `match`, `match_player`. Arquivo em `data/ego.db` (ignorado pelo git; troque com `ACTIVITY_DB`).
- Repositório: criar ficha (linhagem sorteada pelo giro com garantia, ou escolhida no teste local com `?lin=` e `?pos=goleiro`), ler, salvar, ganhar XP (sobe de nível, libera pontos e técnicas), registrar partida e histórico.
- `packages/content/src/progression.ts`: curva de XP (100 + 40 por nível), XP por partida (participação, resultado, gols, assistências, passes, dribles, desarmes, interceptações, defesas), pontos por nível + raridade, espaços de técnica, giro com chances e garantia (lendária em 60, mítica suave a partir de 150 e certa no 200).
- Servidor: ao entrar carrega (ou cria) a ficha; o jogador entra em campo com atributos, linhagens, técnicas e perfil de dado da ficha (goleiro vai para o gol); bots acompanham o nível médio dos humanos; no fim da partida grava XP/nível e a partida; a tela final mostra "+XP · nível".
- Verificado: 9 testes do banco; partida completa via cliente automático gravou XP e a partida; depois de reiniciar o servidor a mesma ficha voltou.
- Utilitário: `node --import tsx apps/activity/scripts/check-db.ts dev:Nome` mostra ficha e partidas.

## Ícones do Codex na Activity ✅
- `apps/activity/scripts/icons.ts` **lê** `assets/icons/` (sem editar) e gera cópias leves em `client/public/icons/` (WebP 128 px: 13 MB → 0,5 MB). Roda sozinho no `corepack pnpm dev`; a pasta gerada fica fora do git.
- Onde aparecem: botões de ação e submenus (passe, chute, drible, cruzamento, proteger, desarme, marcar, pedir, repor, ler, comandar, corrida, Fluxo, Despertar, confirmar; técnicas usam a gema da raridade da linhagem), barras de fôlego/Fluxo, linhagem no painel, estados sobre o token (caído, desequilibrado, fora de posição, marcado, humilhado, embalado, em fluxo, protegendo, pedindo e cansado), banner de gol, cut-in do Despertar, saguão, treinos e tela de fim.
- Sem o arquivo do ícone, o texto aparece sozinho (nada quebra).

## Fase 7 — Grind ✅
- `packages/content`:
  - `items.ts`: espaços (chuteira, caneleira, meião, munhequeira, faixa, luvas só de goleiro), rolagem de item (principal por raridade, 0–2 secundários sorteados, qualidade 0–100%, troca da épica, efeito único da lendária), aprimorar +1 a +10 (+1–+5 seguro, depois 80→30% com garantia de +15% por falha; +5 e +10 dão fôlego em vez de número), reforjar 1 secundário, desmontar (material + fragmentos + essência), resumo para o motor.
  - `drops.ts`: recompensa por dificuldade (moedas, sorteios, tabela de raridade), bônus de foco (10 primeiras partidas do dia com drop em dobro), sequência de vitórias (1× → 3×), escolha 1 de 3 cartas (um degrau de raridade acima), áreas que liberam dificuldades/treinos/raridade máxima.
  - `training.ts`: 5 treinos focados (Finalização, Rondo, Circuito, Muralha, Reflexo só goleiro) × 3 níveis, 8 tentativas com 3 opções (segura/média/ousada), recompensa em material do equipamento.
- `packages/rules`: equipamento na partida — bônus de rolagem (fonte "equipamento", teto +2), fôlego extra por turno, Fluxo extra, custo da corrida, efeitos únicos (primeira rolagem do tipo com vantagem, começar com 25 de Fluxo, Segundo Fôlego). `drills.ts`: motor do treino focado.
- `packages/db`: tabelas `item`, `currency_ledger` (toda moeda passa por ele) e `drop_log`; moedas, materiais, área, sequência e partidas do dia na ficha (fichas antigas ganham os campos sozinhas); `grant`, `equip`, `upgrade`, `reforge`, `dismantle`, `countMatch`, `ledger`.
- Activity:
  - **Saguão** antes da partida: perfil resumido (linhagem, nível e XP, moedas, foco, sequência, equipamento com raridade e detalhes ao passar o mouse, materiais), partida contra bots (modo + dificuldade com cadeado quando trancada) ou entre jogadores, treinos focados com nível.
  - **Partida contra bots**: humanos ficam todos no Azul; o Vermelho segue a dificuldade (nível e raridade). Entre jogadores: humanos alternam os times, só moedas e XP.
  - **Fim de partida**: XP enchendo, moedas com sequência e foco, drops reais virando com brilho por raridade, escolha 1 de 3 cartas (sorteadas no servidor), "Jogar de novo" e "Saguão".
  - **Treino focado**: 3 opções com %, dado animado, 8 bolinhas de acerto, recompensa no fim.
  - Token com brilho dourado no aro quando o jogador usa item lendário.
- `?mode=5v5` na URL continua começando a partida direto (agora também `&diff=dificil` e `&kind=jogadores`). Demonstrações novas: `?demo=drill[&drill=rondo]`, `?demo=end` com recompensas de exemplo.
- Capturas novas em `docs/screens/`: saguao, treino, fim, turno-5v5.
- Capturas agora por `apps/activity/scripts/shot.ts` (protocolo de depuração do Chrome); o `--virtual-time-budget` do Chrome travava com o WebSocket aberto.
- Verificado: 181 testes (165 motor/conteúdo + 16 banco), typecheck limpo, simulador igual ao da fase 4 (bots sem equipamento), cliente automático jogou uma partida contra bots Difícil até o fim e recebeu XP, moedas, 4 drops (foco dobrou) e a carta escolhida.

## Fase 8 — Bot ✅
- `apps/bot` (discord.js 14.22, Components V2): tudo em containers com cor da raridade, miniaturas e botões com os ícones do Codex.
- **Emojis**: `corepack pnpm emojis` sobe os 68 ícones de `assets/icons/` (só leitura, 128 px) como emojis do app (`:acao_chute:`, `:raridade_mitica:`…). Só envia os que faltam; `-- --update` reenvia.
- **Comandos** (de servidor, registrados sozinhos em todo servidor onde o bot está; o `launch` global da Activity não é tocado):
  - `/ficha` — criação guiada (linha ou goleiro) com giro inicial animado; se já tem ficha, mostra o perfil.
  - `/perfil [usuario]` — nível e XP, moedas, foco, sequência, atributos com teto, linhagens, técnicas montadas, equipamento, materiais, últimas partidas; atalhos para atributos, mochila, linhagens e missões.
  - `/atributos` — gastar pontos na mão (×1/×5/×10), ligar/desligar o automático, redistribuir (grátis até o nível 10).
  - `/giro` — chances e garantia na tela, 1× (500) ou 10× (4.500), animação e resultado com NOVA/Ressonância.
  - `/linhagens` — espaços (2ª no nível 10, 3ª no 30), coleção, detalhes da linhagem, trocar principal/secundárias.
  - `/mochila` — itens e materiais; equipar/desequipar, aprimorar (com % e garantia), reforjar cada efeito, desmontar com confirmação.
  - `/missoes` — check-in diário e 3 missões do dia com barra de progresso e resgate.
  - `/ranking` — nível, vitórias ou gols.
  - `/jogar` — abre a Activity direto.
  - `/admin` (só administradores) — `dar` (moedas, XP, material, item), `area`, `anuncios` (canal), `resetar`.
- **Anúncios**: drop épico/lendário e giro lendário/mítico viram mensagem no canal escolhido em `/admin anuncios` (o bot lê o `drop_log` a cada 15 s).
- **Banco**: atributos na mão (`autoAttrs`), coleção de linhagens (`owned`), missões do dia, `setting`; funções `spendPoints`, `resetAttrs`, `spin`, `setLineage`, `track`, `claimMission`, `checkin`, `ranking`, `dropsSince`, `setArea`, `deleteCharacter`. `capsOf` soma +1 de teto da especialidade de cada secundária. `busy_timeout` para Activity e bot dividirem o arquivo.
- **Activity**: conta missões no fim da partida e dos treinos; recarrega a ficha ao entrar em campo (pega o que mudou pelo bot).
- `apps/bot/scripts/check-screens.ts` monta todas as telas e confere os limites do Discord (componentes e texto) sem enviar nada.
- Verificado: 190 testes (165 + 25 do banco), typecheck limpo, 12 telas dentro dos limites, bot online com 68 emojis e comandos registrados.

## Fase 10 — Site ✅ (sem loja e passe)
- **Onde**: no mesmo servidor da Activity, em `/site/` (local: `http://localhost:5173/site/`; pelo túnel: `https://<túnel>/site/`).
- **Login**: comando `/site` no Discord manda um link pessoal (uso único, 10 minutos) → sessão em cookie (7 dias, HttpOnly, SameSite=Lax, Secure pelo túnel). Teste local: `/site/dev?nome=Fulano[&aba=arvore]` (só com `ACTIVITY_DEV_LOGIN=1` e direto em localhost). O servidor guarda o endereço público do túnel quando recebe acesso por ele, e o bot usa esse endereço no link.
- **Abas**: Perfil (nível, moedas, área, pontos de técnica, últimas partidas, atributos com barra até o teto, +1/+5, automático, redistribuir) · **Árvore** (colunas por técnica com evoluções ligadas, Despertar, talentos, passivas; nó comprado/disponível/trancado; painel com descrição, "o que a evolução muda" e "Efeitos e regras" geradas dos dados; comprar; compra automática; refazer) · Montagem (espaços por nível + Despertar, escolher e salvar) · Linhagens (espaços, coleção, principal/secundárias, atalho para a árvore) · Mochila (equipados, materiais, itens; equipar, aprimorar, reforjar, desmontar com confirmação).
- **Árvore de verdade**: pontos de técnica = nível + 2; técnica 3, evolução 2, talento 1, Despertar 5 (nível 20). A compra automática (ligada por padrão) mantém quem não abre o site evoluindo; comprar na mão desliga. Talentos valem: teto +1, fôlego por turno, recarga −1 (mínimo 1). Fichas antigas viram nós comprados sozinhas.
- **Segurança**: o servidor revalida tudo (compra, montagem, atributos, forja); ações só com o cabeçalho `X-EGO: 1` (bloqueia formulário de outro site); sessão e token aleatórios de 32/24 bytes.
- Capturas: `docs/screens/site-perfil.png`, `site-arvore.png`, `site-montagem.png`, `site-mochila.png`.
- Verificado: 194 testes (165 + 29 do banco), typecheck limpo, API testada de ponta a ponta (login, refazer árvore, comprar nó, pedido sem cabeçalho recusado), site respondendo pelo túnel.
- Fica para depois: loja e passe (moeda premium/compras), XP e nível de linhagem, variantes A/B, cosméticos.

## Rework do /ficha — criação guiada com análise
- **Onde**: `/ficha` só funciona no canal de fichas (`FICHA_CHANNEL`, padrão 1573936106842619905). O bot abre um **chat privado e temporário** (thread privada) para o jogador e manda o painel lá.
- **Etapas**: Nome (modal, 2–30, sem nome de linhagem) → Idade (modal, 12–16) → Sexo (botões) → Linhagem (3 giros iniciais com as chances e a animação do `/giro`, pool de linha ou goleiro; girar de novo ou seguir) → Aparência (imagem por upload em modal, depois personagem + obra por modal; Definir/Corrigir, Confirmar, Trocar) → Revisão (prévia completa, editar qualquer etapa, enviar).
- **Painel**: banner no topo (`apps/bot/assets/ficha-banner.png`, provisório, gerado por `scripts/banner.ts`), emoji + título, barra de progresso com as etapas, "Nesta etapa", prévia do que já foi preenchido e aviso de progresso salvo. Erros e avisos em mensagens efêmeras.
- **Persistência**: rascunho no banco (`ficha_draft`, com a imagem) a cada passo; sobrevive a reinício; um rascunho por jogador; `/ficha` reabre o chat de onde parou. Cancelar apaga tudo, mas os giros (`ficha_roll`) continuam contando e o último resultado volta como opção.
- **Aparência**: chave = personagem + obra sem caixa, acento e espaços extras. Conferida ao definir, ao confirmar e no envio (e por índice único no banco). Fica reservada enquanto a ficha está em análise ou aprovada; recusada solta.
- **Análise**: a ficha vai para `FICHA_REVIEW_CHANNEL` com Aprovar/Recusar (administradores e o cargo Staff). Recusar pede o motivo (modal), manda DM ao jogador e devolve o rascunho na Revisão para ajustar e reenviar (sem DM: aviso no canal, sem o motivo). Aprovar cria a ficha de jogo (nome, linhagem, e idade/sexo/aparência em `profile`), avisa por DM e publica a versão final em `FICHA_DONE_CHANNEL`.
- **Activity**: não cria mais ficha sozinha; sem ficha aprovada, a conexão é recusada com aviso (em análise ou "use /ficha"). O login de teste local (`dev:`) continua criando na hora.
- **Staff**: `/admin resetar` apaga também o rascunho e as fichas enviadas; com `giros: true` zera os giros iniciais.
- discord.js 14.22.1 → 14.28.1 (upload de arquivo e rótulos em modal).
- Verificado: 203 testes (165 + 38 do banco, 9 novos da ficha), typecheck limpo, 25 telas dentro dos limites. Ainda não testado ao vivo no Discord.

## Resumo da madrugada
Fases 0 a 6 concluídas na branch `madrugada/motor-v2` (7 commits, sem push). 159 testes passando, typecheck limpo.

**Para testar agora**
1. `corepack pnpm install`
2. `corepack pnpm dev` (com `ACTIVITY_DEV_LOGIN=1` dá para abrir `http://localhost:5173/?dev=SeuNome&mode=5v5` no navegador)
3. Pelo Discord: `corepack pnpm tunnel` e atualize o Alvo no portal (o endereço do túnel muda a cada reinício).

**O que falta / próximos passos**
- ~~Fase 7 (grind)~~ feita (ver acima). Faltam do grind: treino com jogadores com XP de linhagem ×2 (não existe XP de linhagem ainda), chefe semanal e escada.
- Fase 8 (bot): também a mochila (equipar, aprimorar, reforjar, desmontar) e os emojis a partir de `assets/icons/`: `/ficha`, `/perfil`, `/atributos`, `/giro`, `/ranking`. Até lá, pontos de atributo e técnicas são gastos automaticamente pela linhagem (temporário).
- Fase 9 (competições) e 10 (site).
- Ajuste fino: chutes por posse ainda acima da meta; turno mínimo por jogador às vezes 5–7.
- Imagens de cut-in: coloque PNGs sem fundo em `apps/activity/client/public/cutins/` e liste em `cutins.json` (`{ "isagi": "isagi.png" }`).

## Decisões tomadas pelo agente
- **Banco**: `node:sqlite` (embutido no Node 24) no lugar do Drizzle por enquanto — zero dependência nativa no Windows. A interface `Repo` isola o banco; trocar por Postgres no lançamento é reimplementar o repositório.
- **Ficha nova** ganha a linhagem por um giro (com as chances do plano). No teste local dá para escolher.
- **Pontos e técnicas automáticos** até existir a tela de atributos/árvore (bot/site): pontos vão para os tetos mais altos da linhagem principal; a montagem segue a ordem das técnicas da linhagem conforme os espaços do nível.
- **Soma dos tetos** passou a ser comum 56 · rara 64 · épica 72 · lendária 80 · mítica 88 (formas: comum 10/10/10/9/9/8 … mítica 17/17/14/14/13/13). Os valores antigos do plano (78–94) não cabiam com picos de 10 a 17. Pontos de atributo que não cabem nos tetos ficam guardados para quando o teto subir (linhagem secundária, nível 5 da linhagem, ascensão de raridade).
- **Evolução II** existe para todas as raridades menos comum (mais profundidade de grind); por isso as árvores de rara/épica/lendária ficaram um pouco maiores que no plano. Com 50 pontos de técnica continua impossível completar três linhagens altas.
- **Modelo de rolagem**: quem age rola o d20; quem defende faz uma checagem contra o total (empate = defesa), limitada a 5%–95%. Numa disputa, a chance final fica entre ~4% e ~96% (desvantagem pode puxar um pouco abaixo de 5%).
- **Distância e canto** do chute e a distância do passe ficam fora do teto de modificadores (fazem parte da base/dificuldade), senão chute de longe ficaria forte demais.
- **Duração**: "turnos de time" = turnos de CADA time por tempo (5v5: 20 de cada time por tempo).
- **Cabeçada e defesa aérea** são automáticas (a IA de quem ganha a disputa decide), porque acontecem no turno de outro jogador.
- **Goleiro humano** marca a zona com a ação "Ler"; sem isso, a leitura é automática.
- **Equipamento automático**: item novo é equipado sozinho se o espaço estiver vazio ou se for melhor (nota pelos atributos principais da linhagem). Temporário até a mochila do bot/site (o plano põe inventário fora da Activity).
- **Meião e faixa** têm como principal fôlego por turno (+2/+3) e Fluxo extra (+10%/+20%); os outros espaços dão bônus de rolagem no atributo.
- **Troca da épica** (+2/−1): o −1 virou +2 no custo da corrida, porque bônus negativo de equipamento some no teto da seção 3.4 (mínimo 0).
- **Efeitos únicos da lendária**: Pé Calibrado, Primeiro Toque, Visão Aberta, Bote Certo, Mão Firme (primeira rolagem do tipo com vantagem), Faixa Acesa (começa com 25 de Fluxo), Segundo Fôlego (+6 de fôlego por turno quando Cansado).
- **Aprimorar**: a falha gasta só o material; as moedas são cobradas no sucesso.
- **Áreas**: a ficha começa no Regional (Fácil/Normal, treino nível 1, drop até rara). Como as competições (fase 9) ainda não existem, o login de teste local e `ACTIVITY_UNLOCK_ALL=1` liberam tudo.
- **Contra bots, humanos todos no Azul**; antes alternavam os times. "Entre jogadores" mantém o jeito antigo.
- **Bots não usam equipamento** por enquanto (a dificuldade já sobe nível e raridade).
- **Giro** custa 500 moedas (10× por 4.500); repetida vira Ressonância (guardada, ainda sem efeito).
- **Trocar linhagem** devolve os pontos de atributo de graça (os tetos mudam); se o automático estiver ligado, redistribui na hora.
- **Missões**: 3 por dia sorteadas de um grupo de 10 (fixas por jogador e dia), mais check-in (50 moedas + 2 fragmentos).
- **Login do site pelo bot** (link pessoal) em vez de OAuth com redirecionamento: o endereço do túnel muda a cada reinício e o OAuth exigiria cadastrar o endereço novo no portal toda vez.
- **Pontos de técnica = nível + 2**: com 1 por nível, a 1ª técnica (3 pontos) só sairia no nível 3; o plano libera 1 espaço de ativa no nível 1.
- **Talento "fôlego"** dá +1 de fôlego por turno a cada 10 do valor do talento.
- **Comandos de servidor** em vez de globais (aparecem na hora e não mexem no `launch` da Activity). O `DISCORD_GUILD_ID` antigo do `.env` aponta para um servidor onde o bot não está, então o bot registra em todos os servidores em que estiver.


## Progressão de jogadores — XP, RP, missões, treinamento especializado e maestria
- **Onde**: regras/números em `packages/content` (`progression.ts`, `missions.ts`, `progress.ts`); aplicação em `packages/db/src/progress/` (`xp`, `mastery`, `missions`, `training`, `rp`, `builds`), exposta como `repo.progress`. Ficha e regras de atributo saíram para `packages/db/src/character.ts`; fuso em `packages/db/src/time.ts`.
- **XP de personagem**: `xpTotal` é a fonte de verdade (nível, progresso e prestígio derivados). Curva 400 + 80 × (nível − 1), máximo 50 (113.680 XP); o excedente vira prestígio (contador próprio, sem bônus). Fontes: RP automático, missões, staff/eventos. Activity e treinos **não** dão XP de personagem.
- **xp_ledger**: toda mudança de XP (personagem e maestria) com chave única (`ref`). Mesma partida, mensagem de RP, missão ou treino nunca paga duas vezes (inclusive depois de reiniciar). Transações `BEGIN IMMEDIATE` (aninháveis) serializam bot e Activity no mesmo arquivo.
- **RP automático**: cada mensagem válida num canal de RP paga de 15 a 30 XP (sorteado) na hora, até 500 por dia; não precisa de outro jogador nem de tempo de cena. Válida: ≥ 40 caracteres de texto, sem comando, sem repetição (assinatura minhash das 10 últimas), ≥ 30 s desde a última válida; bots/webhooks fora. Passou do teto, a mensagem não conta para nada até o dia virar. O texto não é guardado. Números em `RP_CONFIG` (`packages/content/src/progress.ts`).
- **Canais de RP**: as categorias Tokyo, Kyoto, Caminho Kyoto, Caminho Tokyo, Complexo e Caminho Blue Lock são marcadas pelo bot no início, uma vez só (`apps/bot/src/canais-rp.ts`); valem para todo canal, post e thread dentro delas. Ajustes da staff em `/admin canal` (RP ou sem XP; sem XP vence) ficam como estão.
- **Treino por RP**: 10 mensagens pagas no dia valem como o treino do dia (missão Treinamento + 1 sessão do `/treino`). Não existe mais canal de treino nem cena.
- **Missões** (`mission_progress` por período, histórico fica): diárias Narrativa / Treinamento / Campo (grupo esportivo das missões antigas, sorteado ou fixado por `/admin missao-campo`) + bônus; semanais Narrativa (30 mensagens de RP; a diária pede 5) / Campo / Competitiva (evento oficial ou vitória no Difícil+) + bônus. Conclusão e pagamento automáticos (sem botão de resgate); aviso por DM. Partida oficial (`MatchCfg.official`, só o servidor marca) não conta para Campo e conta para a Competitiva. Reinício diário à meia-noite e semanal no domingo 00:00 de `EGO_TZ` (padrão America/Sao_Paulo). Check-in diário preservado. No `/missoes`, diárias e semanais ficam em abas separadas (botões).
- **Treinamento especializado**: `/treino`. 1 atributo por ciclo; 6 sessões em dias diferentes (1 por dia) e ≥ 14 dias → +1 em `trained`. Limite total floor(nível/5). Sem espaço: ponto pendente (bloqueia novo ciclo, sai sozinho ao subir de nível). Trocar o foco abandona o ciclo (fica no histórico). Sessões: treino focado da Activity do atributo em foco ou 10 mensagens de RP no dia. Atributo efetivo = min(teto, 3 + treinados + distribuídos); redistribuir/trocar linhagem não apaga treinados; o que passa do teto fica guardado; treinar atributo cheio devolve 1 distribuído aos livres.
- **Maestria**: por id de linhagem, níveis 1–30 (200 + 40 × (nível − 1); 22.040 no 30). Partidas usam o `matchXp` e treinos o `drillReward` (sem mudar as fórmulas). Regra C num único cálculo (`masteryGain`): atividades 1–10 integrais, 11–30 a 50%, depois 0; treinos do 4º em diante × 25% (multiplica com a regra geral); teto de 1.500/dia (todas as linhagens) e 400 vindos de treino. A linhagem que recebe é a principal no início da partida/treino. Marcos de maestria registrados (`mastery_reward`), sem efeito competitivo ainda.
- **Builds**: `/build`. 2º espaço no nível 40; salvar = guardar a configuração atual; trocar 1×/dia, bloqueado com `/admin trava-competitiva` e durante partida (`active_match`); sem desconto de redistribuição.
- **Activity**: fim de partida/treino chama `repo.progress.recordMatch/recordDrill`; tela final mostra "+XP de maestria · Linhagem nível N", o corte da proteção contra farm e as missões concluídas; saguão mostra a maestria da principal. Treinos novos **Arrancada** (Velocidade) e **Duelo** (Físico) para o foco especializado ter treino na Activity.
- **Staff** (`/admin`, com `admin_audit`): `canal`, `xp` (com motivo), `consultar` (XP/histórico, pagamentos do xp_ledger, missões, maestria, treino, auditoria), `missao` (ajustar/reiniciar; o que já foi pago não paga de novo), `missao-campo`, `evento`, `trava-competitiva`; `dar`, `area`, `anuncios` e `resetar` agora também auditados.
- **Site**: `state` traz `progression` (snapshot completo) e `GET /api/site/progressao` (snapshot + histórico). Ações `trainingFocus`, `buildSave`, `buildSwap` passam pelas mesmas validações. O site não calcula nem altera XP/maestria/pontos.
- **Migração**: tabelas novas criadas sozinhas (`CREATE IF NOT EXISTS`). Fichas antigas ganham `xpTotal` (nível mantido, fração do nível convertida para a curva nova), `spent` (= attrs − 3) e `trained` (0) ao serem lidas.
- **Decisões**: Fluxo no 15 fica só como marco na tabela de desbloqueios (o motor não trava o Estado de Fluxo por nível; travar mudaria o balanceamento). Goleiro treina Reflexo no lugar de Finalização. Moedas das missões seguem as faixas das missões antigas (60–200 por diária). Webhooks (Tupperbox etc.) não contam no RP automático.
- **Configurar no Discord**: ligar *Message Content Intent* no portal (ou `EGO_RP=0`); `/admin canal` para RP e sem XP (as categorias do servidor oficial já entram sozinhas).
- Verificado: 237 testes (165 motor/conteúdo + 72 banco, 33 novos da progressão), typecheck limpo, 37 telas dentro dos limites, Activity de ponta a ponta (partida + treino gravando maestria, missões e ledger).

## Traços, Flow, fôlego e rework visual
- **Traços** (`packages/content/src/traits.ts`): 1 por personagem, sorteado na etapa nova **Traço** do /ficha (depois de Linhagem; 1 giro só, gravado em `ficha_trait`). Chances 47 / 30 / 15 / 4 / 0,5 (somam 96,5% e são normalizadas → 48,7 / 31,1 / 15,5 / 4,1 / 0,5). Comum a Lendária sai direto; Mítica sorteia 3 Traços Míticos e o jogador escolhe 1. 36 traços (7 comuns da spec + Carrapato, 7 raras, 7 épicas, 7 lendárias, 8 míticas) inspirados em Blue Lock. O bônus de rolagem dos traços soma no máximo **+2** (rótulo "Traço") e não briga com as passivas da linhagem; também mexem no fôlego (máximo, recuperação, custo de arrancada). Espaço extra no site: **350 Ego Shards**, já com um giro; máximo 3 espaços. Fichas antigas aprovadas sem traço podem girar no site.
- **Flow** (`flows.ts`): libera no **nível 15**. Escolhe 1 Flow inicial (7, um por atributo). Cada Flow = 1 atributo + 1 condição de partida + buff naquele atributo por N turnos/rolagens; ativa sozinho 1× por tempo. Giro de Flow: 120 Shards (10× por 1.080); repetido devolve 40. Chances do giro 40/33/19/7/1. 3 Flows exclusivos do passe (`source: 'passe'`) nunca saem no giro. Motor: `checkFlow` em `turn.ts`.
- **Fôlego**: máximo 80 + 2 × Físico (+ traços), recupera 6 por turno (+1 a cada 5 de Físico), +8 ao descansar; cada ação gasta (`ACTION_STAMINA`), arrancada 15. Faixas: Descansado ≥70%, Cansado <30% (−2), Exausto <10% (−4, sem arrancada, −1 de movimento). Gol: +10 para todos; intervalo devolve metade do que falta. Barra na Activity mostra `atual/máximo` e a faixa.
- **/perfil**: cartão gerado com sharp (`profile-card.ts`: foto da ficha, nível, XP, radar de atributos, chips de Traço/Flow/Fôlego), com fallback para o banner fixo; botão para a tela de Traços. `/admin dar` aceita `shards`.
- **Site**: aba **Traços & Flow**, ícones SVG próprios (`site/glyphs.ts`), rework visual (`site/rework.css`: personagens no fundo por aba, retícula, cartões de cantos cortados, revelação animada dos giros, fontes Anton/Barlow locais). Foto de perfil: usa a imagem da ficha e, sem ela, o avatar do Discord (guardado no /site). Aviso quando o servidor rodando é antigo.
- **Fora**: "Títulos" só aparecem no nome da spec, sem regras — não implementado.

## Eventos competitivos — Jogos Regionais (etapa 1 da progressão)
Progressão linear: **Regionais → Blue Lock (final contra o Sub-20) → NEL**. Só os Regionais têm mecânica; o fim deles solta o convite do Blue Lock (pré-inscrição) até 24h depois (padrão 10 min).

- **Campo oficial `6v6`** (5 na linha + goleiro, 19×13 desde 26/12 (era 17×13), ATA/PE/PD/MEI/ZAG): até 10 humanos de linha. Também aparece no saguão como "5+G". Simulador: ~2 gols/jogo no nível 20, zero erros de regra.
- **Banco** (`packages/db/src/events.ts`, `repo.events`): evento, inscrições (capitão = primeiro inscrito; trocar de escola perde a capitania; sair passa a vez), teto de 5 por escola, trava de balanceamento opcional (`diferenca_max`, padrão 0 = desligada, bots completam), sorteio de 2 grupos, 3 rodadas de grupos + semis (1ºA×2ºB, 1ºB×2ºA) + final, escalação do capitão (goleiro só no gol), tabela com desempate (pontos › vitórias › saldo › gols pró › confronto direto › menos sofridos › sorteio estável), pênaltis no mata-mata, prêmios (colocação + Artilheiro, Garçom, MVP, Muralha, Destaque da Final), títulos permanentes no /perfil, pré-inscrição da próxima etapa. Partida "reivindicada" por UPDATE condicional (Activity e bot nunca jogam a mesma).
- **Motor**: `rosterSetup`/`simulateMatch`/`shootout` (`packages/rules/src/roster.ts`) — cada escalado entra com a própria ficha; ausente é jogado pela IA com a ficha dele; vaga vazia vira bot (nível = média dos inscritos, mínimo 5). `forceHalfEnd` + `setup.turnsPerHalf` para o relógio real.
- **`/marcar [mensagem]`**: o capitão da edição em andamento marca o cargo da própria escola no canal onde está (se puder escrever nele; 2 min entre marcações). Vale para toda edição.
- **Bot**: `/evento` (minha escola, próxima partida com horário no fuso de cada um, escalação, campanha, tabela, agenda, abrir Activity) e `/eventoadm criar | avancar | simular | status | cancelar`. Anúncio com banner, contagem por escola ao vivo e menu de escolha → confirmação; sair pede confirmação; criar e cancelar também. O relógio do bot (10 s) fecha as inscrições, publica grupos e agenda, chama cada rodada quando a sala abre (marca só o cargo das escolas), simula quem não apareceu, publica resultado e tabela por rodada, cria semis/final, paga e anuncia o campeão, e solta o convite.
- **Activity**: aba **Eventos** no saguão (escola, próxima partida com contagem, "Entrar na partida", escalação editável pelo capitão, ao vivo para assistir). Sala oficial global por partida (`ev:<id>`): vestiário com quem chegou → apito no horário ou antes se as duas escalações chegarem → 2 × 10 min de relógio com intervalo de 2 → resultado gravado. AFK: 2 turnos perdidos seguidos e a IA assume até o jogador clicar "Voltar ao jogo" (vale em toda partida). Saiu no meio? A ficha fica em campo com a IA.
- **Cronograma padrão: uma semana** (`EVENT_RULES.defaults`, configurável no `criar`): dia 1 inscrições (24h), dia 2 sorteio e escalação, dias 3 a 5 uma rodada de grupos por dia, dia 6 semifinais, dia 7 final. Cada rodada tem **janela das 15h às 20h** (`startHour`/`endHour`, fuso `EGO_TZ`; `hora_inicio`/`hora_limite` no `criar`): a sala abre às 15h, a partida começa quando a maioria dos escalados de cada escola aceita (`acceptStatus`) e, às 20h, começa com quem estiver na sala; sala vazia 3 min depois é simulada. Última chamada 1h antes. Passar `primeira_partida_min` ou `intervalo_min` sem hora volta ao horário exato. `avancar` antecipa só a rodada atual quando há janela.
- **Testes**: `packages/db/test/events.test.ts` (8), `packages/rules/test/roster.test.ts` (4), telas em `check-screens.ts` (17 novas, todas dentro dos limites), e `apps/activity/scripts/event-e2e.ts` (partida oficial de ponta a ponta contra o servidor; `EVENT_HALF_MS`/`EVENT_INTERVAL_MS` encurtam o relógio só para teste).
- Banners: `apps/bot/scripts/evento-banner.ts` → `assets/evento-{regionais,tabela,campeao,bluelock}.png`.
- **Pendente**: mecânica do Blue Lock; partidas em nível baixo saem com poucos gols (motor geral, não só o 6v6: ~0,8 gol/jogo no nível 5 contra ~1,9 no 20).

## Regionais: mata-mata na agenda, bots das escolas, escalação, visual; fôlego e posicionamento
- **Semifinais e final na agenda desde o sorteio** (`repo.events.plannedKnockout`): semis uma rodada depois da última dos grupos, final uma depois delas; até existirem, cada lado aparece como "1º do Grupo A", "Vencedor da SF1". Antes só eram criadas quando a fase acabava, então nunca apareciam no cronograma.
- **Bots das escolas** (`packages/content/src/school-bots.ts`): 6 por escola (5 de linha + goleiro, para cobrir todas as vagas do 6v6 mesmo numa escola vazia), cada um com nome ("Hiroki - ATA (BOT)"), posição preferida, linhagem, traço, camisa, frase e retrato próprio. Cada escola tem um craque (Akudo: centroavante Barou; Aomori: goleiro Gagamaru; Ichigan: meia Isagi; Hakuho: zagueiro Lorenzo; Kanau: centroavante Nagi; os outros, épicos). Atributos pela posição preferida até os tetos da linhagem, no nível dos bots daquela equipe (`schoolBotRoster` em `rules/roster.ts`).
- **Escalação com bots**: a escalação guarda `bot:<id>` além de ids do Discord; vaga sem escolha recebe o bot da escola daquela posição. O capitão escolhe inscritos OU bots para cada posição (Discord `/evento` → Escalação e Activity → Eventos); bot fora da posição rende menos (atributos são da posição dele). Goleiro só no gol vale para bots também. Bots não contam como humanos (vestiário, estatísticas, prêmios). `@ego/db` agora depende de `@ego/rules`.
- **Visual (tudo em containers)**: brasões originais das 8 escolas e o selo VS (`apps/bot/scripts/escudos.ts` → `assets/icons/escola-*.png`, `confronto-vs.png`, emojis do app); cronograma no molde dos de liga (título, chamada, "⚽ horário — escola VS escola", fechamento e a arte gerada na hora em `src/event-art.ts`) na chamada de cada rodada, no sorteio (com a agenda até a final), nas semis e na final; banner do campeão com o brasão. Brasões em tabela, resultado, inscrição e menus. `check-screens` agora mede com os emojis (`--sem-emojis` para o jeito antigo).
- **Retratos na Activity**: jogador com ficha aprovada aparece com a foto da ficha (`/api/portrait/<id>`); sem foto, personagem original (nunca mais um rosto de Blue Lock); bots das escolas com o retrato próprio (`apps/activity/scripts/bot-portraits.ts` → `client/public/bots/`); os rostos de Blue Lock ficam só nos bots dos treinos rápidos. O retrato troca na hora quando alguém entra/sai do lugar.
- **Fôlego mais caro**: recuperação 3 + Físico/5 (era 6 + Físico/5) e o extra de equipamento + talentos + traços limitado a +5 (uma ficha nível 50 com lendários recuperava 23 por turno e nada custava mais que 21). Andar custa 1 por casa depois da primeira; ações custam quase o dobro (chute 14, drible 11, desarme 12, passe 6); corrida 18. Parado sem ação +10; marcar, pedir e ler +4. No simulador, a ficha de Sae nível 50 correndo sempre cai para ~34% (antes ~84%); bots ficam mais em ~70–80% porque sem bola descansam.
- **IA de posição**: cada jogador tem posição-base (lugar na formação) e faixa da função (zagueiro até o meio +1, atacante não volta para a área); o bloco acompanha a bola só em parte; só 1 pressiona o portador, 1 cobre o perigo mais perto do gol e o resto segura a linha marcando quem entra na zona; ponta segura a lateral; meia aparece de frente para o portador; cansado anda o mínimo e descansa. Simulador 6v6: distância média entre companheiros 3,9 → 4,6 e jogadores perto da bola por time 1,7 → 1,3; ~1,9 gol/jogo no nível 20 (era 2,2).
- Testes: 175 do motor (6 novos: fôlego, forma do time, bots das escolas), 84 do banco (2 novos: escalação com bots, agenda do mata-mata), telas dentro dos limites com emojis, partida oficial de ponta a ponta.

## Onboarding: boas-vindas, /tutorial e aba Guias
- **Boas-vindas** (`apps/bot/src/welcome.ts`): DM curta para quem entra no servidor onde fica o canal de fichas, com a menção clicável do canal, `/ficha`, `/tutorial` e o botão do guia "Primeiros passos". A mesma orientação vai numa **mensagem fixa** no canal de fichas (criada e fixada ao ligar o bot; nas próximas vezes só é atualizada — o id fica em `setting` `ficha_pin`). A DM pede o intent **Server Members** (`EGO_WELCOME=0` desliga); a aprovação da ficha agora aponta para o `/tutorial`.
- **/tutorial** (`apps/bot/src/tutorial.ts`, etapas em `packages/content/src/tutorial.ts`, progresso em `packages/db/src/tutorial.ts` → `repo.tutorial`): libera com ficha aprovada (antes disso, diz se falta criar, terminar ou aguardar a análise). 5 etapas: campo (a **aula jogável** na Activity, única obrigatória), ficha, evoluir, build (opcionais) e o resumo. Navegação livre entre etapas; a etapa atual fica salva.
- **Aula jogável** (`packages/rules/src/lessons.ts`, textos em `packages/content/src/tutorial.ts`, tela em `apps/activity/client/aula.ts`): cenas montadas no campo 4v4 com a ficha do jogador e o motor de verdade. Linha: andar, passe, drible, desarme, técnica, chute. Goleiro: andar, ler o chute, repor, comandar, técnica. O treinador diz o próximo toque e o botão da vez pisca; sem limite de tempo; o dado sorteia de novo até a jogada certa dar certo. Abre sozinha para quem nunca jogou, ou pelo cartão do saguão. É por conexão, fora da partida da sala. A DM da aprovação traz o passo a passo e o botão (comandos do bot não existem na DM; com a DM fechada, o convite vai no canal de fichas). Teste local: `?dev=Nome&aula=1[&lin=][&pos=goleiro]`.
- **Recompensa inicial**: paga sozinha ao fim da aula; padrão 880 XP (ficha nova chega ao nível 3) + 500 moedas (`TUTORIAL_REWARD_DEFAULT`); `/admin tutorial xp moedas shards` muda (com limites e auditoria). Resgate **uma vez por conta**: a tabela `tutorial` não é apagada ao resetar/recriar a ficha, o resgate é um UPDATE condicional na mesma transação do pagamento e o XP ainda usa a ref fixa `tutorial:<id>` no xp_ledger. Cosmético de estreia fica para quando existirem cosméticos.
- **Aba Guias** (`apps/activity/client/site/guides.ts` + `guides.css`, conteúdo em `packages/content/src/guides.ts`): pública (abre sem login em `/site/#guias`), menu por categoria, busca por sistema/comando (sem acento), link direto `#guias/<slug>` e "Copiar link". 7 categorias, 30 artigos com "o que faz / onde acessar / requisitos", exemplos e status visível (No jogo · Em parte · Em breve). Os números vêm das constantes do jogo (giros, curva de XP, fôlego, missões, Flow, Shards…), então mudar a regra atualiza o guia. Referência de comandos em `COMMAND_REFERENCE`.
- **Bot → guias**: `/guias [assunto]` (autocomplete pela mesma busca), links nos painéis do `/tutorial`, na DM e na mensagem fixa. O endereço é o `public_url` que a Activity guarda pelo túnel (sem ele, o bot avisa e mostra o nome do guia).
- Testes: `packages/db/test/tutorial.test.ts` (6: etapa, gate sem ficha, só a aula libera, nível 3 no fim, uma vez por conta com ficha recriada, recompensa configurável com Shards), `packages/rules/test/guides.test.ts` (5: slugs, links internos, texto sem NaN, busca, URL), telas novas no `check-screens` (10, dentro dos limites).
- **Configurar no Discord**: ligar *Server Members Intent* no portal (ou `EGO_WELCOME=0`); o bot precisa de permissão para fixar mensagens no canal de fichas.

## Loja do site: pacotes de Ego Shards, Passe de Batalha e loja semanal por conta
- **Página Shards** (`apps/activity/client/site/store.ts` + `store.css`): saldo, **pacotes** (`#pacotes`), card do **Passe Premium** (preço, status, link para o passe), **loja semanal** e **Sua coleção** (equipar/tirar). As vitrines avulsas por tipo saíram.
- **Pacotes** (`DEFAULT_SHARD_PACKS`: 100/R$4,90 · 250/R$9,90 · 550/R$19,90 · 1200/R$39,90 · 2600/R$79,90): quantidade, preço, ordem e liga/desliga em `/admin loja-pacote`. Checkout Pro do Mercado Pago (`apps/activity/server/payments.ts`): o servidor confere pacote, preço e moeda (BRL) ao criar o pedido; o webhook `POST /api/pagamentos/mercadopago` valida a assinatura HMAC, consulta o pagamento na API e só credita se valor e moeda batem, **uma vez** por pedido (`credited_at IS NULL`). Venda desligada até `MP_ACCESS_TOKEN` + `MP_WEBHOOK_SECRET`.
- **Passe de Batalha** (`packages/content/src/battlepass.ts`, `packages/db/src/pass.ts` → `repo.pass`): 50 níveis, trilhas gratuita e premium com o mesmo XP; temporada com nome, início, fim, preço do Premium (550), faixas de XP, recompensas e dias de resgate (7). Incompleta fica em rascunho; publicação recusa sobreposição. XP do passe separado do XP do personagem, vindo dos eventos de progressão (`ctx.progressEvent`: partidas, treinos, mensagens de RP, eventos, missões), idempotente por (conta, ref), configurável em `/passeadm xp`. Resgate grava o registro e entrega na mesma transação; Premium debita e ativa juntos (UPDATE condicional), libera níveis anteriores. Portal: Perfil → **Passe de Batalha**; Discord: **/passe** (paginação 1–50, comprar, resgatar) e **/passeadm** (temporada, recompensa, importar JSON, publicar, xp, status). Exemplo: `packages/content/src/temporadas/temporada-1.json`.
- **Loja semanal** (`packages/content/src/weekly.ts`, `packages/db/src/weekly.ts` → `repo.weekly`): sorteio próprio por conta (até 5 visuais publicados, com preço e que a conta não tem), gravado no primeiro acesso com ordem e preço final (desconto opcional, base riscada). Giro padrão segunda 00:00 America/Sao_Paulo. Comprado fica "Comprado" sem vaga nova. Desligada: só o dev vê e compras de jogadores são recusadas no servidor. Configuração em `/admin loja-semanal`; preço-base e publicação em `/admin loja-item`. **Resetar rotação semanal** só para `EGO_DEV_ID` (servidor confere), com prévia de contas afetadas, trava por id da rotação e registro em `audit`/`weekly_reset_log`.
- **Cosméticos**: "Aura de Flow" virou **Aura**, sempre visível em campo e independente do efeito de Flow (`scene.ts`: auras próprias, Flow por cima). Molduras, trilhas, entrada e comemoração renderizam (rastro, holofote no apito, coroa no gol) e vão para a loja semanal. Categoria "Chuteira Cosmética"/"Chuteira Cristal" removida (migração apaga os registros antigos; chuteiras funcionais intactas).
- **Migrações**: tabelas novas `pass_season`, `pass_progress`, `pass_xp_event`, `pass_claim`, `weekly_rotation`, `weekly_roll`, `weekly_offer`, `weekly_reset_log`; colunas `payment_order.currency` e `checkout_url` com ALTER condicional; limpeza dos itens de chuteira cosmética.
- **Vitrine Secreta** (Shards → sub-aba **Loja semanal**, `#loja-semanal`): topo com nome, prazo e como funciona; blocos entram/saem animados na rolagem; ofertas como cartas viradas na cor da raridade, reveladas uma a uma (estado no localStorage do navegador). No bot, `/loja-premium` mostra só raridade e preço das cartas não compradas.
- **Raridade dos visuais**: 19 visuais, pelo menos 3 por raridade, com preço-base pela raridade (`COSMETIC_RARITY_PRICE`: 300/550/900/1400/2200) e estilo de efeito (`fx`): o desenho na Activity e na prévia vem do estilo, as cores do item. Seleção semanal: **1 Lendária garantida** e **Mítica só por chance** (15% por conta e rotação, nunca duas), em `/admin loja-semanal mitica_chance lendaria_garantida`. Visual sem configuração da staff já entra publicado com o preço da raridade.
- Testes: db 130 (pass 9, weekly 18, premium 13), rules 180, telas novas no `check-screens` (todas dentro dos limites) e teste de ponta a ponta contra o servidor numa cópia do banco.

## Telas do bot em imagem (15/12/2026)

- **Como funciona**: o Codex gerou só a matéria-prima (`apps/bot/assets/art/`: cenários, molduras de carta, poses anônimas, pódio). Cada tela é montada na hora com os dados do jogador por `src/art/telas.ts` e `src/event-art.ts`, sobre o motor `src/art/kit.ts` (sharp).
- **Ligação**: `src/cenas.ts` e `src/event-cenas.ts` juntam desenho, textos e botões por `comArte()` (`ui.ts`). Se o desenho falhar ou passar de 6 s, a tela sai na versão em texto. `mostrar()` adia a resposta antes de desenhar.
- **Conferir** (de `apps/bot`): `node --import tsx scripts/previa-telas.ts <pasta> [filtro]` grava todas as imagens; `node --import tsx scripts/check-screens.ts` mede os limites do Discord e confere se cada imagem usada vai anexada.
- **Arte nova**: peça ao Codex em fundo verde #00FF00 e rode `scripts/recortar-arte.ts <pasta-bruta>`. A animação do giro sai de `scripts/giro-animado.ts`.
- Texto na imagem: mínimo 24 px em telas de 1000 px (no celular a imagem aparece com ~350 px).
- **Cartas, escudos e pôsteres**: `scripts/recortar-cartas.ts <pasta>` prepara `cartas/<linhagem>.png`, `escudos/<escola>.png` (fundo magenta) e `banners/<nome>.png`. Linhagem nova sem `carta-<id>.webp` usa a pose genérica da especialidade. Pôsteres em `src/event-art.ts` (Regionais, Blue Lock, final).
- **Passe**: uma fileira de 5 níveis por página (`PASSE_POR_PAGINA`).
- As cores das escolas (`packages/content/src/events.ts`) seguem os escudos novos, no bot e na Activity.

## Campos da Activity: uma arena por campeonato (15/12/2026)

- **Quatro arenas** (`apps/activity/client/arena.ts`, tema por área em `TEMAS`): Liga Nacional (estádio aberto no fim da tarde), Blue Lock (instalação fechada), Liga Neo (a mesma instalação em neon) e Copa do Mundo (três anéis à noite, fachos e papel picado). Só aparência: casas, gols e regras são iguais. **Blue Lock e Liga Neo não têm público.**
- **Escolha**: o saguão mostra os quatro campos; o padrão é a área do jogador. O servidor valida `campo` em `parseCfg`; partida oficial dos Regionais usa sempre a Liga Nacional. Nomes e lemas em `CAMPO_INFO` (`packages/content/src/drops.ts`).
- **Torcida**: recortes desenhados (12 pessoas × assistindo/comemorando) num atlas só, `client/public/arenas/torcida.webp`, em malha instanciada: 2 triângulos por pessoa e uma chamada de desenho. Poses, pulo e espelho ficam no shader; no toque há menos gente. A cena mais pesada (Copa 6v6) tem cerca de 68 mil triângulos.
- **Logo do Blue Lock**: `emblema-bluelock.svg` é a fonte do `.webp`.
- **Prévia sem servidor** (de `apps/activity`): `node_modules/.bin/vite client --port 5199` e abrir `/previa-campo.html?campo=copa&modo=5v5` (opções no topo de `client/previa-campo.ts`). As miniaturas `mini-<campo>.webp` saem dela com `limpo=1&pitch=0.3&zoom=1.3`.
- **Arte nova**: `scripts/recortar-arena.ts` (céu, paredes, emblemas) e `scripts/montar-torcida.ts` (folhas com 6 pessoas em fundo #00FF00).

## Boost do servidor

- `apps/bot/src/boost.ts` confere a cada 10 min (e 10 s depois de qualquer sinal) a lista de membros, as mensagens de boost do canal de sistema e o total de boosts. Percebe quem tirou o boost, quem saiu do servidor, quem tirou só parte e o que aconteceu com o bot desligado. O bônus mensal só cai depois de uma conferência completa.
- Com mais de um candidato a "tirou só parte", o bot não adivinha: avisa no log da staff (`BOOST_LOG_CHANNEL`) e a correção é `/admin boost`. Sem opções, o comando lista quem impulsiona.
- Vários boosts dados de uma vez chegam numa mensagem só, com a quantidade no texto ("2").
- **`/admin boost-passar de para`** liga a conta que impulsiona à principal (tabela `boost_ligacao`): passa o que já foi pago e, daí em diante, os boosts novos e o bônus mensal caem na principal. Os boosts das contas ligadas contam juntos (giros do 2º boost uma vez só). `desfazer` desliga. Se a origem já gastou parte, o antigo fica nela e repetir o comando tenta de novo.

## Recompensas da tag do servidor

- Marcas e valores em `packages/content/src/tag.ts`: 2, 7, 14, 21 e 30 dias seguidos com a tag EGO no perfil. Aos 30 a volta fecha e todas valem de novo (32, 37, 44…). Quem quebra a sequência recomeça do zero, mas as marcas já pagas na volta aberta não pagam outra vez.
- `apps/bot/src/tag.ts` confere a lista de membros a cada 10 min (`primary_guild`). O Discord não diz desde quando a pessoa usa a tag: conta a partir da primeira vez que o bot vê, ou na hora com **`/tag`**.
- Até 24 horas sem a tag não quebram a sequência. Se o servidor perder a tag (nível de boost), a contagem de ninguém é mexida.
- A tela de como funciona fica no canal de recompensas de boost (`TAG_CHANNEL` troca). Giros de quem não tem ficha ficam guardados.

## Temporada 1 do passe, Vitrine Secreta e regiro de traço

- **Regiro de traço pago**: portal → Traços → escolher um traço → Regirar (`TRAIT_REROLL_COST` = 150 Ego Shards, com confirmação). O novo entra no lugar; giros grátis (código, boost, passe) continuam valendo.
- **Passe**: recompensa nova `giro` (linhagem, Flow ou traço → `freeRolls`). Visuais com `exclusive: 'passe'` nunca entram na Vitrine Secreta; `icon` aponta a arte própria (sem o arquivo, bot e portal desenham a prévia de cores). Exclusivos da T1: Moldura Desafiante (Premium nível 1) e Aura do Desafiante (Premium nível 50).
- **Temporada 1** em `packages/content/src/temporadas/temporada-1.json` (21/12/2026 → 15/02/2027, Premium 550). Entra no ar sozinha pelo **lançamento** `temporada-1` (`packages/db/src/lancamentos.ts`, chamado no início do bot): importa, publica e liga a Vitrine Secreta, uma vez por banco (`settings.lancamento:temporada-1`). Falhou? O log mostra `[lançamento] … FALHOU` e tenta de novo no próximo início.
- Anúncio do upd log e pedido de arte em `docs/anuncios/temporada-1.md`.

## Materiais, maestria e áreas ligados (21/12/2026)

- **Regra**: todo material tem uso e origem em `MATERIAL_INFO` (`packages/content/src/items.ts`); bot, portal e guia leem dali.
- **Essências**: *lapidar* gasta 1 da raridade da peça + moedas e dá +10% de qualidade (mítica: direto a 100%); *fundir* troca 5 iguais por 1 da raridade seguinte. Peça sem secundário de fôlego, Fluxo ou corrida não lapida.
- **Cristal de ascensão**: aprimoramento garantido, só quando o nível pode falhar.
- **Prévia do ganho** (`upgradeHint`, `polishHint`, `itemChanges`): as telas dizem o que muda no próximo nível, ou em qual nível muda. O portal soma as peças em uso e mostra os tetos.
- **Fôlego no /perfil e no portal** agora conta equipamento e talentos, como o motor.
- **Marcos de maestria** pagam materiais uma vez por linhagem; 5, 15 e 30 dão moldura na linhagem do `/perfil`. Ids antigos mantidos.
- **Ressonância**: +5% de XP de maestria por nível, dentro dos tetos do dia. Toda repetida do giro rende 1 essência da raridade.
- **Área**: quem disputa um Regionais até o fim chega ao Blue Lock (`reachArea`, nunca desce). A Liga Neo abre no fim de um Blue Lock; a Copa continua só por `/admin area`.
- **Missões semanais** Competitiva e de treino nível 2: na área Regional valem o Normal e o nível 1 (antes eram impossíveis lá).
- **Lançamento** `materiais-e-areas`: paga os marcos já liberados e abre a área de quem já disputou Regionais, uma vez, quando o bot sobe.

## Nota por posição e pausa no calendário (21/12/2026)

- **MVP, Destaque da Final e melhor em campo** usam `matchNote` (`packages/content/src/events.ts`): cada um é comparado com quem jogou na mesma posição no campeonato, com uma tabela simulada como base para os primeiros jogos. O MVP é a média das partidas, puxada para 50 em quem jogou pouco. Em 210 campeonatos simulados, o atacante caiu de 98–100% dos MVPs para cerca de 30%.
- **Pausas** (`EVENT_RULES.pauses`): sem rodada em 24 e 25/12 (véspera e Natal) nem de 30/12 a 1/1; a que cairia ali vai para o próximo dia livre. Só vale para evento com janela. Pausa criada com o evento em andamento: `repo.events.skipPauses` remarca o que já estava gravado.
- **Abertura adiada** (`EVENT_RULES.delayedOpenings`): o Regionais de 28/12 abre em 29/12, porque a final do anterior é no dia 28.

## Blue Lock no ar (21/12/2026)

- **Regras** em `packages/content/src/bluelock.ts`; **motores** em `packages/rules/src/pega.ts` e `prova.ts`; **semana** em `packages/db/src/bluelock.ts` (tabelas `bl_*`, separadas dos Regionais: os dois rodam juntos).
- **Activity**: partidas na sala oficial de sempre (`bl:<id>`), com `server/bluelock.ts` para o cartão, o pega-pega e a Prova dos 100.
- **Bot**: `apps/bot/src/bluelock.ts` conduz tudo. Fim de um Regionais → abre a edição da segunda seguinte com o convite. Se outra edição ainda está no meio, o convite espera.
- **Trava da estreia**: enquanto nenhuma edição (nem ensaio) foi até o fim, a primeira começa uma segunda-feira depois. Um ensaio completo com `/bluelockadm` libera a próxima segunda.
- **Conferir** (de `apps/bot`): `node --import tsx scripts/check-bluelock.ts 34 <pasta>` roda convite, inscrição e semana inteira num relógio falso. `apps/activity/scripts/bluelock-e2e.ts` joga a semana ao vivo contra o servidor. `packages/rules/scripts/sim-bluelock.ts` mede o equilíbrio.
- **Arte**: capas `bl-*`, emblemas `time-*`, `selecao-sub20`, `cinco-do-mundo` e 12 retratos do Codex (`docs/codex/pedido-blue-lock.md`). Emblema de cada time em `blTeamIcon`.

## Dados legíveis e /personagem (22/12/2026)

- **Dado**: o resultado fica 1,2 s parado (`ROLL_READ_MS` em `apps/activity/client/timing.ts`; o servidor usa o mesmo tempo). As últimas rolagens ficam no canto de cima, à esquerda (`#dados`): 5 no PC, 3 no celular.
- **`/personagem`** (`apps/bot/src/personagem.ts`, tabela `ficha_swap`): troca de nome, aparência ou os dois, com análise no canal das fichas. Uma troca aprovada a cada `FICHA_RULES.swapDays` (14) dias; recusa e cancelamento não contam.

## Pênaltis jogáveis (22/12/2026)

- **Regras** em `packages/rules/src/penaltis.ts`: 5 cobranças de cada lado e depois alternadas, só com Finalização e Reflexo (técnicas e equipamento não entram). Números em `PENALTY`. Partida simulada pelo bot continua em `shootout`.
- **Partidas oficiais**: empate no mata-mata dos Regionais e do Blue Lock (depois do gol de ouro, na Batalha de Rivais) abre a disputa em vez de sortear. Cada um bate a própria cobrança; goleiro humano escolhe o pulo; o resto é da IA. A premiação só sai no fim da disputa.
- **Avulsa**: botão **Só pênaltis** no saguão, sem recompensa. Os humanos do time se revezam para bater e defender. Atalho de teste: `?dev=Nome&mode=5v5&pens=1`.
- **Conferir**: `apps/activity/scripts/penaltis-e2e.ts` (avulsa com dois jogadores e semifinal empatada).
- **Falta na área**: desarme errado dentro da própria área pode virar pênalti no meio do jogo (`FOUL` em `packages/content/src/rules.ts`: 35%, carrinho 50%, falha crítica sempre). Quem sofreu bate; com o tempo esgotado, a cobrança ainda acontece. `applyTurn` marca (`match.penalty`), `takePenalty` cobra. As escolhas ficam em `room.spot`, fora do estado enviado. No simulador, com bots: cerca de 1 a cada 16 partidas (campo `penalties` do `sim`).

## Desarme, chute de longe e rodízio (23/12/2026)

- **Desarme errado** deixa quem tentou Batido até o portador jogar (carrinho continua derrubando). Antes dava para tentar de novo antes de ele agir.
- **Chute de longe**: cada casa depois de 5 tira 3, não 1 (`SHOT.longDistance`, `SHOT.longPenalty`).
- **Rodízio**: o turno que não é de foco vai para quem jogou menos, sem repetir quem acabou de jogar (`advanceActor`).

## Drible no goleiro (26/12/2026)

- O goleiro segura o drible com a **média de Defesa e Reflexo**, ou só com a Defesa se ela for maior, mais 2 (`dribbleGuard`, `DRIBBLE.keeperBase`). Antes era só a Defesa, baixa nos bots, e driblar o goleiro rendia mais gol que chutar. Vale para bots e humanos; jogador de linha continua com a Defesa.

## Teto próprio dos traços (26/12/2026)

- O bônus fixo dos traços virou uma fonte própria (`traco`, até +2) em `MOD_CAPS`. Antes entrava no teto de +3 das habilidades, e com passiva ou técnica parte dele sumia. O total continua em +6. O Ritmo (drible seguido) segue nas habilidades, venha do traço ou da linhagem.

## Chance na tela e campo oficial maior (26/12/2026)

- **Chance**: `chances.ts` usa as mesmas passivas, traços, equipamento e estados da rolagem. A tela calcula numa cópia da partida já com o movimento, o apoio, o Fluxo e a técnica do plano (`atRoll`). Reação armada do adversário não aparece: é segredo dele. `test/chance-na-tela.test.ts` compara com a rolagem em 40 partidas.
- **Prévias**: fôlego no fim do turno (`folegoAfter`) e casa onde o drible termina.
- **Jogador ausente**: `/eventoadm jogador sai: entra:` tira ou troca um inscrito dos Regionais em andamento, com confirmação. Recusa se a escola está em campo.
- **Campo 6v6**: 19 de comprimento; formações prontas avançaram 1 casa e as posições salvas pelos capitães continuam valendo. Simulador (gols por jogo): nível 20 de 2,4 para 1,6; nível 40 de 6,2 para 4,5. O 5v5 ficou como estava: no nível baixo os gols, já poucos, cairiam quase à metade.

## Assistências à vista (22/12/2026)

- **Súmula**: o resultado dos Regionais (`resultadoArt`) ganhou o painel de assistências abaixo dos gols; some quando ninguém deu nenhuma. O resumo do Blue Lock e o fim de jogo da Activity também mostram.
- **`/ranking` Assistências**: soma `match_player`, como o de gols, então conta também as partidas já jogadas.
