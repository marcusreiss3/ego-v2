// Cargos que o bot entrega no servidor oficial: Registrado, Em Tokyo, Sem Clube e Japonês (ficha aprovada), a academia escolhida nos Regionais
// e, no Blue Lock, a etapa, o bloco e o time (V a Z).
// Os cargos são achados pelo ID no servidor do canal de fichas: no servidor de testes eles não existem e nada acontece.
// O cargo do bot precisa ficar acima destes na lista do servidor.

import { REGIONAL_TEAMS } from "@ego/content";
import type { Repo } from "@ego/db";
import { RESTJSONErrorCodes, type Client, type Guild, type GuildMember, type PartialGuildMember } from "discord.js";

export const CARGOS = {
  registrado: "1511395750553325769",
  semRegistro: "1511395863191093248",
} as const;

/** Onde o personagem está: cada cargo abre os canais de RP daquele lugar. Todo mundo começa em Tokyo. */
export const CARGO_LUGAR = {
  tokyo: "1576758694568267846",
  caminhoTokyo: "1576758802055823440",
  kyoto: "1576758857181429760",
  caminhoKyoto: "1576758826802225242",
  complexo: "1576760251108040897",
  caminhoComplexo: "1576760275774734518",
} as const;
const LUGARES: string[] = Object.values(CARGO_LUGAR);

export const SEM_CLUBE = "1511396333083431044";
/** Clubes da Liga Neo Egoísta: quem já tem um não recebe o Sem Clube. */
export const CARGO_CLUBE = {
  ubers: "1519906645537325317",
  barcha: "1519906436774236210",
  manshine: "1519906592609402980",
  bastard: "1519906450493931721",
  reAl: "1532485253564862524",
  pxg: "1519906430340300920",
  ajajax: "1532485862338859210",
  berserk: "1532485501649551511",
  betis: "1524452512277463210",
} as const;

export const CARGO_PAIS = {
  japones: "1514298439482081383",
  alemao: "1514298392186978385",
  argentino: "1514298414576439406",
  brasileiro: "1514298432481923212",
  espanhol: "1514298426962083921",
  frances: "1514298448126541874",
  ingles: "1514298406946738276",
  italiano: "1514298216085196810",
} as const;

/** Escola dos Jogos Regionais → cargo da academia. */
export const CARGO_ESCOLA: Record<string, string> = {
  akudo: "1580645258004275351",
  aomori: "1580645612054126683",
  ichigan: "1580645829746892850",
  hakuho: "1580646347890102314",
  daruma: "1580646558230118410",
  kanau: "1580647186889187338",
  ikarigaoka: "1580646218856407140",
  matsukaze: "1580648133128622100",
};
/** Etapa Blue Lock: entra quem disputa e fica depois do fim (sai ao ganhar clube na Liga Neo). */
export const CARGO_BLUELOCK = "1511395264496144404";
/** 1ª Seleção: o bloco (1 a 5) e o time de cada um. */
export const CARGO_BLOCO = ["1580682376810467531", "1580682493818830889", "1580682594067157164", "1580682738472853544", "1580682877123690741"];
export const CARGO_TIME: Record<string, string> = {
  V: "1584754179522568273",
  W: "1584754176246685787",
  X: "1584754172950216714",
  Y: "1584754169716277378",
  Z: "1584754165769568296",
};
const DA_SEMANA = [...CARGO_BLOCO, ...Object.values(CARGO_TIME)];
const ESCOLAS = REGIONAL_TEAMS.map((t) => CARGO_ESCOLA[t.id]).filter(Boolean);
/** Chamada geral dos eventos: quem está numa academia não tem o Sem Clube, então as duas partes são marcadas. */
export const CHAMADA_EVENTOS: string[] = [SEM_CLUBE, ...ESCOLAS];
export const chamadaEventos = () => CHAMADA_EVENTOS.map((r) => `<@&${r}>`).join(" ");

/** Com que a ficha começa: cada cargo só entra se a pessoa não tem nenhum do mesmo grupo. */
const INICIAIS: { cargo: string; grupo: string[] }[] = [
  { cargo: CARGO_LUGAR.tokyo, grupo: LUGARES },
  { cargo: SEM_CLUBE, grupo: [SEM_CLUBE, ...ESCOLAS, ...Object.values(CARGO_CLUBE)] },
  { cargo: CARGO_PAIS.japones, grupo: Object.values(CARGO_PAIS) },
];

export interface Troca {
  add: string[];
  remove: string[];
  /** Dá os cargos iniciais que faltam (quem já viajou, tem clube ou outro país fica como está). */
  iniciais?: boolean;
  /** Só vale para quem ainda tem este cargo (ninguém desembarca se a staff já tirou da viagem). */
  seTem?: string;
}

/** Ficha aprovada: sai o Sem Registro, entram o Registrado e os cargos iniciais (Tokyo, Sem Clube, Japonês). */
export const trocaRegistro = (): Troca => ({ add: [CARGOS.registrado], remove: [CARGOS.semRegistro], iniciais: true });
/** Ficha apagada: volta ao começo, sem academia, sem os canais de RP e sem os cargos iniciais. */
export const trocaReset = (): Troca => ({ add: [CARGOS.semRegistro], remove: [CARGOS.registrado, ...ESCOLAS, ...LUGARES, SEM_CLUBE, CARGO_PAIS.japones, CARGO_BLUELOCK, ...DA_SEMANA] });
/** Uma academia por vez (null = saiu da escola: volta o Sem Clube). */
export function trocaEscola(team: string | null): Troca {
  const id = team ? CARGO_ESCOLA[team] : undefined;
  return { add: id ? [id] : [], remove: ESCOLAS.filter((r) => r !== id), iniciais: !id };
}

/** O cargo Blue Lock: dar, tirar ou deixar como está (ensaio não mexe nele). */
export type Etapa = "dar" | "tirar" | "manter";
/** Na 1ª Seleção, o bloco e o time (`V`, `W2`…); time de outra fase não tem cargo. */
export function trocaBlueLock(time: string | undefined, etapa: Etapa): Troca {
  const m = /^([V-Z])(\d*)$/.exec(time ?? "");
  const semana = m ? [CARGO_BLOCO[Number(m[2] || 1) - 1], CARGO_TIME[m[1]]].filter(Boolean) : [];
  return {
    add: [...(etapa === "dar" ? [CARGO_BLUELOCK] : []), ...semana],
    remove: [...(etapa === "tirar" ? [CARGO_BLUELOCK] : []), ...DA_SEMANA.filter((r) => !semana.includes(r))],
  };
}

/** Um lugar por vez: entra o cargo novo, saem os outros. */
export const trocaLugar = (lugar: keyof typeof CARGO_LUGAR, vindoDe?: keyof typeof CARGO_LUGAR): Troca => ({
  add: [CARGO_LUGAR[lugar]],
  remove: LUGARES.filter((r) => r !== CARGO_LUGAR[lugar]),
  seTem: vindoDe && CARGO_LUGAR[vindoDe],
});

/** Só o que falta mudar: cargos que existem no servidor e que a pessoa ainda não tem (ou ainda tem). Quem fica em academia perde o Sem Clube. */
export function pendente(t: Troca, existe: (id: string) => boolean, tem: (id: string) => boolean): Troca {
  if (t.seTem && !tem(t.seTem)) return { add: [], remove: [] };
  const fica = (id: string) => t.add.includes(id) || (tem(id) && !t.remove.includes(id));
  const inicio = t.iniciais ? INICIAIS.filter((i) => !i.grupo.some(fica)).map((i) => i.cargo) : [];
  const sai = ESCOLAS.some(fica) && !t.remove.includes(SEM_CLUBE) ? [...t.remove, SEM_CLUBE] : t.remove;
  return { add: [...t.add, ...inicio].filter((r) => existe(r) && !tem(r)), remove: sai.filter((r) => existe(r) && tem(r)) };
}

/** ausente = a pessoa saiu do servidor. */
export type Resultado = "ok" | "ausente" | "falhou";

export function setupCargos(repo: Repo, client: Client, fichaChannel: string) {
  async function servidor(): Promise<Guild | null> {
    const ch = await client.channels.fetch(fichaChannel).catch(() => null);
    return ch && "guild" in ch ? ch.guild : null;
  }

  async function aplicar(m: GuildMember, t: Troca, motivo: string) {
    const p = pendente(t, (id) => m.guild.roles.cache.has(id), (id) => m.roles.cache.has(id));
    // um por vez: mandar a lista inteira desfaria o que outro bot mudou no meio
    for (const r of p.add) await m.roles.add(r, motivo);
    for (const r of p.remove) await m.roles.remove(r, motivo);
    return p.add.length + p.remove.length > 0;
  }

  /** Falha de cargo nunca derruba a aprovação nem a inscrição: fica no log e a conferência do início refaz. */
  const fila = new Map<string, Promise<Resultado>>();
  /** Uma troca de cada vez por jogador: entrar e sair da escola em seguida termina no estado certo. */
  function trocar(uid: string, t: Troca, motivo: string): Promise<Resultado> {
    const p = (fila.get(uid) ?? Promise.resolve()).then(() => fazer(uid, t, motivo));
    fila.set(uid, p);
    void p.then(() => fila.get(uid) === p && fila.delete(uid));
    return p;
  }

  async function fazer(uid: string, t: Troca, motivo: string): Promise<Resultado> {
    try {
      const g = await servidor();
      if (!g) return "falhou";
      await aplicar(await g.members.fetch({ user: uid, force: true }), t, motivo);
      return "ok";
    } catch (err) {
      if ((err as { code?: unknown })?.code === RESTJSONErrorCodes.UnknownMember) return "ausente";
      console.error(`cargos de ${uid} (${motivo}):`, err);
      return "falhou";
    }
  }

  /** No início: quem já tem ficha (ou recebeu o Registrado da staff) e quem está inscrito no evento aberto recebe o cargo que faltou. */
  async function conferir() {
    const g = await servidor();
    if (!g?.roles.cache.has(CARGOS.registrado)) return;
    const fichas = new Set(repo.playerIds());
    if (!fichas.size) return;
    const ev = repo.events.active();
    const escola = new Map(ev ? repo.events.teams(ev.id).flatMap((t) => t.members.map((x) => [x.discordId, t.team.id] as const)) : []);
    let n = 0;
    for (const m of (await g.members.fetch()).values()) {
      const registrado = fichas.has(m.id) || m.roles.cache.has(CARGOS.registrado);
      if (!registrado && !ESCOLAS.some((r) => m.roles.cache.has(r))) continue;
      try {
        let mudou = await aplicar(m, registrado ? trocaRegistro() : { add: [], remove: [] }, registrado ? "ficha aprovada" : "está em uma academia");
        const t = escola.get(m.id);
        if (t) mudou = (await aplicar(m, trocaEscola(t), "escola nos Jogos Regionais")) || mudou;
        if (mudou) n++;
      } catch (err) {
        console.error(`cargos de ${m.id}:`, err);
      }
    }
    if (n) console.log(`cargos acertados em ${n} jogador(es)`);
  }

  return {
    registrar: (uid: string) => trocar(uid, trocaRegistro(), "ficha aprovada"),
    resetar: (uid: string) => trocar(uid, trocaReset(), "ficha resetada"),
    escola: (uid: string, team: string | null) => trocar(uid, trocaEscola(team), team ? "escola nos Jogos Regionais" : "saiu da escola"),
    blueLock: (uid: string, time: string | undefined, etapa: Etapa) => trocar(uid, trocaBlueLock(time, etapa), "Blue Lock"),
    /** `vindoDe`: só troca quem ainda está naquele lugar. */
    lugar: (uid: string, lugar: keyof typeof CARGO_LUGAR, motivo: string, vindoDe?: keyof typeof CARGO_LUGAR) => trocar(uid, trocaLugar(lugar, vindoDe), motivo),
    /** Quem saiu do servidor e voltou recupera os cargos da ficha. */
    async entrou(m: GuildMember) {
      if (m.user.bot || !repo.getCharacter(m.id) || (await servidor())?.id !== m.guild.id) return;
      await trocar(m.id, trocaRegistro(), "voltou com ficha aprovada");
      const ev = repo.events.active();
      const entry = ev && repo.events.entryOf(ev.id, m.id);
      if (entry) await trocar(m.id, trocaEscola(entry.team), "voltou com escola");
    },
    /** Academia dada ou tirada à mão pela staff: o Sem Clube acompanha (quem teve a ficha resetada não recebe de volta). */
    async mudou(antes: GuildMember | PartialGuildMember, depois: GuildMember) {
      if (!ESCOLAS.some((r) => antes.roles.cache.has(r) !== depois.roles.cache.has(r))) return;
      if ((await servidor())?.id !== depois.guild.id) return;
      const dentro = ESCOLAS.some((r) => depois.roles.cache.has(r));
      await trocar(depois.id, dentro ? { add: [], remove: [] } : { add: [], remove: [], iniciais: true, seTem: CARGOS.registrado }, dentro ? "entrou em uma academia" : "saiu da academia");
    },
    conferir,
  };
}
export type Cargos = ReturnType<typeof setupCargos>;
