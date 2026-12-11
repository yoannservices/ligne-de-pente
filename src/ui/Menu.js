/* Menus de Ligne de Pente : accueil sur fond de courbes de niveau, fiches sobres pour le choix de piste, le garage,
   les réglages, les commandes et la pause. Les losanges de difficulté sont le seul usage de couleur. */
import { DIFFS, BIOME_REP } from '../core/config.js';
import { BIOMES, BIOME_IDS } from '../world/Biomes.js';
import { save, persist } from '../core/save.js';
import { biomeUnlocked, diffUnlocked, nextUnlock } from '../gameplay/Progression.js';
import { randomSeedWord } from '../core/rng.js';
import { Q, save as saveQ } from '../../../../assets/quality.js';
import { renderShop } from './Shop.js';
import { renderResults } from './Results.js';

// codes de difficulté de piste : vert, bleu, rouge, noir (losanges)
const PAINT = { green: '#5c9e4e', blue: '#4f7fbf', red: '#b8503f', black: '#15191a' };
const losange = (id) => `<svg class="losange" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1 15 8 8 15 1 8Z" fill="${PAINT[id] || PAINT.black}" stroke="#8a958e" stroke-width="${id === 'black' ? 1.2 : 0}"/></svg>`;
const setting = (k, label, opts, cur) => `<div class="setting"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-q="${k}" data-v="${v}" aria-pressed="${String(cur) === v}">${t}</button>`).join('')}</div></div>`;

// courbes de niveau : fines, générées (aucun dessin figuratif)
const CONTOURS = (() => {
  const out = [];
  for (let k = 0; k < 16; k++) {
    const r0 = 60 + k * 44; let d = '';
    for (let i = 0; i <= 72; i++) {
      const t = (i / 72) * Math.PI * 2;
      const rr = r0 * (1 + 0.09 * Math.sin(2 * t + k * 0.31) + 0.045 * Math.sin(5 * t + k * 0.67));
      const x = 1180 + rr * 1.25 * Math.cos(t), y = 430 + rr * 0.82 * Math.sin(t);
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    out.push(`<path d="${d}Z"/>`);
  }
  return `<svg class="contours" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="none" stroke="rgba(228,235,230,.085)" stroke-width="1">${out.join('')}</g></svg>`;
})();

// profil altimétrique : un trait fin, descendant, sans valeur inventée
const PROFILE = (() => {
  let d = '';
  for (let i = 0; i <= 240; i++) {
    const t = i / 240, y = 30 + 62 * t + 9 * Math.sin(t * 13) + 4 * Math.sin(t * 37);
    d += (i ? 'L' : 'M') + (t * 1000).toFixed(1) + ' ' + y.toFixed(1);
  }
  return `<svg viewBox="0 0 1000 110" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="109.5" x2="1000" y2="109.5" stroke="rgba(228,235,230,.2)" stroke-width="1"/><path d="${d}" fill="none" stroke="rgba(228,235,230,.6)" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
})();

const KEYS = [
  ['Z', 'Pédaler (en l\'air : frontflip)'], ['S', 'Frein arrière (en l\'air : backflip)'], ['F', 'Frein avant (attention à l\'endo)'], ['Q / D', 'Tourner (en l\'air : rotations 180 / 360)'],
  ['Espace', 'Maintenir puis relâcher : saut'], ['Maj', 'Manual (Maj + Z : nose manual)'], ['E', "Revert : demi-tour rapide en l'air"],
  ['J / U', 'Whip à gauche / à droite'], ['K / I', 'Barspin'], ['L', 'Tabletop (Maj + L : superman)'], ['T', 'No-hander'],
  ['C', 'Changer de vue'], ['M', 'Carte de la descente'], ['R', 'Retour au point de contrôle'], ['H', 'Aide'], ['P / Échap', 'Pause'], ['Clic + glisser', 'Tourner la caméra'],
];

export class Menu {
  constructor(root, h) { this.root = root; this.h = h; this.sel = { mode: 'run', biome: 'forest', diff: 'green', seed: save.lastSeed || randomSeedWord() }; }
  hide() { this.root.hidden = true; this.root.innerHTML = ''; }
  _open() { this.root.hidden = false; this.root.className = 'overlay'; }
  show(name, data) { this._open(); this[name](data); }

  main() {
    const nu = nextUnlock();
    this.root.classList.add('home');
    this.root.innerHTML = `${CONTOURS}<div class="home-col">
      <div><p class="kicker">Vtt de descente</p><h1><small class="genre" style="display:block;font-size:max(14px,.32em);letter-spacing:.04em;line-height:1.6">VTT de descente</small>Ligne de Pente</h1></div>
      <p class="lede">Choisis une piste, tiens ta trajectoire, va au bout de la descente.</p>
      <nav class="home-actions"><button class="btn primary" data-a="setup">Jouer</button><button class="btn" data-a="shop">Garage</button><button class="btn" data-a="settings">Réglages</button><button class="btn" data-a="help">Commandes</button></nav>
      <p class="stats-line">Réputation ${Math.floor(save.rep)} · À dépenser ${Math.floor(save.cash)} · Descentes ${save.stats.runs}</p>
    </div><div class="profile" aria-hidden="true">${PROFILE}</div>`;
    this._bind();
  }

  setup() {
    const s = this.sel, bi = (id) => BIOMES[id], lock = (id) => !biomeUnlocked(id);
    if (lock(s.biome)) s.biome = 'forest'; if (!diffUnlocked(DIFFS.find((d) => d.id === s.diff))) s.diff = 'green';
    this.root.innerHTML = `<div class="sheet"><div><p class="eyebrow">Nouvelle descente</p><h2>Choisir une piste</h2></div>
      <div><h3>Mode</h3><div class="grid"><button class="opt ${s.mode === 'run' ? 'sel' : ''}" data-mode="run"><b>Run</b><small>Vies limitées. Fin de run : résultats.</small></button><button class="opt ${s.mode === 'free' ? 'sel' : ''}" data-mode="free"><b>Libre</b><small>Réapparition illimitée.</small></button></div></div>
      <div><h3>Secteur</h3><div class="grid">${BIOME_IDS.map((id) => `<button class="opt ${s.biome === id ? 'sel' : ''} ${lock(id) ? 'lock' : ''}" data-biome="${id}"><b>${bi(id).name}</b><small>${lock(id) ? 'Verrouillé : ' + BIOME_REP[id] + ' de réputation' : bi(id).desc}</small></button>`).join('')}</div></div>
      <div><h3>Niveau de piste</h3><div class="grid">${DIFFS.map((d) => `<button class="opt ${s.diff === d.id ? 'sel' : ''} ${!diffUnlocked(d) ? 'lock' : ''}" data-diff="${d.id}"><b>${losange(d.id)} ${d.name}</b><small>${diffUnlocked(d) ? `${d.len} m · ${d.lives} vies` : 'Verrouillée : ' + d.minRep + ' de réputation'}</small></button>`).join('')}</div></div>
      <div class="row"><label class="field">Graine<input id="seed" maxlength="12" value="${s.seed}" /></label><button class="btn" data-a="dice">Autre graine</button></div>
      <div class="actions"><button class="btn ghost" data-a="main">Retour</button><button class="btn primary" data-a="go">Lancer la descente</button></div></div>`;
    this.root.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { s.mode = b.dataset.mode; this.setup(); }));
    this.root.querySelectorAll('[data-biome]').forEach((b) => (b.onclick = () => { if (!lock(b.dataset.biome)) { s.biome = b.dataset.biome; this.setup(); } }));
    this.root.querySelectorAll('[data-diff]').forEach((b) => (b.onclick = () => { const d = DIFFS.find((x) => x.id === b.dataset.diff); if (diffUnlocked(d)) { s.diff = d.id; this.setup(); } }));
    const seed = this.root.querySelector('#seed'); seed.oninput = () => { s.seed = seed.value.toUpperCase(); };
    this._bind({ dice: () => { s.seed = randomSeedWord(); this.setup(); }, go: () => { s.seed = (seed.value || randomSeedWord()).toUpperCase(); save.lastSeed = s.seed; persist(); this.h.play({ ...s }); } });
  }

  help() {
    this.root.innerHTML = `<div class="sheet"><div><p class="eyebrow">Aide</p><h2>Commandes</h2></div>
      <div><h3>Clavier (AZERTY)</h3><table class="keys">${KEYS.map(([k, a]) => `<tr><td>${k.split(' / ').map((x) => `<kbd>${x}</kbd>`).join(' ')}</td><td>${a}</td></tr>`).join('')}</table></div>
      <div><h3>Manette</h3><p class="lede">Stick gauche : direction (en l'air : rotations et flips). A : saut. RT : pédaler. LT : frein avant. Croix gauche : frein arrière. Stick droit : caméra (en l'air : barre et vélo de côté). B : sans les mains. Y : vue. X : recommencer. LB : revert. RB : manual. Croix haut : tabletop. Croix bas : superman. Start : pause.</p></div>
      <div class="actions"><button class="btn ghost" data-a="${this.back || 'main'}">Retour</button></div></div>`;
    this._bind();
  }

  settings() {
    const guide = document.documentElement.dataset.guide === '1' ? setting('guide', 'Guidage', [['haut', 'Flèche en haut'], ['sol', 'Tracé au sol'], ['both', 'Les deux'], ['none', 'Rien']], Q.guide) : '';
    this.root.innerHTML = `<div class="sheet two"><div><p class="eyebrow">Options</p><h2>Réglages</h2></div>
      <div><h3>Audio et effets</h3>
        <label class="setting"><span>Flou radial en vitesse</span><input type="checkbox" id="blur" ${save.settings.blur ? 'checked' : ''} /></label>
        <label class="setting"><span>Volume</span><input type="range" id="vol" min="0" max="100" value="${Math.round(save.settings.volume * 100)}" /></label></div>
      <div><h3>Image</h3>
        ${setting('mode', 'Qualité', [['auto', 'Auto'], ['haut', 'Haute'], ['moyen', 'Moyenne'], ['bas', 'Basse']], Q.mode)}
        ${setting('shadows', 'Ombres', [['1', 'Oui'], ['0', 'Non']], Q.shadows ? '1' : '0')}
        ${setting('dist', 'Distance d\'affichage', [['court', 'Courte'], ['normal', 'Normale'], ['long', 'Longue']], Q.dist)}
        ${setting('small', 'Petits détails', [['1', 'Oui'], ['0', 'Non']], Q.small ? '1' : '0')}
        ${setting('fps30', 'Images par seconde', [['0', '60'], ['1', '30']], Q.fps30 ? '1' : '0')}
        ${guide}</div>
      <div class="actions"><button class="btn ghost" data-a="reset">Effacer la sauvegarde</button><button class="btn primary" data-a="${this.back || 'main'}">Retour</button></div></div>`;
    this.root.querySelector('#blur').onchange = (e) => { save.settings.blur = e.target.checked; persist(); this.h.setBlur(e.target.checked); };
    this.root.querySelector('#vol').oninput = (e) => { save.settings.volume = e.target.value / 100; persist(); this.h.setVolume(save.settings.volume); };
    this.root.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.q, v = b.dataset.v;
      if (k === 'mode' || k === 'dist' || k === 'guide') Q[k] = v; else if (k === 'shadows' || k === 'small') Q[k] = v === '1'; else Q.fps30 = v === '1';
      saveQ(); dispatchEvent(new CustomEvent('gamesettings', { detail: { ...Q } }));
      b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
    this._bind({ reset: () => { if (confirm('Effacer toute la progression ?')) { localStorage.removeItem('downhill-riders:v1'); location.reload(); } } });
  }

  pause() {
    this.root.classList.add('veil');
    this.root.innerHTML = `<div class="sheet pause"><div><p class="eyebrow">Pause</p><h2>Ligne de Pente</h2></div>
      <nav class="home-actions" style="width:100%"><button class="btn primary" data-a="resume">Continuer</button><button class="btn" data-a="restart">Recommencer la descente</button><button class="btn" data-a="settings2">Réglages</button><button class="btn" data-a="quit">Abandonner</button></nav></div>`;
    this._bind({ resume: () => this.h.resume(), restart: () => this.h.restart(), quit: () => this.h.quit(), help2: () => { this.back = 'pause'; this.help(); }, settings2: () => { this.back = 'pause'; this.settings(); } });
  }

  shop() { renderShop(this.root, { onChange: (c) => this.h.preview(c), onBack: () => { this.h.preview(); this.show('main'); } }); }
  results(d) { renderResults(this.root, d, { again: () => this.h.again(), newseed: () => this.h.newSeed(), garage: () => this.h.garage(), menu: () => { this.h.toMenu(); } }); }

  _bind(extra = {}) {
    this.root.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.a; if (extra[a]) return extra[a]();
      if (a === 'setup') { this.show('setup'); } else if (a === 'main') { this.back = null; this.h.toMenu(); } else if (a === 'shop') { this.h.garage(); } else if (a === 'help') { this.back = 'main'; this.show('help'); } else if (a === 'settings') { this.back = 'main'; this.show('settings'); } else if (a === 'pause') { this.show('pause'); }
    }));
  }
}
