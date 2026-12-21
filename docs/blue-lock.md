# Blue Lock: planejamento da etapa 2

**Situação: proposta, nada implementado.** Os números são de partida e passam pelo simulador antes de ir ao ar. Este plano substitui
as seções 10.2 e 10.3 do `PLANO.md`.

## Em resumo

- Uma semana, de segunda a domingo, na mesma janela dos Regionais (15h às 20h).
- Entra quem terminou um Regionais; quem nunca jogou um, ainda a decidir. Vaga sem jogador é de bot, e bot nunca tira vaga de classificação.
- Cada um se inscreve com uma **função**: atacante, ponta esquerda, ponta direita, meia, zagueiro ou goleiro.
- O que decide é a **Nota**, comparada só com quem joga na mesma função.
- Quem é eliminado continua jogando até sábado, pelo Wild Card.
- Termina no domingo com os 12 convocados contra o Sub-20 do Japão.

## As fases na obra e no servidor

| Na obra | No servidor | Dia |
| --- | --- | --- |
| **Convite**: Ego chama 300 atacantes | Convite no fim dos Regionais (já existe). Inscrição com função principal e reserva | sábado a segunda, 15h |
| **Teste de Entrada**: pega-pega com bola, salas de 12, 136 segundos; quem está marcado no fim sai | O mesmo jogo, em 17 turnos de 8 segundos (136 s). O último não sai: vai para o fim do ranking e cai no Time Z | segunda |
| **1ª Seleção**: blocos de 5 times (V a Z), todos contra todos; passam 2 times e o artilheiro de cada eliminado | Blocos de 5 times de 5 + goleiro. Passam os 2 primeiros; as outras vagas vão para as melhores Notas, de qualquer função | terça e quarta |
| **2ª Seleção, etapa 1**: 100 gols em 90 minutos contra o Blue Lock Man, que endurece aos 30 e aos 60 | **Prova dos 100**: 100 pontos no treino da própria função, com os mesmos degraus | quinta |
| **2ª Seleção, etapa 2**: formar trios | Cada um marca até 3 preferências. Escolha mútua vale primeiro; o resto segue o ranking | quinta, até 21h |
| **2ª Seleção, Batalha de Rivais**: o vencedor rouba um jogador do perdedor; quem chega a 5 passa, quem fica sozinho cai | Igual, em 3 rodadas por sala de 12 | sexta |
| **Cinco do Mundo**: quem passou enfrenta os melhores do planeta; perder não elimina | Exibição contra 5 bots no nível máximo. Só vale Nota e prêmio | sábado |
| **Wild Card**: repescagem secreta dos eliminados, com 1 vaga | Pega-pega de sobrevivência: a cada rodada sai um. O último em pé ganha a vaga | sábado |
| **3ª Seleção**: os 6 melhores viram 3 duplas, os outros escolhem com quem jogar | Igual: duplas 1º+6º, 2º+5º e 3º+4º, 3 jogos entre os times | sábado |
| **Convocação e Sub-20**: os escolhidos enfrentam a seleção do Japão | 12 convocados contra o Sub-20 de bots | domingo |
| **Liga Neo Egoísta**: 5 clubes da Europa, lances e os 23 melhores | Fica para a próxima etapa | fora |

## Quantos passam

Um bloco tem 30 vagas (25 de linha e 5 de goleiro). Passou de 30 inscritos, abre outro.

| Momento | 1 bloco | 2 blocos |
| --- | --- | --- |
| Entram | 25 linha + 5 goleiros | 50 + 10 |
| Depois da 1ª Seleção | 12 + 4 | 24 + 8 |
| Depois da Batalha de Rivais | 9 + 3 | 18 + 6 |
| Jogam a 3ª Seleção | 9 + 3 | 15 + 3 (melhores Notas) |
| Convocados | 10 + 2, contando o Wild Card | 10 + 2, contando o Wild Card |

Com pouca gente, os bots completam os times e a vaga que seria de bot passa para o próximo humano na Nota. Assim a regra é a mesma
com 12 ou com 60 pessoas. Abaixo de 12 inscritos, sugiro adiar.

## Não é só para atacante

O desempenho bruto (`performanceScore`), que dava o MVP dos Regionais até 21/12, não serve aqui. Medi em cerca de 2.900 partidas 6v6 só de bots, nos níveis 10, 20 e 35:

| Função | Foi o melhor em campo |
| --- | --- |
| Atacante | 69% a 83% |
| Goleiro | 12% a 19% |
| Pontas (as duas) | 4% a 11% |
| Meia | 0% a 1% |
| Zagueiro | 0% a 1% |

Por isso:

1. **Nota por função**: `matchNote`, já em uso nos Regionais. De 0 a 100: a posição do jogador entre todos os que jogaram na mesma função,
   mais 8 pela vitória ou 3 pelo empate. Um zagueiro melhor que 90% dos zagueiros vale tanto quanto um atacante melhor que 90% dos atacantes.
2. **Ranking pela média** das partidas, não pela soma: quem teve folga na rodada não perde. Quem faltou é jogado pela IA e a Nota daquela
   partida para em 40.
3. **Convocação por função**: 2 atacantes, 2 pontas esquerdas, 2 pontas direitas, 2 meias, 2 zagueiros e 2 goleiros. Função sem gente
   suficiente vai para a próxima melhor Nota.
4. **Prova dos 100 na arma de cada um**, com os treinos que já existem:

| Função | Treino |
| --- | --- |
| Atacante | Finalização |
| Pontas | Circuito ou Arrancada |
| Meia | Rondo |
| Zagueiro | Muralha ou Duelo |
| Goleiro | Reflexo |

5. **Pega-pega com escolha de arma**: quem está marcado ataca com chute, passe ou drible; quem foge usa Velocidade, Drible, Físico,
   Defesa ou Reflexo.
6. **Goleiro tem trilha própria**: 5 → 4 → 3 → 2. Na Batalha de Rivais ele não conta como um dos 3 nem é roubado; o vencedor pode
   trocar de goleiro com o perdedor.

## A semana

| Dia | O que acontece | Tempo por jogador |
| --- | --- | --- |
| Segunda | Teste de Entrada: 2 salas para cada um, quando quiser na janela. 21h: ranking e times V a Z | 10 min |
| Terça | 1ª Seleção, rodadas 1 a 3 (limites às 18h, 19h e 20h) | 2 ou 3 jogos de 11 min |
| Quarta | Rodadas 4 e 5 (limites às 19h e 20h). 21h: quem passou | 1 ou 2 jogos |
| Quinta | Prova dos 100, sozinho, quando quiser. Escolha do trio até 21h | 12 min |
| Sexta | Batalha de Rivais, rodadas 1 a 3 (limites às 18h, 19h e 20h) | 2 ou 3 jogos curtos |
| Sábado | Classificados: Cinco do Mundo e 3ª Seleção. Eliminados: Wild Card. 21h: convocação | 3 jogos curtos |
| Domingo | Blue Lock × Sub-20 do Japão, prêmios e títulos | 22 min |

- Jogo da 1ª e da 3ª Seleção: 2 tempos de 5 minutos e 1 de intervalo.
- O aceite por maioria dos Regionais continua: a partida pode começar antes do limite.
- **Quem cai na quarta não fica parado**: a Prova dos 100 de quinta também é dele e vale vantagem no Wild Card.

### Batalha de Rivais

O goleiro joga por fora da conta, e assim os quatro campos do jogo já servem: dupla no 3v3, trio no 4v4, quarteto no 5v5, quinteto no 6v6.

| Rodada | Confrontos | Resultado |
| --- | --- | --- |
| 1 | trio × trio, duas vezes | 4, 4, 2, 2 |
| 2 | quarteto × quarteto e dupla × dupla | 5, 3, 3, 1 |
| 3 | trio × trio | 4, 2 |

Passam o quinteto e o quarteto (9). Os outros 3 vão para o Wild Card. O time vencedor vota em quem roubar; empate vai para a maior Nota.

Ganha quem fizer 2 gols ou estiver na frente em 6 minutos. No simulador, partida com metade do tempo empata de 33% a 49% das vezes, então
empate vai para gol de ouro (2 minutos) e depois pênaltis, que já existem.

### Domingo

Os 6 melhores jogam o 1º tempo e os outros 6 jogam o 2º. Assim os 12 convocados entram em campo na final.

## Prêmios (ponto de partida)

Cada um recebe a linha da fase mais longe a que chegou.

| Até onde foi | Moedas | XP | Shards | Extra |
| --- | --- | --- | --- | --- |
| 1ª Seleção | 700 | 350 | | |
| 2ª Seleção | 1.200 | 550 | | |
| 3ª Seleção | 1.800 | 800 | 15 | item raro |
| Convocado | 2.800 | 1.100 | 30 | item épico |

- Vencer o Sub-20: mais 1.500 moedas, 500 XP e 2 cristais de ascensão. Perder: mais 500 moedas.
- Títulos no `/perfil`: Nº 1 do Blue Lock, melhor de cada função, Rei da Prova dos 100, Wild Card.
- Todos que terminam chegam à área **Liga Neo**, que hoje não tem caminho.

## Clima para o RP

- **Ranking do Ego** todo dia às 21h: um número por jogador, no `/perfil` e num painel do canal.
- Uma fala do Ego às 10h abre o dia e explica a fase.
- Cargo do time (V a Z), que troca quando o jogador é roubado. Os canais do Complexo Blue Lock já existem e já dão XP de RP.

## O que já existe e o que falta

| Já existe | Falta |
| --- | --- |
| Convite, pré-inscrição e pôster | Inscrição com função |
| Nota por função, pausas no calendário | Dois eventos ao mesmo tempo |
| Campos 3v3 a 6v6, simulação, pênaltis | Regra "primeiro a 2 gols" e gol de ouro |
| Sala oficial, aceite, janela, ausência jogada pela IA | Várias rodadas no mesmo dia, cada uma com seu limite |
| Tabela com desempate, prêmios, títulos | Grupo de 5 com folga, times que mudam de elenco |
| 7 treinos focados | Prova dos 100 em cima deles |
| Bots com nome e retrato | Elencos do Cinco do Mundo e do Sub-20 |
| Troca de ficha com a partida em andamento | Troca dos 6 no intervalo da final |
| | Pega-pega: o único modo novo, usado na segunda e no Wild Card (no lugar do Rei do Campo) |

No banco, a tabela `event` já tem `kind`. Faltam: função, Nota e fase por inscrito; elenco de cada time da edição; campo e limite por
partida. `repo.events.active()` só aceita um evento por vez e as equipes são fixas em `REGIONAL_TEAMS`: os dois pontos mudam primeiro.

### Ordem de construção

Cada passo se testa sozinho, e a semana inteira roda simulada antes do anúncio.

1. Dois eventos ao mesmo tempo, cada pessoa em um só. A Nota por função já está pronta.
2. Evento `bluelock` no banco: inscrição, blocos, 1ª Seleção, cortes. Tudo simulável, sem tela.
3. Batalha de Rivais, 3ª Seleção, convocação e Sub-20, também simuláveis.
4. Pega-pega: motor, bots e tela na Activity.
5. Prova dos 100, telas do bot, anúncios, guia, ensaio com a staff.

Se o prazo apertar, o passo 4 pode sair da primeira edição: o Teste de Entrada vira uma Prova dos 100 curta e o Wild Card, uma chave de 1 contra 1.

## Decidido pelo Marcus (21/12/2026)

- **Rotação**: acabou um Regionais, começa o Blue Lock; na mesma semana abre outro Regionais. Os dois rodam juntos.
- **Sub-20 é a final do Blue Lock**, não uma etapa separada.
- **Todos que terminam o Blue Lock vão para a NEL**, até quem foi eliminado e ficou no Wild Card. Os 12 convocados (Wild Card incluído)
  escolhem o clube primeiro, na ordem do ranking; os outros ficam com as vagas que sobrarem, também na ordem.
- **Ninguém é eliminado na segunda**: o último da sala vai para o fim do ranking.
- **Começo em 28/12, com pausa de fim de ano**, se ficar pronto; senão, 4/1.

### Rotação

| Semana | Turma 1 | Turma 2 | Turma 3 |
| --- | --- | --- | --- |
| 21/12 | Regionais 1 | | |
| 28/12 (com pausa, até 6/1) | Blue Lock 1 | Regionais 2 | |
| 11/1 | NEL 1 | Blue Lock 2 | Regionais 3 |

Cada pessoa fica em uma competição por vez. A pausa empurra a rotação uma semana: em 4/1 não abre evento novo, porque os de 28/12 ainda estão
em andamento. A NEL precisa estar pronta em 11/1.

### Primeira edição, com a pausa

| Dia | Blue Lock 1 | Regionais 2 |
| --- | --- | --- |
| Seg 28/12 | Teste de Entrada | Inscrições |
| Ter 29/12 | 1ª Seleção, rodadas 1 a 3 | Grupos, rodada 1 |
| Qua 30/12 a sex 1/1 | **Sem jogo** | **Sem jogo** |
| Sáb 2/1 | 1ª Seleção, rodadas 4 e 5 | Grupos, rodada 2 |
| Dom 3/1 | Prova dos 100 e trios | Grupos, rodada 3 |
| Seg 4/1 | Batalha de Rivais | Semifinais |
| Ter 5/1 | Cinco do Mundo, 3ª Seleção, Wild Card | Final |
| Qua 6/1 | Sub-20 | |

A pausa já funciona nos Regionais: `EVENT_RULES.pauses` em `packages/content/src/events.ts`.

**Trava para 28/12**: a semana inteira simulada sem erro e um ensaio da staff até domingo, 27/12. Sem isso, começa em 4/1.

### Falta decidir

**Quem nunca jogou um Regionais pode entrar no Blue Lock?** Com a rotação, recomendo que não: o novato entra no Regionais da mesma semana, senão
ele esvazia. O convite de sábado, 26/12, ainda diz que vale para quem chegou agora.

## Fontes das regras da obra

Lidas em resumos de busca; as páginas não abriram daqui. As fontes divergem na etapa 2 da 2ª Seleção (formar trio ou jogo de duplas). As duas
leituras cabem no plano: quem perde de trio joga de dupla.

- [Blue Lock Project](https://bluelock.fandom.com/wiki/Blue_Lock_Project), [1ª Seleção](https://bluelock.fandom.com/wiki/First_Selection:_Round-robin_Group_League_Match)
- [2ª Seleção](https://bluelockarchive.com/selections/second-selection), [Batalha de Rivais](https://bluelock.fandom.com/wiki/Second_Selection:_Rivalry_Battle)
- [Wild Card](https://www.oneesports.gg/anime/rensuke-kunigami-wild-card-explained/), [3ª Seleção](https://bluelockarchive.com/selections/third-selection)
- [Liga Neo Egoísta](https://bluelockarchive.com/selections/neo-egoist-league)
