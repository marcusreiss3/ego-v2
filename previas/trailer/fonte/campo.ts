// As arenas do jogo (o mesmo palco da Activity) filmadas por câmeras de cinema: tudo função de t, sem relógio.
import * as THREE from "three";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import { TTFLoader } from "three/addons/loaders/TTFLoader.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import { getMode, type Area } from "@ego/content";
import { createMatch, quickSetup } from "@ego/rules";
import { Stage, cellToWorld } from "/scene.ts";
import { ease, lerp, p, clamp, rnd } from "./motor.js";

let fonte: any;
export async function carregaFonte(url: string) { fonte = new FontLoader().parse(new TTFLoader().parse(await (await fetch(url)).arrayBuffer()) as any); }
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Cam = { de: THREE.Vector3; olha: THREE.Vector3; fov?: number; giro?: number };

/** Letras de concreto em pé no gramado. */
export function letras(txt: string, tam: number, cor: string, lado = "#0b1437") {
  const g = new TextGeometry(txt, { font: fonte, size: tam, depth: tam * 0.28, curveSegments: 5, bevelEnabled: true, bevelSize: tam * 0.018, bevelThickness: tam * 0.03, bevelSegments: 2 } as any);
  g.computeBoundingBox(); const b = g.boundingBox!; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, 0);
  const m = new THREE.Mesh(g, [new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: cor, emissiveIntensity: 0.28, roughness: 0.35 }), new THREE.MeshStandardMaterial({ color: lado, emissive: cor, emissiveIntensity: 0.12, roughness: 0.5 })]);
  m.castShadow = true; m.userData.w = b.max.x - b.min.x; m.userData.h = b.max.y - b.min.y; return m;
}

export class Palco {
  st: any; arena: any; extra = new THREE.Group(); luz = new THREE.PointLight("#7dd3fc", 0, 30);
  rastro: THREE.Mesh[] = []; conf: THREE.InstancedMesh;
  constructor(campo: Area) {
    const d = document.createElement("div"); d.className = "palco"; document.body.append(d);
    this.st = new Stage(d); this.st.renderer.setAnimationLoop(null); this.st.setMode(getMode("5v5"), campo); this.arena = this.st.arena;
    this.st.camera.near = 0.05; this.st.camera.far = 600;
    const s = createMatch(quickSetup("5v5", { seed: "trailer", level: 20, rarity: "epica" }));
    this.st.sync(s, null); for (const t of this.st.tokens.values()) { if (t.label) t.group.remove(t.label); if (t.statusSprite) t.group.remove(t.statusSprite); }
    this.st.activeRing.visible = this.st.activeArrow.visible = false; this.st.ball.scale.setScalar(1.35);
    this.st.setPlacar({ a: "AKUDO", b: "KANAU", corA: "#3b6cff", corB: "#ff4d5e", golsA: 1, golsB: 1, tempo: "2º tempo" });
    this.st.scene.add(this.extra, this.luz);
    for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), new THREE.MeshBasicMaterial({ color: i % 2 ? "#22d3ee" : "#7dd3fc", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); this.rastro.push(m); this.st.scene.add(m); }
    const q = rnd(5), N = 700; this.conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.26), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N); this.conf.visible = false; this.conf.frustumCulled = false;
    const cs = ["#3b6cff", "#22d3ee", "#ffffff", "#f5c542"]; for (let i = 0; i < N; i++) this.conf.setColorAt(i, new THREE.Color(cs[i % 4])); this.conf.userData.s = Array.from({ length: N }, () => [q(), q(), q(), q(), q()]); this.st.scene.add(this.conf);
  }
  tok(id: string) { return this.st.tokens.get(id); }
  poe(id: string, x: number, y: number, dx = 0, alto = 0, tomba = 0) { const t = this.tok(id); if (!t) return; t.group.position.copy(cellToWorld({ x, y } as any)); t.figure.position.y = alto; t.figure.rotation.z = tomba; t.figure.rotation.x = dx; }
  esconde(v: boolean) { for (const t of this.st.tokens.values()) t.group.visible = !v; this.st.ball.visible = !v; }
  bola(f: (t: number) => THREE.Vector3, t: number, forte = 0) {
    const b = f(t); this.st.ball.position.copy(b); this.st.ball.rotation.set(t * 9, t * 4, -t * 14);
    this.rastro.forEach((m, i) => { const k = (i + 1) / this.rastro.length; m.position.copy(f(t - k * 0.32)); m.scale.setScalar(1.05 * (1 - k)); (m.material as any).opacity = forte * 0.5 * (1 - k); });
    this.luz.position.copy(b).setY(b.y + 0.6); this.luz.intensity = forte * 60;
  }
  confete(o: THREE.Vector3, t: number) {
    this.conf.visible = t > 0 && t < 4; if (!this.conf.visible) return; const m = new THREE.Object3D();
    (this.conf.userData.s as number[][]).forEach((s, i) => { const a = s[0] * 6.283, v = 2 + s[1] * 11, up = 7 + s[2] * 9, k = 1 - Math.exp(-t * 1.6); m.position.set(o.x + Math.cos(a) * v * k, Math.max(0.05, o.y + up * k * 1.25 - 2.1 * t * t), o.z + Math.sin(a) * v * k); m.rotation.set(t * (4 + s[3] * 9), t * (3 + s[4] * 8), s[0] * 6); m.scale.setScalar(Math.min(1, t * 8)); m.updateMatrix(); this.conf.setMatrixAt(i, m.matrix); });
    this.conf.instanceMatrix.needsUpdate = true;
  }
  limpa() { this.st.clearMarkers(); this.extra.clear(); this.conf.visible = false; this.rastro.forEach((m) => ((m.material as any).opacity = 0)); this.luz.intensity = 0; }
  filma(t: number, c: Cam, animo = 0): HTMLCanvasElement {
    this.arena.animo = animo; this.arena.tick(t * 1000);
    const cam = this.st.camera as THREE.PerspectiveCamera; cam.fov = c.fov ?? 45; cam.aspect = 16 / 9; cam.up.set(Math.sin(c.giro ?? 0), Math.cos(c.giro ?? 0), 0); cam.position.copy(c.de); cam.lookAt(c.olha); cam.updateProjectionMatrix();
    const yaw = Math.atan2(c.olha.z - c.de.z, c.olha.x - c.de.x); for (const k of this.st.tokens.values()) { k.spin.rotation.y = -yaw - Math.PI / 2; k.tick(t * 1000); }
    this.st.renderer.render(this.st.scene, cam); return this.st.renderer.domElement;
  }
}
/** Caminho suave por pontos. */
export const trilho = (...pts: [number, number, number][]) => { const c = new THREE.CatmullRomCurve3(pts.map((x) => V(...x)), false, "centripetal"); return (k: number) => c.getPoint(clamp(k)); };

// ---------- dado de 20 faces ----------
let dado: { g: THREE.Group; cena: THREE.Scene; cam: THREE.PerspectiveCamera; alvo: THREE.Quaternion } | null = null;
export function d20(t: number, para: number, tela: (c: THREE.Scene, k: THREE.Camera) => HTMLCanvasElement) {
  if (!dado) {
    const geo = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), pos = geo.getAttribute("position"), g = new THREE.Group(); let alvo = new THREE.Quaternion();
    for (let f = 0; f < 20; f++) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, f * 3 + k)), n = f + 1, cv = document.createElement("canvas"); cv.width = cv.height = 256; const x = cv.getContext("2d")!;
      const gr = x.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, n === 20 ? "#ffe89a" : "#2f5cff"); gr.addColorStop(1, n === 20 ? "#e09a12" : "#0b1c66"); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
      x.fillStyle = n === 20 ? "#1a1203" : "#fff"; x.font = "82px Dela"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(n), 128, 168);
      const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
      const gg = new THREE.BufferGeometry().setFromPoints([a, b, c]); gg.setAttribute("uv", new THREE.Float32BufferAttribute([0.5, 1, 0, 0.02, 1, 0.02], 2)); gg.computeVertexNormals();
      g.add(new THREE.Mesh(gg, new THREE.MeshPhysicalMaterial({ map: tx, roughness: 0.22, clearcoat: 1, metalness: 0.1 })));
      g.add(new THREE.LineLoop(gg, new THREE.LineBasicMaterial({ color: n === 20 ? "#fff3c4" : "#22d3ee" })));
      if (n === 20) { const cen = a.clone().add(b).add(c).divideScalar(3), z = cen.clone().normalize(), y = a.clone().sub(cen).normalize(), xx = y.clone().cross(z); alvo = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, y, z)).invert(); }
    }
    const cena = new THREE.Scene(); cena.add(g, new THREE.AmbientLight("#ffffff", 1.6)); const l = new THREE.DirectionalLight("#ffffff", 3); l.position.set(2, 3, 5); const l2 = new THREE.PointLight("#22d3ee", 30); l2.position.set(-3, -1, 2); cena.add(l, l2);
    const cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.1, 50); cam.position.z = 6; dado = { g, cena, cam, alvo };
  }
  const k = ease.out(p(t, 0, para)), v = (1 - k) * 15; dado.g.quaternion.copy(dado.alvo).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(v * 1.1, v * 1.7, v * 0.5)));
  const bate = Math.exp(-Math.max(0, t - para) * 9) * (t > para ? 1 : 0); dado.g.position.set(lerp(3.6, 0, k), 0.1 + Math.abs(Math.cos(k * Math.PI * 2.5)) * (1 - k) * 1.7, 0); dado.g.scale.setScalar(lerp(0.55, 1.05, k) * (1 + bate * 0.28));
  return tela(dado.cena, dado.cam);
}
