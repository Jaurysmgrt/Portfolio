// ═══════════════════════════════════════════════════════════════════════
// L'APPARTEMENT — chez Jaurys Maigret
//
// On n'y marche pas : on fait defiler, et la camera glisse sur un rail,
// comme un travelling de cinema, un arret par geste. Le couloir et ses
// campagnes, le salon (le foot, le jeu, les voitures), la chambre (ses
// photos, ses videos), et la table ou il cree, ou la visite se termine.
// Appartement et objets : modeles Sketchfab et Khronos (modeles/CREDITS.md).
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
    bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.28, 0.5, 0.95);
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
  // un vrai appartement (modele Sketchfab, lumiere precalculee), amenage a
  // l'image de Jaurys : ses campagnes dans le couloir, le salon foot / jeu /
  // voitures, la chambre pour ses photos et ses videos, la table ou il cree.
  const HAUT = 2.4;
  const OEIL = 1.55;
  const matLaiton = mat(0xc9a36a, 0.3, 1);

  // ── la lumiere : le soir. Une penombre bleutee, et des flaques chaudes la ou sont les lampes ──
  monde.add(new THREE.AmbientLight(0x7a86a8, 0.42));
  monde.add(new THREE.HemisphereLight(0x8d9bc0, 0x2a1c12, 0.18));
  const lumieres = [];
  function lampeChaude(x, y, z, i, d, c) { const l = new THREE.PointLight(c || 0xffbf80, i, d || 5, 2); l.position.set(x, y, z); monde.add(l); lumieres.push({ l, i }); return l; }
  // les spots de tableau : un cone chaud sur chaque oeuvre
  function spotTableau(x, y, z, cx, cy, cz, i) { if (PETIT) return null; const sp = new THREE.SpotLight(0xffd6a6, i || 5, 3.2, 0.55, 0.85, 1.6); sp.position.set(x, y, z); sp.target.position.set(cx, cy, cz); monde.add(sp); monde.add(sp.target); return sp; }
  monde.environmentIntensity = 0.22;
  renderer.toneMappingExposure = 1.05;

  // ═══════════ les objets cliquables ═══════════
  const cliquables = [];
  function cliquable(mesh, nom, cat, faire) { mesh.userData.clic = { nom, cat, faire }; cliquables.push(mesh); }
  const chargeur = new THREE.TextureLoader();
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  function texture(src, fait) {
    suivi.oeuvres[1]++; maj();
    let fin; attentes.push(new Promise(ok => { fin = ok; }));
    const t = chargeur.load(src, () => { suivi.oeuvres[0]++; maj(); fin(); if (fait) fait(t); }, undefined, () => { suivi.oeuvres[0]++; maj(); fin(); });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }
  const oeuvres = [];
  function oeuvre(p, mesh) { const id = oeuvres.length; oeuvres.push({ p, mesh }); mesh.userData.oeuvre = id;
    cliquable(mesh, p.titre, p.cat, () => ouvrirFiche(id)); return id; }
  const matOmbre = new THREE.MeshBasicMaterial({ map: texHalo, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false });
  function ombreSol(x, z, w, d, op, y) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matOmbre.clone()); o.material.opacity = op || 0.5;
    o.rotation.x = -Math.PI / 2; o.position.set(x, (y || 0) + 0.004, z); monde.add(o); return o; }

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
  // a la taille reelle : on mesure le modele et on l'ajuste (hauteur, ou plus grande largeur, en metres)
  const aTaille = (o, { h, w }) => { o.scale.setScalar(1); o.updateMatrixWorld(true); const t = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    o.scale.setScalar(h ? h / t.y : w / Math.max(t.x, t.z)); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o); o.position.y += o.position.y - b.min.y; o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };

  // ── l'appartement lui-meme : sa lumiere peinte sert de matiere, et nos lampes l'eclairent le soir ──
  suivi.meubles[1]++; maj();
  const appart = await modele('Appart');
  suivi.meubles[0]++; maj();
  appart.traverse(o => { if (!o.isMesh) return; const m = o.material;
    o.material = new THREE.MeshLambertMaterial({ map: m.map || null, color: m.map ? 0xffffff : m.color, side: THREE.FrontSide });
    o.castShadow = false; o.receiveShadow = false; });
  monde.add(appart); appart.updateMatrixWorld(true);
  // on sonde l'appartement pour poser chaque chose au bon endroit
  const sonde = new THREE.Raycaster();
  function surface(x, y, z, dx, dy, dz) { sonde.set(new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz).normalize()); const h = sonde.intersectObject(appart, true)[0]; return h ? h.point : null; }
  const solA = (x, z, de) => { const p = surface(x, de || 2.3, z, 0, -1, 0); return p ? p.y : 0; };

  // ═══════════ les cadres : noir mat, passe-partout blanc, comme ses affiches ═══════════
  const matCadre = mat(0x111113, 0.55, 0.15);
  const matPP = new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.95 });
  const matVerre = new THREE.MeshPhysicalMaterial({ color: 0x0b0b0c, roughness: 0.05, transparent: true, opacity: 0.07, depthWrite: false });
  const cadres = [];
  // un mur : un repere dont l'axe z sort du mur ; u court le long du mur
  function mur(x, z, ry) { const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = ry; monde.add(G); return G; }
  function cadre(G, u, v, p, hMax, wMax, opts = {}) {
    let h = hMax, w = h * p.w / p.h; if (w > wMax) { w = wMax; h = w * p.h / p.w; }
    const pp = opts.sansPP ? 0 : Math.min(w, h) * 0.12, bord = opts.bord || 0.022;
    const F = new THREE.Group(); F.position.set(u, v, 0.004); G.add(F);
    const W = w + pp * 2, H = h + pp * 2;
    const om = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.18, H + 0.22), matOmbre.clone()); om.material.opacity = 0.38; om.position.set(0.015, -0.04, 0.001); F.add(om);
    for (const [cu, cv, ww, hh] of [[0, H / 2 + bord / 2, W + bord * 2, bord], [0, -H / 2 - bord / 2, W + bord * 2, bord], [-W / 2 - bord / 2, 0, bord, H], [W / 2 + bord / 2, 0, bord, H]])
      boite(ww, hh, 0.035, matCadre, cu, cv, 0.0185, F);
    if (pp) { const fond = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matPP); fond.position.z = 0.006; F.add(fond); }
    const img = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: p.src ? texture(p.src) : null, roughness: 0.6 })); img.position.z = 0.0075; F.add(img);
    const verre = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matVerre); verre.position.z = 0.03; F.add(verre);
    if (!opts.sansCartel) {
      const tc = toile(400, 200, (g, cw, ch) => { g.fillStyle = '#f7f5f0'; g.fillRect(0, 0, cw, ch); g.fillStyle = '#d42a1b'; g.fillRect(0, 0, 8, ch);
        g.fillStyle = '#16161a'; g.font = '600 30px "IBM Plex Sans", sans-serif'; const t = (p.titre || '').split(','); g.fillText(t[0].slice(0, 22), 28, 58);
        g.font = '400 24px "IBM Plex Sans", sans-serif'; g.fillStyle = '#44454c'; if (t[1]) g.fillText(t[1].trim().slice(0, 26), 28, 96);
        g.font = '500 17px "IBM Plex Mono", monospace'; g.fillStyle = '#a3241a'; g.fillText((p.cat || '').toUpperCase().slice(0, 32), 28, 160); });
      const cartel = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.065), new THREE.MeshStandardMaterial({ map: tc, roughness: 0.8 }));
      cartel.position.set(W / 2 + bord + 0.12, -H / 2 + 0.1, 0.002); F.add(cartel);
    }
    if (opts.lampe !== false) {
      const barre = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, Math.min(W * 0.6, 0.42), 16), matLaiton); barre.rotation.z = Math.PI / 2; barre.position.set(0, H / 2 + bord + 0.07, 0.11); F.add(barre);
      const bras = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 8), matLaiton); bras.rotation.x = Math.PI / 2 - 0.45; bras.position.set(0, H / 2 + bord + 0.045, 0.055); F.add(bras);
      const lueur = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.6, H * 1.15), additif(texHalo, 0xffcf96, 0.13)); lueur.position.set(0, H * 0.18, 0.0015); F.add(lueur);
      G.updateMatrixWorld(true); const o = new THREE.Vector3(0, H / 2 + 0.12, 0.32).applyMatrix4(F.matrixWorld), c = new THREE.Vector3(0, -H * 0.1, 0).applyMatrix4(F.matrixWorld);
      spotTableau(o.x, o.y, o.z, c.x, c.y, c.z, opts.lampe || 4.5);
    }
    cadres.push({ F, img });
    return img;
  }

  // ═══════════ les donnees ═══════════
  const prim = g => pieces.find(p => p.groupe === g && !p.secondaire);
  const autos = pieces.filter(p => !p.groupe && !/nuit-/.test(p.src));
  const nuits = pieces.filter(p => /nuit-/.test(p.src));

  // ═══════════ le couloir : ses campagnes, accrochees comme dans une galerie ═══════════
  const murCD = mur(-3.795 - 0.002, 0, -Math.PI / 2);         // mur droit du couloir (u = z)
  const murCG = mur(-4.992 + 0.002, 0, Math.PI / 2);          // mur gauche (u = -z)
  // a droite, trois affiches alignees a la meme hauteur ; a gauche, Five Guys entre les deux portes
  const idHermes = oeuvre(prim('hermes'), cadre(murCD, -1.78, OEIL, prim('hermes'), 0.7, 0.5));
  const idAtol = oeuvre(prim('atol'), cadre(murCD, -0.82, OEIL, prim('atol'), 0.7, 0.5));
  const idHall = oeuvre(prim('halloween'), cadre(murCD, 0.14, OEIL, prim('halloween'), 0.7, 0.5));
  const idFive = oeuvre(prim('fiveguys'), cadre(murCG, 1.36, OEIL, prim('fiveguys'), 0.7, 0.5));
  // le neon rouge de l'entree : ses initiales, son rouge
  const texNeon = toile(1024, 512, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = '300px Anton, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff2a17'; for (const [b, a] of [[60, 0.9], [30, 1], [12, 1]]) { g.shadowBlur = b; g.fillStyle = `rgba(255,80,60,${a})`; g.fillText('J.M', w / 2, h / 2 + 10); }
    g.shadowBlur = 0; g.fillStyle = '#ffd6cf'; g.font = '300px Anton, sans-serif'; g.lineWidth = 6; g.strokeStyle = '#ffe9e4'; g.strokeText('J.M', w / 2, h / 2 + 10); });
  const neon = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.45), new THREE.MeshBasicMaterial({ map: texNeon, transparent: true, toneMapped: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  neon.position.set(5.75, 2.12, 0.02);
  neon.scale.setScalar(0.7);
  const halNeon = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), additif(texHalo, 0xff3a22, 0.2)); halNeon.position.set(5.75, 2.1, 0.01);
  const lNeon = new THREE.PointLight(0xff3a22, 1.2, 3, 2); lNeon.position.set(-5.75, 2.1, 4.0); monde.add(lNeon);
  cliquable(neon, 'J.M', 'Bienvenue chez moi', () => bruitage('tension'));
  // ses baskets, posees a l'entree
  poser('Jordan', -4.25, 0, -4.35, 2.6, 1, o => aTaille(o, { w: 0.34 }));
  lampeChaude(-4.4, 2.28, -4.2, 0.9, 3.2); lampeChaude(-4.4, 2.28, -1.6, 0.45, 3); lampeChaude(-4.4, 2.28, 0.2, 0.45, 3);

  // ═══════════ le salon : le foot, le jeu, les voitures ═══════════
  const xTV = -6.662, zTV = 2.44;
  // le meuble TV : ou est son dessus ? on sonde
  const yMeuble = solA(-6.5, zTV - 0.75, 1.15);
  // la tele : un ecran neuf, avec la partie en cours
  const tvS = new THREE.Group(); tvS.position.set(xTV + 0.045, 1.62, zTV); tvS.rotation.y = Math.PI / 2; monde.add(tvS);
  boite(1.5, 0.86, 0.03, mat(0x070708, 0.3, 0.4), 0, 0, 0, tvS);
  const ecranJeu = toile(1280, 720, (g, W, H) => { g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H); });
  const matJeu = new THREE.MeshBasicMaterial({ map: ecranJeu, toneMapped: false }); matJeu.color.setScalar(0.9);
  const ecranS = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.82), matJeu); ecranS.position.z = 0.016; tvS.add(ecranS);
  const halS = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.8), additif(texHalo, 0x7fa8ff, 0.08)); halS.position.z = -0.012; tvS.add(halS);
  // l'image du jeu : une de ses photos de voiture, la nuit, avec une interface de jeu en monde ouvert
  const missions = ['Mission : décrocher l’alternance', 'Objectif : rejoindre l’agence', 'Nouveau contact : un directeur de création'];
  let nMission = 0, imJeu = null, imCouv = null;
  function peindreJeu() {
    const c = ecranJeu.image, g = c.getContext('2d'), W = c.width, H = c.height;
    g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
    if (nMission % 4 === 0 && imCouv) {
      // l'ecran titre : la jaquette en grand, floutee derriere, nette au centre
      g.filter = 'blur(26px) saturate(1.3) brightness(.55)'; g.drawImage(imCouv, -60, -H * 0.55, W + 120, (W + 120) * imCouv.height / imCouv.width); g.filter = 'none';
      const hh = H * 0.86, ww = hh * imCouv.width / imCouv.height; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 40; g.drawImage(imCouv, (W - ww) / 2, H * 0.05, ww, hh); g.shadowBlur = 0;
      g.textAlign = 'center'; g.font = '600 30px "IBM Plex Sans", sans-serif'; g.fillStyle = 'rgba(255,255,255,' + (0.85) + ')'; g.fillText('Appuyez sur ✕', W / 2, H - 26);
      ecranJeu.needsUpdate = true; return;
    }
    if (imJeu) { const r = Math.max(W / imJeu.width, H / imJeu.height); g.filter = 'saturate(1.25) contrast(1.1) brightness(.8)';
      g.drawImage(imJeu, (W - imJeu.width * r) / 2, (H - imJeu.height * r) / 2, imJeu.width * r, imJeu.height * r); g.filter = 'none'; }
    const v = g.createLinearGradient(0, 0, 0, H); v.addColorStop(0, 'rgba(255,90,170,.18)'); v.addColorStop(0.55, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
    // la mini-carte
    g.save(); g.beginPath(); g.arc(150, H - 140, 96, 0, Math.PI * 2); g.clip(); g.fillStyle = 'rgba(20,26,34,.9)'; g.fillRect(40, H - 250, 230, 230);
    g.strokeStyle = 'rgba(200,210,220,.55)'; g.lineWidth = 7; for (const [a, b, c2, d] of [[40, H - 200, 270, H - 110], [120, H - 260, 170, H - 20], [60, H - 60, 260, H - 210]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c2, d); g.stroke(); }
    g.fillStyle = '#ff3d2e'; g.beginPath(); g.moveTo(150, H - 160); g.lineTo(138, H - 128); g.lineTo(162, H - 128); g.fill(); g.restore();
    g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = 6; g.beginPath(); g.arc(150, H - 140, 96, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#4fbf5a'; g.fillRect(60, H - 30, 160, 9); g.fillStyle = '#3d7fd6'; g.fillRect(60, H - 18, 120, 7);
    // en haut a droite : l'argent, les etoiles
    g.textAlign = 'right'; g.font = '700 54px "IBM Plex Sans", sans-serif'; g.lineWidth = 8; g.strokeStyle = '#000';
    g.strokeText('$2 026', W - 50, 86); g.fillStyle = '#7ed36a'; g.fillText('$2 026', W - 50, 86);
    g.font = '46px sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText('★ ★ ☆ ☆ ☆', W - 50, 148);
    // le sous-titre de mission
    g.textAlign = 'center'; g.font = '600 40px "IBM Plex Sans", sans-serif'; g.strokeStyle = '#000'; g.lineWidth = 7;
    const m = missions[nMission % missions.length]; g.strokeText(m, W / 2, H - 70); g.fillStyle = '#ffd04a'; g.fillText(m, W / 2, H - 70);
    ecranJeu.needsUpdate = true;
  }
  { const im = new Image(); im.onload = () => { imJeu = im; peindreJeu(); }; im.src = 'images/bmw-m4cs-drive-select.jpg';
    const ic = new Image(); ic.onload = () => { imCouv = ic; peindreJeu(); }; ic.src = 'images/appart/gta-vi.webp'; peindreJeu(); }
  cliquable(ecranS, 'GTA VI', 'Clic · jouer', () => { nMission++; peindreJeu(); bruitage('touche'); });
  // la console, la manette, les jeux
  poser('PS5', -6.5, yMeuble, zTV - 1.05, Math.PI / 2, 1, o => aTaille(o, { h: 0.39 }));
  const boitier = (titre, couleur, x, z, ry, src) => { const t = toile(256, 320, (g, w, h) => { const d = g.createLinearGradient(0, 0, w, h); d.addColorStop(0, couleur[0]); d.addColorStop(1, couleur[1]); g.fillStyle = d; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1b3fae'; g.fillRect(0, 0, w, 34); g.fillStyle = '#fff'; g.font = '600 18px "IBM Plex Sans", sans-serif'; g.fillText('PS5', 14, 24);
      g.font = '96px Anton, sans-serif'; g.textAlign = 'center'; g.fillText(titre, w / 2, h * 0.62); });
    if (src) { const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'); g.drawImage(im, 0, 34, 256, 286); g.fillStyle = '#1b3fae'; g.fillRect(0, 0, 256, 34); g.fillStyle = '#fff'; g.font = '600 18px "IBM Plex Sans", sans-serif'; g.textAlign = 'left'; g.fillText('PS5', 14, 24); t.needsUpdate = true; }; im.src = src; }
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.17, 0.014), [mat(0x1b3fae, 0.4), mat(0x1b3fae, 0.4), mat(0xffffff, 0.4), mat(0xffffff, 0.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 }), mat(0x111111, 0.5)]);
    b.position.set(x, yMeuble + 0.086, z); b.rotation.y = ry; b.castShadow = true; monde.add(b); return b; };
  const gta = boitier('GTA VI', ['#ff6aa8', '#3b1b5a'], -6.56, zTV + 0.95, Math.PI / 2 - 0.12, 'images/appart/gta-vi.webp');
  boitier('FC 26', ['#0d1f4a', '#d42a1b'], -6.58, zTV + 1.12, Math.PI / 2 + 0.05);
  cliquable(gta, 'GTA VI', 'Le jeu du moment', () => { nMission++; peindreJeu(); bruitage('touche'); });
  // les etageres : on les trouve en sondant les niches de part et d'autre
  function etageres(z) { const ys = []; let y = 2.3; for (let k = 0; k < 8; k++) { const p = surface(-6.55, y, z, 0, -1, 0); if (!p || p.y < 0.3) break; ys.push(p.y); y = p.y - 0.03; } return ys; }
  const etG = etageres(zTV - 1.42), etD = etageres(zTV + 1.42);
  // la 991 en maquette, la vraie, sur l'etagere de droite
  const idVoiture = oeuvre({ titre: 'La 991 de Talon Pointe', cat: 'Alternance · concession de véhicules de luxe',
    desc: "Chargé de communication en alternance chez Talon Pointe : photo, vidéo, réseaux sociaux et storytelling pour une concession de véhicules de luxe. Cliquez sur la miniature pour l'entendre.",
    groupe: 'halloween', src: prim('halloween').src }, new THREE.Object3D());
  const yEt = k => (etD[k] !== undefined ? etD[k] : 1.2);
  poser('Porsche991', -6.5, yEt(1), zTV + 1.42, Math.PI / 2 - 0.5, 1, o => { aTaille(o, { w: 0.25 });
    o.traverse(m => { if (m.isMesh) cliquable(m, 'La 991 de Talon Pointe', 'Clic · démarrer le moteur', () => { demarrage(); ouvrirFiche(idVoiture); }); }); });
  poser('Platine', -6.47, yMeuble, zTV + 0.42, Math.PI / 2, 1, o => aTaille(o, { w: 0.44 }));
  lampeChaude(-6.5, (etG[0] || 1.9) + 0.25, zTV - 1.42, 0.35, 1.3); lampeChaude(-6.5, (etD[0] || 1.9) + 0.25, zTV + 1.42, 0.35, 1.3);
  const lueurTV = new THREE.PointLight(0x7ea0ff, 1.1, 3.4, 2); lueurTV.position.set(-6.1, 1.55, zTV); monde.add(lueurTV);
  poser('Casque2', -6.5, (etG[1] !== undefined ? etG[1] : 1.2), zTV - 1.42, Math.PI / 2 + 0.4, 1, o => aTaille(o, { h: 0.2 }));
  // l'echarpe de Paris, accrochee a l'etagere : bleu nuit, le rouge au milieu, le liseré blanc
  const texEcharpe = toile(128, 1024, (g, w, h) => { g.fillStyle = '#0c1a3d'; g.fillRect(0, 0, w, h); g.fillStyle = '#da291c'; g.fillRect(w * 0.33, 0, w * 0.34, h);
    g.fillStyle = '#fff'; g.fillRect(w * 0.3, 0, w * 0.03, h); g.fillRect(w * 0.67, 0, w * 0.03, h);
    g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.font = '70px Anton, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('PARIS  ·  PARIS  ·  PARIS', 0, 0); g.restore();
    for (let y = 0; y < h; y += 3) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, y, w, 1); }
    g.clearRect(0, h - 40, w, 40); g.fillStyle = '#e9e9e9'; for (let x = 4; x < w; x += 8) g.fillRect(x, h - 40, 3, 36); });
  const ecusson = new Image(); ecusson.src = 'images/appart/psg.webp';
  ecusson.onload = () => { { const g = texEcharpe.image.getContext('2d'); g.drawImage(ecusson, 14, 780, 100, 100); g.drawImage(ecusson, 14, 140, 100, 100); texEcharpe.needsUpdate = true; } };
  const echarpe = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.95, 1, 12), new THREE.MeshStandardMaterial({ map: texEcharpe, roughness: 0.95, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 }));
  { const p = echarpe.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getY(i) + 0.47) * 3.2) * 0.012); echarpe.geometry.computeVertexNormals(); }
  echarpe.position.set(-6.43, (etG[0] !== undefined ? etG[0] : 1.5) - 0.47, zTV - 1.18); echarpe.rotation.y = Math.PI / 2; monde.add(echarpe);
  cliquable(echarpe, 'Paris, toujours', 'Le foot, ma grande passion', () => bruitage('feuille'));
  // la table basse : la manette, les livres de voitures, un magazine, un billet de match
  const yBasse = solA(-5.4, 2.6, 1.2);
  poser('Manette', -5.28, yBasse, 2.25, 2.3, 1, o => { aTaille(o, { w: 0.16 }); o.traverse(m => { if (m.isMesh) cliquable(m, 'La manette', 'Clic · mission suivante', () => { nMission++; peindreJeu(); bruitage('touche'); }); }); });
  const livre = (titre, sous, fond, encre, l, p, e, x, y, z, ry) => {
    const t = toile(512, 680, (g, w, h) => { g.fillStyle = fond; g.fillRect(0, 0, w, h); g.fillStyle = encre; g.font = '120px Anton, sans-serif'; g.fillText(titre, 36, h * 0.55);
      g.font = '500 26px "IBM Plex Mono", monospace'; g.fillText(sous, 40, h * 0.66); g.fillRect(40, h - 70, 80, 8); });
    const tr = toile(64, 64, (g, w, h) => { g.fillStyle = '#efeae0'; g.fillRect(0, 0, w, h); for (let k = 0; k < h; k += 2) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(0, k, w, 1); } });
    const b = new THREE.Mesh(new THREE.BoxGeometry(l, e, p), [mat(fond, 0.6), new THREE.MeshStandardMaterial({ map: tr }), new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 }), mat(fond, 0.6), new THREE.MeshStandardMaterial({ map: tr }), new THREE.MeshStandardMaterial({ map: tr })]);
    b.position.set(x, y + e / 2, z); b.rotation.y = ry; b.castShadow = true; b.receiveShadow = true; monde.add(b); return b; };
  livre('911', 'PORSCHE · 60 ANS', '#111214', '#ffffff', 0.32, 0.25, 0.04, -5.55, yBasse, 2.75, 0.08);
  livre('LE MANS', '24 HEURES', '#d42a1b', '#ffffff', 0.28, 0.22, 0.03, -5.53, yBasse + 0.04, 2.73, -0.1);
  // le magazine : sa campagne Halloween pour Talon Pointe en couverture
  const texMag = toile(600, 800, (g, w, h) => { g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, w, h); });
  { const im = new Image(); im.onload = () => { const g = texMag.image.getContext('2d'), w = 600, h = 800, r = Math.max(w / im.width, h / im.height);
      g.drawImage(im, (w - im.width * r) / 2, (h - im.height * r) / 2, im.width * r, im.height * r);
      g.fillStyle = '#fff'; g.font = '120px Anton, sans-serif'; g.fillText('J.M', 30, 130); g.fillStyle = '#d42a1b'; g.fillRect(30, 150, 120, 10);
      g.font = '600 26px "IBM Plex Mono", monospace'; g.fillStyle = '#fff'; g.fillText('DIRECTION ARTISTIQUE', 30, h - 40); texMag.needsUpdate = true; }; im.src = prim('halloween').src; }
  const mag = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28), new THREE.MeshStandardMaterial({ map: texMag, roughness: 0.4 }));
  mag.rotation.x = -Math.PI / 2; mag.rotation.z = 0.25; mag.position.set(-5.3, yBasse + 0.003, 2.7); mag.receiveShadow = true; monde.add(mag);
  cliquable(mag, 'Halloween chez Talon Pointe', 'Clic · voir la campagne', () => ouvrirFiche(idHall));
  // le billet du dernier match
  const texBillet = toile(512, 220, (g, w, h) => { g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c1a3d'; g.fillRect(0, 0, 150, h); g.fillStyle = '#da291c'; g.fillRect(60, 0, 30, h);
    g.fillStyle = '#0c1a3d'; g.font = '46px Anton, sans-serif'; g.fillText('PARC DES PRINCES', 170, 70); g.font = '500 22px "IBM Plex Mono", monospace'; g.fillStyle = '#333';
    g.fillText('PARIS · SAISON 2026-2027', 170, 115); g.fillText('TRIBUNE · RANG · PLACE', 170, 150); g.setLineDash([6, 6]); g.strokeStyle = '#999'; g.beginPath(); g.moveTo(420, 0); g.lineTo(420, h); g.stroke(); });
  const billetM = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.073), new THREE.MeshStandardMaterial({ map: texBillet, roughness: 0.7 }));
  billetM.rotation.x = -Math.PI / 2; billetM.rotation.z = -0.4; billetM.position.set(-5.15, yBasse + 0.004, 2.95); monde.add(billetM);
  cliquable(billetM, 'Un soir au Parc', 'Le foot, ma grande passion', () => bruitage('feuille'));
  // le ballon, au pied de la table basse
  let ballon = null;
  poser('Monstera', -4.85, 0, 3.95, 0.4, 1, o => aTaille(o, { h: 1.15 }));
  poser('Lampadaire', -3.75, 0, 0.95, 0, 0.9, () => lampeChaude(-3.75, 1.55, 0.95, 2.4, 4.5, 0xffb46a));
  poser('Ballon', -5.05, 0, 3.15, 0.7, 1, o => { aTaille(o, { h: 0.22 }); ballon = { o, y: o.position.y, t: 9 };
    o.traverse(m => { if (m.isMesh) cliquable(m, 'Le ballon', 'Clic · jongler', () => { ballon.t = 0; bruitage('tampon'); }); }); });
  // le maillot de Paris, encadre au mur
  const murSN = mur(0, 0.595 + 0.002, 0);
  const texMaillot = toile(800, 900, (g, w, h) => { g.fillStyle = '#f2f0eb'; g.fillRect(0, 0, w, h);
    const corps = () => { g.beginPath(); g.moveTo(250, 120); g.lineTo(340, 90); g.quadraticCurveTo(400, 140, 460, 90); g.lineTo(550, 120); g.lineTo(720, 240); g.lineTo(650, 360); g.lineTo(580, 320);
      g.lineTo(585, 800); g.lineTo(215, 800); g.lineTo(220, 320); g.lineTo(150, 360); g.lineTo(80, 240); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 30; g.shadowOffsetY = 12; g.fillStyle = '#0c1a3d'; corps(); g.fill(); g.restore();
    g.save(); corps(); g.clip(); g.fillStyle = '#da291c'; g.fillRect(330, 0, 140, h); g.fillStyle = '#fff'; g.fillRect(318, 0, 12, h); g.fillRect(470, 0, 12, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, y, w, 2); }
    const pl = g.createLinearGradient(0, 0, w, 0); pl.addColorStop(0, 'rgba(0,0,0,.25)'); pl.addColorStop(0.5, 'rgba(255,255,255,.06)'); pl.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = pl; g.fillRect(0, 0, w, h); g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(340, 90); g.quadraticCurveTo(400, 150, 460, 90); g.quadraticCurveTo(400, 125, 340, 90); g.fill();
  });
  ecusson.addEventListener('load', () => { const g = texMaillot.image.getContext('2d'); g.drawImage(ecusson, 470, 190, 80, 80);
    g.font = '600 26px "IBM Plex Sans", sans-serif'; g.fillStyle = 'rgba(255,255,255,.9)'; g.fillText('MAIGRET', 300, 760); texMaillot.needsUpdate = true;
    const b = texBillet.image.getContext('2d'); b.drawImage(ecusson, 30, 60, 100, 100); texBillet.needsUpdate = true; });
  const pMaillot = { titre: 'Le maillot de Paris', cat: 'Passion · le foot', w: 800, h: 900, src: '' };
  const imgMaillot = cadre(murSN, -5.85, 1.5, pMaillot, 0.95, 0.9, { sansCartel: true, bord: 0.035 }); imgMaillot.material.map = texMaillot;
  cliquable(imgMaillot, 'Le maillot de Paris', 'Le foot, ma grande passion', () => bruitage('feuille'));
  // de l'autre cote du salon, VOSS et Uber
  const murSS = mur(0, 4.285 - 0.002, Math.PI);                 // u = -x
  murSS.add(neon); murSS.add(halNeon);
  const idVoss = oeuvre(prim('voss'), cadre(murSS, 6.25, OEIL, prim('voss'), 0.5, 0.58));
  const idUber = oeuvre(prim('uber'), cadre(murSS, 5.3, OEIL, prim('uber'), 0.5, 0.58));
  lampeChaude(-5.3, 2.3, 2.4, 0.35, 4);

  // Paris la nuit derriere les vitres : la ville floue, et la tour Eiffel qui scintille au loin
  const texVille = toile(1600, 1000, (g, w, h) => {
    const ciel = g.createLinearGradient(0, 0, 0, h); ciel.addColorStop(0, '#05070f'); ciel.addColorStop(0.55, '#0d1430'); ciel.addColorStop(0.75, '#2a1f33'); ciel.addColorStop(1, '#120d14');
    g.fillStyle = ciel; g.fillRect(0, 0, w, h);
    // les toits, en silhouette
    g.fillStyle = '#06070b'; g.beginPath(); g.moveTo(0, h); let x = 0; while (x < w) { const hh = h * (0.62 + Math.random() * 0.12); g.lineTo(x, hh); x += 40 + Math.random() * 120; g.lineTo(x, hh); } g.lineTo(w, h); g.fill();
    // la tour Eiffel, doree
    const tx = w * 0.68, ty = h * 0.18; g.strokeStyle = '#d8a54a'; g.lineWidth = 3; g.shadowColor = '#ffc35a'; g.shadowBlur = 18;
    g.beginPath(); g.moveTo(tx - 70, h * 0.66); g.quadraticCurveTo(tx - 22, h * 0.42, tx, ty); g.quadraticCurveTo(tx + 22, h * 0.42, tx + 70, h * 0.66); g.stroke();
    for (const k of [0.36, 0.5, 0.58]) { g.beginPath(); const yy = h * k, d = (yy - ty) / (h * 0.66 - ty) * 66; g.moveTo(tx - d, yy); g.lineTo(tx + d, yy); g.stroke(); }
    g.shadowBlur = 0;
    // les fenetres et les lampadaires de la ville : un bokeh chaud
    for (let k = 0; k < 340; k++) { const bx = Math.random() * w, by = h * (0.6 + Math.random() * 0.4), r = 3 + Math.random() * 22, chaud = Math.random() < 0.8;
      const gr = g.createRadialGradient(bx, by, 0, bx, by, r); gr.addColorStop(0, chaud ? 'rgba(255,190,110,.55)' : 'rgba(170,200,255,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(bx - r, by - r, r * 2, r * 2); }
  });
  for (const [x, z, ry] of [[-1.4, 4.4, Math.PI], [-4.1, 4.9, Math.PI], [0.75, -2.9, -Math.PI / 2]]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.1), new THREE.MeshBasicMaterial({ map: texVille, toneMapped: false })); f.material.color.setScalar(0.9);
    f.position.set(x, 1.35, z); f.rotation.y = ry; monde.add(f); }
  // la ville eclaire un peu les vitres de l'interieur
  lampeChaude(-1.4, 1.4, 3.0, 0.5, 3, 0x8fa6e0);

  // ═══════════ la chambre : ses photos, ses videos ═══════════
  // l'ecran des videos sur le mur sombre
  const tvC = new THREE.Group(); tvC.position.set(-2.05, 1.5, -3.655 + 0.03); monde.add(tvC);
  boite(1.42, 0.82, 0.035, mat(0x0c0c0d, 0.35, 0.3), 0, 0, 0, tvC);
  const texCartes = videos.slice(0, 5).map(v => {
    const id = (v.vsrc.match(/(?:youtu\.be\/|v=)([\w-]{11})/) || [])[1];
    const carte = toile(960, 540, (g, W, H) => { g.fillStyle = '#0b0d11'; g.fillRect(0, 0, W, H); g.fillStyle = '#d42a1b'; g.fillRect(0, 0, W, 10);
      g.font = '64px Anton, sans-serif'; g.fillStyle = '#fff'; g.fillText(v.titre.slice(0, 26), 50, 300); g.font = '500 24px "IBM Plex Mono", monospace'; g.fillStyle = '#a9b7c6'; g.fillText(v.cat.toUpperCase().slice(0, 48), 50, 350); });
    const src = v.poster || (id ? 'images/videos/' + id + '.webp' : '');
    const t = { map: carte };
    if (src) chargeur.load(src, tx => { tx.colorSpace = THREE.SRGBColorSpace; t.map = tx; }, undefined, () => {});
    return t;
  });
  const matEcran = new THREE.MeshBasicMaterial({ map: texCartes.length ? texCartes[0].map : null, toneMapped: false }); matEcran.color.setScalar(0.85);
  const ecran = new THREE.Mesh(new THREE.PlaneGeometry(1.38, 0.78), matEcran); ecran.position.z = 0.019; tvC.add(ecran);
  const halTV = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), additif(texHalo, 0x9fc0ff, 0.07)); halTV.position.z = -0.01; tvC.add(halTV);
  const idsVideos = videos.slice(0, 5).map(v => { const o = { titre: v.titre, cat: v.cat, desc: v.desc, video: v.vsrc };
    const id = oeuvres.length; oeuvres.push({ p: o, mesh: ecran }); return id; });
  let vCourante = 0;
  cliquable(ecran, 'Mes vidéos', 'Clic · ouvrir celle-ci', () => ouvrirFiche(idsVideos[vCourante]));
  // au-dessus du lit : ses photos de voitures
  const murLit = mur(0, -0.388 - 0.002, Math.PI);               // u = -x
  const idsAuto = [];
  [[3.05, 0], [2.3, 3], [1.55, 1]].forEach(([u, k]) => { idsAuto[k] = oeuvre(autos[k], cadre(murLit, u, 1.6, autos[k], 0.55, 0.6)); });
  // le mur blanc : la serie de nuit, en grille
  const murNuit = mur(-3.735 + 0.002, 0, Math.PI / 2);         // u = -z
  const idsNuit = nuits.map((p, k) => oeuvre(p, cadre(murNuit, 1.75 + (k % 2) * 0.72 - 0.36, 1.85 - Math.floor(k / 2) * 0.52, p, 0.36, 0.55)));
  // un tirage de plus, a gauche de l'ecran
  if (autos[2]) idsAuto[2] = oeuvre(autos[2], cadre(mur(0, -3.655 + 0.002, 0), -3.18, 1.55, autos[2], 0.5, 0.4));
  // le trepied et le Pentax, tournes vers la fenetre
  poser('Trepied', -0.75, 0, -2.95, 2.4, 1, o => { const b = aTaille(o, { h: 1.32 });
    poser('Pentax', -0.75, b.max.y - 0.062, -2.95, -0.6, 1, p => { aTaille(p, { w: 0.22 });
      [o, p].forEach(x => x.traverse(m => { if (m.isMesh) cliquable(m, 'Mon Pentax', 'Clic · déclencher', () => { declencher(); ouvrirFiche(idsNuit[0]); }); })); }); });
  // les deux suspensions de chevet, et la lueur de l'ecran
  lampeChaude(-3.0, 1.08, -0.72, 1.3, 3.2, 0xffb062); lampeChaude(-0.85, 1.08, -0.72, 1.3, 3.2, 0xffb062);
  lampeChaude(-1.9, 2.3, -1.9, 0.3, 4);
  const lueurTVc = new THREE.PointLight(0x9fb8ff, 0.9, 3.2, 2); lueurTVc.position.set(-2.05, 1.5, -3.2); monde.add(lueurTVc);

  // ═══════════ le studio : la table ou il cree, et ou la visite se termine ═══════════
  const yT = solA(-2.25, 2.1, 1.5), xT = -2.25, zT = 2.1;
  // le portable : un mail deja pret
  const texMail = toile(800, 500, (g, w, h) => { g.fillStyle = '#f2efe9'; g.fillRect(0, 0, w, h); g.fillStyle = '#d42a1b'; g.fillRect(0, 0, w, 10);
    g.fillStyle = '#121214'; g.font = '600 34px "IBM Plex Sans", sans-serif'; g.fillText('Nouveau message', 40, 80);
    g.font = '500 26px "IBM Plex Mono", monospace'; g.fillStyle = '#555'; g.fillText('À : ' + MAIL, 40, 150);
    g.fillText('Objet : Alternance en direction artistique', 40, 195); g.fillStyle = '#121214'; g.font = '400 28px "IBM Plex Sans", sans-serif';
    g.fillText('Bonjour Jaurys,', 40, 270); g.fillText('nous aimerions vous rencontrer…', 40, 315);
    g.fillStyle = '#d42a1b'; g.fillRect(40, 380, 220, 64); g.fillStyle = '#fff'; g.font = '600 26px "IBM Plex Mono", monospace'; g.fillText('Envoyer ↗', 70, 422); });
  texMail.flipY = false;                                  // les textures d'un glTF ne sont pas retournees
  poser('Macbook16', xT + 0.15, yT, zT - 0.12, -0.15, 1, o => { aTaille(o, { w: 0.36 });
    o.traverse(m => { if (!m.isMesh) return; const mm = m.material;
      if (mm && mm.emissiveMap) { m.material = mm.clone(); m.material.emissiveMap = texMail; m.material.map = texMail; m.material.emissive = new THREE.Color(0.85, 0.85, 0.85); m.material.color = new THREE.Color(0, 0, 0); }
      cliquable(m, MAIL, 'Clic · écrire', () => { location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Alternance en direction artistique'); }); }); });
  // le CV, le telephone
  const cvPapier = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.297), new THREE.MeshStandardMaterial({ map: texture('images/cv-apercu.jpg'), roughness: 0.85 }));
  cvPapier.rotation.x = -Math.PI / 2; cvPapier.rotation.z = -0.12; cvPapier.position.set(xT - 0.32, yT + 0.002, zT + 0.12); monde.add(cvPapier);
  cliquable(cvPapier, 'Mon CV', 'Clic · ouvrir le PDF', () => window.open('CV-Jaurys-Maigret.pdf', '_blank'));
  poser('Iphone', xT + 0.55, yT, zT + 0.1, 0.35, 1, o => { o.rotation.x = -Math.PI / 2; aTaille(o, { w: 0.165 });
    o.traverse(m => { if (m.isMesh) cliquable(m, TEL, 'Clic · appeler', () => { location.href = 'tel:+33609977401'; }); }); });
  poser('Tasse', xT + 0.62, yT, zT - 0.32, 0.4, 1, o => aTaille(o, { h: 0.095 }));
  poser('Pothos', -0.45, 0, 2.95, 0.6, 1, o => aTaille(o, { h: 0.95 }));
  // ses tirages etales, comme apres une seance de selection
  [[autos[0], -0.75, 0.05, 0.3], [nuits[1], -0.6, -0.18, -0.2], [autos[3], 0.6, 0.18, 0.15], [prim('voss'), -0.9, -0.12, -0.35]].forEach(([p, dx, dz, r], k) => {
    if (!p) return; const w = 0.2, h = w * p.h / p.w;
    const t = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.012, h + 0.012), new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.9 }));
    t.rotation.x = -Math.PI / 2; t.rotation.z = r; t.position.set(xT + dx, yT + 0.001 + k * 0.0006, zT + dz); monde.add(t);
    const im = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture(p.src), roughness: 0.45 })); im.position.z = 0.0004; t.add(im); });
  // un nuancier ouvert sur son rouge
  const texNuance = toile(64, 256, (g, w, h) => { const c = ['#d42a1b', '#b8261a', '#ff4433', '#0b0e13', '#f2f0eb']; c.forEach((col, k) => { g.fillStyle = col; g.fillRect(0, k * h / 5, w, h / 5); }); });
  for (let k = 0; k < 5; k++) { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.19), new THREE.MeshStandardMaterial({ map: texNuance, roughness: 0.6 }));
    n.rotation.x = -Math.PI / 2; n.rotation.z = 0.9 + k * 0.16; n.position.set(xT + 0.5, yT + 0.002 + k * 0.0008, zT - 0.22); monde.add(n); }
  // l'affiche de fin, au mur de la salle a manger
  const texTitre = toile(1000, 1300, (g, w, h) => { g.fillStyle = '#0b0e13'; g.fillRect(0, 0, w, h);
    g.font = '500 30px "IBM Plex Mono", monospace'; g.letterSpacing = '10px'; g.fillStyle = '#ff4433'; g.fillText('ALTERNANCE · DÈS MAINTENANT', 70, 130);
    g.letterSpacing = '0px'; g.font = '200px Anton, sans-serif'; g.fillStyle = '#ffffff'; g.fillText('PARLONS', 64, 420); g.fillText('DE VOTRE', 64, 640); g.fillStyle = '#d42a1b'; g.fillText('PROJET.', 64, 860);
    g.font = '500 30px "IBM Plex Mono", monospace'; g.fillStyle = '#c9d0d8'; g.fillText('JAURYS MAIGRET', 70, 1060); g.fillText('DIRECTION ARTISTIQUE · PARIS', 70, 1110); });
  const murSam = mur(0, 0.737 + 0.002, 0);
  const pTitre = { titre: 'Parlons de votre projet.', cat: 'Contact', w: 1000, h: 1300, src: '' };
  const imgTitre = cadre(murSam, -2.95, 1.5, pTitre, 0.85, 0.65, { sansCartel: true, sansPP: true, bord: 0.03 }); imgTitre.material.map = texTitre;
  cliquable(imgTitre, 'Parlons de votre projet.', 'Clic · écrire à Jaurys', () => { location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Alternance en direction artistique'); });
  lampeChaude(-2.25, 1.75, 2.1, 2.2, 3.6, 0xffbd78);                  // la suspension au-dessus de la table

  // ═══════════ les sons et les gestes ═══════════
  const flashs = [{ lum: new THREE.PointLight(0xf4f6ff, 0, 7, 2), k: 0 }];
  flashs[0].lum.position.set(-0.9, 1.5, -2.6); monde.add(flashs[0].lum);
  function declencher() { bruitage('obturateur'); flashs.forEach(f => { f.k = 1; }); }
  function devoiler() {}
  let demarre = 0;
  function demarrage() {
    if (!SON || !SON.estActif() || !SON.moteur) { bruitage('klaxon'); return; }
    if (demarre) return;
    if (SON.moteurReel && SON.moteurReel('demarrage', { pan: -0.3 })) { demarre = 1; setTimeout(() => { demarre = 0; }, 9300); return; }
    bruitage('klaxon');
  }
  let miroir = null;

  // ═══════════ le rail : les arrets de la camera ═══════════
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // le plan de circulation : la camera passe par le couloir et par les portes, jamais a travers un mur
  const NOEUDS = { E: V(-4.4, 1.6, -4.2), Cb: V(-4.38, 1.6, -2.9), Cm: V(-4.38, 1.6, -1.2), Cs: V(-4.3, 1.6, 0.85), S: V(-4.6, 1.58, 2.3),
    D: V(-2.6, 1.65, 2.75), Bp: V(-3.45, 1.6, -2.9), B: V(-2.2, 1.6, -2.1) };
  const LIENS = { E: ['Cb'], Cb: ['E', 'Cm', 'Bp'], Cm: ['Cb', 'Cs'], Cs: ['Cm', 'S', 'D'], S: ['Cs', 'D'], D: ['Cs', 'S'], Bp: ['Cb', 'B'], B: ['Bp'] };
  function chemin(a, b) { if (a === b) return [a]; const prec = { [a]: null }, file = [a];
    while (file.length) { const n = file.shift(); for (const v of LIENS[n]) if (!(v in prec)) { prec[v] = n; file.push(v); } }
    const c = []; for (let n = b; n; n = prec[n]) c.unshift(n); return c; }
  const arrets = [
    { cam: V(-4.4, 1.62, -4.55), vise: V(-4.3, 1.4, 1.5), ids: [], nom: "L'entrée", n: 'E' },
    { cam: V(-4.62, 1.58, -2.55), vise: V(-3.795, 1.45, -0.85), ids: [idHermes, idAtol, idHall], nom: 'Le couloir', n: 'Cm' },
    { cam: V(-4.15, 1.58, -2.4), vise: V(-4.992, 1.45, -1.36), ids: [idFive], nom: 'Le couloir', n: 'Cm' },
    { cam: V(-4.05, 1.5, zTV), vise: V(-6.66, 1.3, zTV), ids: [idVoiture], nom: 'Le salon', n: 'S' },
    { cam: V(-4.45, 1.32, 3.7), vise: V(-5.45, 0.45, 2.55), ids: [], nom: 'Le salon', n: 'S' },
    { cam: V(-5.8, 1.58, 3.55), vise: V(-5.8, 1.45, 0.595), ids: [], nom: 'Le salon', n: 'S' },
    { cam: V(-5.75, 1.58, 1.35), vise: V(-5.75, 1.6, 4.285), ids: [idVoss, idUber], nom: 'Le salon', n: 'S' },
    { cam: V(-1.95, 1.6, -0.85), vise: V(-2.0, 1.45, -3.655), ids: idsVideos.concat(idsAuto[2] !== undefined ? [idsAuto[2]] : []), nom: 'La chambre', n: 'B' },
    { cam: V(-1.95, 1.62, -3.15), vise: V(-2.25, 1.55, -0.388), ids: [idsAuto[0], idsAuto[3], idsAuto[1]].filter(x => x !== undefined), nom: 'La chambre', n: 'B' },
    { cam: V(-1.05, 1.6, -1.45), vise: V(-3.735, 1.5, -1.45), ids: idsNuit, nom: 'La chambre', n: 'B' },
    { cam: V(-2.25, 1.72, 3.05), vise: V(-2.4, 0.95, 1.25), ids: [], nom: 'Le studio', fin: true, n: 'D' },
  ];
  const STATIONS = [];
  arrets.forEach((a, i) => { if (!STATIONS.length || STATIONS[STATIONS.length - 1].nom !== a.nom) STATIONS.push({ nom: a.nom, i }); });
  // en portrait, l'image est etroite : la camera recule un peu (sans traverser les murs : on sonde)
  if (innerHeight > innerWidth) arrets.forEach(a => {
    const d = a.cam.clone().sub(a.vise).setY(0), l = d.length(); if (l < 0.1) return; d.normalize();
    const p = surface(a.cam.x, a.cam.y, a.cam.z, d.x, 0, d.z); const libre = p ? p.distanceTo(a.cam) - 0.25 : 0.9;
    a.cam.addScaledVector(d, Math.max(0, Math.min(0.9, l * 0.35, libre)));
  });
  // un trajet par troncon : d'un arret a l'autre en passant par les noeuds du plan
  const troncons = arrets.slice(1).map((a, i) => { const p = arrets[i];
    let pts = [p.cam];
    if (p.n !== a.n) chemin(p.n, a.n).forEach(k => pts.push(NOEUDS[k].clone()));
    pts.push(a.cam);
    pts = pts.filter((q, k) => k === 0 || q.distanceTo(pts[k - 1]) > 0.35);
    const c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5) : new THREE.LineCurve3(pts[0], pts[pts.length - 1]);
    c.long = pts.length > 2; return c; });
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
    for (const fl of flashs) { fl.k *= Math.pow(0.002, dt); fl.lum.intensity = fl.k * 30; }
    const tt = t * 0.001;
    if (ballon && ballon.t < 2.4) { ballon.t += dt; const k = ballon.t, rb = [0, 0.55, 0.98, 1.3, 1.52, 1.66], hb = [0.55, 0.3, 0.14, 0.06, 0.02];
      let y = 0; for (let j = 0; j < hb.length; j++) if (k >= rb[j] && k < rb[j + 1]) { const u = (k - rb[j]) / (rb[j + 1] - rb[j]); y = 4 * hb[j] * u * (1 - u); if (u < 0.08 && j > 0 && !ballon['b' + j]) { ballon['b' + j] = 1; bruitage('pas'); } }
      if (k >= 2.3) for (let j = 1; j < 6; j++) delete ballon['b' + j];
      ballon.o.position.y = ballon.y + y; ballon.o.rotation.x = -k * 3.2; }
    // le neon gresille un peu
    const gr = Math.sin(tt * 0.7) > 0.985 ? 0.4 + Math.random() * 0.4 : 1;
    neon.material.opacity = gr; halNeon.material.opacity = 0.22 * gr * (0.92 + pouls * 0.1); lNeon.intensity = 1.6 * gr;
    for (const { l, i } of lumieres) l.intensity = i * (0.96 + pouls * 0.05);
    tEcran += dt;
    if (texCartes.length && tEcran > 4.5) { tEcran = 0; vCourante = (vCourante + 1) % texCartes.length; matEcran.map = texCartes[vCourante].map; matEcran.needsUpdate = true; }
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
      sp.intensity = a.fin ? 4 : a.voiture ? 5 : 6;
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
