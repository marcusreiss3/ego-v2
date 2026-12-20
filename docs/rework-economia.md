# Rework da economia (anotado, ainda não aplicado)

Proposta aprovada em conversa (dez/2026). Nada disso está no código ainda.

## Diagnóstico (números de dez/2026)

- Ganho de Moedas: check-in + diárias com bônus ≈ 370/dia; semanais ≈ 235/dia; partidas contra bots 40–130 por partida
  (+5 por gol) × até 3× pela sequência de vitórias.
- Casual (missões + ~3 partidas) ≈ 800/dia = 1,6 giro de linhagem por dia. Grind no Infernal com sequência ≈ 390 por
  partida, passa de 4.000/dia. O que desequilibra é o 3× da sequência.
- Pacotes de Shards: o maior (2.600 por R$ 79,90) já dá +60% sobre o menor (o comum é +20–30%). O problema não é o
  pacote, é ter pouco onde gastar: 2 espaços de traço (750 no total), giro de Flow (1% de Mítico, sem garantia),
  Passe Premium e visuais.

## Proposta

### Moedas
- Giro de linhagem: 500 → **800** (10×: 4.500 → **7.200**). Casual fica com ~1 giro por dia.
- Multiplicador da sequência de vitórias contra bots: máximo 3× → **2×** (1×, 1,5×, 2×).

### Ego Shards
| Compra | Preço |
|---|---|
| Giro de linhagem (novo, sem limite) | **150** (10×: 1.350) |
| Giro de Flow | 100 (10×: 900), **com garantia nova**: Lendário em 50 giros, Mítico em 150 |
| Espaço de traço, Passe Premium, visuais | sem mudança |

- Giro de linhagem por Shards fica 50% mais caro que o de Flow (mexe mais no poder do personagem).
- Teto para "maximizar tudo": garantia de Mítico da linhagem no 200º giro = até 30.000 Shards (~R$ 920). Se parecer
  alto, baixar a garantia em vez do preço.

### Pacotes
Ficam como estão. Com os 2.600 do pacote de R$ 79,90: Passe Premium (550) + os 2 espaços de traço (750) + um visual
Lendário (850), sobrando 450; ou 17 giros de linhagem (~1 Lendária na média). Quem gasta R$ 80 compra bem o que quer;
só quem quer maximizar tudo precisa gastar mais.

## O que mudar no código (quando aplicar)
- `packages/content/src/missions.ts`: `SPIN_COST`, `SPIN10_COST`.
- `packages/content/src/drops.ts`: multiplicador da sequência (máximo 2×).
- `packages/content/src/flows.ts` + `packages/db/src/index.ts` (`rollFlow`): garantia do Flow (precisa guardar a
  contagem na ficha, como o `pity` da linhagem).
- `packages/db/src/index.ts` (`spin`): pagar com Shards (150 / 1.350) pelo `currency_ledger`.
- `apps/bot/src/screens.ts` (`gacha`, `gachaResult`): botões "Girar 1× · 150 Shards" e 10×.
- Guias (`packages/content/src/guides.ts`) e textos que citam 500 Moedas.
