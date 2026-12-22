// ═══════════════════════════════════════════════════════════════════════
// L'APPARTEMENT — chez Jaurys Maigret, un duplex en bois, en plein jour
//
// On n'y marche pas : on fait defiler, et la camera glisse sur un rail,
// comme un travelling de cinema, un arret par geste. Le salon et sa galerie,
// le bureau de montage, le studio photo sous la double hauteur, le comptoir.
// Duplex, objets : Sketchfab, Poly Haven (voir modeles/CREDITS.md).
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
const MAIL = 'maigretjaurys8@gmail.com';
const TEL = '06 09 97 74 01';

// le son, s'il est demande : synthetise, jamais charge
let SON = null;
// seuls sons gardes : le declencheur (et le moteur, joue a part) ; tout le reste se tait
const SONS = new Set(['obturateur']);
function bruitage(nom) { if (SONS.has(nom) && SON && SON.estActif() && SON.son[nom]) SON.son[nom](); }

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

  // ── le son : coupe par defaut, toujours. Deux sons seulement, le moteur de la 991 et le declencheur photo ──
  (function brancherSon() {
    const btn = document.getElementById('son');
    if (!btn) return;
    let on = false;
    const etat = v => { on = v; btn.setAttribute('aria-pressed', v ? 'true' : 'false'); btn.setAttribute('aria-label', v ? 'Couper le son' : 'Activer le son');
      const t = btn.querySelector('.son-t'); if (t) t.textContent = v ? 'Son activé' : 'Son coupé'; };
    etat(false);
    btn.addEventListener('click', () => {
      if (!SON) return import('./son.js?v=11').then(m => { SON = m; m.musique && m.musique(false); m.allumer(); etat(true); });
      if (on) { SON.eteindre(); etat(false); } else { SON.allumer(); etat(true); }
    });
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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PETIT ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;           // rien ne bouge : les ombres sont calculees une fois
  const majOmbres = () => { renderer.shadowMap.needsUpdate = true; };

  const monde = new THREE.Scene();
  monde.background = new THREE.Color(0x030304);
  const cam = new THREE.PerspectiveCamera(PETIT ? 62 : 52, 1, 0.05, 200);
  const pmrem = new THREE.PMREMGenerator(renderer);
  monde.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  monde.environmentIntensity = 0.18;

  // pas de post-traitement : la lumiere est deja peinte, l'image reste nette et fluide
  const composer = null, bloom = null, pellicule = null, passeAO = null;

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
  function boite(w, h, d, m, x, y, z, parent) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.receiveShadow = true; (parent || monde).add(b); return b; }

  // ═══════════ l'appartement ═══════════
  // Un duplex en bois et beton, en plein jour. Sa lumiere est peinte une fois
  // pour toutes dans le modele : rien a calculer, tout est fluide. On y trouve
  // le salon et sa galerie, la niche eclairee (les passions, en petit), le
  // bureau de montage, le studio photo sous la double hauteur, et le comptoir.
  const HAUT = 2.56;                                   // plafond du rez-de-chaussee (le modele est en metres)
  const lumieres = [];
  function lampeChaude(x, y, z, i, d, c) { const l = new THREE.PointLight(c || 0xffb877, i, d || 4, 2); l.position.set(x, y, z); monde.add(l); lumieres.push({ l, i }); return l; }

  // ── la lumiere des objets ajoutes : celle du jour qui entre par la baie ──
  monde.background = new THREE.Color(0xc9d2dc);
  monde.environmentIntensity = 0.6;
  renderer.toneMappingExposure = 1.0;
  monde.add(new THREE.HemisphereLight(0xfff3e6, 0x7a6450, 1.05));
  const soleil = new THREE.DirectionalLight(0xfff1dc, 1.1); soleil.position.set(33, 7, -25); soleil.target.position.set(30, 0, -15); monde.add(soleil); monde.add(soleil.target);
  // les ombres portees des objets : un jour doux qui tombe de haut, calcule une seule fois
  soleil.position.set(32.6, 9, -20.2); soleil.target.position.set(31.2, 0, -16.2); soleil.castShadow = true;
  { const o = soleil.shadow, T = PETIT ? 1024 : 2048; o.mapSize.set(T, T); o.radius = 5; o.bias = -0.0006; o.normalBias = 0.012;
    Object.assign(o.camera, { left: -5.4, right: 5.4, top: 4, bottom: -4, near: 2, far: 14 }); o.camera.updateProjectionMatrix(); }
  const solOmbre = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), new THREE.ShadowMaterial({ color: 0x120a05, opacity: 0.34, depthWrite: false }));
  solOmbre.rotation.x = -Math.PI / 2; solOmbre.position.set(31.3, 0.003, -16.1); solOmbre.receiveShadow = true; monde.add(solOmbre);
  const ombrer = o => o.traverse(m => { if (!m.isMesh) return; const t = [].concat(m.material).some(x => x.transparent); m.castShadow = !t && !(o.position.z < -17.6 && o.position.y > 0.6); m.receiveShadow = !t; });   // ce qui est sur l'etagere garde son ombre sur l'etagere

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
  // l'ombre de contact : ce qui est pose touche le sol
  const matOmbre = new THREE.MeshBasicMaterial({ map: texHalo, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  function ombreSol(x, z, w, d, op, y, ry) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matOmbre.clone()); o.material.opacity = op || 0.5;
    o.rotation.set(-Math.PI / 2, 0, ry || 0); o.position.set(x, (y || 0) + 0.004, z); o.renderOrder = 1; monde.add(o); return o; }

  // ═══════════ les modeles ═══════════
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const modeles = {}, chargements = [];
  function modele(nom) {
    return modeles[nom] || (modeles[nom] = gltf.loadAsync('modeles/' + nom + '.glb').then(g => {
      const lum = []; g.scene.traverse(o => { if (o.isLight) lum.push(o); });
      g.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) {
        if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = 0.28; m.roughness = Math.min(m.roughness, 0.08); m.depthWrite = false; m.thickness = 0; }
        if (m.diffuseTransmission) m.diffuseTransmission = 0; } });
      lum.forEach(l => l.removeFromParent()); return g.scene; }));
  }
  function poser(nom, x, y, z, ry, ech, apres) {
    const pr = modele(nom).then(sc => { const o = sc.clone(true); o.position.set(x, y, z); o.rotation.y = ry || 0; o.scale.setScalar(ech || 1);
      monde.add(o); if (apres) apres(o); ombrer(o); majOmbres(); return o; }).catch(e => { console.warn('modele', nom, e && e.message); return null; });
    suivi.meubles[1]++; maj(); pr.then(() => { suivi.meubles[0]++; maj(); });
    chargements.push(pr); return pr;
  }
  // a la taille reelle : hauteur, ou plus grande largeur, en metres ; pose au sol (ou sur y)
  const aTaille = (o, { h, w }) => { o.scale.setScalar(1); o.updateMatrixWorld(true); const t = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    o.scale.setScalar(h ? h / t.y : w / Math.max(t.x, t.z)); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o); o.position.y += o.position.y - b.min.y; o.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o); };

  // ── les matieres du duplex : sa lumiere est peinte dans une seule image, trop petite
  // pour porter le grain. On garde cette lumiere, et on y pose de vraies matieres
  // (noyer, enduit, pierre : Poly Haven, CC0), a leur taille reelle, en metres ──
  function habiller(carte) {
    const grain = n => { const t = texture('images/appart/grain-' + n + '.webp', null, true); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const u = { gBois: { value: grain('noyer') }, gEnduit: { value: grain('enduit') }, gPierre: { value: grain('pierre') } };
    // au telephone : pas de second grain ni de reflets, et un filtrage plus leger
    const fin = PETIT ? 2 : Math.min(aniso, 4);
    carte.anisotropy = fin; Object.values(u).forEach(x => { x.value.anisotropy = fin; });
    const m = new THREE.MeshBasicMaterial({ map: carte });
    if (PETIT) m.defines = { LEGER: 1 };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMonde; varying vec3 vNorm;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvMonde = (modelMatrix * vec4(transformed, 1.0)).xyz; vNorm = mat3(modelMatrix) * normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vMonde; varying vec3 vNorm;
uniform sampler2D gBois, gEnduit, gPierre;
// un rectangle de lumiere vu dans une surface polie, aux bords plus ou moins flous
float fenetre(vec3 p, vec3 d, float flou) {
  if (d.z > -0.02) return 0.0;
  float t = (-19.15 - p.z) / d.z; if (t < 0.0) return 0.0;
  vec2 q = p.xy + d.xy * t; float f = flou * (0.25 + t);
  return smoothstep(31.4 - f, 31.4 + f, q.x) * (1.0 - smoothstep(35.0 - f, 35.0 + f, q.x)) * smoothstep(0.95 - f, 0.95 + f, q.y) * (1.0 - smoothstep(3.0 - f, 3.0 + f, q.y));
}`).replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 n = normalize(vNorm), a = abs(n), P = vMonde;
  vec3 base = diffuseColor.rgb, large = texture2D(map, vMapUv, 2.5).rgb;
  float hi = max(large.r, max(large.g, large.b)), lo = min(large.r, min(large.g, large.b)), sat = (hi - lo) / max(hi, 1e-3);
  bool plat = a.y > 0.8;
  vec2 q = plat ? vec2(P.z, P.x) : (a.x > a.z ? vec2(P.z, P.y) : vec2(P.x, P.y));
  float bois = smoothstep(0.66, 0.8, sat);
  float sol = plat && n.y > 0.0 && P.y < 0.08 ? 1.0 : 0.0;
  bool ilot = P.x > 30.9 && P.x < 34.8 && P.z > -14.75 && P.z < -13.7;
  bool cuisine = P.x > 30.9 && P.z > -13.7 && P.y > 0.8 && P.y < 1.55;
  float pierre = (ilot && P.y > 0.82 && P.y < 0.95) || (cuisine && bois < 0.5 && (plat || n.z < -0.5)) ? 1.0 : 0.0;
  if (pierre > 0.5 || sol > 0.5) bois = 0.0;
  if (n.y < -0.8) bois *= 1.0 - smoothstep(0.1, 0.2, hi);          // le plafond reste enduit
  // on ne lit que la matiere utile en ce point
  float gb = 0.0, ge = 0.0, gp = 0.0, mineral = max(sol, pierre);
  vec2 qx = dFdx(q), qy = dFdy(q), ux = dFdx(vMapUv) * 11.0, uy = dFdy(vMapUv) * 11.0;
  if (mineral > 0.5) gp = textureGrad(gPierre, q / 1.3, qx / 1.3, qy / 1.3).r - 0.5;
#ifndef LEGER
  if (mineral > 0.5) gp += (textureGrad(gPierre, q.yx / 0.43, qx.yx / 0.43, qy.yx / 0.43).r - 0.5) * 0.5;
#endif
  if (mineral > 0.5) {}
  else {
    if (bois > 0.01) gb = textureGrad(gBois, q / 1.5, qx / 1.5, qy / 1.5).r - 0.5;
    if (bois < 0.99) ge = textureGrad(gEnduit, q / 1.1, qx / 1.1, qy / 1.1).r - 0.5;
#ifndef LEGER
    if (bois < 0.99) ge += (textureGrad(gEnduit, q / 0.31, qx / 0.31, qy / 0.31).r - 0.5) * 0.6;
#endif
  }
  // la pierre du comptoir : l'image d'origine y est trouble, on n'en garde que la lumiere
  if (pierre > 0.5) base = mix(base, textureGrad(map, vMapUv, ux, uy).rgb, 0.85);
  float d = mix(ge * 0.5, gp * mix(0.75, 0.95, pierre), max(sol, pierre));
  d = mix(d, gb * 1.7, bois);
  base *= max(0.0, 1.0 + d);
  base.b *= 1.0 - bois * max(0.0, -gb) * 0.25;
  // le devant de l'ilot : des lames de noyer cannelees
  if (ilot && a.y < 0.5 && P.y < 0.82) {
    float k = n.z < -0.5 ? fract(P.x / 0.034) * 2.0 - 1.0 : 0.85, rond = sqrt(max(0.0, 1.0 - k * k * 0.96));
    base = vec3(0.115, 0.055, 0.028) * (1.0 + (texture2D(gBois, vec2(P.x * 0.9 + floor(P.x / 0.034) * 0.37, P.y / 1.4)).r - 0.5) * 1.6)
      * mix(0.18, 1.35, rond) * (0.75 + 0.3 * k) * smoothstep(0.86, 0.4, P.y) * 1.25;
  }
#ifndef LEGER
  // l'eclat : seulement sur ce qui est poli
  float poli = max(bois * 0.5, max(sol * 0.8, pierre));
  if (poli > 0.02) {
  // la baie et le plafond se refletent, plus fort en rasant
  float micro = mix(ge, mix(gb, gp, max(sol, pierre)), max(bois, max(sol, pierre)));
  vec3 nn = normalize(n + 0.05 * micro * vec3(1.0, a.y > 0.8 ? 0.0 : 1.0, 1.0));
  vec3 vue = normalize(P - cameraPosition), rf = reflect(vue, nn);
  float fr = 0.04 + 0.96 * pow(1.0 - clamp(-dot(vue, nn), 0.0, 1.0), 5.0);
  if (P.x > 31.25) base += vec3(0.62, 0.70, 0.80) * fenetre(P, rf, mix(0.16, 0.07, pierre)) * fr * poli * 1.6 * (1.0 + micro);
  base += vec3(0.42, 0.30, 0.20) * smoothstep(0.1, 0.9, rf.y) * fr * poli * 0.35;
  }
#endif
  diffuseColor.rgb = base;
}`);
    };
    return m;
  }

  // ── le duplex lui-meme : sa lumiere est dans sa texture ──
  suivi.lieu = 0.5; maj();
  { let fin; attentes.push(new Promise(ok => { fin = ok; })); suivi.meubles[1]++; maj();
    gltf.loadAsync('modeles/Duplex.glb').then(g => {
      g.scene.traverse(o => { if (!o.isMesh) return; const m = o.material;
        if (m.emissiveMap) o.material = habiller(m.emissiveMap);
        else { o.material = new THREE.MeshBasicMaterial({ color: 0xdfe8ef, transparent: true, opacity: 0.06, depthWrite: false }); o.renderOrder = 3; } });
      monde.add(g.scene); suivi.meubles[0]++; maj(); fin(); }).catch(e => { console.warn('duplex', e && e.message); suivi.meubles[0]++; maj(); fin(); }); }

  // ── dehors, derriere la baie : une allee d'arbres, un canal, quelques immeubles ──
  { const D = Math.PI / 180;
    const g = new THREE.SphereGeometry(26, 96, 48, Math.PI * 1.5 - 100 * D, 200 * D, 15 * D, 100 * D);
    const dehors = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: texture('images/appart/vue-jour.webp'), side: THREE.BackSide, toneMapped: false, fog: false }));
    dehors.material.color.setScalar(0.96); dehors.position.set(33, 1.45, -15); monde.add(dehors); }

  // ═══════════ les cadres : noir mat, passe-partout blanc ═══════════
  const matCadre = mat(0x141414, 0.55, 0.1);
  const matPP = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.95 });
  const matVerre = new THREE.MeshPhysicalMaterial({ color: 0x0b0b0c, roughness: 0.05, transparent: true, opacity: 0.06, depthWrite: false });
  function mur(x, z, ry) { const G = new THREE.Group(); G.position.set(x, 0, z); G.rotation.y = ry; monde.add(G); return G; }
  function cadre(G, u, v, p, hMax, wMax, opts = {}) {
    let h = hMax, w = h * p.w / p.h; if (w > wMax) { w = wMax; h = w * p.h / p.w; }
    const pp = opts.sansPP ? 0 : (opts.pp || 0.06), bord = opts.bord || 0.022;
    const F = new THREE.Group(); F.position.set(u, v, 0.004); G.add(F);
    const W = w + pp * 2, H = h + pp * 2;
    const om = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.14, H + 0.16), matOmbre.clone()); om.material.opacity = 0.32; om.position.set(0.012, -0.03, 0.001); F.add(om);
    for (const [cu, cv, ww, hh] of [[0, H / 2 + bord / 2, W + bord * 2, bord], [0, -H / 2 - bord / 2, W + bord * 2, bord], [-W / 2 - bord / 2, 0, bord, H], [W / 2 + bord / 2, 0, bord, H]])
      boite(ww, hh, 0.035, matCadre, cu, cv, 0.0185, F);
    if (pp) { const fond = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matPP); fond.position.z = 0.006; F.add(fond); }
    const img = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: p.src ? texture(p.src) : null, roughness: 0.6, emissive: 0x000000 })); img.material.emissiveMap = img.material.map; img.position.z = 0.0075; F.add(img);
    const vt = new THREE.Mesh(new THREE.PlaneGeometry(W, H), matVerre); vt.position.z = 0.03; F.add(vt);
    return img;
  }

  // ═══════════ les donnees ═══════════
  const prim = g => pieces.find(p => p.groupe === g && !p.secondaire);
  const piece = re => pieces.find(p => re.test(p.src));
  const autos = pieces.filter(p => !p.groupe && !/nuit-/.test(p.src));
  const nuits = pieces.filter(p => /nuit-/.test(p.src));
  const MAILTO = () => { location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Alternance en direction artistique'); };
  const image = src => { const im = new Image(); im.src = src; return im; };
  const couvre = (g, im, x, y, w, h) => { if (!im || !im.naturalWidth) return; const r = Math.min(w / im.naturalWidth, h / im.naturalHeight); g.drawImage(im, x + (w - im.naturalWidth * r) / 2, y + (h - im.naturalHeight * r) / 2, im.naturalWidth * r, im.naturalHeight * r); };

  // ═══════════ le salon : la galerie du mur ouest ═══════════
  // le grand tirage remplace le tableau du panneau blanc ; les autres, sur les panneaux de bois
  const murBlanc = mur(27.19, 0, Math.PI / 2);           // u = -z
  const murBois = mur(27.105, 0, Math.PI / 2);
  // le grand cadre : les coulisses de la campagne video Halloween tournee pour Talon Pointe, en alternance
  const pHall = Object.assign({}, prim('halloween'), { cat: 'Campagne vidéo · Talon Pointe · coulisses',
    desc: 'Les coulisses de la campagne vidéo Halloween, tournée en alternance pour Talon Pointe : la préparation du décor et de la mise en scène.',
    video: 'https://youtu.be/IUhv1eEnk74' });
  const idHall = oeuvre(pHall, cadre(murBlanc, 16.1, 1.58, prim('halloween'), 1.36, 0.9));
  const idAtol = oeuvre(prim('atol'), cadre(murBois, 17.3, 1.58, prim('atol'), 0.84, 0.6));
  const idVossRue = oeuvre(piece(/voss-rue/), cadre(murBois, 14.9, 1.58, piece(/voss-rue/), 0.84, 0.62));
  // un tapis de laine tissee (Poly Haven, CC0), epais d'un centimetre, bord rouge
  { const laine = (l, p) => { const t = texture('images/appart/laine.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(l / 0.27, p / 0.27); return t; };
    const pose = (l, p, x, z, e, c) => { const t = laine(l, p); const m = new THREE.Mesh(new THREE.BoxGeometry(l, e, p), new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.6, color: c, roughness: 1, envMapIntensity: 0.4 }));
      m.position.set(28.4 + x, e / 2 + 0.001, -16.25 + z); m.receiveShadow = true; monde.add(m); };
    pose(2.4, 1.6, 0, 0, 0.01, 0xb3a591);
    for (const k of [-1, 1]) { pose(2.24, 0.022, 0, k * 0.72, 0.0112, 0xa3261b); pose(0.022, 1.462, k * 1.109, 0, 0.0112, 0xa3261b); } }
  ombreSol(28.4, -16.25, 2.7, 1.9, 0.18);
  poser('Monstera', 27.55, 0, -13.95, 0.6, 1, o => aTaille(o, { h: 1.3 }));
  ombreSol(27.55, -13.95, 0.9, 0.9, 0.45);
  // sous le banc : les Jordan, le ballon
  poser('Jordan', 28.9, 0, -14.25, 2.7, 1, o => aTaille(o, { w: 0.33 }));
  ombreSol(28.9, -14.25, 0.45, 0.3, 0.45);
  let ballon = null;
  poser('Ballon', 29.75, 0, -14.6, 0.7, 1, o => { aTaille(o, { h: 0.22 }); ballon = { o, y: o.position.y, t: 9 };
    o.traverse(m => { if (m.isMesh) cliquable(m, 'Le ballon', 'Clic · jongler', () => { ballon.t = 0; bruitage('tampon'); }); }); });
  const ombreBallon = ombreSol(29.75, -14.6, 0.32, 0.32, 0.5);

  // ═══════════ la niche eclairee : les passions, en petit ═══════════
  // des etageres de 14 cm de profondeur (fond a z = -17.91, bord a -17.77), separees par des montants :
  // tout ce qu'on y pose est adosse au fond, cale entre les montants, et tient dans la profondeur
  const FOND = -17.905, Y = [0.668, 0.989, 1.310, 1.631, 1.951];
  const matB = (c, r) => mat(c, r == null ? 0.6 : r);
  // un objet plat (pochette, livre, boitier) appuye contre le fond, legerement incline
  const PENTE = 0.07;
  function appuye(l, h, e, faces, x, y) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(l, h, e), faces);
    b.rotation.x = -PENTE; b.position.set(x, y + h / 2 * Math.cos(PENTE) + 0.002, FOND + e / 2 + h / 2 * Math.sin(PENTE) + 0.003);
    monde.add(b); return b; }
  // un modele pose sur l'etagere, tourne dans le sens de la longueur, recule contre le fond
  function surEtagere(o, x, y, opts) { aTaille(o, opts); const b = new THREE.Box3().setFromObject(o);
    o.position.x += x - (b.min.x + b.max.x) / 2; o.position.z += FOND + 0.004 - b.min.z; o.position.y += y - b.min.y; o.updateMatrixWorld(true); return b; }
  const peint = (w, h, fond, dessin) => { const t = toile(w, h, (g) => { g.fillStyle = fond; g.fillRect(0, 0, w, h); if (dessin) dessin(g, w, h); }); return t; };
  const couverture = (t, cote) => [matB(cote), matB(cote), matB(cote), matB(cote), new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 }), matB(cote)];
  const avecImage = (t, src, x, y, w, h, apres) => { const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'), r = Math.max(w / im.width, h / im.height);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(im, x + (w - im.width * r) / 2, y + (h - im.height * r) / 2, im.width * r, im.height * r); g.restore(); if (apres) apres(t.image.getContext('2d')); t.needsUpdate = true; }; im.src = src; };
  // etagere du haut : la plante qui retombe
  poser('Pothos', 30.05, Y[4], FOND, 0.4, 1, o => surEtagere(o, 30.05, Y[4], { h: 0.27 }));
  // a hauteur d'yeux : la 991, comme celle de Talon Pointe ; la manette dans la petite case
  const idVoiture = oeuvre({ titre: 'La 991 de Talon Pointe', cat: 'Alternance · concession de véhicules de luxe',
    desc: "Chargé de communication en alternance chez Talon Pointe : photo, vidéo, storyboards, réseaux sociaux et storytelling pour une concession de véhicules de luxe. Avec le son activé, cliquez sur la miniature pour entendre le moteur." }, new THREE.Object3D());
  poser('Porsche991', 29.98, Y[2], FOND, 0, 1, o => { aTaille(o, { w: 0.26 }); const t = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    if (t.z > t.x) o.rotation.y = Math.PI / 2 + 0.25; else o.rotation.y = 0.25;
    surEtagere(o, 29.98, Y[2], { w: 0.26 });
    o.traverse(m => { if (m.isMesh) cliquable(m, 'La 991 de Talon Pointe', 'Clic · démarrer le moteur', () => { demarrage(); ouvrirFiche(idVoiture); }); }); });
  ombreSol(29.98, -17.84, 0.34, 0.12, 0.35, Y[2]);
  poser('Manette', 30.45, Y[4], FOND, 0, 1, o => { aTaille(o, { w: 0.15 }); const t = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    if (t.z > t.x) o.rotation.y = Math.PI / 2; surEtagere(o, 30.45, Y[4], { w: 0.15 });
    o.traverse(m => { if (m.isMesh) cliquable(m, 'La manette', 'Une partie, entre deux montages', () => bruitage('touche')); }); });
  // au-dessus : deux beaux livres, une tasse ; le jeu du moment dans la petite case (un clin d'oeil)
  { const t = peint(420, 540, '#111214', (g, w, h) => { g.fillStyle = '#fff'; g.font = '96px Anton, sans-serif'; g.fillText('911', 30, h - 60); g.font = '500 22px "IBM Plex Mono", monospace'; g.fillText('PORSCHE', 34, h - 26); });
    avecImage(t, 'images/porsche-911-showroom.jpg', 30, 30, 360, 360); appuye(0.19, 0.245, 0.025, couverture(t, 0x111214), 29.78, Y[3]); }
  { const t = peint(420, 540, '#d42a1b', (g, w, h) => { g.fillStyle = '#fff'; g.font = '96px Anton, sans-serif'; g.fillText('PARIS', 30, h - 60); g.font = '500 22px "IBM Plex Mono", monospace'; g.fillText('LA NUIT', 34, h - 26); });
    if (nuits[0]) avecImage(t, nuits[0].src, 30, 30, 360, 360); const b = appuye(0.17, 0.22, 0.022, couverture(t, 0xd42a1b), 29.98, Y[3]); b.rotation.z = -0.04; }
  poser('Tasse', 30.26, Y[3], FOND, -0.6, 1, o => surEtagere(o, 30.26, Y[3], { h: 0.09 }));
  { const t = toile(256, 320, (g, w, h) => { g.fillStyle = '#1b3fae'; g.fillRect(0, 0, w, h); });
    const im = new Image(); im.onload = () => { const g = t.image.getContext('2d'); g.drawImage(im, 0, 34, 256, 286); g.fillStyle = '#1b3fae'; g.fillRect(0, 0, 256, 34); g.fillStyle = '#fff'; g.font = '600 18px "IBM Plex Sans", sans-serif'; g.fillText('PS5', 14, 24); t.needsUpdate = true; }; im.src = 'images/appart/gta-vi.webp';
    const b = appuye(0.135, 0.17, 0.014, [matB(0x1b3fae, 0.4), matB(0x1b3fae, 0.4), matB(0xffffff, 0.4), matB(0xffffff, 0.4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.3 }), matB(0x111111, 0.5)], 30.58, Y[2]);
    cliquable(b, 'GTA VI', 'Le jeu du moment', () => bruitage('touche')); }
  // plus bas : ses campagnes, rangees comme des pochettes de vinyles
  const idsPochettes = [];
  [[piece(/uber-mexico/), 29.7], [piece(/voss-rue/), 29.97], [piece(/five-guys-hiver/), 30.27], [piece(/five-guys-partage/), 30.56]].forEach(([p, x], k) => { if (!p) return;
    const t = peint(512, 512, '#0b0b0c'); avecImage(t, p.src, 0, 0, 512, 512);
    const b = appuye(0.26, 0.26, 0.006, couverture(t, 0x111111), x, Y[1]); b.rotation.z = (k % 2 ? 1 : -1) * 0.02;
    idsPochettes.push(oeuvre(Object.assign({}, p), b)); });
  // tout en bas : une collection de livres, debout
  poser('book_encyclopedia_set_01', 29.95, Y[0], FOND, 0, 1, o => surEtagere(o, 29.95, Y[0], { h: 0.2 }));
  poser('Pentax', 30.6, Y[0], FOND, 0, 1, o => { aTaille(o, { w: 0.17 }); const t = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3());
    if (t.z > t.x) o.rotation.y = Math.PI / 2; surEtagere(o, 30.6, Y[0], { w: 0.17 }); });
  lampeChaude(30.15, 1.5, -17.3, 0.4, 2.0, 0xffc890);

  // ═══════════ le bureau de montage : trois ecrans, le mood board ═══════════
  const xB = 28.35, zMurN = -17.92;
  const vids = videos.slice(0, 5).map(v => { const id = (v.vsrc.match(/(?:youtu\.be\/|v=)([\w-]{11})/) || [])[1]; const o = { v, im: null };
    const src = v.poster || (id ? 'images/videos/' + id + '.webp' : ''); if (src) { const im = new Image(); im.onload = () => { o.im = im; peindreEcrans(); }; im.src = src; } return o; });
  const idsVideos = vids.map(o => { const id = oeuvres.length; oeuvres.push({ p: { titre: o.v.titre, cat: o.v.cat, desc: o.v.desc, video: o.v.vsrc }, mesh: new THREE.Object3D() }); return id; });
  let vCourante = 0;
  const idsNuit = nuits.map(p => oeuvre(Object.assign({}, p), new THREE.Object3D()));
  const imPs = image(prim('halloween').src), imsLr = nuits.concat([autos[5], autos[3]]).filter(Boolean).slice(0, 6).map(p => image(p.src));
  const mkEcran = (w, h) => toile(w, h, (g) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); });
  const eC = mkEcran(2100, 900), eG = mkEcran(1600, 900), eD = mkEcran(1600, 900);
  function peindreEcrans() {
    // Premiere : moniteur de programme, chutier, timeline
    { const g = eC.image.getContext('2d'), W = 2100, H = 900; g.fillStyle = '#1d1d1f'; g.fillRect(0, 0, W, H); g.fillStyle = '#2a2a2d'; g.fillRect(0, 0, W, 36);
      g.fillStyle = '#9b8cff'; g.font = '600 22px "IBM Plex Sans", sans-serif'; g.fillText('Pr', 16, 26); g.fillStyle = '#ccc'; g.fillText('Montage · ' + (vids[vCourante] ? vids[vCourante].v.titre.slice(0, 40) : ''), 60, 26);
      g.fillStyle = '#000'; g.fillRect(640, 56, 1100, 560); const o = vids[vCourante]; if (o && o.im) couvre(g, o.im, 640, 56, 1100, 560);
      g.fillStyle = '#26262a'; g.fillRect(20, 56, 600, 560); for (let k = 0; k < 6; k++) { const ov = vids[k % Math.max(1, vids.length)]; g.fillStyle = '#333'; g.fillRect(40 + (k % 2) * 290, 80 + Math.floor(k / 2) * 180, 270, 150); if (ov && ov.im) couvre(g, ov.im, 40 + (k % 2) * 290, 80 + Math.floor(k / 2) * 180, 270, 150); }
      g.fillStyle = '#161618'; g.fillRect(0, 640, W, 260); const cols = ['#5b8def', '#e8a33d', '#53b67a', '#c4588a', '#8a6be0'];
      for (let piste = 0; piste < 5; piste++) { let x = 120, n = 0; while (x < W - 60) { const l = 80 + hasard(piste * 31 + n++) * 260; g.fillStyle = cols[(piste + Math.floor(x / 300)) % 5]; g.globalAlpha = 0.85; g.fillRect(x, 660 + piste * 44, l - 6, 36); x += l; } }
      g.globalAlpha = 1; g.fillStyle = '#ff3b30'; g.fillRect(900 + vCourante * 120, 640, 3, 260); eC.needsUpdate = true; }
    // Photoshop : une photo des coulisses du tournage Halloween
    { const g = eG.image.getContext('2d'), W = 1600, H = 900; g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, W, H); g.fillStyle = '#1e1e1e'; g.fillRect(0, 0, 60, H); g.fillStyle = '#31a8ff'; g.font = '600 26px "IBM Plex Sans", sans-serif'; g.fillText('Ps', 12, 34);
      g.fillStyle = '#464646'; g.fillRect(80, 60, 1180, 820); couvre(g, imPs, 80, 60, 1180, 820); g.fillStyle = '#323232'; g.fillRect(1280, 0, 320, H);
      for (let k = 0; k < 8; k++) { g.fillStyle = k === 2 ? '#3b5f8a' : '#3a3a3a'; g.fillRect(1290, 60 + k * 70, 300, 60); } eG.needsUpdate = true; }
    // Lightroom : la grille de ses photos
    { const g = eD.image.getContext('2d'), W = 1600, H = 900; g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, W, H); g.fillStyle = '#31a8ff'; g.font = '600 26px "IBM Plex Sans", sans-serif'; g.fillText('Lr', 16, 34);
      imsLr.forEach((im, k) => { const x = 40 + (k % 3) * 510, y = 70 + Math.floor(k / 3) * 410; g.fillStyle = '#262626'; g.fillRect(x, y, 490, 390); couvre(g, im, x + 10, y + 10, 470, 370); }); eD.needsUpdate = true; }
  }
  imPs.onload = peindreEcrans; imsLr.forEach(im => { im.onload = peindreEcrans; }); peindreEcrans();
  // le bureau, adosse au meuble bas ; les ecrans s'y posent quand il est la
  poser('metal_office_desk', xB, 0, -17.2, 0, 1, o => {
    const b0 = aTaille(o, { w: 1.7 }); o.position.z += -17.6 - b0.min.z; o.updateMatrixWorld(true);
    // noir mat : il s'accorde au bois chaud, au lieu du gris de bureau d'entreprise
    o.traverse(m => { if (!m.isMesh) return; m.material = m.material.clone(); m.material.color = new THREE.Color(0x1c1a18); m.material.metalness = 0.15; m.material.roughness = 0.62; m.material.needsUpdate = true; });
    const b = new THREE.Box3().setFromObject(o), yD = b.max.y, zE = b.min.z + 0.2;
    ombreSol(xB, (b.min.z + b.max.z) / 2, 2.0, 1.1, 0.45);
    const poserEcran = (tex, x, z, ry, w, nom, cat, faire) => poser('Ultrawide', x, yD, z, ry, 1, e => { aTaille(e, { w });
      e.traverse(m => { if (!m.isMesh) return; if (m.material && m.material.name === 'Screen') { m.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); m.material.color.setScalar(0.92); }
        cliquable(m, nom, cat, faire); }); });
    poserEcran(eC, xB, zE, 0, 0.9, 'Mes vidéos', 'Clic · ouvrir celle-ci', () => ouvrirFiche(idsVideos[vCourante]));
    poserEcran(eG, xB - 0.72, zE + 0.1, 0.45, 0.58, 'Halloween chez Talon Pointe', 'Clic · voir la campagne vidéo', () => ouvrirFiche(idHall));
    poserEcran(eD, xB + 0.72, zE + 0.1, -0.45, 0.58, 'Mes photos', 'Clic · la série de nuit', () => ouvrirFiche(idsNuit[0]));
    poser('desk_lamp_arm_01', xB - 0.7, yD, zE + 0.35, 0.6, 1, l => aTaille(l, { h: 0.5 }));
    poser('Casque2', xB - 0.32, yD, zE + 0.45, 0.5, 1, l => aTaille(l, { h: 0.17 }));
    poser('Macbook16', xB + 0.56, yD, zE + 0.42, -0.4, 1, l => aTaille(l, { w: 0.32 }));
  });
  poser('ChaiseEames', xB + 0.1, 0, -16.45, Math.PI - 0.25, 1, o => aTaille(o, { h: 0.86 }));
  ombreSol(xB + 0.1, -16.45, 0.75, 0.75, 0.4);
  poser('Setup', 29.42, 0, -17.3, 0, 1, o => aTaille(o, { h: 0.48 }));
  // le mood board au-dessus des ecrans : liege, tirages epingles, nuancier, post-it
  const texBoard = toile(1600, 700, (g, w, h) => { g.fillStyle = '#b98a5e'; g.fillRect(0, 0, w, h); // le liege : des grains de tailles et de tons differents, serres
    for (let k = 0; k < 15000; k++) { const c = hasard(k * 1.7), t = 1.5 + hasard(k * 4.9) * 4; g.fillStyle = c < 0.07 ? 'rgba(96,60,34,.34)' : c < 0.5 ? 'rgba(156,110,70,.32)' : 'rgba(206,162,116,.3)';
      g.beginPath(); g.ellipse(hasard(k * 2.3) * w, hasard(k * 3.1) * h, t, t * (0.4 + hasard(k * 7.3) * 0.6), hasard(k * 9.1) * 3, 0, 7); g.fill(); } });
  const boardImgs = [piece(/voss-ciel/), prim('atol'), autos[1], nuits[3], prim('fiveguys'), prim('uber')].filter(Boolean).map(p => image(p.src));
  const peindreBoard = () => { const g = texBoard.image.getContext('2d');
    boardImgs.forEach((im, k) => { if (!im.naturalWidth) return; const x = 50 + k * 205, y = 60 + (k % 2) * 90, r = 190 / Math.max(im.naturalWidth, im.naturalHeight);
      g.save(); g.translate(x + 95, y + 130); g.rotate((k % 3 - 1) * 0.06); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 12; g.fillRect(-im.naturalWidth * r / 2 - 8, -im.naturalHeight * r / 2 - 8, im.naturalWidth * r + 16, im.naturalHeight * r + 16); g.shadowBlur = 0;
      g.drawImage(im, -im.naturalWidth * r / 2, -im.naturalHeight * r / 2, im.naturalWidth * r, im.naturalHeight * r); g.fillStyle = '#d42a1b'; g.beginPath(); g.arc(0, -im.naturalHeight * r / 2 + 6, 9, 0, 7); g.fill(); g.restore(); });
    ['#d42a1b', '#ff4433', '#0b0e13', '#f2f0eb', '#e8a33d'].forEach((c, k) => { g.fillStyle = c; g.fillRect(1320, 60 + k * 62, 220, 52); });
    g.fillStyle = '#f7e36b'; g.save(); g.translate(1300, 420); g.rotate(-0.05); g.fillRect(0, 0, 240, 170); g.fillStyle = '#333'; g.font = '24px "IBM Plex Sans", sans-serif'; g.fillText('idée > esthétique', 18, 64); g.fillText('puis le détail', 18, 110); g.restore();
    g.fillStyle = '#fff'; g.save(); g.translate(360, 520); g.rotate(0.03); g.fillRect(0, 0, 600, 130); g.fillStyle = '#d42a1b'; g.font = '66px Anton, sans-serif'; g.fillText('DIRECTION ARTISTIQUE', 24, 92); g.restore();
    texBoard.needsUpdate = true; };
  boardImgs.forEach(im => im.addEventListener('load', peindreBoard));
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 0.025), [matB(0x3a2618), matB(0x3a2618), matB(0x3a2618), matB(0x3a2618), new THREE.MeshStandardMaterial({ map: texBoard, roughness: 0.95 }), matB(0x3a2618)]);
  board.position.set(xB, 1.9, zMurN + 0.015); monde.add(board);
  const omBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.86), matOmbre.clone()); omBoard.material.opacity = 0.3; omBoard.position.set(xB + 0.01, 1.87, zMurN + 0.002); monde.add(omBoard);
  cliquable(board, 'Mon mood board', 'Comment je pense une DA', () => bruitage('feuille'));
  const lueurE = new THREE.PointLight(0x9fb4ff, 0.5, 2.4, 2); lueurE.position.set(xB, 1.15, -16.9); monde.add(lueurE);

  // ═══════════ le studio photo, sous la double hauteur ═══════════
  // le fond papier blanc descend du mur de bois et s'arrondit sur le sol
  const xS = 31.33, zS = -17.2;
  { const pts = []; for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI / 2; pts.push(new THREE.Vector3(0, 0.55 - Math.cos(a) * 0.55, -0.55 + Math.sin(a) * 0.55)); }
    const courbe = [new THREE.Vector3(0, 2.75, -0.55)].concat(pts.reverse()).concat([new THREE.Vector3(0, 0.003, 1.25)]);
    const forme = new THREE.CatmullRomCurve3(courbe); const prof = forme.getPoints(60); const larg = 2.4, geo = new THREE.BufferGeometry(); const pos = [], idx = [];
    prof.forEach((p, i) => { pos.push(-larg / 2, p.y, p.z, larg / 2, p.y, p.z); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    { const uv = []; prof.forEach((p, i) => { const v = i / (prof.length - 1); uv.push(0, v, 1, v); }); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
    // la lumiere de la boite tombe au centre et s'eteint vers les bords ; le papier garde quelques ondes
    const texPapier = toile(512, 1024, (g, w, h) => { g.fillStyle = '#b3aea6'; g.fillRect(0, 0, w, h);
      const d = g.createRadialGradient(w * 0.56, h * 0.42, 20, w * 0.52, h * 0.44, h * 0.62); d.addColorStop(0, 'rgba(255,253,248,1)'); d.addColorStop(0.45, 'rgba(244,240,232,.8)'); d.addColorStop(1, 'rgba(160,154,146,0)'); g.fillStyle = d; g.fillRect(0, 0, w, h);
      for (let k = 0; k < 9; k++) { const x = hasard(k * 5.3) * w, l = 30 + hasard(k * 2.1) * 70, o = g.createLinearGradient(x - l, 0, x + l, 0), v = k % 2 ? '255,255,255' : '70,62,54'; o.addColorStop(0, `rgba(${v},0)`); o.addColorStop(0.5, `rgba(${v},.05)`); o.addColorStop(1, `rgba(${v},0)`); g.fillStyle = o; g.fillRect(x - l, 0, l * 2, h); } });
    const G = new THREE.Group(); G.position.set(xS + 0.57, 0, zS); G.rotation.y = Math.PI / 2; monde.add(G);
    const papier = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texPapier, roughness: 0.95, side: THREE.DoubleSide })); papier.receiveShadow = true; G.add(papier);
    const rouleau = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 24), mat(0xf2f0ec, 0.9)); rouleau.rotation.z = Math.PI / 2; rouleau.position.set(0, 2.82, -0.52); G.add(rouleau);
    for (const s of [-1, 1]) boite(0.03, 2.95, 0.03, mat(0x111111, 0.5, 0.3), s * 1.3, 1.475, -0.5, G);
    ombreSol(xS + 0.9, zS, 1.4, 2.7, 0.22); }
  // le socle et la bouteille VOSS (verre, bouchon argent, etiquette grise)
  const xV = 32.15;
  // la bouteille sur un vrai gueridon, au milieu du fond papier
  const voss = new THREE.Group(); voss.position.set(xV, 0.55, zS); monde.add(voss);
  poser('side_table_01', xV, 0, zS, 0.3, 1, o => { const b = aTaille(o, { h: 0.55 }); voss.position.y = b.max.y; });
  ombreSol(xV, zS, 0.8, 0.8, 0.45);
  const prof = [[0, 0], [0.034, 0], [0.036, 0.004], [0.036, 0.2], [0.033, 0.215], [0.033, 0.225], [0, 0.225]].map(a => new THREE.Vector2(a[0], a[1]));
  voss.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 64), new THREE.MeshPhysicalMaterial({ color: 0xeef4f8, roughness: 0.02, transparent: true, opacity: 0.4, clearcoat: 1, side: THREE.DoubleSide })));
  const eau = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 48), new THREE.MeshPhysicalMaterial({ color: 0xcfe6f3, roughness: 0.1, transparent: true, opacity: 0.3 })); eau.position.y = 0.094; voss.add(eau);
  const bouchon = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.03, 48), mat(0xd9dde2, 0.2, 1)); bouchon.position.y = 0.24; voss.add(bouchon);
  const texEtiq = toile(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(120,128,136,.9)'; g.font = '70px "IBM Plex Sans", sans-serif'; g.textAlign = 'center'; g.fillText('V O S S', w / 2, 85); });
  const etiq = new THREE.Mesh(new THREE.CylinderGeometry(0.0365, 0.0365, 0.05, 48, 1, true), new THREE.MeshStandardMaterial({ map: texEtiq, transparent: true, roughness: 0.5 })); etiq.position.y = 0.15; voss.add(etiq);
  const idVossP = oeuvre(prim('voss'), new THREE.Object3D());
  voss.traverse(m => { if (m.isMesh) cliquable(m, 'Le shooting VOSS', 'Clic · déclencher le flash', () => { declencher(); ouvrirFiche(idVossP); }); });
  // la boite a lumiere et le flash, tournes vers le sujet
  const viser = (x, z) => Math.atan2(xV - x, zS - z);
  poser('Softbox', 32.5, 0, -15.5, viser(32.5, -15.5), 1, o => aTaille(o, { h: 1.8 }));
  poser('FlashStudio', 31.8, 0, -15.75, viser(31.8, -15.75), 1, o => aTaille(o, { h: 1.75 }));
  ombreSol(32.5, -15.5, 0.8, 0.8, 0.4); ombreSol(31.8, -15.75, 0.8, 0.8, 0.4);
  // le Pentax sur son trepied, face au sujet
  poser('Trepied', 33.55, 0, zS, 0, 1, o => { const b = aTaille(o, { h: 1.25 });
    poser('Pentax', 33.55, b.max.y, zS, -Math.PI / 2, 1, p => { const bp = aTaille(p, { w: 0.22 }); p.position.y += b.max.y - 0.004 - bp.min.y; p.updateMatrixWorld(true);
      [o, p].forEach(x => x.traverse(m => { if (m.isMesh) cliquable(m, 'Mon Pentax', 'Clic · déclencher', () => { declencher(); ouvrirFiche(idVossP); }); })); }); });
  ombreSol(33.55, zS, 0.9, 0.9, 0.35);
  // tout en haut du mur de bois, sous la double hauteur : Rio, en grand
  const murHaut = mur(31.27, 0, Math.PI / 2);           // u = -z
  const idUber = oeuvre(prim('uber'), cadre(murHaut, -zS, 3.55, prim('uber'), 1.0, 1.6));
  // le fil de tirages devant la baie : ses photos, a contre-jour
  const idsFil = [];
  { const zF = -18.8, yF = 2.25, x0 = 31.55, x1 = 34.45;
    const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, x1 - x0 + 0.2, 6), mat(0x222222, 0.6)); fil.rotation.z = Math.PI / 2; fil.position.set((x0 + x1) / 2, yF, zF); monde.add(fil);
    const tirages = [autos[0], autos[2], autos[1], autos[4], autos[3]].filter(Boolean);
    tirages.forEach((p, k) => { const w = 0.4, h = w * p.h / p.w, x = x0 + 0.2 + k * (x1 - x0 - 0.4) / (tirages.length - 1);
      const t = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.02, h + 0.02), new THREE.MeshStandardMaterial({ color: 0xf6f4ef, roughness: 0.9, side: THREE.DoubleSide })); t.position.set(x, yF - h / 2 - 0.025, zF);  monde.add(t);
      const im = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture(p.src), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.6 })); im.material.emissiveMap = im.material.map; im.position.z = 0.001; t.add(im);
      boite(0.016, 0.055, 0.01, mat(0xc9a36a, 0.6), x, yF, zF + 0.004);
      const id = oeuvre(Object.assign({}, p), im); idsFil.push(id); }); }

  // ═══════════ le comptoir : le contact ═══════════
  // l'ilot de la cuisine (dessus a y = 0.893) : le CV, le telephone, un cafe, le caisson ALTERNANCE
  const yI = 0.893, zI = -14.25;
  // une carte imprimee, glissee dans un vrai cadre pose sur l'ilot
  const texCarte = toile(800, 1000, (g, w, h) => { g.fillStyle = '#f3eee5'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 6000; k++) { g.fillStyle = `rgba(120,100,80,${0.04 + hasard(k) * 0.05})`; g.fillRect(hasard(k * 1.3) * w, hasard(k * 2.7) * h, 2, 2); }
    g.textAlign = 'center'; const cx = w * 0.53;
    g.fillStyle = '#141414'; g.font = '500 26px "IBM Plex Mono", monospace'; g.fillText('JAURYS MAIGRET', cx, 200); g.fillStyle = '#6b6259'; g.fillText('direction artistique', cx, 238);
    g.fillStyle = '#d42a1b'; g.fillRect(cx - 40, 290, 80, 6);
    g.font = '104px Anton, sans-serif'; g.fillText('EN', cx, 500); g.fillText('ALTERNANCE', cx, 630);
    g.fillStyle = '#141414'; g.font = '500 24px "IBM Plex Mono", monospace'; g.fillText('disponible · Paris', cx, 800); });
  poser('standing_picture_frame_01', 32.95, yI, zI + 0.02, Math.PI / 2, 1, o => { aTaille(o, { h: 0.36 });
    o.traverse(m => { if (!m.isMesh) return; const n = m.material && m.material.name || '';
      if (/glass/.test(n)) { m.visible = false; return; }
      if (/artwork/.test(n)) { m.material = new THREE.MeshStandardMaterial({ map: texCarte, roughness: 0.8 }); if (m.material.map) { m.material.map.flipY = false; m.material.map.needsUpdate = true; } }
      cliquable(m, 'Alternance · disponible', 'Clic · m’écrire', MAILTO); }); });
  ombreSol(32.95, zI + 0.02, 0.4, 0.2, 0.4, yI);
  const cvPapier = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.297), new THREE.MeshStandardMaterial({ map: texture('images/cv-apercu.jpg'), roughness: 0.85 }));
  cvPapier.rotation.x = -Math.PI / 2; cvPapier.rotation.z = Math.PI + 0.12; cvPapier.position.set(32.05, yI + 0.002, zI - 0.08); monde.add(cvPapier);
  ombreSol(32.05, zI - 0.08, 0.3, 0.38, 0.25, yI);
  cliquable(cvPapier, 'Mon CV', 'Clic · ouvrir le PDF', () => window.open('CV-Jaurys-Maigret.pdf', '_blank'));
  poser('Iphone', 32.4, yI, zI - 0.12, 0.4, 1, o => { o.rotation.x = -Math.PI / 2; aTaille(o, { w: 0.16 });
    o.traverse(m => { if (m.isMesh) cliquable(m, TEL, 'Clic · appeler', () => { location.href = 'tel:+33609977401'; }); }); });
  poser('Tasse', 33.35, yI, zI - 0.05, 2.2, 1, o => aTaille(o, { h: 0.095 }));

  // ═══════════ les sons et les gestes ═══════════
  const flashs = [{ lum: new THREE.PointLight(0xf4f6ff, 0, 7, 2), k: 0 }];
  flashs[0].lum.position.set(32.9, 1.7, -16.6); monde.add(flashs[0].lum);
  function declencher() { bruitage('obturateur'); flashs.forEach(f => { f.k = 1; }); }
  function devoiler() {}
  let demarre = 0;
  function demarrage() {
    if (!SON || !SON.estActif() || !SON.moteur) return;
    if (demarre) return;
    if (SON.moteurReel && SON.moteurReel('demarrage', { pan: 0.3 })) { demarre = 1; setTimeout(() => { demarre = 0; }, 9300); return; }
  }
  let miroir = null;

  // ═══════════ le rail ═══════════
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const COULOIR = [V(30.35, 1.6, -15.05), V(31.9, 1.6, -15.0), V(33.3, 1.62, -15.7)];      // du salon au studio, par le passage devant l'ilot
  // six arrets, dans l'ordre de la maison : on entre, on regarde, on avance
  const arrets = [
    { cam: V(30.5, 1.62, -13.75), vise: V(28.6, 1.3, -17.5), ids: [], nom: 'Bienvenue', sous: 'Le salon · faites défiler pour avancer' },
    { cam: V(29.75, 1.58, -16.0), vise: V(27.15, 1.5, -15.95), ids: [idHall, idAtol, idVossRue], nom: 'Mes campagnes', sous: 'Cliquez sur un cadre pour l’ouvrir' },
    { cam: V(29.15, 1.58, -14.95), vise: V(29.2, 1.25, -17.9), ids: idsVideos.concat([idVoiture], idsPochettes, idsNuit), nom: 'Le bureau de montage', sous: 'Mes vidéos à l’écran, mes passions sur l’étagère' },
    { cam: V(34.4, 1.65, -15.85), vise: V(31.8, 1.45, -17.6), ids: [idVossP, idUber], nom: 'Le studio photo', sous: 'Le shooting VOSS · cliquez sur la bouteille', via: COULOIR },
    { cam: V(33.0, 1.7, -17.0), vise: V(33.0, 1.95, -19.1), ids: idsFil, nom: 'Mes photos', sous: 'Mes photos de voitures, au fil' },
    { cam: V(32.85, 1.45, -15.45), vise: V(32.85, 1.0, -14.2), ids: [], nom: 'Me contacter', sous: 'Le CV, le téléphone, et un mail en un clic', fin: true },
  ];
  const STATIONS = [];
  arrets.forEach((a, i) => STATIONS.push({ nom: a.nom, i }));
  // l'orientation de la camera a chaque arret : entre deux, on tourne la tete en douceur
  const mTmp = new THREE.Matrix4(); arrets.forEach(a => { a.q = new THREE.Quaternion().setFromRotationMatrix(mTmp.lookAt(a.cam, a.vise, new THREE.Vector3(0, 1, 0))); });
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
    const fin = () => { suivi.image = 0.5; maj(); echauffe = 0; };
    if (renderer.compileAsync) renderer.compileAsync(monde, cam).then(fin, fin); else { renderer.compile(monde, cam); fin(); }
  }), 0);

  // ═══════════ ce qui bouge ═══════════
  let tEcran = 0;
  function animer(dt, t) {
    for (const fl of flashs) { fl.k *= Math.pow(0.002, dt); fl.lum.intensity = fl.k * 30; }
    if (ballon && ballon.t < 2.4) { ballon.t += dt; const k = ballon.t, rb = [0, 0.55, 0.98, 1.3, 1.52, 1.66], hb = [0.55, 0.3, 0.14, 0.06, 0.02];
      let y = 0; for (let j = 0; j < hb.length; j++) if (k >= rb[j] && k < rb[j + 1]) { const u = (k - rb[j]) / (rb[j + 1] - rb[j]); y = 4 * hb[j] * u * (1 - u); if (u < 0.08 && j > 0 && !ballon['b' + j]) { ballon['b' + j] = 1; bruitage('pas'); } }
      if (k >= 2.3) for (let j = 1; j < 6; j++) delete ballon['b' + j];
      ballon.o.position.y = ballon.y + y; ballon.o.rotation.x = -k * 3.2; ombreBallon.material.opacity = 0.5 / (1 + y * 4); }
    for (const { l, i } of lumieres) l.intensity = i * (0.97 + pouls * 0.04);
    tEcran += dt; if (tEcran > 6) { tEcran = 0; vCourante = (vCourante + 1) % Math.max(1, vids.length); peindreEcrans(); }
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

  // ── la fiche ──
  let ouverte = null, foyer = null, zf = 0;
  function ouvrirFiche(id) {
    const o = oeuvres[id]; if (!o) return; vue(id);
    ouverte = id; bruitage('clac');
    const p = o.p;
    $('ficheN').textContent = String(id + 1).padStart(2, '0');
    $('ficheT').textContent = p.titre || ''; $('ficheC').textContent = p.cat || ''; $('ficheD').textContent = p.desc || '';
    const vis = $('ficheVis'); vis.innerHTML = '';
    if (p.groupe) pieces.filter(q => q.groupe === p.groupe && q.src !== p.src).slice(0, 4).forEach(q => {
      const im = document.createElement('img'); im.src = q.src; im.alt = q.titre || ''; im.loading = 'lazy'; vis.appendChild(im); });
    else if (p.src && !p.video) { const im = document.createElement('img'); im.src = p.src; im.alt = p.titre || ''; im.style.gridColumn = '1 / -1'; vis.appendChild(im); }
    // la camera s'approche de ce qu'on ouvre
    foyer = null; if (o.mesh && o.mesh.parent) { o.mesh.updateMatrixWorld(true); foyer = new THREE.Vector3().setFromMatrixPosition(o.mesh.matrixWorld); }
    const go = $('ficheGo');
    if (p.video) { go.href = p.video; go.target = '_blank'; go.rel = 'noopener'; go.textContent = 'Voir la vidéo ↗'; }
    else { go.href = p.groupe ? 'index.html#p-' + p.groupe : 'index.html#selection'; go.removeAttribute('target'); go.textContent = 'Voir la fiche complète →'; }
    elFiche.classList.add('on'); elFiche.setAttribute('aria-hidden', 'false'); document.body.classList.add('fiche-ouverte');
  }
  function fermerFiche() {
    if (ouverte === null) return; ouverte = null; bruitage('clic');
    elFiche.classList.remove('on'); elFiche.setAttribute('aria-hidden', 'true'); document.body.classList.remove('fiche-ouverte');
  }
  $('ficheX').addEventListener('click', fermerFiche);

  // ═══════════ le defilement pilote la camera ═══════════
  let s = 0, sCible = 0, dernierGeste = 0, aBouge = false;
  const qBase = new THREE.Quaternion();
  const zoneDepart = location.hash === '#fin' || location.hash === '#contact' ? N - 1 : 0;
  s = sCible = zoneDepart; qBase.copy(arrets[zoneDepart].q);
  function compris() { if (aBouge) return; aBouge = true; if (elGuide) { elGuide.classList.add('parti'); setTimeout(() => elGuide.remove(), 800); } }
  let trajet = null;
  function allerA(i) {
    if (opts.visible && !opts.visible()) return;           // pas de visite tant que l'on n'est pas entre
    const c = Math.max(0, Math.min(N - 1, i)); if (c === sCible && trajet) return;
    sCible = c; dernierGeste = 0; compris(); fermerFiche(); bruitage('balai');
    const d = Math.abs(sCible - s); let L = 0; for (let k = Math.min(Math.floor(s), sCible); k < Math.max(Math.ceil(s), sCible); k++) L += troncons[k] ? troncons[k].getLength() : 0;
    let long = false; for (let k = Math.min(Math.floor(s), sCible); k < Math.max(Math.ceil(s), sCible); k++) if (troncons[k] && troncons[k].long) long = true;
    trajet = { de: s, vers: sCible, t0: performance.now(), qDe: qBase.clone(), qVers: arrets[sCible].q, long,
      duree: 1000 * Math.min(4.6, 1.5 + Math.sqrt(L) * 0.95) };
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
    if (elVisite) { elVisite.setAttribute('aria-pressed', 'false'); elVisite.textContent = 'Visite guidée'; } }
  function etape() { if (Math.round(sCible) >= N - 1) { arreterVisite(); return; } allerA(Math.round(sCible) + 1); visite = setTimeout(etape, 11500); }
  if (elVisite) {
    elVisite.textContent = 'Visite guidée';
    elVisite.addEventListener('click', e => { e.stopPropagation(); if (visite) { arreterVisite(); return; }
      elVisite.setAttribute('aria-pressed', 'true'); elVisite.textContent = 'Arrêter la visite'; visite = setTimeout(etape, 300); });
  }

  // ═══════════ la boucle ═══════════
  const rayon = new THREE.Raycaster(), souris = new THREE.Vector2(), sourisL = new THREE.Vector2(), pointeur = new THREE.Vector2();
  let survole = null, sourisBouge = false, tourSurvol = 0;
  function dimensionner() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); if (composer) { composer.setSize(w, h); bloom.setSize(w, h); }
    cam.aspect = w / h; cam.fov = h > w ? 72 : (PETIT ? 62 : 54); cam.updateProjectionMatrix();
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

  // pour verifier une vue precise : monde.html?vue=x,y,z,cx,cy,cz
  const VUE = (new URLSearchParams(location.search).get('vue') || '').split(',').map(Number).filter(n => !isNaN(n)).length === 6 ? new URLSearchParams(location.search).get('vue').split(',').map(Number) : null;
  let tEntree = 0; const sobre = matchMedia('(prefers-reduced-motion:reduce)').matches, qFoyer = new THREE.Quaternion();
  const qRoute = new THREE.Quaternion(), qVue = new THREE.Quaternion(), mRoute = new THREE.Matrix4(), haut = new THREE.Vector3(0, 1, 0);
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
    // la tete : d'une vue a l'autre, une seule rotation douce ; sur un long trajet
    // (le couloir), on regarde d'abord ou l'on va, puis on se tourne vers ce qu'il y a a voir
    if (trajet) {
      const u = Math.min(1, (performance.now() - trajet.t0) / trajet.duree), k = u * u * (3 - 2 * u);
      qBase.slerpQuaternions(trajet.qDe, trajet.qVers, k);
      if (trajet.long && u < 0.999) {
        // on regarde devant soi pour passer le couloir, puis vers ce qu'il y a a voir
        rail.tangente((i0 + e) / (N - 1), vTan); vTan.y = 0;
        if (vTan.lengthSq() > 1e-6) { vTan.normalize(); vDev.copy(pCam).addScaledVector(vTan, 1.5); vDev.y = pCam.y - 0.15;
          qRoute.setFromRotationMatrix(mRoute.lookAt(pCam, vDev, haut));
          qVue.setFromRotationMatrix(mRoute.lookAt(pCam, arrets[trajet.vers].vise, haut));
          const lisse = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
          if (u < 0.3) qBase.slerpQuaternions(trajet.qDe, qRoute, lisse(u / 0.3));
          else qBase.slerpQuaternions(qRoute, qVue, lisse((u - 0.3) / 0.4)); }
      }
    } else qBase.copy(arrets[Math.round(s)].q);
    cam.position.copy(pCam); cam.quaternion.copy(qBase);
    // un soupcon de parallaxe a la souris, rien de plus
    sourisL.lerp(souris, 1 - Math.exp(-dt * 3));
    cam.rotateY(-sourisL.x * 0.035); cam.rotateX(sourisL.y * 0.025);
    // l'entree : un lent travelling avant sur le salon, a l'arrivee
    if (dedans && !tEntree && tPret) tEntree = t;
    if (tEntree && t - tEntree < 2600 && !sobre) { const u = (t - tEntree) / 2600, k = 1 - Math.pow(1 - u, 3);
      vTmp.set(0, 0, 1).applyQuaternion(cam.quaternion); cam.position.addScaledVector(vTmp, 1.1 * (1 - k)); cam.position.y += 0.22 * (1 - k); }
    // une oeuvre ouverte : la camera s'en approche, et la decale a gauche de la fiche
    zf += ((ouverte !== null && foyer ? 1 : 0) - zf) * (1 - Math.exp(-dt * (ouverte !== null ? 2.6 : 3.4)));
    if (foyer && zf > 0.002 && !sobre) { const k = zf * zf * (3 - 2 * zf);
      vTmp.copy(foyer).sub(cam.position); const d = vTmp.length(); const av = Math.max(0, Math.min(d * 0.42, d - 1.15));
      cam.position.addScaledVector(vTmp.normalize(), av * k);
      vLat.set(1, 0, 0).applyQuaternion(cam.quaternion); vDev.copy(foyer).addScaledVector(vLat, innerWidth > 760 ? Math.min(0.55, d * 0.16) : 0);
      qFoyer.setFromRotationMatrix(mRoute.lookAt(cam.position, vDev, haut)); cam.quaternion.slerp(qFoyer, k * 0.9); }
    if (VUE) { cam.position.set(VUE[0], VUE[1], VUE[2]); cam.lookAt(VUE[3], VUE[4], VUE[5]); }

    // l'arret courant : la chasse, le studio, la voiture, le bureau
    const ia = Math.round(s), a = arrets[ia];
    if (Math.abs(s - ia) < 0.12 && ia !== arretPrec) {
      arretPrec = ia;
      a.ids.forEach(vue);
      if (a.studio) setTimeout(declencher, 400);
      if (a.voiture) setTimeout(devoiler, 300);
    }
    if (trajet || arretProj !== Math.round(s)) { placerProjecteurs(s); arretProj = Math.round(s); }
    // le lieu ou l'on est
    if (a.nom !== lieuPrec) {
      lieuPrec = a.nom;
      const k = STATIONS.findIndex(st => st.nom === a.nom);
      elZN.textContent = String(ia + 1).padStart(2, '0') + ' / ' + String(N).padStart(2, '0') + ' \u00b7 ' + (a.sous || ''); elZT.textContent = a.nom;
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
        // (seulement les tirages qui ont deja leur carte d'emission : aucun shader a recompiler)
        const allume = (m, on) => { if (!m || m.userData.oeuvre === undefined || !m.material || !m.material.emissive || !m.material.emissiveMap) return;
          if (m.userData.e0 === undefined) { m.userData.e0 = m.material.emissiveIntensity || 0; m.userData.c0 = m.material.emissive.getHex(); }
          if (on) { m.material.emissive.setHex(0xffffff); m.material.emissiveIntensity = (m.userData.c0 ? m.userData.e0 : 0) + 0.2; }
          else { m.material.emissive.setHex(m.userData.c0); m.material.emissiveIntensity = m.userData.e0; } };
        allume(survole, false); allume(n, true);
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
