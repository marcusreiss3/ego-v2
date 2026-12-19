// Início na hospedagem: o bot e a Activity (que também é o site) em dois processos. Quem cair sobe de novo sozinho.
import { spawn } from 'node:child_process';

const filhos = new Map();
let saindo = false;

function subir(nome, espera = 2_000) {
  const inicio = Date.now();
  const p = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', `dist/${nome}.mjs`], { stdio: 'inherit' });
  filhos.set(nome, p);
  p.on('exit', (codigo, sinal) => {
    if (saindo) return;
    // caiu logo depois de subir: espera cada vez mais, até 1 min
    const proxima = Date.now() - inicio > 60_000 ? 2_000 : Math.min(espera * 2, 60_000);
    console.error(`[iniciar] ${nome} parou (${sinal ?? codigo}); sobe de novo em ${proxima / 1000}s`);
    setTimeout(() => subir(nome, proxima), proxima);
  });
}

for (const s of ['SIGTERM', 'SIGINT']) {
  process.on(s, () => {
    saindo = true;
    for (const p of filhos.values()) p.kill(s);
    setTimeout(() => process.exit(0), 3_000).unref();
  });
}
subir('activity');
subir('bot');
