// node som.mjs <video.mp4> <saida.mp4>: trilha do trailer = rock esportivo + torcida, apito e bola gravados + impactos de cinema sintetizados com eco de sala.
// Música e gravações: Mixkit (licença gratuita). A cena e a trilha seguem a mesma grade (BAR).
import { spawnSync } from "node:child_process"; import { writeFileSync } from "node:fs";
const T = "D:/Mudado-do-C/Desktop/ego-v2/output/trailer/", S = T + "som/novo/", [, , video, saida] = process.argv;
const D0 = 7.5, BAR = 1.3846, b = (k) => D0 + k * BAR, FIM = b(43) + 5.2, SR = 48000, N = Math.ceil(FIM * SR), TAU = Math.PI * 2;
const bus = () => [new Float32Array(N), new Float32Array(N)], cine = bus(); // cine ganha reverberação de salão
let sem = 7; const rnd = () => ((sem = (sem * 16807) % 2147483647) - 1) / 2147483646;
const poe = (B, t0, dur, f, pan = 0) => { const i0 = Math.round(t0 * SR); for (let i = 0; i < dur * SR; i++) { const j = i0 + i; if (j < 0 || j >= N) continue; const v = f(i / SR); B[0][j] += v * (1 - Math.max(0, pan)); B[1][j] += v * (1 + Math.min(0, pan)); } };

// ---------- instrumentos de trailer ----------
/** Tambor de orquestra: pele grave que desce, batida da baqueta e madeira. */
const taiko = (t, a = 1, f = 62, pan = 0) => { let fa = 0, lp = 0; poe(cine, t, 1.3, (s) => { fa += (TAU * f * (1 + 1.1 * Math.exp(-s * 38))) / SR; lp += (rnd() * 2 - 1 - lp) * 0.16; return a * (Math.tanh(Math.sin(fa) * 1.5) * Math.exp(-s * 5) * 0.85 + lp * Math.exp(-s * 42) * 1.3) * Math.min(1, s * 900); }, pan); };
/** Impacto grande: subgrave caindo + estouro. */
const boom = (t, a = 1, d = 3) => { let fa = 0, lp = 0; poe(cine, t, d, (s) => { fa += (TAU * (27 + 70 * Math.exp(-s * 3.4))) / SR; lp += (rnd() * 2 - 1 - lp) * (0.02 + 0.3 * Math.exp(-s * 16)); return a * (Math.tanh(Math.sin(fa) * 2) * Math.exp(-s * 1.5) * 0.8 + lp * Math.exp(-s * 5) * 1.6) * Math.min(1, s * 700); }); taiko(t, a * 0.8, 50); };
/** Metais graves de trailer: serras desafinadas que abrem e se fecham. */
const metais = (t, d, a, notas) => { for (const [n, f] of notas.entries()) for (const [k, des] of [-0.006, 0.0035, 0.008].entries()) { let fa = rnd(), l1 = 0, l2 = 0; poe(cine, t, d, (s) => { const q = s / d; fa += (f * (1 + des) * (1 - 0.012 * Math.exp(-s * 9))) / SR; const serra = 2 * (fa % 1) - 1, ab = Math.min(1, s / 0.09) * Math.pow(1 - q, 1.25), c = 0.012 + 0.12 * ab; l1 += (serra - l1) * c; l2 += (l1 - l2) * c; return Math.tanh(l2 * 3.2) * a * 0.16 * ab; }, [-0.5, 0, 0.5][(k + n) % 3]); } };
/** Subida de tensão: ar + tom que sobe, corta seco no fim. */
const subida = (t, d, a) => { let lp = 0, hp = 0, fa = 0; poe(cine, t, d, (s) => { const q = s / d; lp += (rnd() * 2 - 1 - lp) * (0.02 + 0.45 * q * q); hp += (lp - hp) * 0.02; fa += (TAU * 70 * Math.pow(2, q * 2.3)) / SR; return a * Math.pow(q, 2.4) * ((lp - hp) * 0.9 + Math.sin(fa) * 0.16 + Math.sin(fa * 1.498) * 0.1); }); };
const grave = (t, d, a, f) => { let x = 0, y = 0; poe(cine, t, d, (s) => { x += (TAU * f) / SR; y += (TAU * f * 1.503) / SR; const q = s / d; return a * Math.sin(Math.PI * Math.min(1, q * 1.15)) ** 0.7 * (Math.sin(x) + 0.4 * Math.sin(y) + 0.25 * Math.sin(x * 2 + Math.sin(s * 2))) * 0.4; }); };

// abertura: cada olhar é um tambor, cada frase um ataque de metais (Ré menor), e a torcida abafada atrás da parede
const RE = [36.7, 73.4, 110], SIb = [29.1, 58.3, 87.3], DO = [32.7, 65.4, 98], REa = [36.7, 73.4, 110, 146.8, 174.6];
grave(0, 7.3, 0.35, 36.7); [0.45, 1.0746, 1.6992, 2.3238].forEach((t, i) => { taiko(t, 0.75 + i * 0.1, 64, i % 2 ? 0.3 : -0.3); taiko(t + 0.16, 0.35, 78); });
boom(0.45, 0.7); metais(0.45, 2.4, 0.9, RE); boom(2.95, 0.85); metais(2.95, 1.7, 1.05, SIb); taiko(3.25, 0.8); taiko(3.41, 0.5, 74);
boom(4.6, 1); metais(4.6, 2.1, 1.2, DO); taiko(4.75, 0.7); [5.6, 5.95, 6.25, 6.5, 6.7, 6.86, 6.99, 7.1, 7.2].forEach((t, i) => taiko(t, 0.35 + i * 0.07, 60 + i * 3, i % 2 ? 0.4 : -0.4)); subida(4.7, 2.66, 1.15);
// marcos: entrada, gol, carta, explosão, taça, logo e data
boom(D0, 1.15); metais(D0, 2, 0.55, REa); boom(b(16) + 1.46, 0.75, 2); boom(b(20), 0.7, 2); subida(b(19), BAR * 0.97, 0.6);
for (let i = 0; i < 4; i++) boom(b(2 + i * 1.25), 0.42, 1.2); for (let i = 0; i < 7; i++) { taiko(b(8 + i / 2), 0.75, 58, i % 2 ? 0.25 : -0.25); taiko(b(8.25 + i / 2), 0.28, 80); } boom(b(11), 0.5, 1.5);
[0.28, 0.5, 0.66, 0.78, 0.87].forEach((q) => taiko(b(13.5) + q, 0.3, 130)); boom(b(13.5) + 0.95, 0.8, 1.8); [0, 0.312, 0.6246].forEach((q) => taiko(b(15) + q, 0.8)); taiko(b(16) + 0.6923, 0.9, 70);
subida(b(24.6), BAR * 1.92, 1.1); for (let i = 0; i < 6; i++) taiko(b(26.5) - (6 - i) * 0.115, 0.4 + i * 0.08, 64 + i * 2); boom(b(26.2), 0.6, 1.2);
boom(b(27), 1.25, 3.4); metais(b(27), 2.4, 0.6, REa); for (let i = 1; i < 10; i++) taiko(b(27 + i / 2), 0.8, 56, i % 2 ? 0.3 : -0.3); boom(b(32), 0.6, 1.6); boom(b(33.25), 0.6, 1.6); boom(b(34.5), 0.5, 1.4); for (let i = 1; i < 4; i++) taiko(b(34.5 + i), 0.6);
for (let i = 0; i < 8; i++) taiko(b(38.5) + 0.1 + i * 0.1, 0.45 + i * 0.04, 74 - i * 2, i % 2 ? 0.4 : -0.4); boom(b(40), 0.9, 2.4); for (let i = 0; i < 9; i++) taiko(b(41.5) + i * 0.12, 0.35 + i * 0.05, 70, i % 2 ? 0.4 : -0.4); subida(b(42), BAR * 0.97, 0.9);
boom(b(43), 1.2, 3.6); metais(b(43), 2.2, 0.7, REa); boom(b(43.5), 1.25, 4); metais(b(43.5), 4, 0.8, REa);

const grava = (nome, B, n = N) => { const w = Buffer.alloc(44 + n * 8); w.write("RIFF", 0); w.writeUInt32LE(36 + n * 8, 4); w.write("WAVEfmt ", 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(3, 20); w.writeUInt16LE(2, 22); w.writeUInt32LE(SR, 24); w.writeUInt32LE(SR * 8, 28); w.writeUInt16LE(8, 32); w.writeUInt16LE(32, 34); w.write("data", 36); w.writeUInt32LE(n * 8, 40); for (let i = 0; i < n; i++) { w.writeFloatLE(B[0][i], 44 + i * 8); w.writeFloatLE(B[1][i], 48 + i * 8); } writeFileSync(T + "som/" + nome, w); };
grava("cine.wav", cine); const R = Math.round(3 * SR), ir = [new Float32Array(R), new Float32Array(R)]; for (const c of ir) { let lp = 0, e = 0; for (let i = 0; i < R; i++) { const s = i / SR; lp += (rnd() * 2 - 1 - lp) * (0.1 + 0.5 * Math.exp(-s * 3)); c[i] = s < 0.022 ? 0 : lp * Math.exp(-s * 2.3); e += c[i] ** 2; } const k = 1 / Math.sqrt(e); for (let i = 0; i < R; i++) c[i] *= k; } grava("sala.wav", ir, R);

// ---------- gravações: [arquivo, quando, dB, { de, dur, entra, sai, filtro }] ----------
const GOL = b(16) + 1.46, G = [
  ["s363", 2.95, -9, { dur: 3.6, entra: 1.2, sai: 0.8, filtro: "lowpass=f=380,lowpass=f=380" }], ["s363", 5.2, -5, { de: 2.3, dur: 2.12, entra: 1.9, sai: 0.06 }], ["s3022", 5.7, -8, { de: 5, dur: 1.62, entra: 1.4, sai: 0.05 }],
  ["s462", D0, -11, { dur: 3.2, entra: 0.02, sai: 1.4 }], ["s2099", D0 + 0.5, -4, {}], ["s363", b(2), -11, { dur: 5 * BAR, entra: 0.4, sai: 0.5 }], ["s2111", b(2), -12, {}], ["s2111", b(5.75), -10, {}],
  ["s615", b(7) + 0.08, 4, {}], ["s3022", b(7) + 0.35, -5, { de: 7.4, dur: 2.6, entra: 0.2, sai: 1.2 }], ["s2099", b(8) - 0.34, 1, {}], ["s363", b(7.5), -9, { de: 4, dur: 4.6 * BAR, entra: 0.5, sai: 0.5 }],
  ["s2099", b(8.5) + 0.02, 0, {}], ["s2108", b(9) + 0.03, -1, {}], ["s2112", b(9.5) + 0.02, -1, {}], ["s2108", b(10) + 0.03, -2, {}], ["s2099", b(10.5) + 0.02, 3, {}], ["s2112", b(11) + 0.12, 2, {}], ["s2110", b(11) + 0.1, -7, { dur: 2, entra: 0.05, sai: 1 }],
  ["s2097", b(12), -9, { de: 6, dur: 4 * BAR, entra: 0.6, sai: 0.4 }], ["s2108", b(12) + 0.95, -3, {}], ["s2099", b(16) + 0.66, 5, {}], ["s363", b(16), -12, { de: 9, dur: 1.4, entra: 0.2, sai: 0.1 }], ["s462", GOL, -1, { dur: 4.4, entra: 0.02, sai: 2.2 }], ["s3022", GOL, -2, { de: 8, dur: 5, entra: 0.05, sai: 2.6 }], ["s610", GOL + 0.3, 2, { de: 4.4, dur: 3, entra: 0.1, sai: 1.5 }],
  ["s438", b(27), -10, { dur: 5 * BAR, entra: 0.1, sai: 1 }], ["s363", b(32), -16, { dur: 6.4 * BAR, entra: 0.5, sai: 0.5 }], ["s438", b(38.5), -5, { dur: 3 * BAR, entra: 0.4, sai: 0.8 }], ["s363", b(38.5), -8, { de: 3, dur: 4.4 * BAR, entra: 0.4, sai: 0.3 }], ["s462", b(40), -8, { dur: 2.6, entra: 0.03, sai: 1.4 }],
  ["s615", b(42) + 0.0, 1, {}], ["s615", b(42.25) + 0.02, 1, {}], ["s614", b(42.5) + 0.02, 0, {}], ["s462", b(43), -4, { dur: 5, entra: 0.03, sai: 2.6 }], ["s3022", b(43.5), -4, { de: 8.4, dur: 4.4, entra: 0.04, sai: 2.6 }], ["s438", b(43.5), -10, { dur: 4.4, entra: 0.5, sai: 2.2 }],
];
// música: primeira parte até a árvore acender, meio compasso de silêncio, e o solo entra no "DESPERTE"
const M1 = 1.855, M2 = 61.39, d1 = 26.5 * BAR, d2 = FIM - b(27), fp = (x) => `pow(10,(${x})/20)`, ap = 7 * BAR;
const fx = [
  `[1:a]aresample=${SR},asplit[x][y]`, `[x]atrim=${M1}:${M1 + d1},asetpts=PTS-STARTPTS,volume='if(between(t,${ap},${ap + 1}),${fp(-9)},1)':eval=frame,afade=t=in:d=0.004,afade=t=out:st=${d1 - 0.03}:d=0.03,adelay=${Math.round(D0 * 1000)}:all=1[m1]`, `[y]atrim=${M2}:${M2 + d2},asetpts=PTS-STARTPTS,afade=t=in:d=0.004,afade=t=out:st=${d2 - 3.6}:d=3.3,adelay=${Math.round(b(27) * 1000)}:all=1[m2]`, `[m1][m2]amix=inputs=2:normalize=0:duration=longest,volume=-4dB[mus]`,
  `[2:a]asplit[c1][c2]`, `[c2][3:a]afir=dry=0:wet=1:irnorm=-1:irgain=1,highpass=f=90,volume=-12dB[ver]`, `[c1]lowshelf=f=70:g=-4,volume='if(lt(t,${D0 - 0.02}),${fp(-11)},${fp(-9)})':eval=frame[sc]`, `[sc][ver]amix=inputs=2:normalize=0:duration=first,asplit[ci][ck]`, `[mus][ck]sidechaincompress=threshold=0.2:ratio=2.6:attack=3:release=200[mu]`,
  ...G.map(([, t, v, o], i) => `[${i + 4}:a]aresample=${SR},aformat=channel_layouts=stereo${o.dur ? `,atrim=0:${o.dur},asetpts=PTS-STARTPTS` : ""}${o.filtro ? "," + o.filtro : ""}${o.entra ? `,afade=t=in:d=${o.entra}` : ""}${o.sai ? `,afade=t=out:st=${o.dur - o.sai}:d=${o.sai}` : ""},volume=${v}dB,adelay=${Math.round(t * 1000)}:all=1[g${i}]`),
  `[mu][ci]${G.map((_, i) => `[g${i}]`).join("")}amix=inputs=${G.length + 2}:normalize=0:duration=longest,atrim=0:${FIM},volume=${process.env.GANHO ?? 0}dB,alimiter=limit=0.87:attack=4:release=110:level=disabled,afade=t=out:st=${FIM - 0.5}:d=0.5[out]`,
];
writeFileSync(T + "som/mix.txt", fx.join(";\n"));
const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", video, "-i", S + "m78.mp3", "-i", T + "som/cine.wav", "-i", T + "som/sala.wav", ...G.flatMap(([f, , , o]) => ["-stream_loop", f === "s363" || f === "s438" ? "2" : "0", "-ss", String(o.de ?? 0), "-i", S + f + ".mp3"]), "-filter_complex_script", T + "som/mix.txt", "-map", "0:v", "-map", "[out]", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-t", FIM.toFixed(3), saida], { stdio: "inherit" });
console.log(r.status === 0 ? "ok " + saida : "falhou", "fim", FIM.toFixed(2)); process.exit(r.status ?? 1);
