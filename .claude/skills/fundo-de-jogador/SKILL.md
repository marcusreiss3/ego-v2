---
name: fundo-de-jogador
description: Cria prompts de ilustração (e, com o Codex, a própria arte) para fundos de perfil, cartas de jogador e capas de anúncio no estilo de anime de futebol de Blue Lock, com espaço escuro reservado para os dados do bot. Use para fazer o fundo de um jogador do RP, de uma arma/habilidade, de uma ala ou equipe, de um evento, ou para retocar uma arte dessa coleção.
---

# Fundos de jogador (Blue Lock)

Transforme um pedido curto ("faz o fundo do atacante de chute de longa distância") num prompt final, específico e
pronto para o gerador. Escreva em inglês se for para o Codex; no idioma do usuário se ele pedir o prompt para colar.
Entregue o prompt num único bloco copiável. Se houver Codex disponível e o pedido for pela imagem, gere a arte com ele
(regras de chamada e de "uma rodada por vez" em `.claude/skills/pedir-emoji/SKILL.md`, seção 3). Cores e motivos: `.claude/tema-visual.md`.

## Composição

- **Proporção**: a pedida, ou 2:1 para fundo de perfil/carta larga, 4:1 para capa de banner, 1:1 para quadrado.
- **O jogador no terço esquerdo**, em ação ou em pose de predador, olhando para dentro do quadro. Corpo pode sair pelas bordas.
- **Um único fenômeno** ligado à arma/estilo dele ocupa a parte alta do lado oposto: o rastro de luz de um chute
  cruzando o quadro, a bola deformada pela velocidade com ondas de choque, linhas de passe como fios de luz, o
  "olho de predador" deixando um rastro ciano, peças de quebra-cabeça se encaixando no ar. Ele tem uma cor dominante e
  ilumina a borda do jogador.
- **O centro e a parte de baixo à direita ficam escuros**, com pouca aresta e variação suave (estádio desfocado, concreto
  da instalação, gramado na sombra). Ali o bot vai escrever nome, números e barras.
- Cenário: a instalação fechada e futurista (concreto, vidro, LED azul, telas), um campo de treino coberto à noite, ou
  um estádio desfocado. Nunca medieval, nunca fantasia.

## Traço

Desenho 2D de anime esportivo: silhueta decidida, contraste muito alto, sombras em bloco com borda dura, linhas de
velocidade e retícula de mangá discreta no cenário. Olhos intensos, expressão de foco ou de fome de gol. Luz de recorte
estreita, coerente com o fenômeno. Nunca foto, nunca 3D, nunca chibi.

## Identidade do jogador

- **Jogador do RP é original.** Use os traços que o usuário descrever (cabelo, olhos, número, chuteira, uma marca
  própria). Pegue dois ou três sinais visuais verificáveis e repita-os em toda arte desse jogador.
- **Nunca** um personagem reconhecível do anime (Isagi, Bachira, Rin, Nagi, Kaiser, Ego...), mesmo "inspirado", nem o
  uniforme oficial com o logo, nem escudo ou patrocínio de time real. Uniforme de treino genérico (colete numerado,
  camisa lisa azul-escuro) é seguro.
- Sem descrição do usuário: jogador de costas, em silhueta ou com o rosto cortado pelo quadro, e pergunte se quer
  definir a aparência (a resposta muda o resultado).

## Molde

```text
[Proportion] edge-to-edge sports anime illustration, background art for a player profile card. An original young
striker [appearance: hair, eyes, build, distinctive detail, kit] in [pose/action] on the left third, looking
[direction] with [expression]. 2D anime art in the style of a modern high-intensity football anime: bold controlled ink
lines, hard-edged cel shadows, very high contrast, subtle manga halftone and speed lines in the background.

At the top [side], [one concrete phenomenon tied to this player's weapon/skill] lights the [specific edge] of the
player in [color]. [What happens between that light and the player]. The setting is [facility / indoor pitch at night /
blurred stadium], in deep navy and brand blue (#0F1A3D, #3B6CFF) with cyan accents (#22D3EE). The highest
contrast is on [eyes / ball / boot]. The center and lower right stay dark and calm, with [broad low-contrast shape],
to hold UI text later.

Deliver only the continuous painting. No text, letters, numbers, logos, watermarks, UI frames, icons, badges, real club
crests or official anime logo. Not a recognizable character from any existing anime.
```

Exemplo de fenômeno bem escolhido: para um jogador de **drible**, três rastros ciano curvos saindo do pé e fechando
como um "S" no alto à direita, com dois defensores em silhueta escura sendo deixados para trás. Para **chute de longa
distância**: a bola no canto alto direito, oval pela velocidade, com anéis de onda de choque e um rastro que corta o
quadro na diagonal.

## Retoques

Pedido localizado ("só corrige a mão"): use a imagem atual como base e mande uma instrução curta de edição. Nomeie a
região, a mudança e o que precisa continuar igual (pose, luz, cenário). Use máscara local quando a ferramenta oferecer.

## Conferir

- Reduza a uma miniatura: o jogador continua legível, e dá para apontar a área escura onde entram os dados.
- Conte os dedos de cada mão; chuteira com travas; bola redonda (ou deformada de propósito, pela velocidade).
- Nenhum texto, número falso, logo, escudo; ninguém parecido com personagem do anime.
- O gerador não desenhou interface, molduras ou barras por engano.
