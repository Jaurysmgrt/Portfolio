// ═══════════════════════════════════════════════════════════════════════
// UN TEMPS FORT, PAS UN EFFET PARTOUT
//
//   LA SELECTION tous les projets sur un arc en 3D. Le scroll fait
//                tourner l'arc ; la vitesse courbe les images et les
//                dedouble en rouge et bleu. Un clic ouvre le projet.
//
// Partout ailleurs, le site reste un site : on lit, on clique, on avance.
// Chaque scene ne calcule que lorsqu'elle est a l'ecran.
// ═══════════════════════════════════════════════════════════════════════
import * as THREE from '../vendor/three.module.min.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';

const TACTILE = !matchMedia('(hover:hover) and (pointer:fine)').matches;
const SOBRE = matchMedia('(prefers-reduced-motion:reduce)').matches;
const DPR = Math.min(devicePixelRatio || 1, TACTILE ? 2 : 2);
// Gouverneur de fluidite : si les images depassent ~18 ms, on baisse la
// definition du rendu (jamais le contenu) jusqu'a retrouver 60 i/s.
const Q = { f: 1, v: 0 };
const dpr = () => Math.max(0.75, DPR * Q.f);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const doux = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

const glisse = () => document.body.classList.contains('glisse');
const yVisuel = () => (glisse() && typeof window.__yVisuel === 'number') ? window.__yVisuel : (pageYOffset || 0);
const haut = el => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };

function webgl() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

// Une piste : un long bloc dans la page, et un cadre qui reste a l'ecran
// pendant qu'on la parcourt. Sur ordinateur le contenu glisse dans une
// couche transformee, ou sticky ne peut pas tenir : on epingle a la main.
function piste(el) {
  const colle = el.querySelector('.colle');
  let top = 0, h = 1;
  const mesurer = () => { top = haut(el); h = el.offsetHeight; };
  mesurer();
  addEventListener('resize', mesurer, { passive: true });
  addEventListener('load', mesurer);
  if (window.ResizeObserver) new ResizeObserver(mesurer).observe(document.getElementById('scene') || document.body);
  return {
    el,
    progression() {
      const y = yVisuel(), vh = innerHeight;
      if (glisse()) colle.style.transform = 'translate3d(0,' + clamp(y - top, 0, Math.max(0, h - vh)).toFixed(1) + 'px,0)';
      else if (colle.style.transform) colle.style.transform = '';
      return clamp((y - top) / Math.max(1, h - vh));
    },
    visible() { const y = yVisuel(); return y + innerHeight > top - 200 && y < top + h + 200; }
  };
}

function rendu(canvas, aa) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: !!aa, powerPreference: 'high-performance' });
  r.setPixelRatio(dpr());
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}
function composer(r, scene, cam, force, rayon, seuil) {
  const c = new EffectComposer(r);
  c.addPass(new RenderPass(scene, cam));
  const b = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), force, rayon, seuil);
  c.addPass(b); c.addPass(new OutputPass());
  return { c, b };
}
function tailleCadre(canvas) {
  const r = canvas.getBoundingClientRect();
  return [Math.max(2, Math.round(r.width)), Math.max(2, Math.round(r.height))];
}

// ═══════════════════════════════════════ LA SELECTION ════════════════
function selection() {
  const el = document.getElementById('selection');
  const canvas = el && el.querySelector('canvas');
  if (!canvas) return null;
  const P = piste(el);
  const r = rendu(canvas);
  r.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e0e0e);
  scene.fog = new THREE.Fog(0x0e0e0e, 8, 22);
  const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 100);

  // Les projets n'existent qu'ici : l'arc presente TOUTE la galerie, famille
  // apres famille (jamais melangees). La grille ne sert plus que de secours
  // sans WebGL. Les visuels secondaires restent dans les pages projet.
  const projets = [];
  const ytId = u => { const m = /(?:youtu\.be\/|v=|shorts\/|live\/)([\w-]{11})/.exec(u || ''); return m ? m[1] : ''; };
  document.querySelectorAll('#gallery .fam').forEach(fam => {
    const cle = fam.dataset.fam;
    const nom = (fam.querySelector('.fam-t') || {}).textContent || '';
    const num = (fam.querySelector('.fam-n') || {}).textContent || '';
    const desc = ((fam.querySelector('.fam-p') || {}).textContent || '').trim();
    const pieces = [...fam.querySelectorAll('.gal-item')].filter(t => !t.classList.contains('brand-secondary'));
    // chaque famille s'ouvre sur sa carte-titre : on sait toujours dans quelle salle on est
    projets.push({ carte: true, fam: cle, famNom: nom.trim(), famNum: num.trim(), desc, nb: pieces.length, w: 4, h: 5,
      titre: nom.trim(), cat: pieces.length + ' pièces' });
    let rang = 0;
    pieces.forEach(t => {
      let src = '', w = 0, h = 0;
      const video = t.classList.contains('gal-video');
      if (video) {
        const id = ytId(t.dataset.vsrc);
        // la vignette HD, hebergee dans le site (jamais la petite version 480x360 de YouTube)
        src = t.dataset.poster || (id ? 'images/videos/' + id + '.webp' : '');
        w = +t.dataset.pw || 16; h = +t.dataset.ph || 9;
      } else {
        const im = t.querySelector('img');
        src = im && im.getAttribute('src') || '';
        w = +(im && im.getAttribute('width')) || 1200; h = +(im && im.getAttribute('height')) || 800;
      }
      if (!src) return;
      projets.push({ tuile: t, fam: cle, famNom: nom.trim(), famNum: num.trim(), src, w, h, video, rang: ++rang, nb: pieces.length,
        titre: t.dataset.brand || (t.dataset.title || '').split(',')[0], cat: (t.dataset.cat || '').replace(/&middot;/g, '·') });
    });
  });
  // les projets restent accessibles au clavier et aux lecteurs d'ecran : une liste de vrais boutons, invisible a l'oeil
  const acces = document.createElement('ul'); acces.className = 'sr-only'; acces.setAttribute('aria-label', 'Liste des projets');
  projets.forEach(pr => { if (pr.carte) return; const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.textContent = (pr.video ? 'Lire la vidéo : ' : 'Ouvrir le projet : ') + pr.titre + ' (' + pr.famNom + ')';
    b.addEventListener('click', () => pr.tuile.click()); li.appendChild(b); acces.appendChild(li); });
  el.appendChild(acces);
  // la longueur de la piste suit le nombre de pieces
  el.style.height = (100 + projets.length * (TACTILE ? 48 : 56)) + 'vh';
  const tc = el.querySelector('.dc-tc');
  const elFam = el.querySelector('.sel-fam'), elNum = el.querySelector('.sel-num'), elT = el.querySelector('.sel-t'), elC = el.querySelector('.sel-c'),
        elX = el.querySelector('.sel-x'), elTot = el.querySelector('.sel-tot'), elB = el.querySelector('.sel-barre i');

  const VS = `uniform float uV,uT;varying vec2 vUv;
void main(){vUv=uv;vec3 p=position;
  p.z+=sin(uv.x*3.14159)*uV*0.9; p.y+=sin(uv.x*6.283+uT)*uV*0.08;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`;
  const FS = `uniform sampler2D uMap;uniform float uV,uOk,uFocus;varying vec2 vUv;
void main(){float s=uV*0.0035;
  vec4 c=vec4(texture2D(uMap,vUv+vec2(s,0.)).r,texture2D(uMap,vUv).g,texture2D(uMap,vUv-vec2(s,0.)).b,1.);
  c.rgb=mix(vec3(0.06,0.07,0.09),c.rgb,uOk);
  c.rgb*=mix(0.55,1.0,uFocus);
  gl_FragColor=c;}`;

  const H = 3.1, ECART = 0.55;
  // le rayon s'adapte au nombre de pieces : l'arc ne fait jamais plus de
  // 80 % d'un tour, donc les dernieres pieces ne recouvrent pas les premieres
  let longueur = 0;
  projets.forEach((pr, i) => { longueur += H * pr.w / pr.h + ECART; if (i > 0 && pr.fam !== projets[i - 1].fam) longueur += 1.6; });
  const R = Math.max(7.2, longueur / (Math.PI * 2 * 0.8));
  const RECUL = 9.4 - R;   // la camera garde la meme distance aux images
  const arc = new THREE.Group(); scene.add(arc);
  const chargeur = new THREE.TextureLoader();
  let charge = false;
  const plans = projets.map(pr => {
    const u = { uMap: { value: null }, uV: { value: 0 }, uT: { value: 0 }, uOk: { value: 0 }, uFocus: { value: 0 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, H, 40, 1), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS }));
    m.scale.x = H * pr.w / pr.h;              // jamais recadree : la plaque prend les proportions de l'image
    m.userData.pr = pr;
    const piv = new THREE.Group(); piv.add(m); m.position.z = -R; arc.add(piv);
    return { piv, m, u, pr, ang: 0 };
  });
  function placer() {
    let a = 0;
    plans.forEach((p, i) => {
      // entre deux familles, un vrai vide : les groupes se lisent comme des salles
      if (i > 0 && p.pr.fam !== plans[i - 1].pr.fam) a -= 1.6 / R;
      const da = (p.m.scale.x + ECART) / R; if (i > 0) a -= da / 2; p.piv.rotation.y = a; p.ang = a; a -= da / 2; });
  }
  placer();
  function allerA(pl) {
    const total0 = plans.length ? -plans[plans.length - 1].ang : 1;
    const top = el.getBoundingClientRect().top + pageYOffset;
    const course = el.offsetHeight - innerHeight;
    window.scrollTo({ top: top + course * clamp(-pl.ang / total0) + 2, behavior: 'smooth' });
  }
  // des pastilles pour sauter d'une famille a l'autre
  const puces = el.querySelector('.sel-fams');
  if (puces) {
    const total0 = plans.length ? -plans[plans.length - 1].ang : 1;
    const vues = {};
    plans.forEach(pl => {
      if (vues[pl.pr.fam]) return; vues[pl.pr.fam] = 1;
      const bt = document.createElement('button'); bt.type = 'button'; bt.dataset.f = pl.pr.fam;
      bt.textContent = pl.pr.famNom; bt.addEventListener('click', () => allerA(pl));
      puces.appendChild(bt);
    });
  }
  function dessinerCarte(pr) {
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 1000;
    const g = cv.getContext('2d');
    g.fillStyle = '#1d1d1d'; g.fillRect(0, 0, 800, 1000);
    let taille = 112;
    g.font = '600 ' + taille + 'px "Schibsted Grotesk", sans-serif';
    const plusLong = Math.max(...pr.famNom.split(' ').map(m => g.measureText(m).width));
    if (plusLong > 672) { taille = Math.floor(taille * 672 / plusLong); g.font = '600 ' + taille + 'px "Schibsted Grotesk", sans-serif'; }
    g.fillStyle = '#ffffff';
    let y = 200; const mots = pr.famNom.split(' '); let ligne = '';
    mots.forEach(m => { const t = ligne ? ligne + ' ' + m : m; if (g.measureText(t).width > 672 && ligne) { g.fillText(ligne, 64, y); y += taille; ligne = m; } else ligne = t; });
    g.fillText(ligne, 64, y);
    g.font = '400 38px "IBM Plex Sans", sans-serif';
    y = 720; ligne = '';
    pr.desc.split(' ').forEach(m => { const t = ligne ? ligne + ' ' + m : m; if (g.measureText(t).width > 672 && ligne) { g.fillText(ligne, 64, y); y += 52; ligne = m; } else ligne = t; });
    if (ligne) g.fillText(ligne, 64, y);
    g.font = '600 38px "IBM Plex Sans", sans-serif'; g.fillText(pr.nb + ' pièces', 64, 930);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return tex;
  }
  const econome = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ''));
  if (!econome) setTimeout(() => { if ('requestIdleCallback' in window) requestIdleCallback(() => charger(), { timeout: 4000 }); else charger(); }, 2500);
  function charger() {
    if (charge) return; charge = true;
    const polices = document.fonts ? Promise.all(['600 112px "Schibsted Grotesk"', '600 38px "IBM Plex Sans"', '400 30px "IBM Plex Sans"'].map(f => document.fonts.load(f).catch(() => 0))) : Promise.resolve();
    polices.then(() => plans.forEach(pl => { if (pl.pr.carte) { pl.u.uMap.value = dessinerCarte(pl.pr); pl.u.uOk.value = 1; } }));
    plans.forEach(pl => !pl.pr.carte && chargeur.load(pl.pr.src, tex => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      pl.u.uMap.value = tex; pl.u.uOk.value = 1;
    }, undefined, () => {
      // miniature introuvable : une affiche dessinee plutot qu'un rectangle vide
      const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720;
      const g = cv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 1280, 720); gr.addColorStop(0, '#1f1f1f'); gr.addColorStop(1, '#0e0e0e');
      g.fillStyle = gr; g.fillRect(0, 0, 1280, 720);
      g.fillStyle = '#d42a1b'; g.beginPath(); g.arc(640, 300, 74, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(618, 262); g.lineTo(618, 338); g.lineTo(680, 300); g.closePath(); g.fill();
      g.font = '600 64px "Schibsted Grotesk", sans-serif'; g.textAlign = 'center';
      g.fillText(pl.pr.titre.toUpperCase().slice(0, 34), 640, 500);
      g.fillStyle = '#a9b7c6'; g.font = '500 26px "IBM Plex Mono", monospace'; g.fillText(pl.pr.cat.toUpperCase().slice(0, 60), 640, 560);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      pl.u.uMap.value = tex; pl.u.uOk.value = 1;
    }));
  }

  const { c, b } = composer(r, scene, cam, 0.22, 0.35, 0.96);
  b.enabled = false;   // les images restent nettes : pas de halo sur les photos
  let qv = 0, pPrec = 0, vit = 0, courant = -1, mx = 0, my = 0, angle = 0, w0 = 0, h0 = 0;
  if (!TACTILE) addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });

  // un clic sur l'image au centre ouvre le projet, comme dans la galerie
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  canvas.addEventListener('click', (e) => {
    if (courant < 0) return;
    const rc = canvas.getBoundingClientRect();
    ptr.set((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ptr, cam);
    const hit = ray.intersectObjects(plans.map(p => p.m))[0];
    if (hit) { const k = plans.findIndex(p => p.m === hit.object); if (k >= 0 && k !== courant) { allerA(plans[k]); return; } }
    const pr = projets[courant];
    if (pr.carte) { const pl = plans[courant + 1]; if (pl) allerA(pl); return; }
    pr.tuile.click();
  });

  function taille() {
    const [w, h] = tailleCadre(canvas); if (w === w0 && h === h0 && qv === Q.v) return; w0 = w; h0 = h; qv = Q.v; r.setPixelRatio(dpr()); c.setPixelRatio(dpr());
    r.setSize(w, h, false); c.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 53 : 42; cam.updateProjectionMatrix();
  }

  let dernierDefil = performance.now(), pose = true;
  if (!TACTILE) addEventListener('scroll', () => { dernierDefil = performance.now(); pose = false; }, { passive: true });
  return function image(t) {
    if (!P.visible()) { P.progression(); return; }
    charger(); taille();
    // aimant : a l'arret, l'arc se pose sur la piece la plus proche, centree
    if (!TACTILE && !pose && performance.now() - dernierDefil > 260 && courant >= 0) {
      pose = true; const pr0 = P.progression();
      if (pr0 > 0.001 && pr0 < 0.999) {
        const pl = plans[courant], total0 = plans.length ? -plans[plans.length - 1].ang : 1;
        const cible = el.getBoundingClientRect().top + pageYOffset + (el.offsetHeight - innerHeight) * clamp(-pl.ang / total0) + 2;
        if (Math.abs(cible - pageYOffset) > 6) allerA(pl);
      }
    }
    const p = SOBRE ? 0 : P.progression();
    const dv = (p - pPrec) * 60; pPrec = p;
    vit += (dv - vit) * 0.12;
    const s = t / 1000;
    const total = plans.length ? -plans[plans.length - 1].ang : 0;
    angle += (p * total - angle) * 0.2;
    arc.rotation.y = angle;
    cam.position.set(mx * 0.35, -0.2 - my * 0.2 + Math.min(0.3, Math.abs(vit) * 0.4), RECUL + Math.min(1.2, Math.abs(vit) * 1.6));
    cam.lookAt(0, cam.aspect < 1 ? 0.12 : -0.38, -R);   // sur telephone, les images descendent sous les onglets
    let best = 0, bd = 9;
    plans.forEach((pl, i) => {
      const d = Math.abs(pl.ang + angle);
      if (d < bd) { bd = d; best = i; }
      pl.u.uV.value = clamp(vit * 1.2, -0.35, 0.35); pl.u.uT.value = s;
      pl.u.uFocus.value += (doux(clamp(1 - d / 0.45)) - pl.u.uFocus.value) * 0.15;
      pl.m.position.z = -R + pl.u.uFocus.value * 0.8;
    });
    if (best !== courant && projets[best]) {
      courant = best; const pr = projets[best];
      const n = pr.carte ? '' : String(pr.rang);
      if (elNum) elNum.textContent = pr.carte ? 'Famille ' + pr.famNum : n;
      if (elX) elX.textContent = pr.carte ? '' : n;
      if (elTot) elTot.textContent = pr.carte ? pr.nb + ' pièces' : 'sur ' + pr.nb;
      el.classList.toggle('sur-carte', !!pr.carte); el.classList.toggle('sur-video', !!pr.video); el.dataset.f = pr.fam;
      if (elT) { elT.textContent = pr.titre; elT.animate([{ opacity: 0, transform: 'translateY(40%)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' }); }
      if (elC) elC.textContent = pr.cat;
      if (elFam && elFam.dataset.f !== pr.fam) {
        elFam.dataset.f = pr.fam; elFam.textContent = pr.famNom;
        if (puces) puces.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.f === pr.fam));
        if (puces) { const on = puces.querySelector('button.on'); if (on) puces.scrollTo({ left: Math.max(0, on.offsetLeft - puces.offsetLeft - 4), behavior: 'smooth' }); }
      }
    }
    if (tc && el.classList.contains('sur-video')) {
      const f = Math.floor(s * 25), pad = n => String(n).padStart(2, '0');
      tc.textContent = pad(Math.floor(f / 90000) % 24) + ':' + pad(Math.floor(f / 1500) % 60) + ':' + pad(Math.floor(f / 25) % 60) + ':' + pad(f % 25);
    }
    b.strength = 0.45 + Math.min(1, Math.abs(vit) * 2);
    c.render(); return true;
  };
}

function demarrer() {
  if (SOBRE || !webgl()) { document.body.classList.add('sans-3d'); window.__pret3d && window.__pret3d(); return; }
  document.body.classList.add('avec-3d');
  const scenes = [selection()].filter(Boolean);
  let vivant = true;
  document.addEventListener('visibilitychange', () => { vivant = !document.hidden; if (vivant) requestAnimationFrame(boucle); });
  let tPrec = 0, cumul = 0, n = 0, calme = 0, images = 0;
  function boucle(t) {
    if (!vivant) return;
    // la 3D est prete quand quelques images ont ete dessinees (shaders compiles, textures envoyees)
    if (++images === 6 && window.__pret3d) window.__pret3d();
    const dt = tPrec ? t - tPrec : 16; tPrec = t;
    const actif = scenes.map(f => f(t)).some(Boolean);
    if (actif && dt < 200 && t > 3000) {   // les premieres secondes (chargement) ne comptent pas
      cumul += dt; n++;
      if (n >= 40) {
        const moy = cumul / n; cumul = 0; n = 0;
        if (moy > 18.5 && Q.f > 0.7) { Q.f = Math.max(0.7, Q.f * 0.85); Q.v++; calme = 0; }
        else if (moy < 15 && Q.f < 1 && ++calme > 1) { Q.f = Math.min(1, Q.f * 1.15); Q.v++; calme = 0; }
      }
    }
    requestAnimationFrame(boucle);
  }
  requestAnimationFrame(boucle);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
else demarrer();
