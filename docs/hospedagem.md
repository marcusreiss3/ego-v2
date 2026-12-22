# Hospedagem na Square Cloud

O bot, a Activity e o portal rodam no app **Ego Project**, em `https://ego-project.squareweb.app`. O banco é o Postgres
**ego-project**. No PC e nos testes, o banco continua sendo SQLite (`data/ego.db`): testar no PC nunca mexe nos jogadores.

As chaves ficam em `.env.producao`, fora do git. Guarde uma cópia: a senha do banco não aparece de novo no painel.

## Atualizar

Dê push na `main`. O GitHub roda os testes (no SQLite e no Postgres), monta, envia só o que mudou e reinicia (aba **Actions**). Se um
teste falhar, nada é enviado. Precisa do segredo `SQUARECLOUD_API_KEY` em Settings > Secrets and variables > Actions.

| Comando | O que faz |
| --- | --- |
| `corepack pnpm square` | Envio de emergência, sem o GitHub: manda a pasta de trabalho, até o que não tem commit. Com `--dry`, só mostra. |
| `corepack pnpm square --estado` | Situação do app e do banco. |
| `corepack pnpm square --log` | O log do bot e da Activity. |
| `corepack pnpm square --env` | Manda as variáveis do `.env.producao`. Reinicie depois com `--reiniciar`. |

Dois bots com o mesmo token respondem em dobro: com o da Square ligado, use outro aplicativo do Discord para testar no PC.

## Escrever SQL

Escreva em SQLite, como sempre. `packages/db/src/postgres/dialeto.ts` traduz para o Postgres. Não têm tradução: `INSERT OR REPLACE`
(use `ON CONFLICT ... DO UPDATE`) e `json_each`. Rode `corepack pnpm test:postgres` antes de enviar SQL novo. Cada consulta segura
o processo até o banco responder: evite consulta dentro de laço.

## Pagamentos

Mercado Pago, na mesma conta dos outros bots: os pedidos daqui começam com `ord_`. O crédito só vem do pagamento lido na API. Se o
aviso se perder, o servidor confere os pedidos abertos sozinho. Estorno tira os Shards que ainda houver na conta.

Cada compra vai na DM dos sócios, com a divisão do líquido (`PARTNERS` em `apps/bot/src/pagamentos.ts`: Marcus 40%, Hiroki 30%,
Okita 30%), e o fechamento da semana sai no domingo às 9h. O dinheiro cai inteiro na conta do Mercado Pago: o repasse é manual.

## Cargos e canais do servidor oficial

| O que acontece | Cargo | Canal |
| --- | --- | --- |
| `/ficha` | | `#ficha` |
| Ficha enviada | Staff e administradores aprovam ou recusam | `#fichas-confirmadas` (só a Staff vê) |
| Ficha aprovada | entram Registrado, 🗼・Em Tokyo (abre os canais de RP de Tokyo), Sem Clube e Japonês (quem já tem outro lugar, clube ou país fica como está), sai Sem Registro | `#fichas-resultados` e a DM do jogador |
| Escola escolhida nos Regionais (ou dada pela staff) | entra a academia, saem a anterior e o Sem Clube; sair da escola tira a academia e devolve o Sem Clube | |
| Metrô (painel ou `/metro`) | ao embarcar, sai a cidade e entra o Caminho do destino; 5 minutos depois entra a cidade de destino | `Metrô` de Tokyo e de Kyoto; a viagem é no canal do trem |
| Ficha resetada | volta Sem Registro, saem Registrado, a academia, o lugar do RP, Sem Clube e Japonês | |

`/admin`, `/resetar`, `/eventoadm` e `/passeadm` só aparecem para administradores. Os IDs ficam em `apps/bot/src/cargos.ts`,
`ficha.ts` e `staff.ts`. O cargo do bot precisa ficar acima dos cargos que ele entrega. Cargo que faltou é acertado quando o bot reinicia.
