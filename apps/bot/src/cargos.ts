// Cargos que o bot entrega no servidor oficial: Registrado e Em Tokyo (ficha aprovada) e a academia escolhida nos Regionais.
// Os cargos são achados pelo ID no servidor do canal de fichas: no servidor de testes eles não existem e nada acontece.
// O cargo do bot precisa ficar acima destes na lista do servidor.

import { REGIONAL_TEAMS } from "@ego/content";
import type { Repo } from "@ego/db";
import type { Client, Guild, GuildMember } from "discord.js";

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
const ESCOLAS = REGIONAL_TEAMS.map((t) => CARGO_ESCOLA[t.id]).filter(Boolean);

export interface Troca {
  add: string[];
  remove: string[];
  /** Põe em Tokyo quem ainda não está em lugar nenhum (quem já viajou fica onde está). */
  lugarInicial?: boolean;
}

/** Ficha aprovada: sai o Sem Registro, entra o Registrado e os canais de Tokyo abrem. */
export const trocaRegistro = (): Troca => ({ add: [CARGOS.registrado], remove: [CARGOS.semRegistro], lugarInicial: true });
/** Ficha apagada: volta ao começo, sem academia e sem os canais de RP. */
export const trocaReset = (): Troca => ({ add: [CARGOS.semRegistro], remove: [CARGOS.registrado, ...ESCOLAS, ...LUGARES] });
/** Uma academia por vez (null = saiu da escola). */
export function trocaEscola(team: string | null): Troca {
  const id = team ? CARGO_ESCOLA[team] : undefined;
  return { add: id ? [id] : [], remove: ESCOLAS.filter((r) => r !== id) };
}

/** Só o que falta mudar: cargos que existem no servidor e que a pessoa ainda não tem (ou ainda tem). */
export function pendente(t: Troca, existe: (id: string) => boolean, tem: (id: string) => boolean): Troca {
  const inicio = t.lugarInicial && !LUGARES.some(tem) ? [CARGO_LUGAR.tokyo] : [];
  return { add: [...t.add, ...inicio].filter((r) => existe(r) && !tem(r)), remove: t.remove.filter((r) => existe(r) && tem(r)) };
}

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
  const fila = new Map<string, Promise<void>>();
  /** Uma troca de cada vez por jogador: entrar e sair da escola em seguida termina no estado certo. */
  function trocar(uid: string, t: Troca, motivo: string): Promise<void> {
    const p = (fila.get(uid) ?? Promise.resolve()).then(() => fazer(uid, t, motivo));
    fila.set(uid, p);
    void p.then(() => fila.get(uid) === p && fila.delete(uid));
    return p;
  }

  async function fazer(uid: string, t: Troca, motivo: string) {
    try {
      const g = await servidor();
      const m = await g?.members.fetch({ user: uid, force: true }).catch(() => null);
      if (m) await aplicar(m, t, motivo);
    } catch (err) {
      console.error(`cargos de ${uid} (${motivo}):`, err);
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
      if (!fichas.has(m.id) && !m.roles.cache.has(CARGOS.registrado)) continue;
      try {
        let mudou = await aplicar(m, trocaRegistro(), "ficha aprovada");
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
    /** Quem saiu do servidor e voltou recupera os cargos da ficha. */
    async entrou(m: GuildMember) {
      if (m.user.bot || !repo.getCharacter(m.id) || (await servidor())?.id !== m.guild.id) return;
      await trocar(m.id, trocaRegistro(), "voltou com ficha aprovada");
      const ev = repo.events.active();
      const entry = ev && repo.events.entryOf(ev.id, m.id);
      if (entry) await trocar(m.id, trocaEscola(entry.team), "voltou com escola");
    },
    conferir,
  };
}
export type Cargos = ReturnType<typeof setupCargos>;
