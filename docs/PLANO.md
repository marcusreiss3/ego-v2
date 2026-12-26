# EGO — Plano mestre

Documento único do projeto: regras do jogo, conteúdo, progressão, competições, divisão entre Activity / bot / site, roteiro de implementação autônoma e guia de arte para o Codex.

> Leitores: o agente que implementa (Claude), o agente de arte (Codex) e o dono do projeto.
> Status: design fechado em 22/11/2026. Itens marcados **[decidido pelo agente]** foram escolhidos sem confirmação e podem ser revistos.

---

## Sumário
1. [Visão geral](#1-visão-geral)
2. [Onde fica cada coisa: Activity, bot e site](#2-onde-fica-cada-coisa-activity-bot-e-site)
3. [Regras da partida](#3-regras-da-partida)
4. [Modos e campos](#4-modos-e-campos)
5. [Atributos e progressão do jogador](#5-atributos-e-progressão-do-jogador)
6. [Linhagens](#6-linhagens)
7. [Técnicas e árvores](#7-técnicas-e-árvores)
8. [Equipamentos](#8-equipamentos)
9. [Grind](#9-grind)
10. [Áreas e competições](#10-áreas-e-competições)
11. [Economia](#11-economia)
12. [Apresentação: rolagem, cut-in e fim de partida](#12-apresentação-rolagem-cut-in-e-fim-de-partida)
13. [Arquitetura técnica](#13-arquitetura-técnica)
14. [Roteiro de implementação](#14-roteiro-de-implementação)
15. [Regras do trabalho autônomo](#15-regras-do-trabalho-autônomo)
16. [Guia de arte para o Codex](#16-guia-de-arte-para-o-codex)

---

## 1. Visão geral
Futebol por turnos em grid, em 3D, jogado dentro do Discord como Activity. Cada jogador tem uma ficha com atributos, até 3 linhagens (com passivas, técnicas e Despertar) e equipamentos. O servidor é um grind longo: treinos, drops, aprimoramento e um caminho de competições semanais (Regional → Blue Lock → Liga Neo → Copa Sub-20).

Princípios que nunca mudam:
- **Teto de bônus** (seção 3.4) e **chance entre 5% e 95%**.
- Conteúdo novo é **diferente, não maior** — exceto a diferença intencional entre raridades (seção 6.1).
- Tudo que mexe em chance passa pelo **simulador** antes de lançar.
- Tudo é calculado no **servidor**; o cliente só mostra.

---

## 2. Onde fica cada coisa: Activity, bot e site

| Recurso | Activity (jogo) | Bot (Discord) | Site |
|---|---|---|---|
| Partidas (treino, regional, fases, minijogos) | ✔ | — | — |
| Saguão de partida / check-in de fase ao vivo | ✔ (entrar na partida) | ✔ (botão de check-in, lembrete) | — |
| Tela de fim de partida (XP, drops, cartas) | ✔ | anúncio de drop raro no chat | — |
| Criar ficha | — | ✔ `/ficha` (fluxo guiado) | ✔ |
| Perfil | resumo no saguão | ✔ `/perfil` (cartão em imagem) | ✔ completo |
| Distribuir atributos | — | ✔ `/atributos` | ✔ |
| Árvore de habilidades | — | — | ✔ (visual) |
| Montagem (4 ativas + Despertar) | escolha rápida no saguão | — | ✔ |
| Inventário, equipar, aprimorar, reforjar, desmontar | — | ✔ básico | ✔ completo |
| Giro de linhagem | — | ✔ `/giro` (animação em embed) | ✔ |
| Loja (moeda de jogo e premium), passe de temporada | — | — | ✔ |
| Missões, álbum | — | ✔ `/missoes` | ✔ |
| Ranking | — | ✔ `/ranking` | ✔ |
| Anúncios de fases, chaves, resultados, cargos por área | — | ✔ | — |
| Admin (dar itens, abrir eventos, ver métricas) | — | ✔ `/admin` | ✔ painel |

Login: Activity via Embedded App SDK; site via Discord OAuth; bot pelo próprio usuário da interação. Chave de tudo: **ID do Discord**.

---

## 3. Regras da partida

### 3.1 Rolagem
- Disputa: **d20 + atributo + modificadores** contra **d20 + atributo + modificadores** do adversário, ou contra uma **dificuldade (CD)** fixa. Empate favorece quem defende.
- Chance final limitada entre **5% e 95%**.
- **Crítico**: 20 natural (ou faixa maior por raridade, seção 6.1). **Falha crítica**: 1 natural.
- **Vantagem/desvantagem**: rola 2d20 e usa o maior/menor. Não acumula; vantagem + desvantagem se anulam.
- Antes de agir, a UI mostra a % de sucesso; depois, a conta completa (ex.: `d20 14 + Passe 8 + Apoio 1 = 23 vs 19`).

### 3.2 Estrutura do turno
- **Um jogador age por turno.** Os times alternam. Dentro de cada time alternam o **turno de foco** (portador da bola; na defesa, o jogador mais perto da bola) e o **turno de rodízio** (próximo da fila que está de pé).
- Goleiro: entra no rodízio quando controlado por humano; goleiro bot age só com a bola nas mãos (além das reações).
- Ordem dentro do turno:
  1. **Mover** (opcional).
  2. **Técnica de apoio** (opcional, 1 por turno).
  3. **Ação**: ação básica **ou** técnica de ação.
  4. **Armar reação** (opcional).
  5. **Despertar** pode ser ativado em qualquer momento do turno se o Fluxo estiver cheio.
- Turno humano: 20 s. Sem decisão, a IA joga por ele.

### 3.3 Ações básicas

**Com bola**
| Ação | Rolagem | Notas |
|---|---|---|
| Conduzir | — | movimento −1 casa |
| Passe rasteiro | d20 + Passe vs CD 8 + max(0, dist − 3) | pode ser interceptado no caminho |
| Passe alto | igual, CD +3 | sem interceptação no caminho; disputa aérea no destino |
| Passe no espaço | igual ao rasteiro, alvo é uma casa vazia | quem chegar primeiro no próximo turno pega |
| Cruzamento | ver 3.6 | só pelas faixas de ponta, terço final |
| Chute | ver 3.5 | |
| Drible | ver 3.7 | 6 tipos |
| Proteger | — | +3 contra desarme até o próximo turno |

**Sem bola**
| Ação | Efeito |
|---|---|
| Mover | até o alcance de movimento |
| Desarmar | d20 + Defesa vs d20 + Drible do portador (ou Físico +3 se ele estiver Protegendo). Falha: Desequilibrado e Batido até o portador jogar |
| Marcar | alvo fica **Marcado** |
| Pedir bola | próximo passe para você: +1 |
| Corrida | +2 casas de movimento, custa 15 de fôlego |

**Goleiro**: Posicionar, Sair do gol (alcance limitado à área, exceto técnicas), Repor (passe com +1), Comandar (move um defensor 1 casa ou dá +1 na próxima reação dele).

**Interceptação**: cada adversário em cima da linha do passe rola d20 + Defesa contra o total do passe, na ordem do caminho. Colado na linha (não em cima): −4 (−2 no 3v3). Quem vence fica com a bola.

**Movimento** por Velocidade: 1–5 → 2 casas · 6–10 → 3 · 11–15 → 4 · 16–20 → 5. Teto por modo (seção 4) conta todos os bônus.

### 3.4 Teto de modificadores
| Fonte | Teto |
|---|---|
| Situação (apoio, pressão, distância, ângulo, tabela) | ±3 |
| Habilidades e estados | +3 **ou** 1 vantagem |
| Traços | +2 |
| Equipamento (bônus na rolagem) | +2 (+1 na ranqueada) |
| **Total extra** | **+6** |

Situacionais: Apoio +1 por aliado colado (máx. +2) · Pressão −1 por adversário colado · Tabela (passou e recebeu de volta do mesmo aliado) +2.

### 3.5 Chute
- **d20 + Finalização − max(0, dist − 2) − 2 × max(0, dist − 5)** vs **d20 + Reflexo** do goleiro.
- Alcance máximo por modo (seção 4).
- **Zonas**: 6 (alto/baixo × esquerda/meio/direita). Quem chuta escolhe a zona; o goleiro também (IA ou humano).
  - Goleiro na zona certa: **+4** para ele.
  - Goleiro na zona do lado oposto: **−4** para ele.
  - Chute em canto (esquerda/direita): **−2** para quem chuta.
- **Bloqueio**: defensor de linha em cima da trajetória rola d20 + Defesa vs total do chute; se vencer, bola solta na casa dele.
- Defesa do goleiro: fica com a bola (ou espalma — bola solta a 1 casa — se perder por 1 ou 2).

### 3.6 Cruzamento e cabeçada
- **Cruzamento**: só a partir das faixas de ponta, no terço final, para uma casa da área.
  - Rasteiro: d20 + Passe vs distância; interceptável no caminho.
  - Alto: CD +3, sem interceptação no caminho.
- **Disputa aérea** (passe alto e cruzamento alto): todos a até 1 casa do destino rolam **d20 + Físico**; o maior fica com a bola. O goleiro participa se o destino estiver na área dele. **[decidido pelo agente]** perder a disputa não dá estado negativo.
- **Cabeçada (ataque)**: chute com **(Finalização + Físico) / 2**, só 3 zonas (esquerda/meio/direita), goleiro +2 e não pode sair.
- **Cabeçada (defesa)**: afastar (bola vai 3–4 casas para longe) ou escorar para um aliado a até 2 casas.

### 3.7 Tipos de drible
| Drible | Rolagem (vs d20 + Defesa) | Sucesso | Falha |
|---|---|---|---|
| Corte seco | Drible +1 | anda 1 casa para o lado; defensor Desequilibrado | perde a bola |
| Finta de corpo | Drible | defensor Fora de posição | perde a bola |
| Caneta | Drible −2 | passa para o outro lado; defensor Caído | perde a bola e fica Desequilibrado |
| Chapéu | Drible −3 | passa por cima, +2 casas; defensor Humilhado; +20 de Fluxo | perde a bola |
| Arrancada | Velocidade | passa e ganha +2 casas | defensor fica com a bola |
| Giro de proteção | Físico | mantém a bola e fica Embalado | só não avança |

### 3.8 Críticos
| Ação | Efeito do crítico |
|---|---|
| Passe | receptor fica Embalado |
| Chute | o goleiro não recebe o +4 de zona |
| Drible | defensor Caído (além do efeito do tipo) |
| Desarme | rouba e anda 1 casa |
| Defesa do goleiro | segura e repõe na hora com +2 |

### 3.9 Fôlego, Fluxo e estados
- **Fôlego** 0–100. Recupera +8 por turno do próprio jogador. Corrida 15; técnicas 15–40. Abaixo de 25: **Cansado**.
- **Fluxo** 0–100. Ganho: acerto +10, desarme +15, defesa +20, crítico +25, assistência +25, gol +40 (×0,75 no 3v3). Cheio: escolhe **Estado de Fluxo** (vantagem nas próximas 2 ações) ou **Despertar** (no máximo 1 por tempo).

| Estado | Efeito | Duração |
|---|---|---|
| Caído | perde o próximo turno | 1 turno do time |
| Desequilibrado | −2 na próxima rolagem | até usar |
| Fora de posição | não reage | até o próximo turno dele |
| Marcado | −1 nas ações; o marcador reage primeiro | enquanto colado |
| Cansado | −2 | fôlego < 25 |
| Humilhado | −1 | até o fim do próximo turno dele |
| Embalado | +1 na próxima ação | até usar |
| Em Fluxo | vantagem | 2 ações |

### 3.10 Reações
- **Automáticas e grátis**: interceptar, bloquear, sair do gol, disputa aérea.
- **Técnicas de reação**: armadas no próprio turno; disparam sozinhas quando a condição acontece antes do próximo turno do jogador. Reservam o fôlego; se não dispararem, metade volta. Máximo 1 técnica de reação por rodada.

### 3.11 Duração e fim
- Duração em turnos de time por modo (seção 4), em 2 tempos. Partida rápida: primeiro a 3 gols.
- Gol: reinício no meio com a posse para quem sofreu.

---

## 4. Modos e campos

| | 3v3 | 4v4 | 5v5 |
|---|---|---|---|
| Jogadores | goleiro + 2 | goleiro + 3 | goleiro + 4 |
| Campo (colunas × linhas) | 11 × 7 | 13 × 9 | 15 × 11 **[decidido pelo agente]** |
| Gol | 3 linhas | 3 linhas | 3 linhas |
| Área | 2 × 5 | 2 × 5 | 3 × 7 |
| Faixas de ponta | 2 por lado | 3 por lado | 3 por lado |
| Chute máximo | 6 | 7 | 8 |
| Movimento máximo por turno | 5 | 6 | 7 |
| Duração (turnos de time) | 2 × 12 | 2 × 16 | 2 × 20 |
| Orçamento de raridade (ranqueada) | 10 | 13 | 16 |

- Todos os modos têm goleiro **[decidido pelo agente]**.
- Uso: 3v3 em treinos rápidos e início da Batalha de Rivais (o 2v2 usa o campo do 3v3); 4v4 no meio da Batalha de Rivais; 5v5 em Regional, Campeonato de Equipes, Liga Neo, Copa e chefes.
- Recarga e fôlego contam por turnos do próprio jogador, então valem igual em todos os modos.

**Metas do simulador (por modo)**: 2–4 gols por partida · 25–45% das posses terminam em chute · cada jogador com ≥ 8 turnos · nenhuma linhagem com > 58% de vitória no espelho · mítica vence comum com folga, mas comum ainda vence às vezes.

---

## 5. Atributos e progressão do jogador
- Atributos: **Finalização, Passe, Drible, Velocidade, Defesa, Físico**. Goleiro usa **Reflexo** no lugar de Finalização.
- Escala **1–20**, começando em 3, limitada pelo teto da linhagem principal.
- Nível máximo **50**.
- **Pontos de atributo**: 1 por nível + 1 extra a cada 5 níveis (59 no 50) + **extras da raridade da linhagem principal** (seção 6.1), liberados proporcionalmente aos níveis.
- **Pontos de técnica**: 1 por nível (50 no total) **[decidido pelo agente]**.
- Redistribuir (respec): grátis até o nível 10; depois custa moeda de jogo.

| Nível | Libera |
|---|---|
| 1 | 1ª linhagem (principal), 1 espaço de ativa |
| 5 | 2º espaço de ativa |
| 10 | 2ª linhagem |
| 15 | 3º espaço de ativa |
| 20 | espaço de Despertar |
| 25 | 4º espaço de ativa |
| 30 | 3ª linhagem |
| 40 | equipamento lendário |
| 50 | título e moldura de prestígio; XP extra vira recompensa cosmética |

XP vem de: jogar, gol, assistência, desarme, defesa, vitória, MVP.

---

## 6. Linhagens

### 6.1 Raridade
| | Comum | Rara | Épica | Lendária | Mítica |
|---|---|---|---|---|---|
| Pico do teto | 10 | 12 | 13 | 15 | 17 (em 2 atributos) |
| Soma dos tetos | 78 | 82 | 86 | 90 | 94 |
| Pontos extras (só principal) | 0 | +3 | +6 | +9 | +12 |
| Dado | normal | normal | normal | crítico em 19–20 | crítico em 19–20 · 1 natural vira 2 |
| Passivas | 1 | 1 | 1 | 1 | 2 |
| Ativas | 1 | 2 | 3 | 3 | 3 |
| Despertar | — | — | — | ✔ | ✔ evoluído |
| Regra única | — | — | — | — | ✔ |

Referência: nível 50, chute contra goleiro de Reflexo 12 → comum (Finalização 10) ≈ 38%; mítica (17) ≈ 70%.

### 6.2 Elenco
**Linha**
| Raridade | Linhagem | Estilo | Passiva(s) |
|---|---|---|---|
| Comum | Igarashi | oportunista | 1×/partida rerrola um 1 natural |
| Comum | Naruhaya | infiltração | sem bola, ignora Marcado ao se mover |
| Comum | Kuon | interceptação | +1 para interceptar passe |
| Rara | Raichi | marcação agressiva | desarme bem-sucedido deixa o alvo Desequilibrado |
| Rara | Niko | leitura defensiva | vê a ação planejada do portador colado nele |
| Rara | Aryu | jogo aéreo | +2 em disputa aérea e cabeçada |
| Épica | Mikage | versátil | copia 1 técnica ativa usada perto dele (1×/partida) |
| Épica | Chigiri | velocidade | +1 casa; +2 casas em linha reta |
| Épica | Bachira | drible criativo | drible bem-sucedido rende +1 casa |
| Épica | Aiku | liderança defensiva | defensores aliados a até 2 casas ganham +1 |
| Lendária | Nagi | domínio de bola | recebe qualquer passe sem rolar e pode finalizar de primeira |
| Lendária | Barou | domínio individual | +2 em drible e chute sem aliado a até 2 casas |
| Lendária | Isagi | visão espacial | vê casas sem cobertura; +2 no chute ao entrar na área por uma delas |
| Lendária | Kaiser | roubo de jogada | +1 para interceptar passe destinado à área |
| Lendária | Lorenzo | zagueiro implacável | não fica Caído; +1 em disputa de corpo |
| Mítica | Sae | maestro | passes dele dão +1 na próxima ação do receptor · alcance de passe +2 |
| Mítica | Loki | velocidade absurda | +2 casas e, ao andar 3+, +1 na próxima ação · reage a passes a até 2 casas |
| Mítica | Lavinho | ritmo | cada drible seguido acumula +1 (máx. +3) · pressão contra ele cai pela metade |

**Goleiro**
| Raridade | Linhagem | Estilo | Passiva | Ativas (resumo) |
|---|---|---|---|---|
| Rara | Fukaku | seguro, posicional | +2 contra chutes na zona do meio | Organizar Barreira · Reposição Rápida |
| Épica | Renoir | agressivo | sai da área até 2 casas | Fechar Ângulo · Soco · Leitura Dupla |
| Lendária | Gagamaru | reflexo elástico | errar a zona dá −1 em vez de −4 | Defesa Impossível · Goleiro-Linha · Domínio Aéreo · Despertar Guarda Total |

As técnicas de cada linhagem são originais (nomes e efeitos próprios), inspiradas só no estilo de jogo. Ver seção 7.4.

### 6.3 Combinação de linhagens
- Até 3: 1ª no nível 1 (principal), 2ª no 10, 3ª no 30.
- A **principal** define tetos e pontos extras. Cada secundária dá +1 no teto da sua especialidade (teto absoluto 20).
- Passivas: todas ligadas; bônus do mesmo tipo não somam (vale o maior).
- Montagem para a partida: até 4 ativas + 1 Despertar, de qualquer linhagem.
- Principal pode ser trocada fora de partida.
- **Goleiro**: principal de goleiro = joga de goleiro. Secundárias de linha são permitidas, mas só passivas com tag `passe` ou `fisico` funcionam **[decidido pelo agente]**.

### 6.4 Giro
- Pools separados **linha** e **goleiro** **[decidido pelo agente]**; o jogador gira no pool da sua posição.
- Chances: comum 50% · rara 30% · épica 14,5% · lendária 5% · mítica 0,5% (no pool de goleiro, sem mítica: a fatia vai para lendária).
- Garantia: lendária+ em até 60 giros; mítica com chance +1% por giro a partir do 150 e garantida no 200. Contador passa para o próximo banner.
- Tela mostra as chances.

### 6.5 Evolução da linhagem (4 camadas)
| Camada | Sobe com | Efeito |
|---|---|---|
| Técnicas | pontos de técnica | libera e evolui nós da árvore |
| Nível da linhagem 1–30 | XP de linhagem + Essência | marcos abaixo |
| Maestria 1–5 (por técnica) | uso em partida | −recarga, −fôlego, efeito extra no 5 |
| Ressonância 1–5 | duplicatas do giro | −custo, visual, aura (sem número) |

Marcos do nível da linhagem: 5 teto +1 · 10 passiva evoluída (🔒 ascensão 1) · 15 variante A/B de uma técnica · 20 Despertar evoluído ou ativa extra (🔒 ascensão 2) · 25 2ª variante · 30 forma final (visual, aura, título).

**Ascensão de raridade** **[decidido pelo agente: sim]**: linhagem comum, rara ou épica no nível 30 pode subir 1 raridade com materiais raríssimos (chefes, Escada 41–50, Copa), até no máximo lendária.

---

## 7. Técnicas e árvores

### 7.1 Tipos de técnica
| Tipo | Quando | Custo |
|---|---|---|
| Técnica de ação | no turno, no lugar da ação | ação + fôlego |
| Técnica de apoio | no turno, junto da ação (1 por turno) | fôlego |
| Técnica de reação | armada no turno, dispara depois | fôlego reservado |
| Despertar | Fluxo cheio, no turno, não gasta ação | Fluxo inteiro; 1 por tempo |
| Passiva | sempre | — |

Limites: fôlego, recarga (2–5 turnos do jogador), 1 técnica de ação ou apoio por turno.

### 7.2 Árvore
- Tronco com a passiva. Cada técnica é um ramo **Técnica → Evolução I → Evolução II**. Nós laterais de **Talento** (+1 teto, −1 recarga global, +10 fôlego).
- Custos: Talento 1 · Evolução 2 · Técnica 3 · Despertar 5.
- Tamanho total: comum ~6 · rara ~11 · épica ~17 · lendária ~24 · mítica ~28 pontos. Com 50 pontos não dá para completar mítica + lendária + épica.
- Variantes A/B (nível 15 e 25 da linhagem) modificam técnicas já compradas, sem custo de ponto.

### 7.3 Formato de dados de uma técnica
```ts
{
  id: 'isagi.leitura_espaco',
  linhagem: 'isagi',
  nome: 'Leitura de Espaço',
  tipo: 'apoio',            // acao | apoio | reacao | despertar | passiva
  tags: ['chute', 'posicionamento'],
  custoFolego: 20,
  recarga: 3,
  alcance: { tipo: 'casa', max: 4 },
  efeitos: [ /* peças: bonus, vantagem, estado, mover, marcarCasa, ignorarRegra, gatilho... */ ],
  evolucoes: [ { nome: 'I', efeitos: [...] }, { nome: 'II', efeitos: [...] } ],
  variantes: { A: {...}, B: {...} },
  cutin: { imagem: 'cutins/isagi.png', frase: 'Leitura de Espaço' }
}
```
Peças de efeito (motor): `bonus(rolagem, valor)`, `vantagem(rolagem)`, `desvantagem(alvo, rolagem)`, `aplicarEstado(alvo, estado, duracao)`, `mover(alvo, casas)`, `marcarCasa`, `ignorarRegra(regra)`, `alterarAlcance`, `gatilho(condicao, efeitos)`, `recurso(folego|fluxo, valor)`. Linhagem nova = dados, sem código novo.

### 7.4 Exemplos
**Igarashi (comum)**: Passiva Sorte de Principiante · Técnica Lance Desesperado (próximo chute ignora penalidade de distância; se falhar, fica Caído; Evo I −fôlego; Evo II vale para passe) · Talentos +1 teto Finalização, +10 fôlego.

**Isagi (lendária)**: Passiva Mapa do Campo · Leitura de Espaço (apoio: marca casa vazia; se terminar lá e receber passe em até 2 turnos, chute com vantagem) · Finalização Direta (ação: chuta no mesmo turno em que recebe, sem janela de bloqueio) · Reorganizar (apoio: move um aliado 1 casa) · Despertar Visão Total (no próximo chute o goleiro não escolhe zona).

O agente cria os kits das 21 linhagens seguindo a seção 6, com nomes e efeitos originais e validação no simulador.

---

## 8. Equipamentos
- Espaços: **Chuteira** (chute/velocidade), **Caneleira** (defesa/físico), **Meião** (fôlego), **Munhequeira** (passe), **Faixa** (Fluxo), **Luvas** (só goleiro, reflexo).
- Raridade dá opção, não número: comum +1 · rara +1 e efeito pequeno · épica troca (+2/−1) · lendária efeito único.
- Drop com rolagem: atributo principal, 1–2 efeitos secundários sorteados e qualidade 0–100%.
- Pode passar o teto do atributo em no máximo +2. Bônus na rolagem limitado pela seção 3.4.
- Aprimorar +1 a +10: +1–+5 seguro; +6–+10 pode falhar (gasta só material, acumula garantia). Depois do teto, aprimorar dá efeito (fôlego, crítico, recarga), não número.
- Reforjar (rerrola 1 secundário), desmontar (vira material), conjuntos de 3 peças (bônus de situação), coleções por local de farm.
- Visual separado do status (transmog).
- Token mostra ícones dos itens equipados no aro; lendário dá brilho.

---

## 9. Grind

| Modo | Com quem | Duração | Dropa mais |
|---|---|---|---|
| Treinos focados (Finalização, Rondo, Circuito, Muralha, Reflexo) | solo | 2–3 min | material de 1 tipo de equipamento |
| Partida de treino | bots: Fácil → Infernal | 5–8 min | XP, moeda, equipamento |
| Treino com jogadores | jogadores | 5–8 min | XP de linhagem ×2, moeda |
| Chefe semanal | 2–5 jogadores | 10 min | ascensão, lendário |
| Escada | solo/grupo | andares 1–50, reset semanal | recompensa por andar |

- Bônus de foco: 10 primeiras partidas do dia com drop em dobro, sem trava depois.
- Dificuldade maior = mais drop e raridade.
- Fim de partida: ver seção 12.3.

| Área concluída | Libera |
|---|---|
| Regional (início) | treinos nível 1, bots Fácil/Normal, drops comuns/raros |
| Blue Lock | treinos nível 2, bots Difícil, Escada 1–20, chefe semanal 1, drops épicos, Essência épica |
| Liga Neo | treinos nível 3, bots Infernal, Escada 21–40, chefes dos clubes, ascensão 2, lendários |
| Copa | grind internacional: Escada 41–50, chefes das seleções, material mítico, lendários de qualidade alta, cosméticos de seleção |

O grind liberado nunca volta a trancar.

---

## 10. Áreas e competições

Caminho de mão única: **Regional → Blue Lock → (Wild Card) → Liga Neo → Copa Sub-20**. Depois da Copa o jogador não volta a disputar fases anteriores; continua com todos os grinds liberados. Novas fases serão lançadas depois.

**[decidido pelo agente]** Quem é eliminado no Blue Lock e reprova no Wild Card volta a precisar de um título regional na semana seguinte. Quem joga a Liga Neo e não vence 3 jogos volta ao Blue Lock no ciclo seguinte (sem precisar do regional).

### 10.1 Regional
- Só contra bots. Vários por dia, quando quiser: você e seu grupo (jogadores + bots) contra times de bots.
- Chave de 8 no mesmo dia (quartas, semi, final), dificuldade escolhida.
- Vencer 1 regional na semana = vaga no Blue Lock do fim de semana.

### 10.2 Blue Lock (sex, sáb, dom — prédios de 25 vagas, bots completam)
> Plano novo, de uma semana, em [`blue-lock.md`](blue-lock.md). Ele substitui esta seção e a 10.3.

- **Sexta — Teste de Entrada ("Alvo")**: 10 chutes contra goleiro bot, escolhendo zona (canto vale mais e é mais difícil). Goleiro endurece a cada chute. 20% piores eliminados. Ranking forma os times V (melhores) a Z.
- **Sábado — Campeonato de Equipes**: todos contra todos no prédio (4 jogos por time, 2 por rodada, 1 de folga). Vitória 3, empate 1; desempate: saldo, gols, valor individual. 2 primeiros passam.
- **Domingo — Batalha de Rivais**: 12 jogadores (10 classificados + 2 melhores individuais dos eliminados) em 4 trios equilibrados por valor. Vencedor rouba 1 jogador do perdedor (voto do time; empate decide o maior valor). Rodada 1: 3v3 A×B, C×D. Rodada 2: 4v4 entre vencedores (vencedor chega a 5 = classificado) e 2v2 entre perdedores (perdedor fica com 1 = eliminado). Rodada 3: os times de 3 até completar 6 eliminados. Passam o time de 5 + MVP dos restantes. Partidas: primeiro gol ou 12 turnos.
- **Domingo à noite — Sub-20 do Japão**: o time de 5 enfrenta um time-chefe de bots. Vitória: muita moeda premium, giro garantido épico+, material de ascensão, título. Derrota: consolação. Não dá vaga direta na Copa.

### 10.3 Wild Card (domingo)
- Eliminados de qualquer fase do Blue Lock.
- Minijogo **Rei do Campo**: 8 por arena, 1 bola, cada um por si; a zona encolhe a cada turno (borda vira fora e elimina quem estiver nela); só mover, driblar e desarmar; quem está com a bola no fim de cada rodada ganha 1 ponto; termina com 1 jogador ou 15 turnos.
- 50% melhores do ranking geral passam para a Liga Neo, com valor inicial menor.

### 10.4 Liga Neo (sex, sáb, dom)
- 5 clubes **[nomes decididos pelo agente, provisórios]**: Real Ibérico (Espanha), Northbridge FC (Inglaterra), Aurora Calcio (Itália), Kaiserhof 04 (Alemanha), Lumière Paris (França).
- Draft por ofertas conforme valor do Blue Lock.
- Cada clube enfrenta os outros 4: sexta 1, sábado 1, domingo 2. Vencer 3 = destaque = convocado para a Copa.
- Valor de mercado ao vivo (gols, assistências, passes certos, dribles, desarmes, defesas, vitória multiplica, MVP). Recompensa final por faixa de valor: moeda premium, XP, item raro de grind.

### 10.5 Copa do Mundo Sub-20 (a cada 2 semanas, sex a dom)
- Só convocados da Liga Neo. Convocação guardada até a próxima Copa se a semana não tiver Copa.
- Dupla nacionalidade escolhida antes de começar (trava até o fim).
- 16 seleções, sem grupos: sexta oitavas + quartas, sábado semi, domingo final.
- Prêmios: campeão, vice, MVP, artilheiro, seleção do torneio.

### 10.6 Fases ao vivo
- Horário fixo: **20h (Brasília)** **[decidido pelo agente]**. Check-in de 15 min antes; quem faltar vira bot (valor reduzido).
- Partidas de campeonato não dependem do canal: o jogador abre a Activity em qualquer lugar e o saguão leva para a partida.
- Bot: lembrete por DM, anúncio de fases e chaves, cargos por área. Eliminados podem assistir.
- Ciclo: Blue Lock, Liga Neo e Copa rodam em paralelo no mesmo fim de semana para grupos diferentes.

---

## 11. Economia
- **Moeda de jogo**: jogando. Gasta em aprimorar, loja, criação, rerrolagem, respec, giros.
- **Moeda premium**: compra via sistema de compras do Discord. Gasta em passe, visuais, giros, atalhos.
- Vende: visual de item, skin de botão, skin de dado, efeito de gol, estádio, passe de temporada, atalhos (slots, boost de XP), giros.
- Ranqueada usa orçamento de raridade (seção 4) para conter a vantagem das raridades altas.
- Calendário: diário (missões, login) · semanal (desafios, loja, torneio) · temporada de 6–8 semanas (1–2 linhagens novas, coleção de equipamentos, passe, reset da ranqueada, estádio) · eventos (Caos, Duelo 1v1, Chefe, Copa entre servidores).

---

## 12. Apresentação: rolagem, cut-in e fim de partida

### 12.1 Rolagem na tela
- Botões mostram % antes de agir.
- Ao resolver: dado 3D/2D animado (~0,6 s), depois a conta completa num balão. Crítico: dado dourado e tremida de câmera. Falha crítica: dado vermelho.

### 12.2 Cut-in de personagem
Quando uma **técnica de ação** ou **Despertar** é usada:
- Faixa diagonal atravessa a tela (~1,2 s): fundo com linhas de velocidade na cor do time, imagem do personagem em pose entrando pela lateral, nome da técnica em letras grandes.
- Despertar: versão maior (~1,8 s), tela escurece, borda dourada (lendária) ou arco-íris (mítica).
- Imagens em `apps/activity/client/public/cutins/<linhagem>.png` (PNG sem fundo, recomendado 1024 × 1024), listadas em `cutins.json` (`{ "isagi": "isagi.png" }`), igual ao esquema dos retratos.
- Sem imagem cadastrada: usa uma silhueta genérica (original) na cor do time, para o sistema funcionar antes da arte chegar.
- As imagens são fornecidas pelo dono do projeto.

### 12.3 Fim de partida
Barras de XP do jogador e da linhagem enchendo com som · drops virando um a um, brilho por raridade · escolha 1 de 3 cartas · multiplicador de sequência de vitórias (até 3×) · anúncio no chat de drop raro.

---

## 13. Arquitetura técnica

```
apps/
  activity/      cliente 3D (three.js) + servidor de partidas (HTTP, WS, Vite middleware)
  bot/           discord.js (comandos, anúncios, check-in)           — fase posterior
  site/          portal web (árvore, perfil, loja)                    — fase posterior
packages/
  rules/         motor puro: rolagem, ações, modos, técnicas, IA dos bots, simulador
  content/       dados: linhagens, técnicas, itens, tabelas de drop, modos
  db/            esquema e acesso (Drizzle; SQLite em dev, Postgres em produção)
docs/
  PLANO.md       este documento
  PROGRESSO.md   diário do trabalho autônomo
assets/
  icons/         ícones gerados pelo Codex (PNG sem fundo)
```

- `packages/rules` não importa nada de DOM/Node; servidor e cliente usam o mesmo código (o cliente para mostrar chances).
- Partidas são salas do servidor identificadas por id próprio; o `instanceId` do Discord só liga o jogador ao saguão.
- Tabelas principais: `account`, `character`, `character_attr`, `character_lineage`, `technique_unlock`, `loadout`, `item`, `inventory`, `match`, `match_player`, `drop_log`, `season`, `competition`, `competition_entry`, `currency_ledger`.
- Nada de dinheiro é decidido no cliente; toda moeda passa por `currency_ledger`.

---

## 14. Roteiro de implementação

Cada fase termina com: typecheck limpo, testes passando, simulador dentro das metas (quando aplicável), commit na branch e entrada no `docs/PROGRESSO.md`.

| Fase | Entrega | Pronto quando |
|---|---|---|
| **0. Base** | criar `packages/rules`, `packages/content`, `packages/db`; mover `shared/game.ts` para `rules` como legado; scripts de teste (vitest) | `corepack pnpm typecheck` e `test` passam; Activity atual continua rodando |
| **1. Motor v2** | rolagem d20 com vantagem/crítico/teto; ações das seções 3.3–3.8; zonas de chute; cruzamento, disputa aérea, cabeçada; 6 dribles; fôlego, Fluxo, estados; reações automáticas; ordem de turno; modos 3v3/4v4/5v5 | testes por regra (≥ 1 teste por ação/estado); chance sempre 5–95%; teto +6 garantido por teste |
| **2. Peças de efeito + técnicas** | sistema de efeitos (7.3); técnicas de ação/apoio/reação armada/Despertar; recarga; limite por turno | testes de cada peça; técnica de exemplo de cada tipo funcionando |
| **3. Conteúdo** | 21 linhagens (18 linha + 3 goleiro) com passivas, técnicas, Despertares, árvores, tetos por raridade; tabela de raridade; geração de bots por nível e raridade | todas as linhagens carregam e validam esquema; simulador por linhagem sem erro |
| **4. IA dos bots** | IA para todas as ações, tipos de drible, cruzamento, uso de técnicas e Despertar, escolha de zona (chute e goleiro), dificuldades Fácil→Infernal | simulador: metas da seção 4 nos 3 modos; Infernal vence Fácil > 80% |
| **5. Activity v2** | campos por modo; UI de ações nova (dribles, passes, cruzamento, cabeçada, técnicas, reação armada, Despertar); escolha de zona; dado animado com conta; **cut-in** com fallback de silhueta; estados no token; barra de fôlego/Fluxo; fim de partida com drops de teste | jogável no navegador com `?dev=Nome`; screenshot de cada tela em `docs/screens/` |
| **6. Banco + ficha** | esquema Drizzle + migração SQLite; criar ficha de teste (dev); servidor carrega ficha na partida; XP e níveis gravados no fim | ficha persiste entre reinícios; partida usa atributos da ficha |
| 7. Grind | treinos focados, partida contra bots por dificuldade, drops e equipamentos com rolagem, aprimorar/reforjar/desmontar | — |
| 8. Bot | `/ficha`, `/perfil`, `/atributos`, `/giro`, `/ranking`, `/missoes`, `/admin`, anúncios | — |
| 9. Competições | agendador, Regional, Blue Lock (3 dias + Alvo + Batalha de Rivais), Wild Card (Rei do Campo), Liga Neo, Copa, Sub-20 do Japão | — |
| 10. Site | login, perfil, árvore, inventário, loja, passe | — |

**Escopo da madrugada**: fases 0 a 6, nessa ordem. Se sobrar tempo, começar a 7. Bot, competições e site dependem de revisão do dono.

---

## 15. Regras do trabalho autônomo
1. Trabalhar na branch `madrugada/motor-v2` (criar a partir de `main`). Commit ao fim de cada fase. **Não fazer push.**
2. Não tocar em `.env` nem em segredos. Não registrar comandos no Discord, não iniciar o bot, não publicar nada externo, não gastar dinheiro.
3. Não editar `assets/icons/` nem `assets/art/` (pasta do Codex).
4. Não apagar nada fora do que o plano pede. O protótipo antigo (`shared/game.ts`) vira legado até o motor v2 substituir.
5. Cada fase: typecheck + testes + simulador (quando aplicável) antes do commit. Se algo não fechar, registrar em `docs/PROGRESSO.md` e seguir para o que não depende disso.
6. Decisões novas que o plano não cobre: escolher a opção mais simples que respeite os princípios da seção 1, marcar **[decidido pelo agente]** no `PROGRESSO.md`.
7. Imagens de personagens (retratos e cut-ins) são fornecidas pelo dono; o agente só implementa o carregamento e os fallbacks originais.
8. Ao terminar (ou parar), `docs/PROGRESSO.md` deve ter: o que foi feito por fase, o que falta, decisões tomadas, como testar.

---

## 16. Guia de arte para o Codex

O Codex só gera imagens. Não edita código, não faz commit.

### 16.1 Estilo
- **Cartoon de traço simples**: contorno escuro e grosso (~6% do tamanho do ícone), cores chapadas com **sombra em 2 tons** e 1 brilho pequeno.
- Tema: futebol competitivo e "ego" — energia, agressividade, brilho.
- Paleta base: azul profundo `#1E3A8A`, azul elétrico `#3B82F6`, ciano `#22D3EE`, branco `#F8FAFC`, preto azulado `#0B1020`. Destaques: ouro `#F5C542` (prêmios, lendário), vermelho `#EF4444` (perigo, cartões), verde `#22C55E` (sucesso). Raridades: comum cinza `#9CA3AF`, rara azul `#3B82F6`, épica roxa `#A855F7`, lendária ouro `#F5C542`, mítica gradiente rosa→ciano.
- Objeto centralizado, levemente em 3/4, ocupando ~84% da área (8% de margem em cada lado).
- **Sem fundo**: PNG com transparência real (canal alfa). Sem moldura redonda, sem círculo, sem sombra projetada no chão, sem texto.
- Nada de personagens, rostos ou logotipos reais. Só objetos e símbolos.

### 16.2 Processo
1. Gerar **primeiro** `assets/icons/bola.png`. Conferir: fundo transparente, contorno, sombra em 2 tons. Essa imagem é a **referência de estilo** de todas as outras.
2. Para cada ícone seguinte, usar `bola.png` como referência de estilo (mesmo traço, mesma espessura de contorno, mesma iluminação vinda do canto superior esquerdo).
3. Formato: PNG 512 × 512, RGBA, fundo 100% transparente.
4. Se a ferramenta não gerar transparência direto: gerar sobre fundo **magenta puro `#FF00FF`** e remover o fundo com um script (ex.: Python + Pillow, tolerância baixa e suavização de borda de 1 px), salvando o resultado final no caminho do ícone. Apagar o arquivo com magenta.
5. Conferir cada arquivo: canto (0,0) com alfa 0; nenhum pixel magenta sobrando.
6. Ao terminar, criar `assets/icons/LISTA.md` com o nome de cada arquivo e uma frase do que ele mostra.

### 16.3 Lista de ícones (nome do arquivo → o que mostrar)
**Base e moedas**
- `bola` — bola de futebol
- `moeda-jogo` — moeda azul com uma bola gravada
- `moeda-premium` — gema/cristal azul elétrico brilhante
- `xp` — estrela com seta para cima
- `giro` — bilhete dourado com estrela
- `bau` — baú de recompensa entreaberto com brilho
- `carta-virada` — carta de recompensa virada para baixo, verso azul com raio

**Raridades** (gemas com lapidação diferente)
- `raridade-comum`, `raridade-rara`, `raridade-epica`, `raridade-lendaria`, `raridade-mitica`

**Equipamentos**
- `chuteira`, `caneleira`, `meiao`, `munhequeira`, `faixa`, `luvas-goleiro`

**Materiais**
- `essencia-comum`, `essencia-rara`, `essencia-epica`, `essencia-lendaria`, `essencia-mitica` — frasco com líquido na cor da raridade
- `fragmento` — estilhaço de cristal
- `material-ascensao` — cristal com aura subindo
- `material-couro`, `material-travas`, `material-tecido` — materiais de aprimoramento

**Recursos e estados**
- `folego` — pulmão estilizado / gota de suor
- `fluxo` — chama azul em espiral
- `despertar` — olho brilhante com raios
- `estado-caido`, `estado-desequilibrado`, `estado-fora-posicao`, `estado-marcado`, `estado-cansado`, `estado-humilhado`, `estado-embalado`, `estado-em-fluxo`, `estado-batido` (pedido em 20/12/2026, ver `docs/pedidos-codex.md`)

**Ações**
- `acao-passe`, `acao-passe-alto`, `acao-chute`, `acao-drible`, `acao-cruzamento`, `acao-cabecada`, `acao-desarme`, `acao-proteger`, `acao-marcar`, `acao-corrida`, `acao-defesa`

**Competições e áreas**
- `trofeu-regional` — troféu simples prateado
- `trofeu-bluelock` — troféu azul com detalhes elétricos
- `trofeu-liga-neo` — troféu estilo copa de clubes
- `trofeu-copa` — taça dourada grande
- `wild-card` — carta coringa
- `area-trancada` — cadeado azul
- `apito`, `cartao-amarelo`, `cartao-vermelho`

**Sistema e eventos**
- `calendario-evento` — calendário com selo de cera
- `check-in` — prancheta com visto
- `missao` — pergaminho/prancheta com alvo
- `ranking` — pódio com 3 degraus
- `passe-temporada` — medalha com fita
- `loja` — sacola de compras com bola
- `chefe` — escudo com chifres/caveira estilizada
- `escada` — escada subindo com estrela no topo
- `treino` — cone de treino com bola

Total: ~70 ícones. Ordem sugerida: base e moedas → equipamentos → raridades → ações → resto.
