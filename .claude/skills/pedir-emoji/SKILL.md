---
name: pedir-emoji
description: Pede ao Codex emojis, ícones ou imagens pequenas de interface para o bot de RP de Blue Lock, no estilo do perfil de ícones do projeto (.claude/emojis.md), confere o resultado, recorta e entrega (sobe como emoji de aplicação do bot e liga no código). Usar quando pedirem um ícone ou emoji novo (rank, posição, arma/habilidade, item, moeda, equipe, troféu, cadeado, bola, placar), para refazer ou repintar um emoji, quando uma tela usar emoji genérico de celular onde caberia um próprio, ou quando faltar ícone para uma função nova.
---

# Pedir emoji ou ícone ao Codex

Quem desenha é o Codex. Quem decide o que desenhar, confere e entrega é você.
O que é próprio do projeto (tema, pasta, paleta, referências, envio) fica no **perfil de ícones**: `.claude/emojis.md`.
A identidade visual geral (cores, motivos, o que nunca desenhar) fica em `.claude/tema-visual.md`.

Pasta da skill, citada abaixo como `<skill>`: `.claude/skills/pedir-emoji/`.

## 0. Ler o perfil do projeto

Leia `.claude/emojis.md` e `.claude/tema-visual.md`.

- Enquanto o perfil disser **"RASCUNHO"**, o estilo ainda não foi aprovado: o primeiro pedido é um **lote de teste de 2 ou 3
  ícones**, mostrado ao usuário antes de qualquer outro. Aprovado, tire o "RASCUNHO", anote a data e passe a usar esses
  ícones como referência. (No EGO o estilo já está aprovado: os ícones de `assets/icons/` são a referência.)
- Sem perfil: escreva um com `<skill>/perfil-modelo.md`, mostre ao usuário e só use depois que ele confirmar.

O universo é o de **Blue Lock**: futebol, ranking, ego, a instalação fechada e futurista. **Nunca desenhe personagens
reconhecíveis do anime** (Isagi, Bachira, Rin, Nagi, Kaiser, Ego...) nem o logo oficial com o cadeado, nem escudo ou
uniforme de time real. Jogador, quando aparece, é anônimo: silhueta, de costas, ou só o pé, a mão ou um olho com brilho.

## 1. Antes de pedir

- Veja se já existe um que sirva: na pasta dos ícones e no mapa de emojis do código (o perfil diz onde). Se existir, só ligue no código e avise.
- Descubra o que a coisa **faz** no código e onde aparece. Não adivinhe pelo nome. No EGO: procure as chamadas
  `e("…")`, `emo("…")`, `emojiUrl("…")` e `icon: "…"` em `apps/bot/src/` e o uso em `apps/activity/client/` (`icons.ts`).
  Um nome chamado no código sem arquivo em `assets/icons/` é ícone faltando.
- Para cada ícone decida o que desenhar: um objeto só, com silhueta própria, que não se confunda com os vizinhos da mesma tela. Cite os vizinhos no pedido.
  - Ícones que aparecem juntos (todos os ranks, todas as posições, todas as armas) precisam do **mesmo formato de base** e
    de uma diferença que leia em 32 px: forma, não só cor. Faixas de raridade ou de rank podem ganhar um detalhe comum (cor do rastro de energia).
  - Futebol tem muitos objetos parecidos (bola, bola em chamas, bola com rastro): varie a silhueta, não só o efeito.
- Se o processo de uma categoria for incerto (uma imagem por peça ou por conjunto? qual tamanho? qual pasta?), confira como os itens iguais já foram feitos. Não suponha.
- Objeto com forma conhecida (um item que já tem arte, uma referência do usuário): mande a imagem com `-i` e peça fidelidade à forma.

## 2. Montar o pedido

Preencha `<skill>/modelo-pedido.md` e grave no lugar que o perfil mandar:
`{{TEMA}}`, `{{PASTA}}`, `{{QUANTOS}}`, `{{TOTAL}}`, `{{REFERENCIAS}}`, `{{NAO_USAR}}`, `{{PALETA}}`, `{{ESTILO}}`, `{{FORMATO}}`, `{{ICONES}}`.
`{{TEMA}}`, `{{PALETA}}` e `{{ESTILO}}` saem do perfil, já em inglês.

O pedido vai em inglês. Mantenha a seção final "MANDATORY: finish the whole list": sem ela o Codex para no meio de lotes grandes e entrega um relatório parcial.
No lote de teste (perfil em RASCUNHO) não há referência aprovada: em `{{REFERENCIAS}}` diga "there are no approved icons yet; this is the
first batch and sets the style", e descreva o estilo com mais detalhe em `{{ESTILO}}`.

## 3. Chamar o Codex (em segundo plano: gerar imagem leva minutos)

**Se o Codex estiver disponível como ferramenta nesta sessão** (plugin ou servidor MCP do Codex no Claude Code), use-o:
mande o conteúdo do pedido, as referências como imagens anexas e a pasta de destino, com permissão de escrita só nela.
As regras abaixo (uma rodada por vez, conferir a pasta, `usage_limit_reached`) valem do mesmo jeito.

**Senão, pela linha de comando:**

```bash
CODEX="$(ls -d ~/.vscode/extensions/openai.chatgpt-*/bin/*/codex* 2>/dev/null | grep -E 'codex(\.exe)?$' | tail -1)"
[ -z "$CODEX" ] && CODEX="$(command -v codex)"
"$CODEX" exec -C "<raiz do projeto>" -s workspace-write --skip-git-repo-check \
  -c features.image_generation=true \
  -i <ref1.png> -i <ref2.png> \
  -o <scratchpad>/resposta.txt - < <arquivo-do-pedido> > <scratchpad>/log.txt 2>&1
```

- Use `run_in_background` e espere a notificação. Grave o pedido num arquivo com `Write`: heredoc com aspas costuma quebrar o comando.
- **Crie a pasta de destino antes.** Passe 2 a 4 referências com `-i` quando houver, senão ele nem sempre abre as imagens.
- ⚠️ **Nunca duas rodadas ao mesmo tempo**, nem de outro projeto que use o mesmo Codex: o Codex copia o PNG mais novo da
  pasta de imagens geradas, e duas rodadas trocariam os arquivos. Antes de chamar, confira se não há um `codex exec` rodando
  (os `app-server` da extensão não contam).
- Depois de rodar, confira a pasta e leia `resposta.txt`.
- **"Sem ferramenta de imagem" pode ser passageiro**: tente de novo; se persistir, peça ao usuário para testar uma imagem na
  extensão ou refazer o login. Nunca aceite SVG ou desenho feito por código no lugar.
- `usage_limit_reached`: pare e diga o que faltou.
- Não gere pela API da OpenAI sem o usuário autorizar: é cobrado à parte.
- Sem Codex: avise e entregue o pedido pronto para colar.

## 4. Recortar e conferir

Rode da raiz do projeto. Os scripts usam `sharp`, procurado em `node_modules` do projeto (`npm i -D sharp` se faltar,
com o ok do usuário, ou `NODE_PATH=<outro projeto>/node_modules`).

```bash
node <skill>/recortar.cjs <pasta-bruta> <pasta-limpa> [nome ...]
node <skill>/folha-revisao.cjs <saida.png> <a.png> <b.png> ...
```

`recortar.cjs` apaga fundo e xadrez desenhado, centraliza e devolve 512 x 512 com 6% de margem. Passe só os nomes refeitos, para não sobrescrever um recorte já ajustado à mão.
`folha-revisao.cjs` mostra cada ícone grande, em 64 px e em 32 px sobre o fundo do Discord. Inclua um vizinho ou dois para comparar.

Olhe a folha com `Read` e confira:
- combina com os vizinhos, nada cortado, lê em 32 px, não parece emoji genérico de celular nem clip art de esporte;
- combina com os ícones existentes de `assets/icons/` (contorno marinho grosso, azul royal brilhante, reflexos brancos, ciano e dourado só onde cabe), e não parece fantasia, ninja ou mascote fofo;
- nenhum personagem do anime, nenhum logo oficial, nenhum escudo ou uniforme de time real;
- passa em cada item da seção **Vibe** do perfil, se ela existir (o que falhar volta ao Codex antes de mostrar);
- **furos do objeto** (rede do gol, elo de corrente, argola do apito, buraco do cadeado) ficaram transparentes? Furo pintado de branco ou cinza passa pelo recorte e precisa de ajuste;
- sobrou xadrez, halo claro em volta ou texto (inclusive número falso em colete ou placar)?
- partes claras (bola branca, colete) continuam opacas (o recorte não pode furar o que o traço fecha)?
- **abra cada PNG grande, um por um** (a folha em miniatura esconde erro): o objeto faz sentido fisicamente? A bola é redonda e os gomos encaixam, a chuteira tem travas embaixo, a rede tem trave, o pé tem cinco dedos quando descalço, a mão tem polegar. O que falhar volta ao Codex ANTES de mostrar ao usuário.
- o azul escuro some no fundo do Discord (`#313338`)? Ícone escuro demais precisa de contorno ou brilho ciano.

Arte com rastro ou brilho, onde o contorno não fecha (rastro de energia, faísca): peça fundo chroma `#FF00FF` (magenta,
porque verde e azul são cores do tema) e remova a cor, em vez de usar `recortar.cjs`.

Mostre a folha ao usuário, com o caminho dela, e diga quem é cada ícone, inclusive os que só entraram para comparar.

## 5. Refazer pelo que o usuário disser

- Refaça só o que ele pediu e autorize no pedido a sobrescrever apenas aquele arquivo. O que ele aprovou não muda.
- "Igual, mas sem X": mande a imagem anterior com `-i` e diga "keep exactly the same, remove X".
- "Não gostei dessa ideia": mude o conceito, não só o desenho, e escreva no pedido o que NÃO desenhar.
- Ajuste pequeno de cor ou forma pode sair mais fiel por script (`sharp`) do que por nova geração.

## 6. Entregar

Só com o ok do usuário. Siga a seção "Enviar e ligar no código" do perfil: **no EGO o envio é `corepack pnpm emojis`**,
o script do próprio projeto. Sempre vale:

- Projeto sem script próprio: envio como **emoji de aplicação** do bot pelo script da skill (lê `DISCORD_BOT_TOKEN`;
  no EGO a variável é `DISCORD_TOKEN`, então rode com `DISCORD_BOT_TOKEN=$DISCORD_TOKEN` se precisar dele):
  ```bash
  node --env-file=.env <skill>/enviar-emoji.mjs "<pasta-limpa>/bola.png=bola" ... [--delay=6000] [--force] [--seco]
  ```
  Ele reduz a 128 px (limite de 256 KB), pula nome que já existe (`--force` apaga e sobe de novo, e o ID muda) e imprime as linhas `chave: "<:nome:id>"` para colar no mapa.
- **Um envio a cada 6 segundos**, salvo se o usuário ou o perfil disser outro ritmo.
- Emoji de Discord tem nome único. Para trocar sem deixar o bot sem ícone: suba `<nome>_n`, troque os IDs no código, publique, e só então apague o antigo.
- Mensagens já postadas guardam o ID antigo: confira antes de apagar um emoji que elas usem (painéis fixos de canal).
- Discord: emoji personalizado não aparece no TEXTO de um botão, só no campo de ícone (`setEmoji`). Em `StringSelectMenu`, só no campo `emoji` da opção.
- Imagem gerada com `sharp` (banner, cartão) não desenha emoji como texto: lá o ícone entra como imagem.
- Site, se houver: emoji de Discord (`<:nome:id>`) não serve lá; use o PNG/WebP.
- Imagem que troca no mesmo endereço fica presa em cache: use caminho novo ou versão na URL.
- Rode `corepack pnpm typecheck` e `corepack pnpm test`. Ao final, anote o lote em "Histórico de lotes" do perfil e as linhas novas em `assets/icons/LISTA.md`.
- Commit e push só quando o usuário pedir. Antes de `git add`, olhe o `git status`.

## Regras

- O Codex só escreve na pasta bruta (`output/emojis/bruto/`); o recorte aprovado vai para `assets/icons/`; você mexe no código que usa o ícone.
- Nunca sobrescreva ícone existente sem pedido.
- Em lote grande, entregue o resumo só no fim.
