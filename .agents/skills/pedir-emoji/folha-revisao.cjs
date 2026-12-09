// Monta a folha de revisao: cada icone grande, em 64 px e em 32 px, no fundo do Discord.
// uso, da raiz do projeto: node folha-revisao.cjs <saida.png> <a.png> <b.png> ...
const path = require("path");
const sharp = require(require.resolve("sharp", { paths: [process.cwd()] }));

const [, , SAIDA, ...ARQS] = process.argv;
if (!SAIDA || !ARQS.length) {
  console.error("uso: node folha-revisao.cjs <saida.png> <a.png> <b.png> ...");
  process.exit(1);
}

(async () => {
  const comp = [];
  for (let i = 0; i < ARQS.length; i++) {
    const x = 20 + i * 340;
    const tamanho = async (lado) => sharp(ARQS[i]).resize(lado, lado, { fit: "contain", background: "#0000" }).png().toBuffer();
    comp.push({ input: await tamanho(320), left: x, top: 20 });
    comp.push({ input: await tamanho(64), left: x + 60, top: 360 });
    comp.push({ input: await tamanho(32), left: x + 160, top: 376 });
  }
  await sharp({ create: { width: 40 + ARQS.length * 340, height: 450, channels: 4, background: "#313338" } })
    .composite(comp)
    .png()
    .toFile(SAIDA);
  console.log(path.resolve(SAIDA), "->", ARQS.length);
})();
