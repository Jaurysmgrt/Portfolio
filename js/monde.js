// ═══════════════════════════════════════════════════════════════════════
// L'APPARTEMENT — le loft de Jaurys Maigret, le soir
//
// On n'y marche pas : on fait defiler, et la camera glisse sur un rail,
// comme un travelling de cinema, un arret par geste. Un grand loft de beton :
// le salon (la tele, GTA VI, les vinyles de ses campagnes), le mur galerie
// et le maillot du PSG, le coin photo, et le bureau, ou la visite se termine.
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

  // ═══════════ le loft ═══════════
  // Un grand loft de beton, le soir : canape vert, tapis damier, lampes
  // orange, vinyles, et partout le travail de Jaurys (ses campagnes en
  // pochettes de disques, ses affiches au mur, ses photos dans le coin photo).
  const HAUT = 4.2, LX = 5, LZ = 4;                 // le volume : x de -5 a 5, z de -4 a 4
  const OEIL = 1.6;
  const matLaiton = mat(0xc9a36a, 0.3, 1);
  const matNoir = mat(0x0d0d0f, 0.55, 0.6);

  // ── la lumiere : la penombre du soir, et des flaques orange ──
  monde.add(new THREE.AmbientLight(0x56607e, 0.32));
  monde.add(new THREE.HemisphereLight(0x6f7ca6, 0x24160c, 0.16));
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

  // ═══════════ le volume : beton a banches, parquet en chevrons ═══════════
  const tx = (n, rep, lin) => { const t = texture('textures/loft/' + n + '.webp', null, lin); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); return t; };
  const matBeton = (rx, ry) => new THREE.MeshStandardMaterial({ map: tx('concrete_slab_wall_diff', [rx, ry]), normalMap: tx('concrete_slab_wall_nor', [rx, ry], true), roughnessMap: tx('concrete_slab_wall_rough', [rx, ry], true), roughness: 1, color: 0xd9d6d0 });
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(LX * 2, LZ * 2), new THREE.MeshStandardMaterial({ map: tx('herringbone_parquet_diff', [4, 3.2]), normalMap: tx('herringbone_parquet_nor', [4, 3.2], true),
    roughnessMap: tx('herringbone_parquet_rough', [4, 3.2], true), roughness: 1, color: 0xb59a86 }));
  sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; monde.add(sol);
  const murP = (w, h, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matBeton(w / 2.6, h / 2.6)); m.position.set(x, h / 2, z); m.rotation.y = ry; m.receiveShadow = true; monde.add(m); return m; };
  murP(LX * 2, HAUT, 0, -LZ, 0); murP(LZ * 2, HAUT, -LX, 0, Math.PI / 2); murP(LZ * 2, HAUT, LX, 0, -Math.PI / 2);
  // le mur de devant : la verriere, et derriere Paris la nuit
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(LX * 2, LZ * 2), new THREE.MeshStandardMaterial({ map: tx('concrete_slab_wall_diff', [3, 2.4]), color: 0x6c6a66, roughness: 1 }));
  pl.rotation.x = Math.PI / 2; pl.position.y = HAUT; monde.add(pl);
  // plinthes noires
  for (const [w, x, z, ry] of [[LX * 2, 0, -LZ + 0.01, 0], [LZ * 2, -LX + 0.01, 0, Math.PI / 2], [LZ * 2, LX - 0.01, 0, -Math.PI / 2]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.015), matNoir); p.position.set(x, 0.04, z); p.rotation.y = ry; monde.add(p); }
  // les poutres d'acier noir et le rail de spots
  for (let k = -2; k <= 2; k++) boite(0.16, 0.32, LZ * 2, matNoir, k * 2.1, HAUT - 0.16, 0);
  for (const x of [-2.6, 2.6]) { boite(0.04, 0.03, LZ * 1.7, matNoir, x, HAUT - 0.5, 0); }
  const gaine = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, LX * 2, 20), mat(0x15161a, 0.45, 0.7)); gaine.rotation.z = Math.PI / 2; gaine.position.set(0, HAUT - 0.45, -LZ + 0.3); monde.add(gaine);
  // la verriere : montants d'acier noir, et la ville derriere
  const texVille = toile(2048, 1100, (g, w, h) => {
    const ciel = g.createLinearGradient(0, 0, 0, h); ciel.addColorStop(0, '#04060d'); ciel.addColorStop(0.5, '#0c1430'); ciel.addColorStop(0.72, '#2c2036'); ciel.addColorStop(1, '#100b12');
    g.fillStyle = ciel; g.fillRect(0, 0, w, h);
    g.fillStyle = '#05060a'; g.beginPath(); g.moveTo(0, h); let x = 0; while (x < w) { const hh = h * (0.6 + Math.random() * 0.14); g.lineTo(x, hh); x += 50 + Math.random() * 140; g.lineTo(x, hh); } g.lineTo(w, h); g.fill();
    const tx2 = w * 0.62, ty = h * 0.12; g.strokeStyle = '#e0a84c'; g.lineWidth = 4; g.shadowColor = '#ffbf55'; g.shadowBlur = 22;
    g.beginPath(); g.moveTo(tx2 - 95, h * 0.66); g.quadraticCurveTo(tx2 - 26, h * 0.4, tx2, ty); g.quadraticCurveTo(tx2 + 26, h * 0.4, tx2 + 95, h * 0.66); g.stroke();
    for (const k of [0.33, 0.48, 0.58]) { const yy = h * k, d = (yy - ty) / (h * 0.66 - ty) * 90; g.beginPath(); g.moveTo(tx2 - d, yy); g.lineTo(tx2 + d, yy); g.stroke(); }
    g.shadowBlur = 0;
    for (let k = 0; k < 520; k++) { const bx = Math.random() * w, by = h * (0.58 + Math.random() * 0.42), r = 3 + Math.random() * 26, chaud = Math.random() < 0.78;
      const gr = g.createRadialGradient(bx, by, 0, bx, by, r); gr.addColorStop(0, chaud ? 'rgba(255,186,105,.5)' : 'rgba(165,195,255,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(bx - r, by - r, r * 2, r * 2); }
  });
  const ville = new THREE.Mesh(new THREE.PlaneGeometry(16, 8.6), new THREE.MeshBasicMaterial({ map: texVille, toneMapped: false })); ville.material.color.setScalar(0.85);
  ville.position.set(0, 2.3, LZ + 2.2); ville.rotation.y = Math.PI; monde.add(ville);
  const verre = new THREE.Mesh(new THREE.PlaneGeometry(LX * 2, HAUT), new THREE.MeshPhysicalMaterial({ color: 0x0b0e14, roughness: 0.05, transparent: true, opacity: 0.12, depthWrite: false }));
  verre.position.set(0, HAUT / 2, LZ); verre.rotation.y = Math.PI; monde.add(verre);
  for (let k = -5; k <= 5; k++) boite(0.06, HAUT, 0.08, matNoir, k * 1.0, HAUT / 2, LZ);
  for (const y of [0.05, 1.05, 2.7, HAUT - 0.05]) boite(LX * 2, 0.06, 0.08, matNoir, 0, y, LZ);
  lampeChaude(0, 2.2, LZ - 0.6, 0.35, 4, 0x8ea6e6);                       // la ville bleuit un peu la verriere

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
      o.y = HAUT - 0.55; spotTableau(o.x, o.y, o.z, c.x, c.y, c.z, opts.spot || 6); }
    return img;
  }

  // ═══════════ les donnees ═══════════
  const prim = g => pieces.find(p => p.groupe === g && !p.secondaire);
  const autos = pieces.filter(p => !p.groupe && !/nuit-/.test(p.src));
  const nuits = pieces.filter(p => /nuit-/.test(p.src));
  const MAILTO = () => { location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Alternance en direction artistique'); };

  // ═══════════ le fond : le meuble a lattes, la tele, le caisson lumineux, les vinyles ═══════════
  const zF = -LZ;
  poser('modern_wooden_cabinet', -0.2, 0, zF + 0.26, 0, 1, o => { aTaille(o, { w: 2.3 }); });
  ombreSol(-0.2, zF + 0.3, 2.7, 0.9, 0.5);
  const yMeuble = 0.56;                                  // le dessus du meuble (verifie a la capture)
  // la tele, au mur
  const tvS = new THREE.Group(); tvS.position.set(-0.2, 1.5, zF + 0.045); monde.add(tvS);
  boite(1.62, 0.93, 0.035, mat(0x060607, 0.3, 0.4), 0, 0, 0, tvS);
  const ecranJeu = toile(1280, 720, (g, W, H) => { g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H); });
  const matJeu = new THREE.MeshBasicMaterial({ map: ecranJeu, toneMapped: false }); matJeu.color.setScalar(0.92);
  const ecranS = new THREE.Mesh(new THREE.PlaneGeometry(1.58, 0.89), matJeu); ecranS.position.z = 0.019; tvS.add(ecranS);
  const halS = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.1), additif(texHalo, 0x7fa0ff, 0.09)); halS.position.z = 0.002; tvS.add(halS);
  const lueurTV = new THREE.PointLight(0x7f9fff, 1.4, 4.5, 2); lueurTV.position.set(-0.2, 1.4, zF + 0.9); monde.add(lueurTV);
  // l'ecran alterne : l'ecran titre de GTA VI, et ses videos
  let imCouv = null, nEcran = 0;
  const vids = videos.slice(0, 5).map(v => { const id = (v.vsrc.match(/(?:youtu\.be\/|v=)([\w-]{11})/) || [])[1]; const o = { v, im: null };
    const src = v.poster || (id ? 'images/videos/' + id + '.webp' : ''); if (src) { const im = new Image(); im.onload = () => { o.im = im; if (nEcran > 0) peindreEcran(); }; im.src = src; } return o; });
  const idsVideos = vids.map(o => { const id = oeuvres.length; oeuvres.push({ p: { titre: o.v.titre, cat: o.v.cat, desc: o.v.desc, video: o.v.vsrc }, mesh: ecranS }); return id; });
  function peindreEcran() {
    const c = ecranJeu.image, g = c.getContext('2d'), W = c.width, H = c.height; g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
    if (nEcran === 0) {
      if (imCouv) { g.filter = 'blur(28px) saturate(1.3) brightness(.5)'; g.drawImage(imCouv, -60, -H * 0.55, W + 120, (W + 120) * imCouv.height / imCouv.width); g.filter = 'none';
        const hh = H * 0.86, ww = hh * imCouv.width / imCouv.height; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 40; g.drawImage(imCouv, (W - ww) / 2, H * 0.05, ww, hh); g.shadowBlur = 0; }
      g.textAlign = 'center'; g.font = '600 30px "IBM Plex Sans", sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText('Appuyez sur ✕', W / 2, H - 24);
    } else { const o = vids[(nEcran - 1) % vids.length]; if (o && o.im) { const r = Math.max(W / o.im.width, H / o.im.height); g.drawImage(o.im, (W - o.im.width * r) / 2, (H - o.im.height * r) / 2, o.im.width * r, o.im.height * r); }
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, H - 92, W, 92); g.fillStyle = '#d42a1b'; g.fillRect(0, H - 92, 10, 92);
      g.font = '44px Anton, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(o ? o.v.titre.slice(0, 40) : '', 36, H - 34);
      g.beginPath(); g.fillStyle = 'rgba(255,255,255,.9)'; g.moveTo(W - 90, H - 66); g.lineTo(W - 90, H - 26); g.lineTo(W - 56, H - 46); g.fill(); }
    ecranJeu.needsUpdate = true; }
  { const ic = new Image(); ic.onload = () => { imCouv = ic; peindreEcran(); }; ic.src = 'images/appart/gta-vi.webp'; peindreEcran(); }
  cliquable(ecranS, 'La télé', 'Clic · GTA VI ou mes vidéos', () => { if (nEcran === 0) { bruitage('touche'); nEcran = 1; peindreEcran(); } else ouvrirFiche(idsVideos[(nEcran - 1) % vids.length]); });
  // le caisson lumineux au-dessus : son message
  const texCaisson = toile(1600, 400, (g, w, h) => { const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#fffaf2'); d.addColorStop(1, '#f1e9dc'); g.fillStyle = d; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d42a1b'; g.font = '230px Anton, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ALTERNANCE', w / 2, h * 0.47);
    g.font = '500 40px "IBM Plex Mono", monospace'; g.fillStyle = '#8b1a10'; g.fillText('D I S P O N I B L E', w / 2, h * 0.88); });
  const caisson = new THREE.Group(); caisson.position.set(-0.2, 2.55, zF + 0.08); monde.add(caisson);
  boite(1.66, 0.44, 0.12, mat(0xe9e4db, 0.5), 0, 0, 0, caisson);
  const faceC = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.405), new THREE.MeshBasicMaterial({ map: texCaisson, toneMapped: false })); faceC.position.z = 0.061; caisson.add(faceC);
  const halC = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.6), additif(texHalo, 0xffe2c4, 0.16)); halC.position.z = -0.05; caisson.add(halC);
  lampeChaude(-0.2, 2.45, zF + 0.55, 1.1, 3, 0xfff0dc);
  cliquable(faceC, 'Alternance · disponible', 'Clic · m’écrire', MAILTO);
  // la console, la manette sur le meuble, le boitier de GTA VI
  poser('PS5', -1.05, yMeuble, zF + 0.3, 0, 1, o => aTaille(o, { h: 0.39 }));
  const boitier = (titre, couleur, x, z, ry, src) => { const t = toile(256, 320, (g, w, h) => { const d = g.createLinearGradient(0, 0, w, h); d.addColorStop(0, couleur[0]); d.addColorStop(1, couleur[1]);
      g.fillStyle = d; g.fillRect(0, 0, w, h); g.fillStyle = '#1b3fae'; g.fillRect(0, 0, w, 34); g.fillStyle = '#fff'; g.font = '600 18px "IBM Plex Sans", sans-serif'; g.fillText('PS5', 14, 24);
      g.font = '96px Anton, sans-serif'; g.textAlign = 'center'; g.fillText(titre, w / 2, h * 0.62); });
    if (src) { const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'); g.drawImage(im, 0, 34, 256, 286); t.needsUpdate = true; }; im.src = src; }
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.17, 0.014), [mat(0x1b3fae, 0.4), mat(0x1b3fae, 0.4), mat(0xffffff, 0.4), mat(0xffffff, 0.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.3 }), mat(0x111111, 0.5)]);
    b.position.set(x, yMeuble + 0.085, z); b.rotation.set(-0.12, ry, 0); b.castShadow = true; monde.add(b); return b; };
  const gta = boitier('GTA VI', ['#ff6aa8', '#3b1b5a'], 0.78, zF + 0.32, -0.12, 'images/appart/gta-vi.webp');
  boitier('FC 26', ['#0d1f4a', '#d42a1b'], 0.93, zF + 0.3, 0.05);
  cliquable(gta, 'GTA VI', 'Clic · lancer le jeu', () => { nEcran = 0; peindreEcran(); bruitage('touche'); });
  poser('Platine', 0.45, yMeuble, zF + 0.27, 0, 1, o => aTaille(o, { w: 0.42 }));
  // les vinyles : ses campagnes en pochettes, sur trois tablettes
  const xV = 2.35;
  const pochettes = [prim('hermes'), prim('atol'), prim('fiveguys'), prim('halloween'), prim('voss'), prim('uber'),
    pieces.find(p => /five-guys-hiver/.test(p.src)), pieces.find(p => /voss-rue/.test(p.src)), pieces.find(p => /uber-mexico/.test(p.src))].filter(Boolean);
  const idsPochettes = [];
  [1.05, 1.55, 2.05].forEach((y, r) => { boite(1.42, 0.022, 0.12, mat(0x1a1310, 0.6), xV, y, zF + 0.06); boite(1.42, 0.02, 0.012, mat(0x1a1310, 0.6), xV, y + 0.03, zF + 0.115);
    for (let k = 0; k < 3; k++) { const p = pochettes[r * 3 + k]; if (!p) continue;
      const t = toile(512, 512, (g, w, h) => { g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, w, h); });
      const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'), s = Math.min(512 / im.width, 512 / im.height); g.drawImage(im, (512 - im.width * s) / 2, (512 - im.height * s) / 2, im.width * s, im.height * s);
        g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, 0, 6, 512); t.needsUpdate = true; }; im.src = p.src;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.31, 0.006), [mat(0x111111, 0.5), mat(0x111111, 0.5), mat(0x111111, 0.5), mat(0x111111, 0.5), new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 }), mat(0x111111, 0.5)]);
      m.position.set(xV - 0.46 + k * 0.46, y + 0.168, zF + 0.075); m.rotation.x = -0.08 - (k === 1 ? 0.04 : 0); m.castShadow = true; monde.add(m);
      idsPochettes.push(oeuvre(Object.assign({}, p), m)); } });
  spotTableau(xV, HAUT - 0.55, zF + 1.3, xV, 1.6, zF, 7);
  poser('Vinyles', xV - 0.45, 0, zF + 0.4, -0.3, 1, o => aTaille(o, { h: 0.34 }));
  // les plantes du fond
  poser('potted_plant_02', -1.85, 0, zF + 0.45, 0.5, 1, o => aTaille(o, { h: 1.05 }));
  poser('Monstera', 3.55, 0, zF + 0.5, 2.2, 1, o => aTaille(o, { h: 1.4 }));

  // ═══════════ le salon : tapis damier, canape vert, table ronde, lampes orange ═══════════
  const texDamier = toile(1024, 768, (g, w, h) => { const n = 8, c = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? '#e9dcc6' : '#141518'; g.fillRect(i * c, j * c, c, c); }
    const img = g.getImageData(0, 0, w, h), d = img.data; for (let k = 0; k < d.length; k += 4) { const n2 = (Math.random() - 0.5) * 22; d[k] += n2; d[k + 1] += n2; d[k + 2] += n2; } g.putImageData(img, 0, 0); });
  const tapis = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.55), new THREE.MeshStandardMaterial({ map: texDamier, roughness: 1, bumpMap: texToileB, bumpScale: 0.8 }));
  tapis.rotation.x = -Math.PI / 2; tapis.position.set(-0.1, 0.008, 0.55); tapis.receiveShadow = true; monde.add(tapis);
  poser('Camaleonda', -0.1, 0, 2.05, Math.PI, 1, o => { aTaille(o, { w: 3.3 }); teinter(o, 0x355c35, 0.92, true); });
  ombreSol(-0.1, 2.05, 3.8, 1.6, 0.6);
  poser('throw_pillows_01', -0.95, 0.42, 2.25, Math.PI + 0.3, 1, o => aTaille(o, { w: 0.62 }));
  poser('coffee_table_round_01', -0.1, 0, 0.45, 0, 1, o => { aTaille(o, { w: 1.0 }); });
  ombreSol(-0.1, 0.45, 1.4, 1.4, 0.55);
  const yTable = 0.42;
  poser('mid_century_lounge_chair', -2.1, 0, -0.35, 2.2, 1, o => aTaille(o, { h: 1.0 }));
  poser('Ottoman_01', 1.75, 0, -0.25, 0.3, 1, o => aTaille(o, { h: 0.42 }));
  // la lampe Arco qui se penche au-dessus de la table, son abat-jour orange
  poser('Arco', 2.55, 0, 1.55, Math.PI * 0.86, 1, o => { aTaille(o, { h: 2.35 });
    // la tete de la lampe : le point le plus loin du pied, en haut ; on y met un abat-jour orange
    o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o); let tete = null, dmax = -1;
    for (const x of [bb.min.x, bb.max.x]) for (const z of [bb.min.z, bb.max.z]) { const d = Math.hypot(x - 2.55, z - 1.55); if (d > dmax) { dmax = d; tete = new THREE.Vector3(x, bb.max.y, z); } }
    const dir = tete.clone().sub(new THREE.Vector3(2.55, bb.max.y, 1.55)).normalize(); tete.addScaledVector(dir, -0.16).y = bb.max.y - 0.42;
    const abat = new THREE.Mesh(new THREE.SphereGeometry(0.24, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff6a1a, emissiveIntensity: 1.1, roughness: 0.35, side: THREE.DoubleSide }));
    abat.position.copy(tete); monde.add(abat);
    o.traverse(m => { if (m.isMesh) { const p2 = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()); if (p2.distanceTo(tete) < 0.45 && p2.y > 1.2) m.visible = false; } }); });
  lampeChaude(0.6, 1.95, 0.85, 3.2, 5, 0xff8a3a);
  // la boule de papier au-dessus de la table
  const lanterne = new THREE.Mesh(new THREE.SphereGeometry(0.36, 48, 32), new THREE.MeshStandardMaterial({ color: 0xfff1d8, emissive: 0xffc98a, emissiveIntensity: 0.55, roughness: 0.9 }));
  { const p = lanterne.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 1 + Math.sin(y * 70) * 0.008; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } lanterne.geometry.computeVertexNormals(); }
  lanterne.position.set(-0.1, 3.05, 0.45); lanterne.scale.setScalar(0.85); monde.add(lanterne);
  const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, HAUT - 3.33, 6), matNoir); fil.position.set(-0.1, (HAUT + 3.33) / 2, 0.45); monde.add(fil);
  lampeChaude(-0.1, 2.8, 0.45, 2.4, 6, 0xffb36a);
  // les lampes champignon, en verre opalin orange, sur les tables d'appoint
  function champignon(x, z, yb, coul) {
    const g = new THREE.Group(); g.position.set(x, yb, z); monde.add(g);
    const pied = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.012], [0.03, 0.03], [0.022, 0.2], [0.018, 0.3], [0, 0.3]].map(a => new THREE.Vector2(a[0], a[1])), 48),
      new THREE.MeshStandardMaterial({ color: coul, roughness: 0.25, emissive: coul, emissiveIntensity: 0.35 })); g.add(pied);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffb070, emissive: 0xff7a2a, emissiveIntensity: 1.6, roughness: 0.35, side: THREE.DoubleSide }));
    dome.scale.y = 0.72; dome.position.y = 0.29; g.add(dome);
    lampeChaude(x, yb + 0.3, z, 1.6, 3, 0xff7d32); return g; }
  poser('side_table_01', -2.05, 0, 2.15, 0, 1, o => { const b = aTaille(o, { h: 0.5 }); champignon(-2.05, 2.15, b.max.y, 0xff6a1a); });
  poser('side_table_01', 1.85, 0, 2.15, 0, 1, o => { const b = aTaille(o, { h: 0.5 }); champignon(1.85, 2.15, b.max.y, 0xff6a1a); });
  // sur la table : la manette, les livres, le magazine, deux bougies, le billet du Parc
  poser('Manette', 0.12, yTable, 0.35, 2.4, 1, o => { aTaille(o, { w: 0.16 }); o.traverse(m => { if (m.isMesh) cliquable(m, 'La manette', 'Clic · lancer GTA VI', () => { nEcran = 0; peindreEcran(); bruitage('touche'); }); }); });
  const livre = (titre, sous, fond, encre, l, p, e, x, y, z, ry, photo) => {
    const t = toile(512, 680, (g, w, h) => { g.fillStyle = fond; g.fillRect(0, 0, w, h); g.fillStyle = encre; g.font = '110px Anton, sans-serif'; g.fillText(titre, 36, h * 0.86); g.font = '500 24px "IBM Plex Mono", monospace'; g.fillText(sous, 40, h * 0.93); });
    if (photo) { const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'), r = Math.max(440 / im.width, 440 / im.height); g.save(); g.beginPath(); g.rect(36, 36, 440, 440); g.clip(); g.drawImage(im, 36 + (440 - im.width * r) / 2, 36 + (440 - im.height * r) / 2, im.width * r, im.height * r); g.restore(); t.needsUpdate = true; }; im.src = photo; }
    const tr = toile(64, 64, (g, w, h) => { g.fillStyle = '#efeae0'; g.fillRect(0, 0, w, h); for (let k = 0; k < h; k += 2) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, k, w, 1); } });
    const geo = new THREE.BoxGeometry(l, e, p, 1, 1, 1);
    const b = new THREE.Mesh(geo, [mat(fond, 0.6), new THREE.MeshStandardMaterial({ map: tr }), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }), mat(fond, 0.6), new THREE.MeshStandardMaterial({ map: tr }), new THREE.MeshStandardMaterial({ map: tr })]);
    b.position.set(x, y + e / 2, z); b.rotation.y = ry; b.castShadow = true; b.receiveShadow = true; monde.add(b); return b; };
  livre('911', 'PORSCHE', '#111214', '#ffffff', 0.3, 0.24, 0.035, -0.45, yTable, 0.55, 0.15, 'images/porsche-911-showroom.jpg');
  livre('PARIS', 'LA NUIT', '#d42a1b', '#ffffff', 0.27, 0.21, 0.03, -0.43, yTable + 0.035, 0.53, -0.08, nuits[0] && nuits[0].src);
  for (const [dx, h] of [[0.18, 0.2], [0.26, 0.16]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, h, 12), mat(0xf2ece0, 0.6)); c.position.set(-0.1 + dx, yTable + h / 2 + 0.02, 0.72); monde.add(c);
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffc777, toneMapped: false })); fl.scale.y = 2; fl.position.set(-0.1 + dx, yTable + h + 0.04, 0.72); monde.add(fl);
    const pc = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 16), matNoir); pc.position.set(-0.1 + dx, yTable + 0.01, 0.72); monde.add(pc); }
  lampeChaude(0.12, yTable + 0.35, 0.72, 0.6, 1.6, 0xffa64d);
  const texBillet = toile(512, 220, (g, w, h) => { g.fillStyle = '#f3f1ec'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c1a3d'; g.fillRect(0, 0, 150, h); g.fillStyle = '#da291c'; g.fillRect(60, 0, 30, h);
    g.fillStyle = '#0c1a3d'; g.font = '46px Anton, sans-serif'; g.fillText('PARC DES PRINCES', 170, 70); g.font = '500 22px "IBM Plex Mono", monospace'; g.fillStyle = '#333';
    g.fillText('PARIS SAINT-GERMAIN', 170, 115); g.fillText('SAISON 2026-2027', 170, 150); g.setLineDash([6, 6]); g.strokeStyle = '#999'; g.beginPath(); g.moveTo(430, 0); g.lineTo(430, h); g.stroke(); });
  const billetM = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.073), new THREE.MeshStandardMaterial({ map: texBillet, roughness: 0.7 }));
  billetM.rotation.x = -Math.PI / 2; billetM.rotation.z = -0.5; billetM.position.set(0.25, yTable + 0.003, 0.25); monde.add(billetM);
  cliquable(billetM, 'Un soir au Parc', 'Le foot, ma passion', () => bruitage('feuille'));
  // le ballon, au pied du canape
  let ballon = null;
  poser('Ballon', 1.45, 0, 1.25, 0.7, 1, o => { aTaille(o, { h: 0.22 }); ballon = { o, y: o.position.y, t: 9 };
    o.traverse(m => { if (m.isMesh) cliquable(m, 'Le ballon', 'Clic · jongler', () => { ballon.t = 0; bruitage('tampon'); }); }); });
  poser('Jordan', 3.7, 0, 3.3, 2.7, 1, o => aTaille(o, { w: 0.34 }));

  // ═══════════ a gauche : le mur galerie, ses campagnes et le maillot de Paris ═══════════
  const murG = mur(-LX + 0.003, 0, Math.PI / 2);          // u = -z
  const idHermes = oeuvre(prim('hermes'), cadre(murG, 1.85, 1.75, prim('hermes'), 1.05, 0.8));
  const idAtol = oeuvre(prim('atol'), cadre(murG, 0.75, 1.95, prim('atol'), 0.8, 0.6));
  const idFive = oeuvre(prim('fiveguys'), cadre(murG, 0.75, 1.05, prim('fiveguys'), 0.6, 0.5, { spot: false }));
  const idHall = oeuvre(prim('halloween'), cadre(murG, -0.25, 1.65, prim('halloween'), 1.0, 0.65));
  const idVoss = oeuvre(prim('voss'), cadre(murG, -1.4, 2.1, prim('voss'), 0.5, 0.75));
  const idUber = oeuvre(prim('uber'), cadre(murG, -1.4, 1.35, prim('uber'), 0.5, 0.75, { spot: false }));
  // le maillot du PSG, encadre
  const ecusson = new Image(); ecusson.src = 'images/appart/psg.webp';
  const texMaillot = toile(800, 900, (g, w, h) => { g.fillStyle = '#f2f0eb'; g.fillRect(0, 0, w, h); });
  const peindreMaillot = () => { const g = texMaillot.image.getContext('2d'), w = 800, h = 900; g.fillStyle = '#f2f0eb'; g.fillRect(0, 0, w, h);
    const corps = () => { g.beginPath(); g.moveTo(250, 120); g.lineTo(340, 90); g.quadraticCurveTo(400, 140, 460, 90); g.lineTo(550, 120); g.lineTo(720, 240); g.lineTo(650, 360); g.lineTo(580, 320);
      g.lineTo(585, 800); g.lineTo(215, 800); g.lineTo(220, 320); g.lineTo(150, 360); g.lineTo(80, 240); g.closePath(); };
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 30; g.shadowOffsetY = 12; g.fillStyle = '#0c1a3d'; corps(); g.fill(); g.restore();
    g.save(); corps(); g.clip(); g.fillStyle = '#da291c'; g.fillRect(330, 0, 140, h); g.fillStyle = '#fff'; g.fillRect(318, 0, 12, h); g.fillRect(470, 0, 12, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, y, w, 2); }
    const ombre = g.createLinearGradient(0, 0, w, 0); ombre.addColorStop(0, 'rgba(0,0,0,.25)'); ombre.addColorStop(0.5, 'rgba(255,255,255,.06)'); ombre.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = ombre; g.fillRect(0, 0, w, h); g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(340, 90); g.quadraticCurveTo(400, 150, 460, 90); g.quadraticCurveTo(400, 125, 340, 90); g.fill();
    if (ecusson.complete && ecusson.naturalWidth) g.drawImage(ecusson, 480, 190, 78, 78);
    texMaillot.needsUpdate = true; };
  peindreMaillot(); ecusson.addEventListener('load', () => { peindreMaillot(); const b = texBillet.image.getContext('2d'); b.drawImage(ecusson, 28, 58, 104, 104); texBillet.needsUpdate = true; });
  const pMaillot = { titre: 'Le maillot du PSG', cat: 'Passion · le foot', w: 800, h: 900, src: '' };
  const imgMaillot = cadre(murG, -2.75, 1.65, pMaillot, 1.0, 0.95, { bord: 0.04 }); imgMaillot.material.map = texMaillot;
  cliquable(imgMaillot, 'Le maillot du PSG', 'Le foot, ma grande passion', () => bruitage('feuille'));
  // sous le mur galerie : le buffet bas, et la grande plante
  poser('modern_wooden_cabinet', -LX + 0.26, 0, 0.3, Math.PI / 2, 1, o => aTaille(o, { w: 1.9 }));
  poser('desk_lamp_arm_01', -LX + 0.3, 0.56, -0.35, Math.PI / 2 + 0.6, 1, o => aTaille(o, { h: 0.55 }));
  lampeChaude(-LX + 0.5, 0.95, -0.2, 0.9, 2.2, 0xffa050);
  poser('Pothos', -LX + 0.45, 0, -3.3, 0.6, 1, o => aTaille(o, { h: 1.0 }));

  // ═══════════ a droite : le coin photo ═══════════
  const murD = mur(LX - 0.003, 0, -Math.PI / 2);           // u = z
  const idsNuit = nuits.map((p, k) => oeuvre(p, cadre(murD, -2.85 + (k % 2) * 0.86, 2.05 - Math.floor(k / 2) * 0.62, p, 0.42, 0.66, { spot: k === 0 ? 7 : false })));
  const idsAuto = [];
  [[0, -0.95, 1.95], [3, -0.95, 1.3], [1, -0.25, 1.65]].forEach(([k, u, v]) => { if (autos[k]) idsAuto[k] = oeuvre(autos[k], cadre(murD, u, v, autos[k], 0.48, 0.55, { spot: k === 1 ? 6 : false })); });
  poser('steel_frame_shelves_03', LX - 0.3, 0, -3.25, -Math.PI / 2, 1, o => aTaille(o, { h: 1.9 }));
  poser('Casque2', LX - 0.32, 1.02, -3.45, -Math.PI / 2 + 0.5, 1, o => aTaille(o, { h: 0.19 }));
  const idVoiture = oeuvre({ titre: 'La 991 de Talon Pointe', cat: 'Alternance · concession de véhicules de luxe',
    desc: "Chargé de communication en alternance chez Talon Pointe : photo, vidéo, réseaux sociaux et storytelling pour une concession de véhicules de luxe. Cliquez sur la miniature pour l'entendre.",
    groupe: 'halloween', src: prim('halloween').src }, new THREE.Object3D());
  poser('Porsche991', LX - 0.32, 1.52, -3.0, -Math.PI / 2 - 0.5, 1, o => { aTaille(o, { w: 0.28 });
    o.traverse(m => { if (m.isMesh) cliquable(m, 'La 991 de Talon Pointe', 'Clic · démarrer le moteur', () => { demarrage(); ouvrirFiche(idVoiture); }); }); });
  // le trepied et le Pentax, tournes vers la galerie
  poser('Trepied', 3.75, 0, -1.65, 1.0, 1, o => { const b = aTaille(o, { h: 1.35 });
    poser('Pentax', 3.75, b.max.y - 0.062, -1.65, -Math.PI / 2 - 0.4, 1, p => { aTaille(p, { w: 0.22 });
      [o, p].forEach(x => x.traverse(m => { if (m.isMesh) cliquable(m, 'Mon Pentax', 'Clic · déclencher', () => { declencher(); ouvrirFiche(idsNuit[0]); }); })); }); });

  // ═══════════ le bureau, ou la visite se termine ═══════════
  const xB = LX - 0.42, zB = 2.55;
  poser('metal_office_desk', xB, 0, zB, -Math.PI / 2, 1, o => aTaille(o, { w: 1.5 }));
  const yT = 0.76;
  const texMail = toile(800, 500, (g, w, h) => { g.fillStyle = '#f2efe9'; g.fillRect(0, 0, w, h); g.fillStyle = '#d42a1b'; g.fillRect(0, 0, w, 10);
    g.fillStyle = '#121214'; g.font = '600 34px "IBM Plex Sans", sans-serif'; g.fillText('Nouveau message', 40, 80);
    g.font = '500 26px "IBM Plex Mono", monospace'; g.fillStyle = '#555'; g.fillText('À : ' + MAIL, 40, 150);
    g.fillText('Objet : Alternance en direction artistique', 40, 195); g.fillStyle = '#121214'; g.font = '400 28px "IBM Plex Sans", sans-serif';
    g.fillText('Bonjour Jaurys,', 40, 270); g.fillText('nous aimerions vous rencontrer…', 40, 315);
    g.fillStyle = '#d42a1b'; g.fillRect(40, 380, 220, 64); g.fillStyle = '#fff'; g.font = '600 26px "IBM Plex Mono", monospace'; g.fillText('Envoyer ↗', 70, 422); });
  texMail.flipY = false;
  poser('Macbook16', xB - 0.05, yT, zB - 0.05, -Math.PI / 2 - 0.15, 1, o => { aTaille(o, { w: 0.36 });
    o.traverse(m => { if (!m.isMesh) return; const mm = m.material;
      if (mm && mm.emissiveMap) { m.material = mm.clone(); m.material.emissiveMap = texMail; m.material.map = texMail; m.material.emissive = new THREE.Color(0.9, 0.9, 0.9); m.material.color = new THREE.Color(0, 0, 0); }
      cliquable(m, MAIL, 'Clic · écrire', MAILTO); }); });
  const cvPapier = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.297), new THREE.MeshStandardMaterial({ map: texture('images/cv-apercu.jpg'), roughness: 0.85 }));
  cvPapier.rotation.x = -Math.PI / 2; cvPapier.rotation.z = Math.PI / 2 + 0.12; cvPapier.position.set(xB - 0.1, yT + 0.002, zB + 0.48); monde.add(cvPapier);
  cliquable(cvPapier, 'Mon CV', 'Clic · ouvrir le PDF', () => window.open('CV-Jaurys-Maigret.pdf', '_blank'));
  poser('Iphone', xB - 0.2, yT, zB - 0.5, 0.4, 1, o => { o.rotation.x = -Math.PI / 2; aTaille(o, { w: 0.165 });
    o.traverse(m => { if (m.isMesh) cliquable(m, TEL, 'Clic · appeler', () => { location.href = 'tel:+33609977401'; }); }); });
  poser('Tasse', xB - 0.25, yT, zB + 0.2, 0.4, 1, o => aTaille(o, { h: 0.095 }));
  poser('desk_lamp_arm_01', xB + 0.15, yT, zB - 0.62, -Math.PI / 2 - 0.5, 1, o => aTaille(o, { h: 0.55 }));
  lampeChaude(xB - 0.2, yT + 0.45, zB - 0.4, 1.4, 2.6, 0xffa050);
  poser('mid_century_lounge_chair', xB - 0.95, 0, zB + 0.05, Math.PI / 2 + 0.25, 1, o => aTaille(o, { h: 1.0 }));
  // l'affiche de fin, au-dessus du bureau
  const texTitre = toile(1000, 1300, (g, w, h) => { g.fillStyle = '#0b0e13'; g.fillRect(0, 0, w, h);
    g.font = '500 30px "IBM Plex Mono", monospace'; g.fillStyle = '#ff4433'; g.fillText('ALTERNANCE · DÈS MAINTENANT', 70, 130);
    g.font = '200px Anton, sans-serif'; g.fillStyle = '#ffffff'; g.fillText('PARLONS', 64, 420); g.fillText('DE VOTRE', 64, 640); g.fillStyle = '#d42a1b'; g.fillText('PROJET.', 64, 860);
    g.font = '500 30px "IBM Plex Mono", monospace'; g.fillStyle = '#c9d0d8'; g.fillText('JAURYS MAIGRET', 70, 1060); g.fillText('DIRECTION ARTISTIQUE · PARIS', 70, 1110); });
  const pTitre = { titre: 'Parlons de votre projet.', cat: 'Contact', w: 1000, h: 1300, src: '' };
  const imgTitre = cadre(murD, zB, 1.85, pTitre, 1.0, 0.8, { sansPP: true, bord: 0.03 }); imgTitre.material.map = texTitre;
  cliquable(imgTitre, 'Parlons de votre projet.', 'Clic · écrire à Jaurys', MAILTO);

  // ═══════════ les sons et les gestes ═══════════
  const flashs = [{ lum: new THREE.PointLight(0xf4f6ff, 0, 8, 2), k: 0 }];
  flashs[0].lum.position.set(3.5, 1.6, -1.6); monde.add(flashs[0].lum);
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

  // ═══════════ le rail : un seul volume, des travellings sans obstacle ═══════════
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const arrets = [
    { cam: V(0.5, 1.72, 3.6), vise: V(-0.3, 0.95, -4), ids: [], nom: "L'entrée" },
    { cam: V(-0.2, 1.45, 2.85), vise: V(-0.2, 1.55, -4), ids: idsVideos, nom: 'Le salon' },
    { cam: V(2.2, 1.6, -1.35), vise: V(2.35, 1.55, -4), ids: idsPochettes, nom: 'Les vinyles' },
    { cam: V(1.35, 1.35, 2.75), vise: V(-0.25, 0.42, 0.45), ids: [], nom: 'Le salon' },
    { cam: V(-1.5, 1.62, 0.1), vise: V(-5, 1.65, 0.1), ids: [idHermes, idAtol, idFive, idHall, idVoss, idUber], nom: 'La galerie' },
    { cam: V(-2.2, 1.6, -1.4), vise: V(-5, 1.6, -2.75), ids: [], nom: 'La galerie' },
    { cam: V(1.25, 1.62, -1.6), vise: V(5, 1.6, -1.6), ids: idsNuit.concat(idsAuto.filter(x => x !== undefined), [idVoiture]), nom: 'Le coin photo' },
    { cam: V(2.45, 1.62, 1.6), vise: V(5, 1.25, 2.55), ids: [], nom: 'Le bureau', fin: true },
  ];
  const STATIONS = [];
  arrets.forEach((a, i) => { if (!STATIONS.length || STATIONS[STATIONS.length - 1].nom !== a.nom) STATIONS.push({ nom: a.nom, i }); });
  // en portrait, l'image est etroite : la camera recule un peu, sans sortir du loft
  if (innerHeight > innerWidth) arrets.forEach(a => {
    const d = a.cam.clone().sub(a.vise).setY(0), l = d.length(); if (l < 0.1) return; d.normalize();
    a.cam.addScaledVector(d, Math.min(0.9, l * 0.35)); a.cam.x = Math.max(-LX + 0.4, Math.min(LX - 0.4, a.cam.x)); a.cam.z = Math.max(-LZ + 0.4, Math.min(LZ - 0.35, a.cam.z)); });
  // d'un arret a l'autre : une courbe douce qui passe au-dessus des meubles
  const troncons = arrets.slice(1).map((a, i) => { const p = arrets[i].cam, q = a.cam, m = p.clone().lerp(q, 0.5); m.y = Math.max(m.y, 1.55);
    const c = new THREE.CatmullRomCurve3([p, m, q], false, 'centripetal', 0.5); c.long = p.distanceTo(q) > 3; return c; });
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
    // l'ecran vit : la lueur bouge avec l'image, et les videos defilent
    lueurTV.intensity = 1.3 + Math.sin(tt * 2.1) * 0.15 + Math.sin(tt * 7.3) * 0.08;
    for (const { l, i } of lumieres) l.intensity = i * (0.97 + pouls * 0.04);
    tEcran += dt; if (tEcran > 6.5) { tEcran = 0; nEcran = (nEcran + 1) % (vids.length + 1); peindreEcran(); }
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
