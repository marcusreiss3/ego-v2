// Recorta o verde dos ícones de traço do Codex e grava em img/traco (160 px). Rodar de previas/site.
const s=require("../../apps/bot/node_modules/sharp"),fs=require("fs"),D="../../output/emojis/bruto/lote-tracos/";fs.mkdirSync("img/traco",{recursive:true});
(async()=>{let n=0;for(const f of fs.readdirSync(D).filter(x=>x.endsWith(".png"))){const{data:p,info:i}=await s(D+f).ensureAlpha().raw().toBuffer({resolveWithObject:true});
for(let k=0;k<p.length;k+=4){const m=Math.max(p[k],p[k+2]),e=p[k+1]-m;if(e>24){p[k+3]=Math.min(p[k+3],Math.max(0,255-(e-24)*2.2));p[k+1]=m}}
const b=await s(p,{raw:i}).png().toBuffer();await s(await s(b).trim({threshold:12}).toBuffer()).resize(150,150,{fit:"contain",background:"#0000"}).extend({top:5,bottom:5,left:5,right:5,background:"#0000"}).webp({quality:86}).toFile("img/traco/"+f.replace("traco-","").replace(".png",".webp"));n++}console.log(n,"ícones")})();
