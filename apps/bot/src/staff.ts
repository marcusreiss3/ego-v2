// Quem usa as ferramentas da staff (/admin, /resetar, /eventoadm, /passeadm): administradores do servidor
// e os IDs em STAFF_IDS (separados por vírgula), para quem testa sem ser admin. A análise de fichas vale também
// para o cargo Staff.

import { PermissionFlagsBits, type PermissionsBitField, type RESTPostAPIChatInputApplicationCommandsJSONBody } from "discord.js";

const STAFF_IDS = new Set(
  (process.env.STAFF_IDS ?? "935974318523961354")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

export function isStaff(i: { user: { id: string }; memberPermissions: Readonly<PermissionsBitField> | null }) {
  return STAFF_IDS.has(i.user.id) || !!i.memberPermissions?.has(PermissionFlagsBits.Administrator);
}

/** Cargo Staff do servidor oficial: analisa fichas, sem acesso aos comandos de administrador. */
export const STAFF_ROLE = process.env.STAFF_ROLE ?? "1511091026981556325";

type Quem = Parameters<typeof isStaff>[0] & { member: { roles: string[] | { cache: { has(id: string): boolean } } } | null };

export function canReviewFicha(i: Quem) {
  const r = i.member?.roles;
  return isStaff(i) || (!!r && (Array.isArray(r) ? r.includes(STAFF_ROLE) : r.cache.has(STAFF_ROLE)));
}

const SO_ADMIN = new Set(["admin", "resetar", "eventoadm", "passeadm"]);
/** Esconde os comandos da staff de quem não é administrador (o bot confere de novo ao executar). */
export function soAdmin(c: RESTPostAPIChatInputApplicationCommandsJSONBody): RESTPostAPIChatInputApplicationCommandsJSONBody {
  return SO_ADMIN.has(c.name) ? { ...c, default_member_permissions: String(PermissionFlagsBits.Administrator) } : c;
}
