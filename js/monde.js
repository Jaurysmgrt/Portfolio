// ═══════════════════════════════════════════════════════════════════════
// L'APPARTEMENT — chez Jaurys Maigret, le soir
//
// On n'y marche pas : on fait defiler, et la camera glisse sur un rail,
// comme un travelling de cinema, un arret par geste. Un appart chaud, esprit
// 70s : le salon, le studio photo, l'alcove de montage, l'entree.
// Objets : Poly Haven, Sketchfab (voir modeles/CREDITS.md).
// ═══════════════════════════════════════════════════════════════════════
import * as THREE from '../vendor/three.module.min.js';
import { RoomEnvironment } from '../vendor/addons/environments/RoomEnvironment.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';
import { ShaderPass } from '../vendor/addons/postprocessing/ShaderPass.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';
import { Reflector } from '../vendor/addons/objects/Reflector.js';
import { GTAOPass } from '../vendor/addons/postprocessing/GTAOPass.js';
import { mergeGeometries } from '../vendor/addons/utils/BufferGeometryUtils.js';

const ROUGE = 0xd42a1b;
const DEMI = 3;          // demi-largeur de l'appartement
const HAUT = 3.3;        // hauteur sous plafond
const MAIL = 'maigretjaurys8@gmail.com';
const TEL = '06 09 97 74 01';

// le son, s'il est demande : synthetise, jamais charge
let SON = null;
function bruitage(nom) { if (SON && SON.estActif() && SON.son[nom]) SON.son[nom](); }

export async function demarrer(opts = {}) {
  const cv = document.getElementById('veine');
  // ── le chargement : on suit chaque etape, et on ne montre rien tant que
  // tout n'est pas pret (polices, images, mobilier, materiaux compiles) ──
  const signaler = opts.progres || (() => {});
  const suivi = { polices: 0, lieu: 0, oeuvres: [0, 0], meubles: [0, 0], image: 0 };
  const attentes = [];
  function maj() {
    const fr = ([a, b]) => b ? a / b : 0;
    const p = suivi.polices * 0.08 + suivi.lieu * 0.12 + fr(suivi.oeuvres) * 0.3 + fr(suivi.meubles) * 0.35 + suivi.image * 0.15;
    signaler(Math.min(1, p), {
      lieu: suivi.polices && suivi.lieu ? 1 : 0,
      oeuvres: suivi.oeuvres[1] && suivi.oeuvres[0] >= suivi.oeuvres[1] ? 1 : 0, oeuvresN: suivi.oeuvres,
      meubles: suivi.meubles[1] && suivi.meubles[0] >= suivi.meubles[1] ? 1 : 0, meublesN: suivi.meubles,
      image: suivi.image >= 1 ? 1 : 0 });
  }
  const delai = ms => new Promise(r => setTimeout(r, ms));
  // les textes peints dans la scene (cartels, ecrans, affiche) attendent leurs polices
  await Promise.race([Promise.all(['400 40px Anton', '500 20px "IBM Plex Mono"', '400 20px "IBM Plex Sans"', '600 20px "IBM Plex Sans"']
    .map(f => document.fonts.load(f).catch(() => {}))), delai(5000)]);
  suivi.polices = 1; maj();
  const PETIT = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
  const TACTILE = matchMedia('(pointer:coarse)').matches;

  // ── le son ──
  (function brancherSon() {
    const btn = document.getElementById('son');
    if (!btn) return;
    let on = false;
    const etat = v => { on = v; btn.setAttribute('aria-pressed', v ? 'true' : 'false');
      try { localStorage.setItem('jm-son', v ? '1' : '0'); } catch (e) {} };
    const charger = () => import('./son.js?v=10').then(m => { SON = m; m.allumer(); etat(true); m.son.tension(); });
    btn.addEventListener('click', () => {
      if (!SON) return charger();
      if (on) { SON.eteindre(); etat(false); } else { SON.allumer(); etat(true); SON.son.tic(); }
    });
    let voulu = false;
    try { voulu = localStorage.getItem('jm-son') === '1'; } catch (e) {}
    if (voulu) {
      const reveil = () => { document.removeEventListener('pointerdown', reveil);
        document.removeEventListener('keydown', reveil);
        import('./son.js?v=10').then(m => { SON = m; m.allumer(); etat(true); }); };
      document.addEventListener('pointerdown', reveil, { once: true });
      document.addEventListener('keydown', reveil, { once: true });
    }
  })();

  // ── l'atelier bat avec la musique : le neon et les ampoules respirent ──
  let pouls = 0;
  (function () {
    const racine = document.documentElement;
    const barres = document.querySelectorAll('#son .son-onde i');
    let dernier = 0;
    const sobre = matchMedia('(prefers-reduced-motion:reduce)').matches;
    addEventListener('jm-temps', e => {
      dernier = Date.now(); racine.classList.add('musique');
      if (sobre) return;
      const fort = e.detail.temps === 0;
      pouls = fort ? 1 : 0.6;
      barres.forEach((i, k) => {
        i.style.transition = 'none'; i.style.height = (4 + Math.random() * (fort ? 7 : 5) + (k === 1 || k === 2 ? 2 : 0)) + 'px';
        requestAnimationFrame(() => requestAnimationFrame(() => { i.style.transition = 'height .5s cubic-bezier(.2,.8,.3,1)'; i.style.height = '3px'; }));
      });
    });
    setInterval(() => { if (Date.now() - dernier > 1600) racine.classList.remove('musique'); }, 800);
  })();

  // ═══════════ le rendu ═══════════
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  let densite = Math.min(devicePixelRatio || 1, PETIT ? 1.5 : 1.5);
  renderer.setPixelRatio(densite);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = !PETIT;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;           // rien ne bouge : les ombres sont calculees une fois
  const majOmbres = () => { renderer.shadowMap.needsUpdate = true; };

  const monde = new THREE.Scene();
  monde.background = new THREE.Color(0x030304);
  const cam = new THREE.PerspectiveCamera(PETIT ? 62 : 52, 1, 0.05, 200);
  const pmrem = new THREE.PMREMGenerator(renderer);
  monde.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  monde.environmentIntensity = 0.18;

  // les neons et les ampoules diffusent leur lumiere dans l'image (ordinateur)
  let composer = null, bloom = null, pellicule = null, passeAO = null;
  if (!PETIT) {
    // un rendu anticrenele, et l'occlusion ambiante : les ombres de contact des angles et des objets
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: (devicePixelRatio || 1) > 1.25 ? 2 : 4 }));
    composer.addPass(new RenderPass(monde, cam));
    const ao = new GTAOPass(monde, cam, innerWidth, innerHeight);
    ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 8 });
    const aoTaille = ao.setSize.bind(ao); ao.setSize = (w, h) => aoTaille(Math.ceil(w / 2), Math.ceil(h / 2));   // l'occlusion en demi-resolution : invisible, deux fois moins chere
    ao.blendIntensity = 0.35; composer.addPass(ao); passeAO = ao; ao.enabled = false;   // la lumiere de l'appartement est deja peinte : pas d'occlusion en plus
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.55, 0.88);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    // la pellicule : grain, vignettage, un soupcon d'aberration de l'objectif sur les bords
    pellicule = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, t: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float t; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec2 d = vUv - 0.5; float r = dot(d, d);
          vec2 o = d * r * 0.012;
          vec3 c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
          c *= 1.0 - smoothstep(0.18, 0.7, r) * 0.22;
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c += (h(gl_FragCoord.xy + fract(t) * 91.7) - 0.5) * (0.055 - l * 0.03);
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    composer.addPass(pellicule);
  }

  // ═══════════ les donnees ═══════════
  const pieces = await fetch('data/pieces.json').then(r => r.json());
  // les videos sont lues dans le site lui-meme : une seule source
  let videos = [];
  try {
    const html = await fetch('index.html').then(r => r.text());
    const doc = new DOMParser().parseFromString(html, 'text/html');
    videos = [...doc.querySelectorAll('.gal-video')].map(v => ({
      titre: v.dataset.title || '', cat: (v.dataset.cat || '').replace(/&middot;/g, '·'), desc: v.dataset.desc || '',
      vsrc: v.dataset.vsrc || '', poster: v.dataset.poster || '' }));
  } catch (e) {}

  // ═══════════ les matieres, peintes ici ═══════════
  function toile(w, h, peindre, lin) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    peindre(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (!lin) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  function bruitFractal(w, h, octaves, graine) {
    const out = new Float32Array(w * h);
    let amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) {
      const cell = Math.max(2, Math.floor(w / Math.pow(2, o + 2)));
      const gw = Math.ceil(w / cell) + 2;
      const grille = new Float32Array(gw * (Math.ceil(h / cell) + 2));
      for (let k = 0; k < grille.length; k++) { const x = Math.sin((k + 1) * (graine + o * 13.37) * 12.9898) * 43758.5453; grille[k] = x - Math.floor(x); }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy);
        const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = grille[y0 * gw + x0], b = grille[y0 * gw + x0 + 1], c = grille[(y0 + 1) * gw + x0], d = grille[(y0 + 1) * gw + x0 + 1];
        out[y * w + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
      total += amp; amp *= 0.55;
    }
    for (let k = 0; k < out.length; k++) out[k] /= total;
    return out;
  }
  function texPixels(w, h, peindre, lin, apres) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); const img = g.createImageData(w, h);
    peindre(img.data, w, h); g.putImageData(img, 0, 0);
    if (apres) apres(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (!lin) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  const hasard = k => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  // des rayures fines, tracees au hasard (sol, metal, plastique)
  function rayures(g, w, n, couleur, graine) {
    g.strokeStyle = couleur; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const x = hasard(graine + i) * w, y = hasard(graine + i * 3.1) * w, a = hasard(graine + i * 7.7) * Math.PI, l = (0.02 + hasard(i * 1.3 + graine) * 0.12) * w;
      g.lineWidth = 0.5 + hasard(i * 9.1) * (w / 700); g.globalAlpha = 0.25 + hasard(i * 4.4) * 0.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + l * 0.08, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // le beton cire du sol : joints de sciage, taches, rayures, brillance irreguliere
  const RES = PETIT ? 512 : 1024;
  const nB = bruitFractal(RES, RES, 7, 3.1);
  const nM = bruitFractal(RES, RES, 7, 9.3);
  const Q = RES / 512;
  const tache = (x, y) => nM[y * RES + (RES - 1 - x)];        // un bruit decorrele du grain
  // le noyer du bureau : lames, cernes, pores
  const texBois = texPixels(1024, 256, (d, w, h) => {
    for (let k = 0; k < w * h; k++) { const x = k % w, y = (k / w) | 0, lame = (y / 64) | 0;
      const o = hasard(lame * 7.1) * 40, fy = y + o + nB[((y * 3) % RES) * RES + (x % RES)] * 10;
      const cerne = Math.pow(Math.sin(fy * 0.21 + Math.sin(x * 0.006 + lame) * 4 + nB[(y % RES) * RES + ((x * 2) % RES)] * 5) * 0.5 + 0.5, 3);
      let v = 0.7 + cerne * 0.13 + nB[k % nB.length] * 0.2 + (hasard(k) > 0.97 ? -0.12 : 0);
      v *= 0.88 + hasard(lame * 2.9) * 0.2;
      if (y % 64 < 1) v *= 0.45;
      d[k * 4] = 104 * v; d[k * 4 + 1] = 74 * v; d[k * 4 + 2] = 52 * v; d[k * 4 + 3] = 255; }
  });
  const texBoisR = texPixels(512, 128, (d, w, h) => {
    for (let k = 0; k < w * h; k++) { const v = 120 + nB[k % nB.length] * 80 + hasard(k) * 20; d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v; d[k * 4 + 3] = 255; }
  }, true, (g, w) => rayures(g, w, 30, 'rgba(255,255,255,1)', 8.8));
  // le grain de toute chose : un rien de relief et de brillance irreguliere
  const texGrainR = texPixels(256, 256, (d, w) => {
    for (let k = 0; k < w * w; k++) { const v = 200 + nB[k * 3 % nB.length] * 45 + hasard(k) * 10; d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v; d[k * 4 + 3] = 255; }
  }, true, (g, w) => rayures(g, w, 25, 'rgba(255,255,255,1)', 2.5));
  const texGrainB = texPixels(256, 256, (d, w) => {
    for (let k = 0; k < w * w; k++) { const v = 128 + (hasard(k * 2.3) - 0.5) * 50 + (nM[k * 5 % nM.length] - 0.5) * 60; d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v; d[k * 4 + 3] = 255; }
  }, true);
  // le metal brosse
  const texBrosse = texPixels(256, 256, (d, w) => {
    for (let k = 0; k < w * w; k++) { const y = (k / w) | 0; const v = 150 + hasard(y * 1.7) * 60 + hasard(k) * 25 + nB[k % nB.length] * 30; d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v; d[k * 4 + 3] = 255; }
  }, true, (g, w) => rayures(g, w, 40, 'rgba(255,255,255,1)', 6.6));
  const texToileB = texPixels(256, 256, (d, w) => {
    for (let k = 0; k < w * w; k++) { const x = k % w, y = (k / w) | 0;
      const v = 128 + Math.sin(x * Math.PI / 2) * Math.sin(y * Math.PI / 2) * 70 + (hasard(k) - 0.5) * 30; d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v; d[k * 4 + 3] = 255; }
  }, true);
  texToileB.repeat.set(5, 5);
  const texHalo = toile(256, 256, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  const additif = (map, color, opacity) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  // chaque matiere recoit un grain : metal brosse pour le metal, micro-relief pour le reste
  texGrainR.repeat.set(2, 2); texGrainB.repeat.set(2, 2); texBrosse.repeat.set(1, 3);
  const mat = (color, roughness = 0.8, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness, metalness,
    roughnessMap: metalness > 0.5 ? texBrosse : texGrainR, bumpMap: texGrainB, bumpScale: metalness > 0.5 ? 0.15 : 0.35 }, extra));
  const acier = mat(0x1d1e21, 0.35, 0.85);
  const noirMat = mat(0x0b0b0c, 0.6, 0.2);
  function boite(w, h, d, m, x, y, z, parent) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; (parent || monde).add(b); return b; }

  // ═══════════ l'appartement ═══════════
  // Un appart chaud, esprit 70s, le soir : le salon (mur de lattes, canape
  // vert, vinyles, GTA VI), le studio photo derriere sa verriere (un shooting
  // VOSS), l'alcove de montage (trois ecrans, mood board), l'entree (PSG x Jordan).
  const HAUT = 2.9, LX = 5, LZ = 4;                 // x de -5 a 5, z de -4 a 4
  const OEIL = 1.6;
  const matLaiton = mat(0xc9a36a, 0.3, 1);
  const matNoir = mat(0x0d0d0f, 0.55, 0.6);

  // ── la lumiere : la penombre du soir, et des flaques orange ──
  monde.add(new THREE.AmbientLight(0x6b5d55, 0.3));
  monde.add(new THREE.HemisphereLight(0x8a7f9a, 0x2a1a10, 0.14));
  monde.environmentIntensity = 0.18;
  renderer.toneMappingExposure = 1.0;
  const lumieres = [];
  function lampeChaude(x, y, z, i, d, c) { const l = new THREE.PointLight(c || 0xff9a4a, i, d || 5, 2); l.position.set(x, y, z); monde.add(l); lumieres.push({ l, i }); return l; }
  function spotTableau(x, y, z, cx, cy, cz, i) { if (PETIT) return null; const sp = new THREE.SpotLight(0xffd2a0, i || 6, 4.5, 0.42, 0.75, 1.5); sp.position.set(x, y, z); sp.target.position.set(cx, cy, cz); monde.add(sp); monde.add(sp.target); return sp; }

  // ═══════════ les objets cliquables ═══════════
  const cliquables = [];
  function cliquable(mesh, nom, cat, faire) { mesh.userData.clic = { nom, cat, faire }; cliquables.push(mesh); }
  const chargeur = new THREE.TextureLoader();
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  function texture(src, fait, lin) {
    suivi.oeuvres[1]++; maj();
    let fin; attentes.push(new Promise(ok => { fin = ok; }));
    const t = chargeur.load(src, () => { suivi.oeuvres[0]++; maj(); fin(); if (fait) fait(t); }, undefined, () => { suivi.oeuvres[0]++; maj(); fin(); });
    if (!lin) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }
  const oeuvres = [];
  function oeuvre(p, mesh) { const id = oeuvres.length; oeuvres.push({ p, mesh }); mesh.userData.oeuvre = id;
    cliquable(mesh, p.titre, p.cat, () => ouvrirFiche(id)); return id; }
  const matOmbre = new THREE.MeshBasicMaterial({ map: texHalo, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
  function ombreSol(x, z, w, d, op, y) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matOmbre.clone()); o.material.opacity = op || 0.5;
    o.rotation.x = -Math.PI / 2; o.position.set(x, (y || 0) + 0.006, z); monde.add(o); return o; }

  // ═══════════ les modeles ═══════════
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const modeles = {}, chargements = [];
  function modele(nom) {
    return modeles[nom] || (modeles[nom] = gltf.loadAsync('modeles/' + nom + '.glb').then(g => {
      const lum = []; g.scene.traverse(o => { if (o.isLight) lum.push(o); if (o.isMesh) { o.castShadow = !PETIT; o.receiveShadow = true; } });
      g.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) {
        if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = 0.28; m.roughness = Math.min(m.roughness, 0.08); m.depthWrite = false; m.thickness = 0; }
        if (m.diffuseTransmission) m.diffuseTransmission = 0; } });
      lum.forEach(l => l.removeFromParent()); return g.scene; }));
  }
  function poser(nom, x, y, z, ry, ech, apres) {
    const pr = modele(nom).then(sc => { const o = sc.clone(true); o.position.set(x, y, z); o.rotation.y = ry || 0; o.scale.setScalar(ech || 1);
      monde.add(o); if (apres) apres(o); majOmbres(); return o; }).catch(e => { console.warn('modele', nom, e && e.message); return null; });
    suivi.meubles[1]++; maj(); pr.then(() => { suivi.meubles[0]++; maj(); });
    chargements.push(pr); return pr;
  }
  // a la taille reelle : hauteur, ou plus grande largeur, en metres ; on le pose au sol (ou sur y)
  const aTaille = (o, { h, w }) => { o.scale.setScalar(1); o.updateMatrixWorld(true); const t = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    o.scale.setScalar(h ? h / t.y : w / Math.max(t.x, t.z)); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o); o.position.y += o.position.y - b.min.y; o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };
  // une matiere refaite : couleur, rugosite, un peu de velours
  const teinter = (o, couleur, rug, velours) => o.traverse(m => { if (!m.isMesh) return; m.material = m.material.clone(); m.material.color = new THREE.Color(couleur); m.material.map = null;
    m.material.roughness = rug; if (velours && 'sheen' in m.material) { m.material.sheen = 1; m.material.sheenColor = new THREE.Color(couleur).offsetHSL(0, 0, 0.18); m.material.sheenRoughness = 0.6; } m.material.needsUpdate = true; });

  // ═══════════ les cadres : noir mat, passe-partout blanc ═══════════
  const matCadre = mat(0x111113, 0.55, 0.15);
  const matPP = new THREE.MeshStandardMaterial({ color: 0xf3f0e9, roughness: 0.95 });
  const matVerre = new THREE.MeshPhysicalMaterial({ color: 0x0b0b0c, roughness: 0.05, transparent: true, opacity: 0.07, depthWrite: false });
  function mur(x, z, ry) { const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = ry; monde.add(G); return G; }
  function cadre(G, u, v, p, hMax, wMax, opts = {}) {
    let h = hMax, w = h * p.w / p.h; if (w > wMax) { w = wMax; h = w * p.h / p.w; }
    const pp = opts.sansPP ? 0 : Math.min(w, h) * 0.1, bord = opts.bord || 0.024;
    const F = new THREE.Group(); F.position.set(u, v, 0.004); G.add(F);
    const W = w + pp * 2, H = h + pp * 2;
    const om = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.16, H + 0.2), matOmbre.clone()); om.material.opacity = 0.42; om.position.set(0.015, -0.035, 0.001); F.add(om);
    for (const [cu, cv, ww, hh] of [[0, H / 2 + bord / 2, W + bord * 2, bord], [0, -H / 2 - bord / 2, W + bord * 2, bord], [-W / 2 - bord / 2, 0, bord, H], [W / 2 + bord / 2, 0, bord, H]])
      boite(ww, hh, 0.035, matCadre, cu, cv, 0.0185, F);
    if (pp) { const fond = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matPP); fond.position.z = 0.006; F.add(fond); }
    const img = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: p.src ? texture(p.src) : null, roughness: 0.6 })); img.position.z = 0.0075; F.add(img);
    const vt = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matVerre); vt.position.z = 0.03; F.add(vt);
    if (opts.spot !== false) { G.updateMatrixWorld(true); const o = new THREE.Vector3(0, H / 2 + 0.9, 1.1).applyMatrix4(F.matrixWorld), c = new THREE.Vector3(0, 0, 0).applyMatrix4(F.matrixWorld);
      o.y = HAUT - 0.12; spotTableau(o.x, o.y, o.z, c.x, c.y, c.z, opts.spot || 6); }
    return img;
  }

  // ═══════════ les donnees ═══════════
  const prim = g => pieces.find(p => p.groupe === g && !p.secondaire);
  const autos = pieces.filter(p => !p.groupe && !/nuit-/.test(p.src));
  const nuits = pieces.filter(p => /nuit-/.test(p.src));
  const MAILTO = () => { location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Alternance en direction artistique'); };

  // ═══════════ le volume : enduit blanc casse, parquet en chevrons, lattes de noyer ═══════════
  const tx = (n, rep, lin) => { const t = texture('textures/loft/' + n + '.webp', null, lin); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); return t; };
  const matEnduit = (rx, ry, teinte) => new THREE.MeshStandardMaterial({ map: tx('painted_plaster_wall_diff', [rx, ry]), normalMap: tx('painted_plaster_wall_nor', [rx, ry], true), normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: tx('painted_plaster_wall_rough', [rx, ry], true), roughness: 1, color: new THREE.Color(teinte || 0xf3e2cc).multiplyScalar(1.25) });
  const XS0 = 1.2;
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(LX * 2, LZ * 2), new THREE.MeshStandardMaterial({ map: tx('herringbone_parquet_diff', [4, 3.2]), normalMap: tx('herringbone_parquet_nor', [4, 3.2], true),
    roughnessMap: tx('herringbone_parquet_rough', [4, 3.2], true), roughness: 1, color: 0xc59a72 }));
  sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; monde.add(sol);
  function cloison(x0, z0, x1, z1, teinte, trous) {
    // un mur droit, avec ses eventuelles ouvertures [debut, fin] le long du mur (hauteur de porte 2.15)
    const L = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(-(z1 - z0), x1 - x0), G = new THREE.Group(); G.position.set(x0, 0, z0); G.rotation.y = ang; monde.add(G);
    const morceaux = []; let u = 0; for (const [a, b] of (trous || []).concat([[L, L]])) { if (a > u) morceaux.push([u, a, 0, HAUT]); if (b > a) morceaux.push([a, b, 2.15, HAUT]); u = b; }
    for (const [a, b, y0, y1] of morceaux) { const w = b - a, h = y1 - y0; for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matEnduit(w / 2.4, h / 2.4, teinte)); m.position.set(a + w / 2, y0 + h / 2, s * 0.05); if (s < 0) m.rotation.y = Math.PI; m.receiveShadow = true; G.add(m); } }
    return G; }
  cloison(-LX, -LZ, XS0, -LZ); cloison(XS0, -LZ, LX, -LZ, 0xf7f3ee); cloison(LX, LZ, -LX, LZ, null, [[1.55, 2.5], [6.2, 9.3]]); cloison(-LX, LZ, -LX, -LZ); cloison(LX, -LZ, LX, LZ, 0xf5f0ea);
  const plafond = new THREE.Mesh(new THREE.PlaneGeometry(LX * 2, LZ * 2), new THREE.MeshStandardMaterial({ color: 0xe9dccb, roughness: 1 })); plafond.rotation.x = Math.PI / 2; plafond.position.y = HAUT; monde.add(plafond);
  // la cloison du studio photo (pleine cote salon) et sa verriere d'atelier (cote entree)
  cloison(1.2, -LZ, 1.2, 0.4, 0xf7f3ee);
  const XS = 1.2, ZS = 0.4;
  for (let x = XS; x <= LX + 0.01; x += 0.475) boite(0.04, HAUT, 0.05, matNoir, x, HAUT / 2, ZS);
  for (const y of [0.04, 1.0, 2.15, HAUT - 0.03]) boite(LX - XS, 0.04, 0.05, matNoir, (XS + LX) / 2, y, ZS);
  const vitre = new THREE.Mesh(new THREE.PlaneGeometry(LX - XS, HAUT), new THREE.MeshPhysicalMaterial({ color: 0x9aa4ad, roughness: 0.04, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
  vitre.position.set((XS + LX) / 2, HAUT / 2, ZS); monde.add(vitre);
  const PORTE = 3.15;                                                   // la porte de la verriere, en x
  // plinthes
  const plinthe = (w, x, z, ry) => { const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, 0.016), mat(0xe8dccb, 0.7)); p.position.set(x, 0.045, z); p.rotation.y = ry; monde.add(p); };
  plinthe(LX * 2, 0, -LZ + 0.06, 0); plinthe(LZ * 2, -LX + 0.06, 0, Math.PI / 2); plinthe(LZ * 2, LX - 0.06, 0, Math.PI / 2); plinthe(LX * 2, 0, LZ - 0.06, 0);
  // les fenetres de l'alcove et de l'entree : Paris le soir
  const texVille = toile(2048, 1100, (g, w, h) => {
    const ciel = g.createLinearGradient(0, 0, 0, h); ciel.addColorStop(0, '#0a0c1c'); ciel.addColorStop(0.45, '#1d1d3a'); ciel.addColorStop(0.7, '#5a3340'); ciel.addColorStop(1, '#1a1015');
    g.fillStyle = ciel; g.fillRect(0, 0, w, h);
    g.fillStyle = '#0b0a10'; g.beginPath(); g.moveTo(0, h); let x = 0; while (x < w) { const hh = h * (0.6 + Math.random() * 0.14); g.lineTo(x, hh); x += 50 + Math.random() * 140; g.lineTo(x, hh); } g.lineTo(w, h); g.fill();
    const t2 = w * 0.6, ty = h * 0.3; g.strokeStyle = 'rgba(214,160,80,.75)'; g.lineWidth = 2.5; g.shadowColor = '#ffbf55'; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(t2 - 55, h * 0.66); g.quadraticCurveTo(t2 - 16, h * 0.5, t2, ty); g.quadraticCurveTo(t2 + 16, h * 0.5, t2 + 55, h * 0.66); g.stroke();
    for (const k of [0.45, 0.56, 0.62]) { const yy = h * k, d = (yy - ty) / (h * 0.66 - ty) * 52; g.beginPath(); g.moveTo(t2 - d, yy); g.lineTo(t2 + d, yy); g.stroke(); }
    g.shadowBlur = 0;
    for (let k = 0; k < 520; k++) { const bx = Math.random() * w, by = h * (0.58 + Math.random() * 0.42), r = 3 + Math.random() * 26, chaud = Math.random() < 0.8;
      const gr = g.createRadialGradient(bx, by, 0, bx, by, r); gr.addColorStop(0, chaud ? 'rgba(255,186,105,.5)' : 'rgba(165,195,255,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(bx - r, by - r, r * 2, r * 2); } });
  const ville = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshBasicMaterial({ map: texVille, toneMapped: false })); ville.material.color.setScalar(0.8);
  ville.position.set(-1, 2.0, LZ + 2.5); ville.rotation.y = Math.PI; monde.add(ville);
  // les montants des fenetres (deux baies : alcove x -3.8..-0.7, entree x 3.45..... la porte d'entree x 2.5..3.45 est opaque)
  for (const [a, b] of [[-4.3, -0.7]]) { for (let x = a; x <= b + 0.01; x += (b - a) / 3) boite(0.05, 2.15, 0.06, matNoir, x, 1.075, LZ); boite(b - a, 0.05, 0.06, matNoir, (a + b) / 2, 1.2, LZ); boite(b - a, 0.06, 0.06, matNoir, (a + b) / 2, 2.15, LZ); }
  // (une seule baie vitree : la seconde ouverture est la porte d'entree)
  const porteE = boite(0.95, 2.13, 0.05, mat(0x2b1f18, 0.6), -LX + 6.2 + 0.475 + 0, 1.07, LZ - 0.01); porteE.position.x = 3.0; porteE.scale.x = 1;
  lampeChaude(-2.5, 1.8, LZ - 0.7, 0.35, 4, 0x8aa0e0);

  // ═══════════ le salon : le mur de lattes, la tele, les vinyles ═══════════
  const xTV = -1.9;
  // le mur de lattes de noyer derriere la tele
  { const g = new THREE.Group(); g.position.set(xTV, 0, -LZ + 0.06); monde.add(g);
    const mn = new THREE.MeshStandardMaterial({ map: tx('american_walnut_veneer_diff', [0.2, 2]), normalMap: tx('american_walnut_veneer_nor', [0.2, 2], true), roughnessMap: tx('american_walnut_veneer_rough', [0.2, 2], true), roughness: 1, color: 0xb4825a });
    boite(2.3, HAUT, 0.02, mat(0x171110, 0.9), 0, HAUT / 2, -0.01, g);
    for (let k = 0; k < 30; k++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.045, HAUT - 0.02, 0.035), mn); l.position.set(-1.12 + k * 0.077, HAUT / 2, 0.02); l.castShadow = true; l.receiveShadow = true; g.add(l); } }
  poser('Enfilade', xTV, 0, -LZ + 0.32, Math.PI / 2, 0.001, o => aTaille(o, { w: 1.9 }));
  ombreSol(xTV, -LZ + 0.4, 2.4, 1, 0.55);
  const yMeuble = 0.62;
  const tvS = new THREE.Group(); tvS.position.set(xTV, 1.42, -LZ + 0.12); monde.add(tvS);
  boite(1.5, 0.86, 0.035, mat(0x060607, 0.3, 0.4), 0, 0, 0, tvS);
  const ecranJeu = toile(1280, 720, (g, W, H) => { g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H); });
  const matJeu = new THREE.MeshBasicMaterial({ map: ecranJeu, toneMapped: false }); matJeu.color.setScalar(0.92);
  const ecranS = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.82), matJeu); ecranS.position.z = 0.019; tvS.add(ecranS);
  const lueurTV = new THREE.PointLight(0x7f9fff, 0.9, 3.5, 2); lueurTV.position.set(xTV, 1.3, -LZ + 0.9); monde.add(lueurTV);
  let imCouv = null, nJeu = 0;
  function peindreJeu() { const c = ecranJeu.image, g = c.getContext('2d'), W = c.width, H = c.height; g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
    if (imCouv) { g.filter = 'blur(28px) saturate(1.3) brightness(.5)'; g.drawImage(imCouv, -60, -H * 0.55, W + 120, (W + 120) * imCouv.height / imCouv.width); g.filter = 'none';
      const hh = H * 0.86, ww = hh * imCouv.width / imCouv.height; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 40; g.drawImage(imCouv, (W - ww) / 2, H * 0.05, ww, hh); g.shadowBlur = 0; }
    g.textAlign = 'center'; g.font = '600 30px "IBM Plex Sans", sans-serif'; g.fillStyle = 'rgba(255,255,255,' + (0.55 + 0.4 * (nJeu % 2)) + ')'; g.fillText('Appuyez sur ✕', W / 2, H - 24); ecranJeu.needsUpdate = true; }
  { const ic = new Image(); ic.onload = () => { imCouv = ic; peindreJeu(); }; ic.src = 'images/appart/gta-vi.webp'; peindreJeu(); }
  cliquable(ecranS, 'GTA VI', 'Le jeu du moment', () => { nJeu++; peindreJeu(); bruitage('touche'); });
  poser('PS5', xTV - 0.75, yMeuble, -LZ + 0.3, 0, 1, o => aTaille(o, { h: 0.39 }));
  const boitier = (src, x, z, ry) => { const t = toile(256, 320, (g, w, h) => { g.fillStyle = '#1b3fae'; g.fillRect(0, 0, w, h); });
    const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'); g.drawImage(im, 0, 34, 256, 286); g.fillStyle = '#1b3fae'; g.fillRect(0, 0, 256, 34); g.fillStyle = '#fff'; g.font = '600 18px "IBM Plex Sans", sans-serif'; g.fillText('PS5', 14, 24); t.needsUpdate = true; }; im.src = src;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.17, 0.014), [mat(0x1b3fae, 0.4), mat(0x1b3fae, 0.4), mat(0xffffff, 0.4), mat(0xffffff, 0.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.3 }), mat(0x111111, 0.5)]);
    b.position.set(x, yMeuble + 0.085, z); b.rotation.set(-0.14, ry, 0); b.castShadow = true; monde.add(b); return b; };
  cliquable(boitier('images/appart/gta-vi.webp', xTV + 0.62, -LZ + 0.33, -0.15), 'GTA VI', 'Le jeu du moment', () => { nJeu++; peindreJeu(); bruitage('touche'); });
  // le meuble a vinyles : la platine, les disques, une lampe champignon
  const xVin = 0.25;
  poser('steel_frame_shelves_03', xVin, 0, -LZ + 0.3, 0, 1, o => aTaille(o, { h: 1.35 }));
  poser('Vinyles', xVin - 0.15, 0.02, -LZ + 0.3, 0.15, 1, o => aTaille(o, { h: 0.33 }));
  poser('Platine', xVin, 1.35, -LZ + 0.3, -0.1, 1, o => aTaille(o, { w: 0.44 }));
  // ses campagnes, en pochettes de disques posees sur le meuble et au mur au-dessus
  const idsPochettes = [];
  const pochette = (p, x, y, z, rx, ry) => { const t = toile(512, 512, (g, w, h) => { g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, w, h); });
    const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'), s = Math.min(512 / im.width, 512 / im.height); g.drawImage(im, (512 - im.width * s) / 2, (512 - im.height * s) / 2, im.width * s, im.height * s); t.needsUpdate = true; }; im.src = p.src;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.31, 0.005), [mat(0x111111, 0.5), mat(0x111111, 0.5), mat(0x111111, 0.5), mat(0x111111, 0.5), new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 }), mat(0x111111, 0.5)]);
    m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, 0); m.castShadow = true; monde.add(m); idsPochettes.push(oeuvre(Object.assign({}, p), m)); return m; };
  const rangs = [[prim('voss'), prim('uber'), pieces.find(p => /five-guys-hiver/.test(p.src))], [pieces.find(p => /voss-rue/.test(p.src)), pieces.find(p => /five-guys-partage/.test(p.src)), pieces.find(p => /uber-mexico/.test(p.src))]];
  rangs.forEach((r, j) => { boite(1.1, 0.02, 0.1, mat(0x3a2618, 0.6, 0, { map: texBois }), xVin, 1.82 + j * 0.42, -LZ + 0.11); r.forEach((p, k) => { if (p) pochette(p, xVin - 0.36 + k * 0.36, 1.99 + j * 0.42, -LZ + 0.12, -0.08); }); });
  spotTableau(xVin, HAUT - 0.12, -LZ + 1.3, xVin, 2.1, -LZ, 5);
  // le caisson lumineux : son message, en rouge, au-dessus de la tele
  const texCaisson = toile(1600, 400, (g, w, h) => { g.fillStyle = '#fff6ea'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d42a1b'; g.font = '230px Anton, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ALTERNANCE', w / 2, h * 0.47);
    g.font = '500 40px "IBM Plex Mono", monospace'; g.fillStyle = '#8b1a10'; g.fillText('D I S P O N I B L E', w / 2, h * 0.88); });
  const caisson = new THREE.Group(); caisson.position.set(xTV, 2.38, -LZ + 0.12); monde.add(caisson);
  boite(1.2, 0.3, 0.1, mat(0xe9e4db, 0.5), 0, 0, 0, caisson);
  const faceC = new THREE.Mesh(new THREE.PlaneGeometry(1.17, 0.29), new THREE.MeshBasicMaterial({ map: texCaisson, toneMapped: false })); faceC.material.color.setScalar(0.92); faceC.position.z = 0.051; caisson.add(faceC);
  const halC = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.2), additif(texHalo, 0xffd9b8, 0.14)); halC.position.z = -0.04; caisson.add(halC);
  cliquable(faceC, 'Alternance · disponible', 'Clic · m’écrire', MAILTO);

  // ── le coin canape : tapis 70s, canape vert, lampe Arco, lampes champignon ──
  const texTapis = toile(1024, 768, (g, w, h) => { g.fillStyle = '#e8d8bc'; g.fillRect(0, 0, w, h);
    const cols = ['#b9531c', '#5a2c14', '#d9822f', '#3a1d10'];
    for (let k = 0; k < 9; k++) { g.strokeStyle = cols[k % 4]; g.lineWidth = 34; const m = 20 + k * 40; g.beginPath(); g.roundRect ? g.roundRect(m, m, w - m * 2, h - m * 2, 120) : g.rect(m, m, w - m * 2, h - m * 2); g.stroke(); }
    g.fillStyle = '#5a2c14'; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(w / 2, h / 2, 60 + k * 10, 30 + k * 8, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = cols[k % 4]; }
    const im = g.getImageData(0, 0, w, h), d = im.data; for (let k = 0; k < d.length; k += 4) { const n = (Math.random() - 0.5) * 26; d[k] += n; d[k + 1] += n; d[k + 2] += n; } g.putImageData(im, 0, 0); });
  const tapis = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.25), new THREE.MeshStandardMaterial({ map: texTapis, roughness: 1, bumpMap: texToileB, bumpScale: 1.2 }));
  tapis.rotation.x = -Math.PI / 2; tapis.position.set(-1.9, 0.008, -2.1); tapis.receiveShadow = true; monde.add(tapis);
  poser('Camaleonda', -1.9, 0, -0.75, Math.PI, 1, o => { aTaille(o, { w: 2.9 }); teinter(o, 0x3d6b38, 0.95, true); });
  ombreSol(-1.9, -0.75, 3.3, 1.4, 0.6);
  poser('throw_pillows_01', -2.7, 0.4, -0.55, Math.PI + 0.25, 1, o => aTaille(o, { w: 0.6 }));
  poser('coffee_table_round_01', -1.9, 0, -2.15, 0, 1, o => aTaille(o, { w: 0.9 }));
  ombreSol(-1.9, -2.15, 1.3, 1.3, 0.55);
  const yTable = 0.42;
  poser('mid_century_lounge_chair', -4.15, 0, -1.9, Math.PI / 2 + 0.35, 1, o => aTaille(o, { h: 1.0 }));
  { const bx = -0.35, bz = -0.4, dx = -1.6 - bx, dz = -1.95 - bz, ry = Math.atan2(-dz, dx);
    poser('Arco', bx, 0, bz, ry, 1, o => { aTaille(o, { h: 2.25 }); o.updateMatrixWorld(true);
      // la tete : le point le plus eloigne du pied, a l'extremite de l'arc
      let tete = null, dmax = -1; const v = new THREE.Vector3();
      o.traverse(m => { if (!m.isMesh) return; const pp = m.geometry.attributes.position; for (let i = 0; i < pp.count; i += 7) { v.fromBufferAttribute(pp, i).applyMatrix4(m.matrixWorld); const d = Math.hypot(v.x - bx, v.z - bz); if (d > dmax && v.y > 1.0) { dmax = d; tete = v.clone(); } } });
      o.traverse(m => { if (!m.isMesh) return; const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()); if (c.distanceTo(tete) < 0.32) m.visible = false; });
      const abat = new THREE.Mesh(new THREE.SphereGeometry(0.22, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff6a1a, emissiveIntensity: 1.1, roughness: 0.35, side: THREE.DoubleSide }));
      abat.position.set(tete.x, tete.y - 0.12, tete.z); monde.add(abat); lampeChaude(tete.x, tete.y - 0.3, tete.z, 2.6, 4.5, 0xff8a3a); }); }
  function champignon(x, z, yb, coul) {
    const g = new THREE.Group(); g.position.set(x, yb, z); monde.add(g);
    const pied = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.012], [0.03, 0.03], [0.022, 0.2], [0.018, 0.3], [0, 0.3]].map(a => new THREE.Vector2(a[0], a[1])), 48),
      new THREE.MeshStandardMaterial({ color: coul, roughness: 0.25, emissive: coul, emissiveIntensity: 0.3 })); g.add(pied);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffb070, emissive: 0xff7a2a, emissiveIntensity: 1.5, roughness: 0.35, side: THREE.DoubleSide }));
    dome.scale.y = 0.72; dome.position.y = 0.29; g.add(dome);
    lampeChaude(x, yb + 0.3, z, 1.5, 3, 0xff7d32); return g; }
  poser('side_table_01', -3.6, 0, -0.6, 0, 1, o => { const b = aTaille(o, { h: 0.5 }); champignon(-3.6, -0.6, b.max.y, 0xff6a1a); });
  champignon(xVin + 0.35, -LZ + 0.3, 1.37, 0xd9531c);
  // sur la table basse : la manette, deux livres, une bougie, le billet du Parc
  poser('Manette', -1.75, yTable, -2.25, 2.4, 1, o => { aTaille(o, { w: 0.16 }); o.traverse(m => { if (m.isMesh) cliquable(m, 'La manette', 'Clic · GTA VI', () => { nJeu++; peindreJeu(); bruitage('touche'); }); }); });
  const livre = (titre, sous, fond, encre, l, p, e, x, y, z, ry, photo) => {
    const t = toile(512, 680, (g, w, h) => { g.fillStyle = fond; g.fillRect(0, 0, w, h); g.fillStyle = encre; g.font = '110px Anton, sans-serif'; g.fillText(titre, 36, h * 0.86); g.font = '500 24px "IBM Plex Mono", monospace'; g.fillText(sous, 40, h * 0.93); });
    if (photo) { const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'), r = Math.max(440 / im.width, 440 / im.height); g.save(); g.beginPath(); g.rect(36, 36, 440, 440); g.clip(); g.drawImage(im, 36 + (440 - im.width * r) / 2, 36 + (440 - im.height * r) / 2, im.width * r, im.height * r); g.restore(); t.needsUpdate = true; }; im.src = photo; }
    const tr = toile(64, 64, (g, w, h) => { g.fillStyle = '#efeae0'; g.fillRect(0, 0, w, h); for (let k = 0; k < h; k += 2) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, k, w, 1); } });
    const b = new THREE.Mesh(new THREE.BoxGeometry(l, e, p), [mat(fond, 0.6), new THREE.MeshStandardMaterial({ map: tr }), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), mat(fond, 0.6), new THREE.MeshStandardMaterial({ map: tr }), new THREE.MeshStandardMaterial({ map: tr })]);
    b.position.set(x, y + e / 2, z); b.rotation.y = ry; b.castShadow = true; b.receiveShadow = true; monde.add(b); return b; };
  livre('911', 'PORSCHE', '#111214', '#ffffff', 0.3, 0.24, 0.035, -2.12, yTable, -2.05, 0.2, 'images/porsche-911-showroom.jpg');
  livre('PARIS', 'LA NUIT', '#d42a1b', '#ffffff', 0.26, 0.2, 0.03, -2.1, yTable + 0.035, -2.06, -0.1, nuits[0] && nuits[0].src);
  champignon(-1.65, -1.95, yTable, 0xff8a2a).scale.setScalar(0.55);
  const texBillet = toile(512, 220, (g, w, h) => { g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c1a3d'; g.fillRect(0, 0, 150, h); g.fillStyle = '#da291c'; g.fillRect(60, 0, 30, h);
    g.fillStyle = '#0c1a3d'; g.font = '46px Anton, sans-serif'; g.fillText('PARC DES PRINCES', 170, 70); g.font = '500 22px "IBM Plex Mono", monospace'; g.fillStyle = '#333';
    g.fillText('PARIS SAINT-GERMAIN', 170, 115); g.fillText('SAISON 2026-2027', 170, 150); g.setLineDash([6, 6]); g.strokeStyle = '#999'; g.beginPath(); g.moveTo(430, 0); g.lineTo(430, h); g.stroke(); });
  const billetM = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.073), new THREE.MeshStandardMaterial({ map: texBillet, roughness: 0.7 }));
  billetM.rotation.x = -Math.PI / 2; billetM.rotation.z = -0.5; billetM.position.set(-1.6, yTable + 0.003, -2.35); monde.add(billetM);
  cliquable(billetM, 'Un soir au Parc', 'Le foot, ma passion', () => bruitage('feuille'));
  const ecusson = new Image(); ecusson.onload = () => { const b = texBillet.image.getContext('2d'); b.drawImage(ecusson, 28, 58, 104, 104); texBillet.needsUpdate = true; }; ecusson.src = 'images/appart/psg.webp';
  let ballon = null;
  poser('Ballon', -0.6, 0, -1.35, 0.7, 1, o => { aTaille(o, { h: 0.22 }); ballon = { o, y: o.position.y, t: 9 };
    o.traverse(m => { if (m.isMesh) cliquable(m, 'Le ballon', 'Clic · jongler', () => { ballon.t = 0; bruitage('tampon'); }); }); });
  poser('Monstera', -4.45, 0, -3.45, 0.6, 1, o => aTaille(o, { h: 1.35 }));

  // ── le mur galerie du salon : ses campagnes ──
  const murG = mur(-LX + 0.06, 0, Math.PI / 2);          // u = -z
  const idHermes = oeuvre(prim('hermes'), cadre(murG, 3.05, 1.55, prim('hermes'), 0.95, 0.7));
  const idAtol = oeuvre(prim('atol'), cadre(murG, 2.05, 1.75, prim('atol'), 0.72, 0.5));
  const idFive = oeuvre(prim('fiveguys'), cadre(murG, 2.05, 0.95, prim('fiveguys'), 0.55, 0.42, { spot: false }));
  const idHall = oeuvre(prim('halloween'), cadre(murG, 1.1, 1.55, prim('halloween'), 0.95, 0.6));
  [[3.6, 2.45], [0.45, 2.4]].forEach(([u, v]) => poser('Pothos', -LX + 0.25, v - 0.02, -u, 0.4, 1, o => aTaille(o, { h: 0.45 })));
  [[3.6, 2.45], [0.45, 2.4]].forEach(([u, v]) => boite(0.36, 0.025, 0.22, mat(0x3a2618, 0.6, 0, { map: texBois }), -LX + 0.17, v - 0.03, -u));
  // le mur de la cloison, cote salon : ses photos de voitures, et la 991
  const murC = mur(XS - 0.06, 0, -Math.PI / 2);          // u = z
  const idsAuto = [];
  [[0, -3.0, 1.62], [3, -2.15, 1.62], [1, -1.3, 1.62]].forEach(([k, u, v]) => { if (autos[k]) idsAuto[k] = oeuvre(autos[k], cadre(murC, u, v, autos[k], 0.5, 0.62, { spot: k === 3 ? 6 : false })); });
  boite(1.3, 0.03, 0.2, mat(0x3a2618, 0.6, 0, { map: texBois }), XS - 0.16, 1.02, -2.15);
  const idVoiture = oeuvre({ titre: 'La 991 de Talon Pointe', cat: 'Alternance · concession de véhicules de luxe',
    desc: "Chargé de communication en alternance chez Talon Pointe : photo, vidéo, réseaux sociaux et storytelling pour une concession de véhicules de luxe. Cliquez sur la miniature pour l'entendre.",
    groupe: 'halloween', src: prim('halloween').src }, new THREE.Object3D());
  poser('Porsche991', XS - 0.17, 1.035, -2.15, -Math.PI / 2 - 0.4, 1, o => { aTaille(o, { w: 0.3 });
    o.traverse(m => { if (m.isMesh) cliquable(m, 'La 991 de Talon Pointe', 'Clic · démarrer le moteur', () => { demarrage(); ouvrirFiche(idVoiture); }); }); });
  lampeChaude(-1.9, HAUT - 0.25, -2.0, 0.5, 4.5, 0xffc08a);

  // ═══════════ le studio photo : le fond papier, les deux softbox, un shooting VOSS ═══════════
  // le fond papier blanc qui descend du mur et s'arrondit sur le sol
  { const pts = []; for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI / 2; pts.push(new THREE.Vector3(0, 0.55 - Math.cos(a) * 0.55, -0.55 + Math.sin(a) * 0.55)); }
    const courbe = [new THREE.Vector3(0, 2.6, -0.55)].concat(pts.reverse()).concat([new THREE.Vector3(0, 0.003, 1.3)]);
    const forme = new THREE.CatmullRomCurve3(courbe); const prof = forme.getPoints(60); const larg = 2.9, geo = new THREE.BufferGeometry(); const pos = [], idx = [];
    prof.forEach((p, i) => { pos.push(-larg / 2, p.y, p.z, larg / 2, p.y, p.z); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const papier = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.95, side: THREE.DoubleSide })); papier.position.set(3.25, 0, -LZ + 0.65); papier.receiveShadow = true; monde.add(papier);
    const rouleau = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 24), mat(0xf4f2ee, 0.9)); rouleau.rotation.z = Math.PI / 2; rouleau.position.set(3.25, 2.66, -LZ + 0.12); monde.add(rouleau);
    for (const s of [-1, 1]) boite(0.03, 2.75, 0.03, matNoir, 3.25 + s * 1.6, 1.37, -LZ + 0.12); }
  // le socle et la bouteille VOSS (verre, bouchon argent, etiquette grise)
  boite(0.42, 0.62, 0.42, mat(0xf6f4f0, 0.7), 3.25, 0.31, -2.95);
  const voss = new THREE.Group(); voss.position.set(3.25, 0.62, -2.95); monde.add(voss);
  const prof = [[0, 0], [0.034, 0], [0.036, 0.004], [0.036, 0.2], [0.033, 0.215], [0.033, 0.225], [0, 0.225]].map(a => new THREE.Vector2(a[0], a[1]));
  voss.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 64), new THREE.MeshPhysicalMaterial({ color: 0xeef4f8, roughness: 0.02, transmission: 0, transparent: true, opacity: 0.35, metalness: 0, clearcoat: 1, side: THREE.DoubleSide })));
  const eau = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 48), new THREE.MeshPhysicalMaterial({ color: 0xcfe6f3, roughness: 0.1, transparent: true, opacity: 0.25 })); eau.position.y = 0.094; voss.add(eau);
  const bouchon = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 48), mat(0xd9dde2, 0.2, 1)); bouchon.position.y = 0.24; voss.add(bouchon);
  const texEtiq = toile(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(120,128,136,.9)'; g.font = '70px "IBM Plex Sans", sans-serif'; g.textAlign = 'center'; g.fillText('V O S S', w / 2, 85); });
  const etiq = new THREE.Mesh(new THREE.CylinderGeometry(0.0365, 0.0365, 0.05, 48, 1, true), new THREE.MeshStandardMaterial({ map: texEtiq, transparent: true, roughness: 0.5 })); etiq.position.y = 0.15; voss.add(etiq);
  voss.traverse(m => { if (m.isMesh) cliquable(m, 'Le shooting VOSS', 'Clic · déclencher le flash', () => { declencher(); ouvrirFiche(idVossP); }); });
  const idVossP = oeuvre(prim('voss'), new THREE.Object3D());
  // les deux softbox, tournees vers le sujet, et leur lumiere
  poser('Softbox', 2.05, 0, -2.3, Math.PI * 0.72, 1, o => aTaille(o, { h: 1.9 }));
  poser('FlashStudio', 4.45, 0, -2.25, -Math.PI * 0.7, 1, o => aTaille(o, { h: 1.9 }));
  for (const [x, z] of [[2.15, -2.35], [4.35, -2.3]]) { const sp = new THREE.SpotLight(0xf4f6ff, 7, 6, 0.75, 0.9, 1.4); sp.position.set(x, 1.75, z); sp.target.position.set(3.25, 0.8, -3.0); monde.add(sp); monde.add(sp.target);
    if (!PETIT && x < 3) { sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0005; } }
  // le Pentax sur son trepied, face au sujet
  poser('Trepied', 3.25, 0, -1.25, 0, 1, o => { const b = aTaille(o, { h: 1.25 });
    poser('Pentax', 3.25, b.max.y - 0.062, -1.25, Math.PI, 1, p => { aTaille(p, { w: 0.22 });
      [o, p].forEach(x => x.traverse(m => { if (m.isMesh) cliquable(m, 'Mon Pentax', 'Clic · déclencher', () => { declencher(); ouvrirFiche(idVossP); }); })); }); });
  // au mur du studio : la serie de nuit
  const murS = mur(LX - 0.06, 0, -Math.PI / 2);            // u = z
  const idsNuit = nuits.map((p, k) => oeuvre(p, cadre(murS, -1.55 + (k % 2) * 0.8 - 0.4, 1.95 - Math.floor(k / 2) * 0.58, p, 0.4, 0.62, { spot: k === 0 ? 5 : false })));
  lampeChaude(3.1, HAUT - 0.2, -1.8, 0.6, 5, 0xfff2e2);

  // ═══════════ l'alcove de montage : trois ecrans, le mood board, le neon ═══════════
  const xD = -LX + 0.45, zD = 2.25, yD = 0.75;
  poser('metal_office_desk', xD, 0, zD, Math.PI / 2, 1, o => aTaille(o, { w: 1.9 }));
  ombreSol(xD + 0.3, zD, 1.6, 2.3, 0.5);
  // les ecrans : Premiere au centre (ses videos), Photoshop a gauche (une affiche), Lightroom a droite (ses photos)
  const vids = videos.slice(0, 5).map(v => { const id = (v.vsrc.match(/(?:youtu\.be\/|v=)([\w-]{11})/) || [])[1]; const o = { v, im: null };
    const src = v.poster || (id ? 'images/videos/' + id + '.webp' : ''); if (src) { const im = new Image(); im.onload = () => { o.im = im; peindreEcrans(); }; im.src = src; } return o; });
  const idsVideos = vids.map(o => { const id = oeuvres.length; oeuvres.push({ p: { titre: o.v.titre, cat: o.v.cat, desc: o.v.desc, video: o.v.vsrc }, mesh: new THREE.Object3D() }); return id; });
  let vCourante = 0;
  const image = src => { const im = new Image(); im.src = src; return im; };
  const imPs = image(prim('halloween').src), imsLr = [autos[0], autos[3], nuits[1], autos[1], prim('voss'), nuits[2]].filter(Boolean).map(p => image(p.src));
  const mkEcran = (w, h) => toile(w, h, (g) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); });
  const eC = mkEcran(2100, 900), eG = mkEcran(1600, 900), eD = mkEcran(1600, 900);
  const couvre = (g, im, x, y, w, h) => { if (!im || !im.naturalWidth) return; const r = Math.min(w / im.naturalWidth, h / im.naturalHeight); g.drawImage(im, x + (w - im.naturalWidth * r) / 2, y + (h - im.naturalHeight * r) / 2, im.naturalWidth * r, im.naturalHeight * r); };
  function peindreEcrans() {
    // Premiere : moniteur de programme, chutier, timeline
    { const g = eC.image.getContext('2d'), W = 2100, H = 900; g.fillStyle = '#1d1d1f'; g.fillRect(0, 0, W, H); g.fillStyle = '#2a2a2d'; g.fillRect(0, 0, W, 36);
      g.fillStyle = '#9b8cff'; g.font = '600 22px "IBM Plex Sans", sans-serif'; g.fillText('Pr', 16, 26); g.fillStyle = '#ccc'; g.fillText('Montage · ' + (vids[vCourante] ? vids[vCourante].v.titre.slice(0, 40) : ''), 60, 26);
      g.fillStyle = '#000'; g.fillRect(640, 56, 1100, 560); const o = vids[vCourante]; if (o && o.im) couvre(g, o.im, 640, 56, 1100, 560);
      g.fillStyle = '#26262a'; g.fillRect(20, 56, 600, 560); for (let k = 0; k < 6; k++) { const ov = vids[k % vids.length]; g.fillStyle = '#333'; g.fillRect(40 + (k % 2) * 290, 80 + Math.floor(k / 2) * 180, 270, 150); if (ov && ov.im) couvre(g, ov.im, 40 + (k % 2) * 290, 80 + Math.floor(k / 2) * 180, 270, 150); }
      g.fillStyle = '#161618'; g.fillRect(0, 640, W, 260); const cols = ['#5b8def', '#e8a33d', '#53b67a', '#c4588a', '#8a6be0'];
      for (let piste = 0; piste < 5; piste++) { let x = 120; while (x < W - 60) { const l = 80 + Math.random() * 260; g.fillStyle = cols[(piste + Math.floor(x / 300)) % 5]; g.globalAlpha = 0.85; g.fillRect(x, 660 + piste * 44, l - 6, 36); x += l; } }
      g.globalAlpha = 1; g.fillStyle = '#ff3b30'; g.fillRect(900 + vCourante * 120, 640, 3, 260); eC.needsUpdate = true; }
    // Photoshop : son affiche Halloween
    { const g = eG.image.getContext('2d'), W = 1600, H = 900; g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, W, H); g.fillStyle = '#1e1e1e'; g.fillRect(0, 0, 60, H); g.fillStyle = '#31a8ff'; g.font = '600 26px "IBM Plex Sans", sans-serif'; g.fillText('Ps', 12, 34);
      g.fillStyle = '#464646'; g.fillRect(80, 60, 1180, 820); couvre(g, imPs, 80, 60, 1180, 820); g.fillStyle = '#323232'; g.fillRect(1280, 0, 320, H);
      for (let k = 0; k < 8; k++) { g.fillStyle = k === 2 ? '#3b5f8a' : '#3a3a3a'; g.fillRect(1290, 60 + k * 70, 300, 60); } eG.needsUpdate = true; }
    // Lightroom : la grille de ses photos
    { const g = eD.image.getContext('2d'), W = 1600, H = 900; g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, W, H); g.fillStyle = '#31a8ff'; g.font = '600 26px "IBM Plex Sans", sans-serif'; g.fillText('Lr', 16, 34);
      imsLr.forEach((im, k) => { const x = 40 + (k % 3) * 510, y = 70 + Math.floor(k / 3) * 410; g.fillStyle = '#262626'; g.fillRect(x, y, 490, 390); couvre(g, im, x + 10, y + 10, 470, 370); }); eD.needsUpdate = true; }
  }
  imPs.onload = peindreEcrans; imsLr.forEach(im => { im.onload = peindreEcrans; }); peindreEcrans();
  const ecrans = [];
  const poserEcran = (tex, x, z, ry, w, nom, cat, faire) => poser('Ultrawide', x, yD, z, ry, 1, o => { aTaille(o, { w });
    o.traverse(m => { if (!m.isMesh) return; if (m.material && m.material.name === 'Screen') { m.material = m.material.clone(); m.material.map = tex; m.material.emissiveMap = tex; m.material.emissive = new THREE.Color(0.85, 0.85, 0.85); m.material.color = new THREE.Color(0.1, 0.1, 0.1); }
      cliquable(m, nom, cat, faire); }); ecrans.push(o); });
  poserEcran(eC, xD - 0.05, zD, Math.PI / 2, 0.95, 'Mes vidéos', 'Clic · ouvrir celle-ci', () => ouvrirFiche(idsVideos[vCourante]));
  poserEcran(eG, xD + 0.12, zD - 0.82, Math.PI / 2 + 0.5, 0.62, 'Halloween chez Talon Pointe', 'Clic · voir l’affiche', () => ouvrirFiche(idHall));
  poserEcran(eD, xD + 0.12, zD + 0.82, Math.PI / 2 - 0.5, 0.62, 'Mes photos', 'Clic · la série de nuit', () => ouvrirFiche(idsNuit[0]));
  const lueurE = new THREE.PointLight(0x9fb4ff, 1.1, 3.2, 2); lueurE.position.set(xD + 0.6, 1.15, zD); monde.add(lueurE);
  poser('Setup', xD + 0.05, 0, zD + 1.25, Math.PI / 2, 1, o => aTaille(o, { h: 0.5 }));
  poser('ChaiseEames', xD + 0.85, 0, zD, -Math.PI / 2 + 0.25, 1, o => aTaille(o, { h: 0.86 }));
  poser('desk_lamp_arm_01', xD - 0.05, yD, zD - 1.25, Math.PI / 2 + 0.6, 1, o => aTaille(o, { h: 0.55 }));
  lampeChaude(xD + 0.3, yD + 0.45, zD - 1.0, 1.4, 2.6, 0xffa050);
  poser('Casque2', xD + 0.35, yD, zD + 0.55, Math.PI / 2 + 0.6, 1, o => aTaille(o, { h: 0.18 }));
  poser('Tasse', xD + 0.42, yD, zD - 0.5, 0.4, 1, o => aTaille(o, { h: 0.095 }));
  poser('Iphone', xD + 0.5, yD, zD + 0.25, 0.5, 1, o => { o.rotation.x = -Math.PI / 2; aTaille(o, { w: 0.165 });
    o.traverse(m => { if (m.isMesh) cliquable(m, TEL, 'Clic · appeler', () => { location.href = 'tel:+33609977401'; }); }); });
  const cvPapier = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.297), new THREE.MeshStandardMaterial({ map: texture('images/cv-apercu.jpg'), roughness: 0.85 }));
  cvPapier.rotation.x = -Math.PI / 2; cvPapier.rotation.z = Math.PI / 2 + 0.1; cvPapier.position.set(xD + 0.42, yD + 0.002, zD - 0.12); monde.add(cvPapier);
  cliquable(cvPapier, 'Mon CV', 'Clic · ouvrir le PDF', () => window.open('CV-Jaurys-Maigret.pdf', '_blank'));
  // le mood board au-dessus des ecrans : liege, tirages epingles, nuancier, post-it
  const texBoard = toile(1600, 900, (g, w, h) => { g.fillStyle = '#b98a5e'; g.fillRect(0, 0, w, h); for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(${90 + Math.random() * 60},${55 + Math.random() * 40},30,.35)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  const boardImgs = [prim('hermes'), prim('atol'), autos[1], nuits[3], prim('fiveguys'), prim('uber')].filter(Boolean).map(p => image(p.src));
  const peindreBoard = () => { const g = texBoard.image.getContext('2d');
    boardImgs.forEach((im, k) => { if (!im.naturalWidth) return; const x = 60 + k * 250, y = 80 + (k % 2) * 120, r = 210 / Math.max(im.naturalWidth, im.naturalHeight);
      g.save(); g.translate(x + 105, y + 140); g.rotate((k % 3 - 1) * 0.06); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 12; g.fillRect(-im.naturalWidth * r / 2 - 8, -im.naturalHeight * r / 2 - 8, im.naturalWidth * r + 16, im.naturalHeight * r + 16); g.shadowBlur = 0;
      g.drawImage(im, -im.naturalWidth * r / 2, -im.naturalHeight * r / 2, im.naturalWidth * r, im.naturalHeight * r); g.fillStyle = '#d42a1b'; g.beginPath(); g.arc(0, -im.naturalHeight * r / 2 + 6, 9, 0, 7); g.fill(); g.restore(); });
    ['#d42a1b', '#ff4433', '#0b0e13', '#f2f0eb', '#e8a33d'].forEach((c, k) => { g.fillStyle = c; g.fillRect(1330, 520 + k * 60, 200, 52); });
    g.fillStyle = '#f7e36b'; g.save(); g.translate(260, 700); g.rotate(-0.05); g.fillRect(0, 0, 220, 160); g.fillStyle = '#333'; g.font = '30px "IBM Plex Sans", sans-serif'; g.fillText('idée > esthétique', 18, 60); g.fillText('puis le détail', 18, 105); g.restore();
    g.fillStyle = '#fff'; g.save(); g.translate(620, 690); g.rotate(0.04); g.fillRect(0, 0, 560, 150); g.fillStyle = '#d42a1b'; g.font = '64px Anton, sans-serif'; g.fillText('DIRECTION ARTISTIQUE', 22, 95); g.restore();
    texBoard.needsUpdate = true; };
  boardImgs.forEach(im => im.addEventListener('load', peindreBoard));
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.98, 0.03), [mat(0x3a2618, 0.6), mat(0x3a2618, 0.6), mat(0x3a2618, 0.6), mat(0x3a2618, 0.6), new THREE.MeshStandardMaterial({ map: texBoard, roughness: 0.95 }), mat(0x3a2618, 0.6)]);
  board.position.set(-LX + 0.08, 1.85, zD); board.rotation.y = Math.PI / 2; monde.add(board);
  cliquable(board, 'Mon mood board', 'Comment je pense une DA', () => bruitage('feuille'));
  // le neon rouge de l'alcove
  const texNeon = toile(1400, 400, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = 'italic 600 190px "IBM Plex Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff2a17'; for (const [b, a] of [[60, 0.9], [30, 1], [12, 1]]) { g.shadowBlur = b; g.fillStyle = `rgba(255,80,60,${a})`; g.fillText('créer, toujours.', w / 2, h / 2); }
    g.shadowBlur = 0; g.lineWidth = 5; g.strokeStyle = '#ffe9e4'; g.strokeText('créer, toujours.', w / 2, h / 2); });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.43), new THREE.MeshBasicMaterial({ map: texNeon, transparent: true, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  neon.position.set(-2.5, 2.55, LZ - 0.08); neon.scale.setScalar(0.85); neon.rotation.y = Math.PI; monde.add(neon);
  const halNeon = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.4), additif(texHalo, 0xff3a22, 0.18)); halNeon.position.set(-2.5, 2.52, LZ - 0.09); halNeon.rotation.y = Math.PI; monde.add(halNeon);
  const lNeon = new THREE.PointLight(0xff3a22, 1.1, 3.2, 2); lNeon.position.set(-2.4, 2.1, LZ - 0.6); monde.add(lNeon);
  // le fil de tirages, sous la baie : ses photos qui sechent, tenues par des pinces
  const idsFil = [];
  { const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 3.3, 6), mat(0x222222, 0.6)); fil.rotation.z = Math.PI / 2; fil.position.set(-2.5, 2.05, LZ - 0.25); monde.add(fil);
    [autos[2], autos[4], nuits[0], autos[5], prim('voss')].filter(Boolean).forEach((p, k) => { const w = 0.26, h = w * p.h / p.w, x = -3.85 + k * 0.66;
      const t = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.02, h + 0.02), new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.9, side: THREE.DoubleSide })); t.position.set(x, 2.03 - h / 2 - 0.02, LZ - 0.25); t.rotation.set(0, Math.PI, (k % 2 ? 1 : -1) * 0.03); monde.add(t);
      const im = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture(p.src), roughness: 0.5 })); im.position.z = 0.001; t.add(im);
      const pince = boite(0.018, 0.06, 0.012, mat(0xc9a36a, 0.6), x, 2.04, LZ - 0.25); idsFil.push(oeuvre(Object.assign({}, p), im)); }); }
  lampeChaude(-2.4, HAUT - 0.25, 2.2, 0.45, 4, 0xffc08a);

  // ═══════════ l'entree : le maillot PSG x Jordan en vitrine, les Jordan ═══════════
  { const g = new THREE.Group(); g.position.set(LX - 0.24, 1.45, 2.3); g.rotation.y = -Math.PI / 2; monde.add(g);
    boite(0.95, 1.6, 0.36, mat(0x15100e, 0.5), 0, 0, -0.02, g);
    const fond = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.5), new THREE.MeshStandardMaterial({ color: 0x0c1a3d, roughness: 0.9 })); fond.position.z = 0.16; g.add(fond);
    const vt = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.55), matVerre); vt.position.z = 0.17 + 0.02; g.add(vt);
    const l = new THREE.PointLight(0xfff0dc, 0.8, 1.4, 2); l.position.set(0, 0.7, 0.3); g.add(l); }
  poser('MaillotPSG', LX - 0.42, 0.72, 2.3, -Math.PI / 2, 1, o => { aTaille(o, { h: 1.42 });
    o.traverse(m => { if (m.isMesh) cliquable(m, 'PSG x Jordan', 'Le foot, ma grande passion', () => bruitage('feuille')); }); });
  poser('Jordan', 3.75, 0, 3.55, 2.6, 1, o => aTaille(o, { w: 0.34 }));
  poser('potted_plant_02', LX - 0.45, 0, 0.95, 0.5, 1, o => aTaille(o, { h: 1.0 }));
  lampeChaude(3.3, HAUT - 0.25, 2.4, 0.6, 4, 0xffc08a);

  // ═══════════ les sons et les gestes ═══════════
  const flashs = [{ lum: new THREE.PointLight(0xf4f6ff, 0, 8, 2), k: 0 }];
  flashs[0].lum.position.set(3.25, 1.7, -1.8); monde.add(flashs[0].lum);
  function declencher() { bruitage('obturateur'); flashs.forEach(f => { f.k = 1; }); }
  function devoiler() {}
  let demarre = 0;
  function demarrage() {
    if (!SON || !SON.estActif() || !SON.moteur) { bruitage('klaxon'); return; }
    if (demarre) return;
    if (SON.moteurReel && SON.moteurReel('demarrage', { pan: 0.3 })) { demarre = 1; setTimeout(() => { demarre = 0; }, 9300); return; }
    bruitage('klaxon');
  }
  let miroir = null;

  // ═══════════ le rail ═══════════
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const PASSAGE = [V(1.9, 1.62, 1.3), V(PORTE, 1.6, 1.1), V(PORTE, 1.58, 0.4)];    // de l'alcove au studio, par la porte de la verriere
  const arrets = [
    { cam: V(3.05, 1.66, 3.45), vise: V(-2.2, 1.15, -2.3), ids: [], nom: "L'entrée" },
    { cam: V(-1.9, 1.42, 0.55), vise: V(-1.9, 1.45, -4), ids: [], nom: 'Le salon' },
    { cam: V(-0.55, 1.35, -0.5), vise: V(-2.05, 0.45, -2.2), ids: [], nom: 'Le salon' },
    { cam: V(-2.3, 1.55, -1.75), vise: V(-5, 1.55, -1.95), ids: [idHermes, idAtol, idFive, idHall], nom: 'Le salon' },
    { cam: V(-1.2, 1.55, -1.95), vise: V(XS, 1.45, -2.15), ids: idsAuto.filter(x => x !== undefined).concat([idVoiture]), nom: 'Le salon' },
    { cam: V(PORTE, 1.55, -0.35), vise: V(3.25, 0.95, -3.4), ids: [idVossP], nom: 'Le studio photo', via: [V(0.3, 1.6, 0.85)].concat(PASSAGE) },
    { cam: V(2.05, 1.58, -1.5), vise: V(LX, 1.55, -1.55), ids: idsNuit, nom: 'Le studio photo' },
    { cam: V(2.4, 1.6, 2.35), vise: V(LX, 1.4, 2.3), ids: [], nom: "L'entrée", via: PASSAGE.slice().reverse() },
    { cam: V(-0.9, 1.58, 1.55), vise: V(-2.6, 1.95, LZ), ids: idsFil.concat(idsPochettes), nom: "L'alcôve de montage" },
    { cam: V(-2.85, 1.38, zD + 0.1), vise: V(-LX, 1.2, zD), ids: idsVideos, nom: "L'alcôve de montage", fin: true },
  ];
  const STATIONS = [];
  arrets.forEach((a, i) => { if (!STATIONS.length || STATIONS[STATIONS.length - 1].nom !== a.nom || a.via) STATIONS.push({ nom: a.nom, i }); });
  if (innerHeight > innerWidth) arrets.forEach(a => {
    const d = a.cam.clone().sub(a.vise).setY(0), l = d.length(); if (l < 0.1) return; d.normalize();
    a.cam.addScaledVector(d, Math.min(0.7, l * 0.3)); a.cam.x = Math.max(-LX + 0.4, Math.min(LX - 0.4, a.cam.x)); a.cam.z = Math.max(-LZ + 0.4, Math.min(LZ - 0.4, a.cam.z)); });
  const troncons = arrets.slice(1).map((a, i) => { const p = arrets[i].cam; let pts = [p].concat((a.via || []).map(v => v.clone()), [a.cam]);
    pts = pts.filter((q, k) => k === 0 || q.distanceTo(pts[k - 1]) > 0.3);
    if (pts.length === 2) { const m = pts[0].clone().lerp(pts[1], 0.5); m.y = Math.max(m.y, 1.5); pts.splice(1, 0, m); }
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5); c.long = !!a.via || p.distanceTo(a.cam) > 3.2; return c; });
  const rail = { getPoint(u, cible) { const x = u * (arrets.length - 1), i = Math.min(arrets.length - 2, Math.floor(x)); return troncons[i].getPoint(x - i, cible); },
    tangente(u, cible) { const x = u * (arrets.length - 1), i = Math.min(arrets.length - 2, Math.floor(x)); return troncons[i].getTangent(Math.min(0.999, Math.max(0.001, x - i)), cible); },
    long(u) { const i = Math.min(arrets.length - 2, Math.floor(u * (arrets.length - 1))); return troncons[i].long; } };
  const N = arrets.length;
  suivi.lieu = 1; maj();
  let echauffe = -1, tPret = 0, repos = 0;
  setTimeout(() => Promise.race([Promise.all(attentes.concat(chargements)), delai(30000)]).then(() => {
    const fin = () => { majOmbres(); suivi.image = 0.5; maj(); echauffe = 0; };
    if (renderer.compileAsync) renderer.compileAsync(monde, cam).then(fin, fin); else { renderer.compile(monde, cam); fin(); }
  }), 0);

  // ═══════════ ce qui bouge ═══════════
  let tEcran = 0;
  function animer(dt, t) {
    for (const fl of flashs) { fl.k *= Math.pow(0.002, dt); fl.lum.intensity = fl.k * 40; }
    const tt = t * 0.001;
    if (ballon && ballon.t < 2.4) { ballon.t += dt; const k = ballon.t, rb = [0, 0.55, 0.98, 1.3, 1.52, 1.66], hb = [0.55, 0.3, 0.14, 0.06, 0.02];
      let y = 0; for (let j = 0; j < hb.length; j++) if (k >= rb[j] && k < rb[j + 1]) { const u = (k - rb[j]) / (rb[j + 1] - rb[j]); y = 4 * hb[j] * u * (1 - u); if (u < 0.08 && j > 0 && !ballon['b' + j]) { ballon['b' + j] = 1; bruitage('pas'); } }
      if (k >= 2.3) for (let j = 1; j < 6; j++) delete ballon['b' + j];
      ballon.o.position.y = ballon.y + y; ballon.o.rotation.x = -k * 3.2; }
    lueurTV.intensity = 0.85 + Math.sin(tt * 2.1) * 0.12;
    const gr = Math.sin(tt * 0.7) > 0.985 ? 0.4 + Math.random() * 0.4 : 1; neon.material.opacity = gr; halNeon.material.opacity = 0.18 * gr; lNeon.intensity = 1.1 * gr;
    for (const { l, i } of lumieres) l.intensity = i * (0.97 + pouls * 0.04);
    tEcran += dt; if (tEcran > 6) { tEcran = 0; vCourante = (vCourante + 1) % Math.max(1, vids.length); peindreEcrans(); nJeu++; peindreJeu(); }
  }

  // ═══════════ les projecteurs qui suivent la visite ═══════════
  // une lumiere douce, de galerie, sur ce que l'on regarde
  const projecteurs = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.SpotLight(0xffe7c8, 10, 7, 0.5, 0.8, 2);
    monde.add(sp); monde.add(sp.target); projecteurs.push(sp);
  }
  function placerProjecteurs(s) {
    const base = Math.round(s);
    for (let i = 0; i < projecteurs.length; i++) {
      const a = arrets[Math.max(0, Math.min(N - 1, base - 1 + i))];
      const sp = projecteurs[i];
      const dir = a.cam.clone().sub(a.vise).setY(0).normalize();
      sp.position.copy(a.vise).addScaledVector(dir, 1.3).setY(HAUT - 0.3);
      sp.target.position.copy(a.vise);
      sp.intensity = a.fin ? 1.6 : 2.2;
    }
  }
  // ═══════════ l'interface ═══════════
  const $ = id => document.getElementById(id);
  const elZN = $('zoneN'), elZT = $('zoneT'), elX = $('coordX'), elZ = $('coordZ');
  const elCT = $('cartelT'), elCC = $('cartelC'), elCA = $('cartelA');
  const railC = $('railCurseur'), railEl = $('rail'), elGuide = $('guide');
  const elFiche = $('fiche');
  let railH = railEl ? railEl.getBoundingClientRect().height : 200;
  // le rail et le menu affichent les six lieux
  if (railEl) {
    railEl.querySelectorAll('.rail-pt').forEach(b => b.remove());
    STATIONS.forEach((st, k) => { const b = document.createElement('button'); b.className = 'rail-pt'; b.dataset.zone = k;
      b.innerHTML = '<b>' + String(k + 1).padStart(2, '0') + '</b><i>' + st.nom + '</i>'; railEl.appendChild(b); });
  }
  const menu = $('menu');
  if (menu) menu.querySelectorAll('button[data-zone]').forEach(b => b.remove());   // le rail de droite suffit
  document.querySelectorAll('[data-zone]').forEach(b => b.addEventListener('click', () => { allerA(STATIONS[+b.dataset.zone].i); b.blur(); }));

  // ── la chasse ──
  const elCases = $('cases'), elCompte = $('compte'), elVisite = $('visite'), elBillet = $('billet');
  const vues = new Set(); let billetMontre = false;
  if (elCases) for (let i = 0; i < oeuvres.length; i++) elCases.appendChild(document.createElement('i'));
  const majCompte = () => { if (elCompte) elCompte.innerHTML = '&OElig;uvres vues <b>' + vues.size + '</b>/' + oeuvres.length; };
  majCompte();
  function vue(id) {
    if (vues.has(id)) return; vues.add(id);
    const c = elCases && elCases.children[id]; if (c) c.classList.add('vu');
    majCompte(); bruitage('cran');
  }
  function montrerBillet() {
    if (billetMontre || !elBillet) return; billetMontre = true;
    $('billetN').textContent = String(1 + Math.floor(Math.random() * 9998)).padStart(4, '0');
    const complet = vues.size >= oeuvres.length;
    elBillet.querySelector('h2').textContent = complet ? 'Vous avez tout vu.' : 'Fin de la visite.';
    elBillet.querySelector('.tampon').textContent = complet ? 'Visite complète' : vues.size + ' / ' + oeuvres.length + ' vues';
    elBillet.classList.add('on'); elBillet.setAttribute('aria-hidden', 'false');
    setTimeout(() => bruitage('tampon'), 520);
    arreterVisite();
  }
  $('billetX').addEventListener('click', () => { elBillet.classList.remove('on'); elBillet.setAttribute('aria-hidden', 'true'); });

  // ── la fiche ──
  let ouverte = null;
  function ouvrirFiche(id) {
    const o = oeuvres[id]; if (!o) return; vue(id);
    ouverte = id; bruitage('clac');
    const p = o.p;
    $('ficheN').textContent = String(id + 1).padStart(2, '0');
    $('ficheT').textContent = p.titre || ''; $('ficheC').textContent = p.cat || ''; $('ficheD').textContent = p.desc || '';
    const vis = $('ficheVis'); vis.innerHTML = '';
    if (p.groupe) pieces.filter(q => q.groupe === p.groupe && q.src !== p.src).slice(0, 4).forEach(q => {
      const im = document.createElement('img'); im.src = q.src; im.alt = q.titre || ''; im.loading = 'lazy'; vis.appendChild(im); });
    const go = $('ficheGo');
    if (p.video) { go.href = p.video; go.target = '_blank'; go.rel = 'noopener'; go.textContent = 'Voir la vidéo ↗'; }
    else { go.href = p.groupe ? 'index.html#p-' + p.groupe : 'index.html#portfolio'; go.removeAttribute('target'); go.textContent = 'Voir la fiche complète →'; }
    elFiche.classList.add('on'); elFiche.setAttribute('aria-hidden', 'false'); document.body.classList.add('fiche-ouverte');
  }
  function fermerFiche() {
    if (ouverte === null) return; ouverte = null; bruitage('clic');
    elFiche.classList.remove('on'); elFiche.setAttribute('aria-hidden', 'true'); document.body.classList.remove('fiche-ouverte');
  }
  $('ficheX').addEventListener('click', fermerFiche);

  // ═══════════ le defilement pilote la camera ═══════════
  let s = 0, sCible = 0, dernierGeste = 0, aBouge = false;
  const zoneDepart = location.hash === '#fin' || location.hash === '#contact' ? N - 1 : 0;
  s = sCible = zoneDepart;
  function compris() { if (aBouge) return; aBouge = true; if (elGuide) { elGuide.classList.add('parti'); setTimeout(() => elGuide.remove(), 800); } }
  let trajet = null;
  function allerA(i) {
    if (opts.visible && !opts.visible()) return;           // pas de visite tant que l'on n'est pas entre
    const c = Math.max(0, Math.min(N - 1, i)); if (c === sCible && trajet) return;
    sCible = c; dernierGeste = 0; compris(); fermerFiche(); bruitage('balai');
    const d = Math.abs(sCible - s); let L = 0; for (let k = Math.min(Math.floor(s), sCible); k < Math.max(Math.ceil(s), sCible); k++) L += troncons[k] ? troncons[k].getLength() : 0;
    trajet = { de: s, vers: sCible, t0: performance.now(), duree: 1000 * Math.min(6.5, Math.max(1.9 + Math.min(2.2, (d - 1) * 0.6), 1.2 + Math.sqrt(L) * 1.05)) };
  }
  // un geste = un arret : on cumule la molette, on avance d'un cran, puis on
  // ignore l'elan du geste (pave tactile, molette libre) tant qu'il dure
  let cumul = 0, verrou = 0, derniereMolette = 0;
  addEventListener('wheel', e => {
    if (elBillet && elBillet.classList.contains('on')) return;
    e.preventDefault(); arreterVisite();
    const now = performance.now(), d = e.deltaY * (e.deltaMode === 1 ? 33 : 1);
    const calme = now - derniereMolette > 220; derniereMolette = now;
    if (now < verrou && !calme) { verrou = Math.max(verrou, now + 120); return; }
    if (calme) cumul = 0;
    cumul += d;
    if (Math.abs(cumul) > 60) { allerA(Math.round(sCible) + Math.sign(cumul)); cumul = 0; verrou = now + 1300; }
  }, { passive: false });
  addEventListener('keydown', e => {
    const k = e.key;
    if (['ArrowDown', 'ArrowRight', 'PageDown', ' ', 's', 'd'].includes(k)) { e.preventDefault(); arreterVisite(); allerA(Math.round(sCible) + 1); }
    else if (['ArrowUp', 'ArrowLeft', 'PageUp', 'z', 'q'].includes(k)) { e.preventDefault(); arreterVisite(); allerA(Math.round(sCible) - 1); }
    else if (k === 'Home' || k === 'r') allerA(0);
    else if (k === 'End') allerA(N - 1);
    else if (k === 'Escape') fermerFiche();
  });
  // au doigt : on glisse pour avancer, on tape pour ouvrir
  let doigt = null;
  cv.addEventListener('pointerdown', e => { doigt = { x: e.clientX, y: e.clientY, t: performance.now(), glisse: false }; arreterVisite(); });
  addEventListener('pointermove', e => {
    souris.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1)); sourisBouge = true;
    if (!doigt || e.pointerType === 'mouse') return;
    const dx = e.clientX - doigt.x, dy = e.clientY - doigt.y;
    if (!doigt.glisse && Math.hypot(dx, dy) > 10) doigt.glisse = true;
    if (doigt.glisse && !doigt.fait && Math.abs(dy + dx * 0.6) > 55) { doigt.fait = true; allerA(Math.round(sCible) + (dy + dx * 0.6 < 0 ? 1 : -1)); }
  }, { passive: true });
  addEventListener('pointerup', e => {
    const d = doigt; doigt = null;
    // a la souris, c'est l'evenement click qui ouvre : sinon chaque clic agissait deux fois (CV ouvert deux fois...)
    if (!d || e.pointerType === 'mouse' || d.glisse || performance.now() - d.t > 600 || e.target !== cv) return;
    const r = cv.getBoundingClientRect();
    pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    rayon.setFromCamera(pointeur, cam);
    const t = rayon.intersectObjects(cliquables, false);
    if (t.length && t[0].object.userData.clic) t[0].object.userData.clic.faire();
    else if (ouverte !== null) fermerFiche();
  });
  if (matchMedia('(pointer:coarse)').matches && elGuide) { const t = elGuide.querySelector('.guide-t'); if (t) t.innerHTML = 'Glissez pour avancer &middot; touchez pour ouvrir'; }

  // ── la visite automatique ──
  let visite = null;
  function arreterVisite() { if (!visite) return; clearTimeout(visite); visite = null;
    if (elVisite) { elVisite.setAttribute('aria-pressed', 'false'); elVisite.innerHTML = '&#9654; Visite auto'; } }
  function etape() { if (Math.round(sCible) >= N - 1) { arreterVisite(); return; } allerA(Math.round(sCible) + 1); visite = setTimeout(etape, 7500); }
  if (elVisite) {
    elVisite.innerHTML = '&#9654; Visite auto';
    elVisite.addEventListener('click', e => { e.stopPropagation(); if (visite) { arreterVisite(); return; }
      elVisite.setAttribute('aria-pressed', 'true'); elVisite.innerHTML = '&#9632; Arr&ecirc;ter'; visite = setTimeout(etape, 300); });
  }

  // ═══════════ la boucle ═══════════
  const rayon = new THREE.Raycaster(), souris = new THREE.Vector2(), sourisL = new THREE.Vector2(), pointeur = new THREE.Vector2();
  let survole = null, sourisBouge = false, tourSurvol = 0;
  function dimensionner() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); if (composer) { composer.setSize(w, h); bloom.setSize(w, h); }
    cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  addEventListener('resize', () => { dimensionner(); if (railEl) railH = railEl.getBoundingClientRect().height; });
  dimensionner();
  // le clic de souris
  cv.addEventListener('click', e => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    // on vise la ou l'on a clique (le survol n'est recalcule que toutes les trois images)
    const r = cv.getBoundingClientRect();
    pointeur.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    rayon.setFromCamera(pointeur, cam);
    const t = rayon.intersectObjects(cliquables, false);
    const n = t.length && t[0].distance < 14 ? t[0].object : null;
    if (n && n.userData.clic) n.userData.clic.faire();
    else if (ouverte !== null) fermerFiche();
  });

  const vTan = new THREE.Vector3(), vDev = new THREE.Vector3();
  const pCam = new THREE.Vector3(), pVise = new THREE.Vector3(), vTmp = new THREE.Vector3(), vLat = new THREE.Vector3();
  let dernier = performance.now(), arretPrec = -1, lieuPrec = '', arretProj = -1;
  const mesure = { n: 0, t: 0 }; let niveau = 0;
  function alleger(n) {
    if (n === 1 && passeAO) passeAO.enabled = false;                                   // l'occlusion ambiante
    if (n === 2) { densite = Math.min(densite, 1.1); renderer.setPixelRatio(densite); if (composer) composer.setPixelRatio(densite); dimensionner(); }
    if (n === 3) { if (bloom) bloom.enabled = false; if (miroir) { miroir.removeFromParent(); miroir = null; } }
    if (n === 4) { densite = 0.85; renderer.setPixelRatio(densite); if (composer) composer.setPixelRatio(densite); dimensionner(); }
  }
  function boucle(t) {
    requestAnimationFrame(boucle);
    const dt = Math.min((t - dernier) / 1000, 0.05); dernier = t;
    // pendant le chargement, rien ne se dessine : tout le temps va au chargement
    const dedans = opts.visible ? opts.visible() : true;
    if (echauffe < 0 && !dedans) return;
    if (tPret && !dedans && (++repos % 20)) return;          // pret : on attend l'entree sans rien depenser

    // quand on ne fait plus defiler, la camera se pose sur l'arret le plus proche
    // un travelling de cinema : une seule courbe douce, qui demarre et se pose lentement
    if (trajet) { const u = Math.min(1, (performance.now() - trajet.t0) / trajet.duree);
      const k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      s = trajet.de + (trajet.vers - trajet.de) * k; if (u >= 1) { s = trajet.vers; trajet = null; } }
    const i0 = Math.min(N - 2, Math.floor(s)), e = s - i0;
    rail.getPoint((i0 + e) / (N - 1), pCam);
    pVise.copy(arrets[i0].vise).lerp(arrets[i0 + 1].vise, e);
    if (e > 0.001 && e < 0.999 && rail.long((i0 + e) / (N - 1))) {
      const w = Math.pow(Math.sin(Math.PI * e), 1.5); rail.tangente((i0 + e) / (N - 1), vTan); vTan.y = 0; vTan.normalize();
      vDev.copy(pCam).addScaledVector(vTan, 2.5); vDev.y = 1.45; pVise.lerp(vDev, w);
    }
    // un leger mouvement de tete : la camera respire, et suit un peu la souris
    pCam.x += Math.sin(t * 0.00031) * 0.03; pCam.y += Math.sin(t * 0.00047) * 0.02;
    vTmp.copy(pVise).sub(pCam).normalize();
    const lat = vLat.set(-vTmp.z, 0, vTmp.x);
    sourisL.lerp(souris, 1 - Math.exp(-dt * 3));
    pVise.addScaledVector(lat, sourisL.x * 0.3).y += sourisL.y * 0.18;
    cam.position.copy(pCam); cam.lookAt(pVise);

    // l'arret courant : la chasse, le studio, la voiture, le bureau
    const ia = Math.round(s), a = arrets[ia];
    if (Math.abs(s - ia) < 0.12 && ia !== arretPrec) {
      arretPrec = ia;
      a.ids.forEach(vue);
      if (a.studio) setTimeout(declencher, 400);
      if (a.voiture) setTimeout(devoiler, 300);
      if (a.fin) setTimeout(montrerBillet, 1500);
    }
    if (trajet || arretProj !== Math.round(s)) { placerProjecteurs(s); arretProj = Math.round(s); }
    // le lieu ou l'on est
    if (a.nom !== lieuPrec) {
      lieuPrec = a.nom;
      const k = STATIONS.findIndex(st => st.nom === a.nom);
      elZN.textContent = k === 0 ? 'Bienvenue' : 'Pi\u00e8ce ' + k + ' sur ' + (STATIONS.length - 1); elZT.textContent = a.nom;
      elZT.animate && elZT.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
      document.querySelectorAll('[data-zone]').forEach(b => b.classList.toggle('ici', +b.dataset.zone === k));
      if (ia > 0) bruitage('page');
    }
    elX.textContent = String(ia + 1).padStart(2, '0'); elZ.textContent = String(N).padStart(2, '0');
    if (railC) railC.style.top = (4 + (s / (N - 1)) * (railH - 8)) + 'px';

    animer(dt, t);

    // ce que la souris designe (au doigt, on tape directement : pas de survol)
    if (!doigt && !TACTILE && (sourisBouge || trajet) && (++tourSurvol % 3 === 0)) {
      sourisBouge = false;
      rayon.setFromCamera(souris, cam);
      const touche = rayon.intersectObjects(cliquables, false);
      const n = touche.length && touche[0].distance < 14 ? touche[0].object : null;
      if (n !== survole) {
        survole = n; document.body.classList.toggle('vise', !!n); cv.style.cursor = n ? 'pointer' : '';
        if (n) { elCT.textContent = n.userData.clic.nom; elCC.textContent = n.userData.clic.cat || ''; if (elCA) elCA.style.display = n.userData.oeuvre !== undefined ? '' : 'none'; bruitage('tic'); }
      }
    }

    // la qualite s'adapte a la machine : si les images tardent, on allege
    mesure.n++; mesure.t += dt;
    if (mesure.t > 2.5) { const fps = mesure.n / mesure.t; mesure.n = 0; mesure.t = 0;
      if (tPret && opts.visible && opts.visible() && performance.now() - tPret > 4000 && fps < 45 && niveau < 4) { niveau++; alleger(niveau); } }
    if (pellicule) pellicule.uniforms.t.value = performance.now() * 0.001;
    if (composer) composer.render(); else renderer.render(monde, cam);
    // quelques images tournent en coulisse : a l'ouverture, tout est deja la
    if (echauffe >= 0 && !tPret) { echauffe++; suivi.image = 0.5 + Math.min(0.5, echauffe / 20); maj();
      if (echauffe >= 10) { tPret = performance.now(); suivi.image = 1; maj(); if (opts.pret) opts.pret(); } }
  }
  placerProjecteurs(s);
  requestAnimationFrame(boucle);
  return { arrets: N, oeuvres: oeuvres.length };
}
