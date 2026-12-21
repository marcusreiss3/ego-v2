---
name: patch-note
description: Escreve e publica o Patch Note do bot de RP de Blue Lock (EGO) no canal de atualizações do Discord — levanta o que mudou desde a última nota, filtra o que o jogador vê, agrupa por área, confirma a lista com o usuário e posta em container V2 com o script pronto. Usar quando pedirem "patch note", "nota de atualização", "changelog", "update X.Y", "poste o patch", "o que mudou nessa versão" ou "anuncia as mudanças".
---

# Patch note (EGO)

Nota de atualização postada no canal de updates como **container V2**, nunca como mensagem simples nem embed. O script
pronto é **`apps/bot/scripts/patch-note.ts`**: edite o bloco "o que muda a cada nota" no topo e rode (de `apps/bot`).
Visual dos containers: skill `container-discord`; cores: `.claude/tema-visual.md`.

## Constantes

- **Canal e cargo vêm do `.env`**: `PATCH_CHANNEL` (canal de atualizações) e `PATCH_ROLE` (cargo chamado no rodapé).
  Oficiais: canal **#update-logs `1511157510118310011`**, cargo **Updates `1511397450932420729`** (não é mencionável;
  o bot notifica porque é administrador). Teste da staff: **#chat-adm `1513669757365260500`**, sem `PATCH_ROLE`.
  Sem os dois o script se recusa a postar. Se o usuário ainda não passou os ids, pergunte; não invente nem reaproveite
  `ANNOUNCE_CHANNEL`/`ANNOUNCE_ROLE` (são os anúncios de código, outro público).
- **A faixa é sempre `BRAND` (`#3B6CFF`)**, o azul da marca. `card(BRAND, parts)` já faz isso no script.
- **`DESDE`**: o último commit que a nota cobre. Ao postar, grave o `git rev-parse --short HEAD` nele e faça commit do
  script: é o ponto de partida da próxima nota.

## Fluxo, na ordem

1. **Levante o que mudou de verdade.** `git log --oneline <DESDE>..HEAD` (na primeira nota, pergunte desde quando).
   Leia o diff do que ficou em dúvida: commit não é patch note. Um commit pode ter três mudanças visíveis e duas
   invisíveis. Os prefixos ajudam a achar a área: `feat(rules)` → partida, `feat(activity)` → Activity/site,
   `feat(regionais)` → eventos, `feat(bot)` → telas e comandos.
2. **Filtre para o que o JOGADOR vê.** Refactor, teste, tipagem, comentário, `docs:`, scripts de manutenção e deploy
   ficam de fora. Proposta anotada e ainda não aplicada (ex.: rework da economia em `docs/`) não entra. Ação de staff no
   banco só entra se mudar o que dá para fazer no jogo; caso individual (estorno para três jogadores) nunca.
3. **Confirme com o usuário ANTES de postar.** Mande a lista em texto, já com as seções, e pergunte o que cortar ou
   reescrever. Postar direto rende retrabalho num canal público, e apagar anúncio já pingado é pior.
4. **Meça** com `DRY=2 node --import tsx scripts/patch-note.ts`: mostra quantas mensagens saem, caracteres de cada uma
   e o texto final. Não precisa de token.
5. **Poste**: `node --env-file-if-exists=../../.env --import tsx scripts/patch-note.ts`. Guarde os ids das mensagens:
   corrigir é `MSG_IDS=<id1>,<id2> ...` (edita no lugar e não chama o cargo de novo). Repostar sem notificar:
   `SEM_PING=1`.
   **Na nuvem (sem `.env`)**: o ambiente já libera `discord.com` e o proxy injeta o token do bot. Poste pela REST, sem gateway:
   `NODE_USE_ENV_PROXY=1 REST=1 DISCORD_TOKEN=proxy-injected PATCH_CHANNEL=<canal> node --import tsx scripts/patch-note.ts`
   (o `DISCORD_TOKEN` é só um marcador: o proxy troca pelo real). O modo REST não manda vídeo.
   Sem `PATCH_ROLE` a nota sai sem chamar cargo: é assim que se faz o teste para a staff (`#chat-adm`, 1513669757365260500).
6. **Anote** os ids das mensagens postadas no comentário `POSTADO` do script, para editar depois com `MSG_IDS`.

## Forma

- **Título**: `# <ícone> Patch Note X.Y` + `-# subtítulo`. O ícone é `patch-note` se já existir em `assets/icons/`,
  senão o `apito` (o script escolhe sozinho). Para um ícone próprio, skill `pedir-emoji`.
- **Subtítulo**: meia linha com o principal da versão. "Acréscimos na partida, Regionais todo dia e o HUD novo da
  Activity." Não é lista nem frase de efeito.
- **Uma seção por área**, `## <emoji> Área`, separadas por `sep()`. `sep(true)` só depois do título e antes do rodapé.
- **Cada mudança numa linha com marcador**: `[+]` adição, `[~]` mudança, `[-]` removido (o script põe em código).
  Negrito no fato, não na frase inteira.
- **Nota grande**: o script corta por linha em várias mensagens (teto de 4000 caracteres de texto por mensagem V2) e
  continua a seção com "(continuação)". `grupo: "ADIÇÕES"` desenha uma faixa e abre mensagem nova; `novaParte: true` só
  abre mensagem nova.
- **Rodapé** (o script monta): `<proxima> Acompanhe as próximas atualizações em <@&PATCH_ROLE>.` com
  `allowedMentions: { roles: [PATCH_ROLE] }` só na última parte. **Sem link de canal**: a nota já está nele.
- **Vídeo** (`VIDEO`): trailer `.mp4` na galeria da primeira mensagem, só ao postar.
- **Capa** (`CAPA`): imagem (banner 4:1) logo abaixo do título da primeira mensagem, só ao postar. Funciona também no modo `REST=1`. As capas ficam em `apps/bot/assets/art/anuncio-*.webp`. Uma seção com `capa: "assets/art/<arquivo>.webp"` sai numa mensagem própria com essa imagem no topo (ex.: Vitrine Secreta no 1.1).

## Emojis

Escreva `{nome}` no texto, com o nome do arquivo de `assets/icons/` (`{fluxo}`, `{acao-drible}`, `{moeda-premium}`).
São emojis do app: o script os carrega e troca. Nome que não existe ou que não subiu para o app **aborta o script**, então
nunca sai `{xyz}` ou id cru no canal. Ícone que falta: skill `pedir-emoji`, ou escreva sem ele.

### Ícone por área (mapa fixo)

| Área | `icone` da seção |
|---|---|
| Partida / regras de jogo / ações | `acao-chute` |
| Linhagens / giro | `giro` |
| Flow / despertar | `fluxo` |
| Traços | `ficha-traco` |
| Treino / progressão / XP | `treino` |
| Missões | `missao` |
| Loja / economia / moedas | `loja` |
| Itens / equipamento | `chuteira` |
| Eventos / Regionais | `calendario-evento` |
| Passe / premium | `passe-temporada` |
| Ficha / registro / perfil | `ficha-nome` |
| Ranking | `ranking` |
| Activity / site / guias / interface | `portal` |

Dentro das linhas, use o ícone da coisa citada: escola (`{escola-hakuho}`), estado (`{estado-marcado}`), cartão
(`{cartao-amarelo}`), raridade (`{raridade-epica}`), moeda (`{moeda-jogo}`).

## Como escrever cada linha

- **Diga o número.** "Regionais: uma rodada por dia, das **15h às 20h**", não "horário ajustado". Percentual com antes →
  depois: "Chute de fora: **35% → 30%** de acerto".
- **Diga o efeito prático, não o arquivo.** "Os acréscimos dão a vez a quem está com a bola" em vez de "corrigido o
  turno em `stoppage.ts`".
- **Uma ideia por linha.** Se precisou de "e" duas vezes, vire duas linhas.
- **O que continua valendo também é notícia** quando a mudança cria dúvida: "Os giros guardados continuam valendo".
- Português com acento, vocabulário do jogo (linhagem, Flow, traço, escola, Sem Clube). Nada de termo de Naruto ou de
  outro RP: a skill veio de outro bot.

## Erros já cometidos (no bot de origem; não repita)

- Postar sem confirmar a lista antes.
- Citar correção interna que o jogador nunca viu (teste novo, script de deploy, layout) — enche a nota e esconde o que
  importa.
- Esquecer `allowedMentions` e o cargo não ser notificado (o script já cuida; não o troque por `send` manual).
- Criar mensagem nova para corrigir um typo em vez de editar com `MSG_IDS`.
- Pôr o link do canal no rodapé junto do cargo.
- Trailer grande com o retry padrão do discord.js: a nota saiu repetida várias vezes, com o cargo chamado em cada uma.
  Por isso o client do script tem `retries: 0` e timeout de 10 min; não mude.
