---
name: container-discord
description: Guia visual para montar ou melhorar containers do Discord (Components V2) do bot de RP de Blue Lock — hierarquia de texto em 4 níveis, quando usar divisória, cor por sistema, barra de progresso ▰▱, ranking, ícone grande à direita, banner de capa, botões e os limites que falham em silêncio. Usar ao criar uma tela nova do bot, ao converter embed em container, ao revisar uma tela "feia" ou bagunçada, ou quando pedirem painel, cartão, card, perfil, ranking, placar, lista, barra de progresso, objetivos, banner ou "deixar o container bonito".
---

# Container do Discord (Components V2)

Uma tela do bot é **um container** (barra lateral colorida) com blocos de texto, divisórias e linhas de botão/select.
Esta skill diz **como ela deve ficar**. Cores e motivos saem de `.claude/tema-visual.md`.

## 0. Neste projeto (EGO)

- Peças em **`apps/bot/src/ui.ts`**: `card(cor, parts)` (o container), `text(md)`, `sep(big?)`, `section(md, thumb)`
  (texto com miniatura à direita), `sectionBtn(md, botão)`, `gallery(...urls)` (banner/imagem), `btn(id, rótulo,
  { style, icon, disabled })`, `row(...)`, `select(id, placeholder, opções)`, `view(card, { ephemeral, rows })`,
  `edit(card, rows)` e `notice(md, cor)` para recusa curta.
- Emojis: `e("nome")` no texto, `icon: "nome"` em `btn`/`select`, `emojiUrl("nome")` para miniatura de `section`.
  Nomes = arquivos de `assets/icons/` (kebab-case). Sem o emoji, `e()` devolve vazio: não escreva texto que só faz
  sentido com ele. Ícone que não existe: skill `pedir-emoji`.
- Utilidades: `bar(valor, max, tamanho=12)` (barra `▰▱`), `num(n)` (número em pt-BR), `rar(r)` (gema + nome da raridade).
- Telas: `screens.ts`, `progress-screens.ts`, `ficha.ts`. **Depois de mexer em tela, rode
  `node --import tsx scripts/check-screens.ts` (de `apps/bot`)**: ele monta todas as telas com dados de teste e
  confere os limites. Tela nova entra nesse script.

## 1. Hierarquia: quatro níveis, nada fora deles

| nível | markdown | uso |
|---|---|---|
| 1. Título | `## emoji Título` + `-# contexto` | **um** por container, no topo |
| 2. Seção | `**emoji Nome**` + `-# explicação` opcional | cabeça de cada bloco |
| 3. Conteúdo | texto normal; fatos em linha `**Gols:** 14 • **Ego:** 82` | o que o jogador precisa ler |
| 4. Detalhe | `-# texto` | regra, dica, prazo, rodapé |

- **Título em `##`, nunca `#`**: o H1 é grande demais para um cartão. Exceção de propósito: eliminação, anúncio grande.
- **Seção é negrito com emoji**, não `##`/`###`: lê melhor e ocupa menos altura.
- **Toda seção tem emoji** na frente do nome.
- **Nada de muro de texto**: parágrafo com mais de ~3 linhas vira lista ou ganha `-#` para a parte secundária.
- **Uma ideia por linha** em listas: `emoji **Nome** · valor`.
- **Número importante em negrito** (`**14** gols`, `**37º** no ranking`). Em Blue Lock número é protagonista: posição,
  gols, ego, sequência. Ponha-o onde o olho cai primeiro.
- Estado sempre com texto junto do ícone, nunca só cor.
- Recibo da ação anterior vai **logo abaixo do título**.

## 2. Divisória: quando dividir

- **Com linha**: entre **assuntos diferentes** (Estatísticas | Armas | Histórico).
- **Sem divisória**: dentro do mesmo assunto. Junte as linhas no **mesmo** TextDisplay.
- **Respiro sem linha** (spacer): antes da linha final de botões, quando o bloco acima é texto corrido.
- **Grande**: só entre metades realmente distintas (lista ↔ formulário).
- Nunca duas divisórias seguidas, nunca divisória como primeiro ou último filho.
- Cada TextDisplay, divisória e linha de botões é **um componente**, e cada botão também. Teto: **40 componentes na
  mensagem, contando o container e tudo que está aninhado**, e **4.000 caracteres** de texto. Não há teto de filhos por
  container; passou de ~10 filhos, a tela costuma estar fragmentada. Junte texto, divida só entre seções.

## 3. Cor: uma por sistema

A barra lateral diz **de onde** a tela é. As cores já estão em `ui.ts`; cor nova entra lá, com nome:

| sistema | cor |
|---|---|
| geral: perfil, ficha, ranking, missões, treino, loja | `BRAND` `#3B6CFF` |
| sucesso: vitória, aprovação, recompensa recebida | `OK` `#4ADE80` |
| erro, recusa, derrota, eliminação | `BAD` `#FF4D5E` |
| item, giro, drop de uma raridade | `RARITY_COLOR[raridade]` |

- Escolha pelo **sistema**, não pelo humor da mensagem. Só o **resultado** troca (vitória amarelo, eliminação vermelho).
- Tela que não pertence a nenhum sistema: pergunte ou crie a cor na tabela.

## 4. Barra de progresso e ranking

```
**⚽ Artilheiro da Semana**
-# Marque 5 gols em partidas oficiais · ▰▰▰▰▱▱▱▱▱▱ 2/5
```

- **Os caracteres são `▰` (cheio) e `▱` (vazio)**, nunca `■□`: no Discord eles saem com alturas diferentes e a barra fica torta.
- A barra nunca mostra cheio antes de acabar nem vazio depois de começar.
- Use o `bar(valor, max)` do `ui.ts`, não escreva a barra à mão.
- **Use barra** em tudo com meta: XP até o próximo nível, metas da semana, treinos, sequência. **Não use** para valor sem teto.
- **Ranking**: uma linha por jogador, posição alinhada e em negrito, seta de movimento:
  ```
  **01** 🥇 Atacante #274 · **14** gols  ▲2
  **02** 🥈 Atacante #009 · **12** gols  ▼1
  **03** 🥉 Atacante #133 · **11** gols  —
  -# Zona de eliminação a partir do 280º
  ```
  Posição com dois dígitos (`01`) mantém a coluna alinhada. A zona de eliminação vai em `-#` e, se a tela mostra
  quem está nela, com o emoji/cor de alerta.

## 5. Botões, selects e seções com acessório

- Linha de botões no **fim** do container (ou no fim da seção que ela controla).
- Ação principal: `Primary` (ou `Success`); destrutiva: `Danger`; resto `Secondary`. **Uma** primária por tela.
- Botão com emoji do bot quando houver (só no campo `setEmoji`, nunca no texto do botão).
- Botão desabilitado não explica nada sozinho: diga o motivo em `-#` acima da linha.

### Ícone grande à direita (thumbnail)

Para destacar uma categoria, um sistema ou um item, a seção leva a arte do emoji grande à direita (Section + Thumbnail).
O cabeçalho sai sem o emoji pequeno. **Quando usar:** menus de categorias, a recompensa principal, a arma nova, a
"porta" de um sistema. **Quando não usar:** em toda seção (vira ruído), em seção que precisa de botão ao lado (o
acessório é um só) e em listas longas. Custa **3 componentes** em vez de 1.

## 6. Banner de capa

A capa 1200×300 (skill `banner-discord`) abre as telas que merecem destaque:

- **Momentos**: gol decisivo, subida no ranking, nova arma desbloqueada, aprovação na seleção, vitória, **eliminação**.
- **Portas**: ranking geral, perfil, loja, anúncio de partida ou evento.
- **Sem banner**: painel que muda a cada clique (lance a lance, formulários) e avisos curtos.

- Texto específico (nome do jogador, placar) fica no container, a menos que o banner seja desenhado na hora para aquilo (perfil).
- Com banner, o título em texto que só repete o banner sai.
- A cor do banner é a mesma da barra lateral.
- Tela com páginas: banner só na página principal.

## 7. Roteiro para melhorar uma tela existente

1. Leia a tela e liste o que ela comunica: título, blocos, ações.
2. Escolha a cor do sistema.
3. Reescreva na hierarquia: título → (recibo) → seções separadas por divisória → botões.
4. Junte TextDisplays do mesmo assunto; corte os textos longos para `-#`.
5. Troque emoji genérico pelo do bot e barra feita à mão por `▰▱`.
6. Rode `check-screens.ts`: componentes ≤ 40 e texto ≤ 4.000 em todas as telas.
7. Não mude **comportamento**: customIds, ordem dos botões que testes conferem, textos que testes afirmam.
8. `corepack pnpm typecheck` e `corepack pnpm test`.

## Antes e depois

Antes:
```
# Perfil
Gols: 14
Ego: 82
Ranking: 37
Arma: Chute direto
(4 TextDisplays, sem divisória, cor padrão)
```

Depois:
```
[banner: rótulo "Perfil do jogador", título "Atacante #274", número 37]
-# Ala B · 3 partidas nesta semana
**Gols:** **14** • **Ego:** **82** • **Ranking:** **37º** ▲4
──────────
**⚡ Armas**
Chute direto · nível **2**
-# Próximo nível ▰▰▰▰▰▰▱▱▱▱ 6/10 treinos
(spacer)
[ Treinar ] [ Ver ranking ]
(cor azul-elétrico)
```
