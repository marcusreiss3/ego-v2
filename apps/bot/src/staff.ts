// Quem usa as ferramentas da staff (/admin, /resetar, análise de fichas): administradores do servidor
// e os IDs em STAFF_IDS (separados por vírgula), para quem testa sem ser admin.

import { PermissionFlagsBits, type PermissionsBitField } from "discord.js";

const STAFF_IDS = new Set(
  (process.env.STAFF_IDS ?? "935974318523961354")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

export function isStaff(i: { user: { id: string }; memberPermissions: Readonly<PermissionsBitField> | null }) {
  return STAFF_IDS.has(i.user.id) || !!i.memberPermissions?.has(PermissionFlagsBits.Administrator);
}
