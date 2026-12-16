/* sim.js — logique du jeu, sans DOM : monde, physique, modules, câblage.
 * Unité : la case. L'axe y descend. Aucune dépendance.
 *
 * Cibles des modules : le personnage (perso), les blocs orange, le bloc bleu.
 * Chaque commande agit sur chaque cible, de la même façon :
 *   avancer / reculer : marche (3 cases/s), tant que le signal est actif
 *   propulsion : projection vers la droite, 0,3 s à 11 cases/s
 *   saut : impulsion vers le haut, si l'élément repose sur le sol
 *   gravité : inverse la gravité propre de l'élément
 * Chaque élément tombe vers le bas, sauf si sa gravité propre est inversée.
 *
 * Blocs : une colonne de « b » (orange) ou de « B » (bleu), contiguë dans un tableau, est un bloc rigide.
 * Les blocs obéissent aux mêmes règles que le personnage : ils tombent, sautent, avancent, sont projetés,
 * et sont arrêtés par les murs. Ils peuvent s'empiler : un bloc posé sur un autre est emporté quand l'autre
 * saute. Un bloc pousse les autres blocs et le personnage s'ils peuvent bouger ; sinon il est arrêté.
 * Un bloc reste dans son tableau, entre les bords gauche et droit de l'écran. Un bloc qui touche la sortie
 * revient à sa place d'origine, si elle est libre.
 */
(function (root) {
  'use strict';

  const COLS = 16;            // largeur d'un tableau, en cases
  const LEVEL_ROWS = 10;      // hauteur d'un tableau, en cases
  const GRAVITY = 20;         // cases / s²
  const MAX_FALL = 20;        // cases / s
  const JUMP_V = 12;          // vitesse initiale du saut (apex = 3,6 cases, air = 1,2 s)
  const ADVANCE_V = 3;        // marche (avancer / reculer), cases / s
  const DASH_V = 11;          // propulsion, cases / s, vers la droite
  const DASH_T = 0.3;         // durée de la propulsion, s
  const PLAYER_W = 0.6;
  const PLAYER_H = 0.8;
  const PULSE_T = 0.15;       // durée d'une impulsion, s
  const HORLOGE_PERIOD = 1.6; // s
  const HORLOGE_HIGH = 0.2;   // s à l'état haut
  const RETARD_T = 0.5;       // s
  // Densités relatives à l'eau (principe d'Archimède) : une plaque plus large que haute est creuse et flotte
  // aux deux tiers immergée ; une colonne est pleine, un peu plus lourde que l'eau, et coule lentement.
  const PLATE_DENSITY = 2 / 3;
  const COLUMN_DENSITY = 1.2;
  const HAZARDS = ['v', 'e', '^']; // lave, eau, piques au plafond : le personnage y meurt (recommencement du tableau)
  // Tolérance, en cases, pour dire qu'un bloc ou le personnage repose sur un autre élément : un pas bloqué
  // laisse un écart inférieur à 0,1 case.
  const REST_EPS = 0.12;

  // ---------- mot clef de victoire (cœur chiffré compilé en WebAssembly : secret.js) ----------
  // Mots de la graine, constante chiffrée, empreinte de contrôle et registre des victoires par
  // partie vivent dans le module WASM embarqué dans secret.js : aucun secret en clair ici.
  // Chaque niveau franchi à la régulière y est enregistré (sous son indice WASM d'origine,
  // wasmIndex) ; selectLevel (debug) et ?niveau= n'en enregistrent aucun : la graine reste
  // incomplète et le mot ne se décrypte pas. Les niveaux retirés de la série (absents du
  // tableau levels mais connus du WASM) y sont enregistrés d'office au début de la partie :
  // il suffit donc de franchir tous les niveaux présents dans la série pour déchiffrer le mot.
  // En Node (tests), secret.js est chargé via require ; dans le navigateur, via <script>.
  if (typeof module !== 'undefined' && module.exports && !root.Secret) require('./secret.js');

  // Genre, nombre d'entrées et mode de chaque module. Les effets ne sont jamais affichés.
  // mode 'edge' : l'effet se déclenche sur le front montant du signal.
  // mode 'level' : l'effet dure tant que le signal est actif.
  const MODULE_TYPES = {
    impulsion:    { kind: 'source', inputs: 0 },
    horloge:      { kind: 'source', inputs: 0 },
    interrupteur: { kind: 'source', inputs: 0 },
    sol:          { kind: 'source', inputs: 0 },
    retard:       { kind: 'logic',  inputs: 1 },
    non:          { kind: 'logic',  inputs: 1 },
    et:           { kind: 'logic',  inputs: 2 },
    saut:         { kind: 'action', inputs: 1, mode: 'edge' },
    propulsion:   { kind: 'action', inputs: 1, mode: 'edge' },
    gravite:      { kind: 'action', inputs: 1, mode: 'edge' },
    avancer:      { kind: 'action', inputs: 1, mode: 'level' },
    reculer:      { kind: 'action', inputs: 1, mode: 'level' },
  };

  // Cibles : le personnage et les deux groupes de blocs.
  const ENTRIES = ['perso', 'orange', 'bleu'];
  const BLOCK_GROUPS = ['orange', 'bleu'];
  const isEntry = id => ENTRIES.indexOf(id) !== -1;
  const MAX_PUSH = 8;         // profondeur maximale d'une chaîne de blocs qui se poussent

  // Les deux boîtes (x, top, w, h) et o se chevauchent-elles ?
  function overlapsBlock(x, top, w, h, o) {
    return o.x < x + w - 1e-9 && x < o.x + o.w - 1e-9 && o.top < top + h - 1e-9 && top < o.top + o.h - 1e-9;
  }

  // Effet selon (type de module, cible). Une clé absente = aucun effet.
  const EFFECTS = {
    'saut:perso':        gm => { const p = gm.player; if (p.grounded) { p.vy = -gm.charFlip * JUMP_V; p.grounded = false; } },
    'saut:orange':       gm => { gm.jumpGroup('orange'); },
    'saut:bleu':         gm => { gm.jumpGroup('bleu'); },
    'propulsion:perso':  gm => { gm.player.dash = DASH_T; },
    'propulsion:orange': gm => { gm.dashGroup('orange'); },
    'propulsion:bleu':   gm => { gm.dashGroup('bleu'); },
    'gravite:perso':     gm => { gm.charFlip = -gm.charFlip; gm.player.vy = 0; },
    'gravite:orange':    gm => { gm.flipGroup('orange'); },
    'gravite:bleu':      gm => { gm.flipGroup('bleu'); },
    // avancer et reculer s'additionnent : actifs ensemble, ils s'annulent.
    'avancer:perso':     gm => { gm.req.walk.perso += 1; },
    'reculer:perso':     gm => { gm.req.walk.perso -= 1; },
    'avancer:orange':    gm => { gm.req.walk.orange += 1; },
    'reculer:orange':    gm => { gm.req.walk.orange -= 1; },
    'avancer:bleu':      gm => { gm.req.walk.bleu += 1; },
    'reculer:bleu':      gm => { gm.req.walk.bleu -= 1; },
  };

  class Game {
    constructor(levels, panel, serieId = 'chat') {
      this.levels = levels;
      this.serieId = serieId;
      this.mots = [];       // indices des niveaux franchis à la régulière, dans l'ordre
      this.secretHandle = root.Secret ? root.Secret.begin() : -1; // partie enregistrée dans le WASM
      this.grantAbsentLevels();
      this.cols = COLS;
      this.rows = levels.length * LEVEL_ROWS;
      this.tiles = [];
      this.spawns = [];
      this.exits = [];

      levels.forEach((lv, k) => {
        if (lv.map.length !== LEVEL_ROWS) throw new Error(lv.name + " : " + LEVEL_ROWS + " lignes attendues");
        lv.map.forEach((line, i) => {
          if (line.length !== COLS) throw new Error(lv.name + ", ligne " + i + " : " + COLS + " colonnes attendues");
          const row = line.split('');
          const r = k * LEVEL_ROWS + i;
          if (row.indexOf('S') !== -1) this.spawns[k] = { c: row.indexOf('S'), r };
          if (row.indexOf('X') !== -1) this.exits[k] = { c: row.indexOf('X'), r };
          this.tiles.push(row);
        });
      });

      // Blocs : une zone contiguë de « b » (orange) ou de « B » (bleu), dans un tableau, est un bloc rigide.
      // Si la zone est un rectangle (colonne, ligne ou plaque), c'est un seul bloc ; sinon elle est coupée en colonnes.
      this.blocks = [];
      const seen = this.tiles.map(row => row.map(() => false));
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < COLS; c++) {
          const ch = this.tiles[r][c];
          if ((ch !== 'b' && ch !== 'B') || seen[r][c]) continue;
          const cells = [];
          const stack = [[r, c]];
          seen[r][c] = true;
          while (stack.length) {
            const [y, x] = stack.pop();
            cells.push([y, x]);
            for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const ny = y + dy, nx = x + dx;
              if (ny < 0 || ny >= this.rows || nx < 0 || nx >= COLS) continue;
              if (seen[ny][nx] || this.tiles[ny][nx] !== ch) continue;
              if (Math.floor(ny / LEVEL_ROWS) !== Math.floor(r / LEVEL_ROWS)) continue;
              seen[ny][nx] = true;
              stack.push([ny, nx]);
            }
          }
          const r0 = Math.min(...cells.map(q => q[0])), r1 = Math.max(...cells.map(q => q[0]));
          const c0 = Math.min(...cells.map(q => q[1])), c1 = Math.max(...cells.map(q => q[1]));
          const w = c1 - c0 + 1, h = r1 - r0 + 1;
          let pieces;
          if (cells.length === w * h) {
            pieces = [{ x: c0, top: r0, w, h }];
          } else {
            pieces = [];
            for (let x = c0; x <= c1; x++) {
              const rows = cells.filter(q => q[1] === x).map(q => q[0]).sort((a, b) => a - b);
              let start = null, prev = null;
              for (const y of rows) {
                if (start === null) start = y;
                else if (y !== prev + 1) { pieces.push({ x, top: start, w: 1, h: prev - start + 1 }); start = y; }
                prev = y;
              }
              if (start !== null) pieces.push({ x, top: start, w: 1, h: prev - start + 1 });
            }
          }
          for (const [y, x] of cells) this.tiles[y][x] = '.';
          for (const p of pieces) {
            this.blocks.push({
              group: ch === 'b' ? 'orange' : 'bleu', level: Math.floor(r / LEVEL_ROWS),
              x: p.x, w: p.w, top: p.top, h: p.h, rest: { x: p.x, top: p.top },
              density: p.w > p.h ? PLATE_DENSITY : COLUMN_DENSITY,
              vx: 0, vy: 0, grounded: false, dash: 0, flip: 1,
            });
          }
        }
      }

      this.order = panel.map(p => p.id);
      this.modules = {};
      for (const p of panel) {
        const info = MODULE_TYPES[p.type];
        this.modules[p.id] = {
          id: p.id, type: p.type, kind: info.kind, mode: info.mode || 'edge',
          out: false, pulse: 0, latched: false, prevIn: false, tick: -1, buf: [],
        };
      }
      this.wires = [];
      this.wireSeq = 0;
      this.tickId = 0;
      this.unlocked = new Set();
      this.levelIndex = 0;
      this.time = 0;
      this.won = false;
      this.deaths = 0;
      this.mots = [];
      this.lastHazard = null; // tuile qui a tué le personnage à la dernière chute ('e', 'v' ou '^')
      this.req = { walk: { perso: 0, orange: 0, bleu: 0 } };
      this.player = { x: 0, y: 0, vx: 0, vy: 0, grounded: false, dash: 0 };
      this.charFlip = 1;
      this.enterLevel(0);
    }

    // ---------- niveaux ----------

    // Entrée dans un tableau (transition de niveau, recommencement, choix debug) :
    // l'état du tableau (gravité du personnage, blocs) et l'état des commandes sont remis à zéro.
    enterLevel(k) {
      // Les minuteries (horloge, retard) repartent de zéro ; les commandes aussi (interrupteur OFF).
      this.time = 0;
      // Entre deux tableaux, le câblage est retiré. Un recommencement du même tableau le garde.
      if (k !== this.levelIndex) this.clearWires();
      this.levelIndex = k;
      for (let i = 0; i <= k; i++) {
        const u = this.levels[i].unlock || {};
        (u.modules || []).forEach(t => this.unlocked.add(t));
        (u.entries || []).forEach(e => this.unlocked.add(e));
      }
      this.charFlip = 1;
      this.resetLevelBlocks(k);
      this.resetCommands();
      this.spawnPlayer();
    }

    // Remet toutes les commandes à leur état initial : interrupteur OFF, impulsion éteinte,
    // tampon du retard vidé, fronts mémorisés oubliés. Appelé à chaque entrée dans un tableau
    // et à chaque respawn après une chute. Le câblage, lui, n'est retiré qu'entre deux tableaux.
    resetCommands() {
      for (const id of this.order) {
        const m = this.modules[id];
        m.out = false; m.pulse = 0; m.latched = false; m.prevIn = false; m.tick = -1; m.buf = [];
      }
    }

    // Le personnage revient à l'entrée du tableau courant.
    spawnPlayer() {
      const s = this.spawns[this.levelIndex];
      const p = this.player;
      p.x = s.c + (1 - PLAYER_W) / 2;
      p.y = s.r + (1 - PLAYER_H) / 2;
      p.vx = 0; p.vy = 0; p.grounded = false; p.dash = 0;
    }

    // Remet à leur place de départ les blocs du tableau k.
    resetLevelBlocks(k) {
      for (const e of this.blocks) {
        if (e.level === k) this.resetBlock(e);
      }
    }

    resetBlock(e) {
      e.x = e.rest.x;
      e.top = e.rest.top;
      e.vx = 0; e.vy = 0; e.grounded = false; e.dash = 0; e.flip = 1;
    }

    // Choix d'un tableau (mode debug) : le tableau repart de son entrée ; la partie n'est pas recommencée.
    selectLevel(k) {
      if (k < 0 || k >= this.levels.length) return false;
      this.won = false;
      this.enterLevel(k);
      return true;
    }

    restartLevel() {
      this.won = false;
      this.enterLevel(this.levelIndex);
    }

    newGame() {
      this.won = false;
      this.deaths = 0;
      this.mots = [];
      this.secretHandle = root.Secret ? root.Secret.begin() : -1;
      this.grantAbsentLevels();
      this.unlocked.clear();
      this.wires = [];
      for (const e of this.blocks) this.resetBlock(e);
      this.enterLevel(0); // remet aussi les commandes à zéro (resetCommands)
    }

    checkExit() {
      if (this.won) return;
      const p = this.player;
      const r = Math.floor(p.y + PLAYER_H / 2);
      if (this.contentAt(p.x + PLAYER_W / 2, r) === 'X') {
        const k = Math.floor(r / LEVEL_ROWS);
        // Niveau k franchi à la régulière : il est enregistré dans le WASM (graine).
        // selectLevel (debug) et ?niveau= ne passent pas par ici : un niveau sauté
        // n'ajoute rien à la graine. Un tableau rejoué (dernier niveau) ne compte qu'une fois.
        if (this.mots.indexOf(k) === -1) this.mots.push(k);
        if (root.Secret) root.Secret.recordWin(this.secretHandle, this.wasmIndexOf(k));
        if (k >= this.levels.length - 1) this.won = true;
        else this.enterLevel(k + 1);
      }
    }

    // Indice du niveau k dans le WASM : les niveaux de la série gardent leur indice d'origine
    // (wasmIndex), même après retrait de certains niveaux de la campagne.
    wasmIndexOf(k) {
      const lv = this.levels[k];
      return lv && typeof lv.wasmIndex === 'number' ? lv.wasmIndex : k;
    }

    // Niveaux connus du WASM mais retirés de la série (absents du tableau levels) : enregistrés
    // d'office dans le registre de cette partie. Seuls les niveaux présents dans la série
    // peuvent être enregistrés par checkExit, donc il faut tous les franchir pour compléter la
    // graine et déchiffrer le mot clef.
    grantAbsentLevels() {
      if (!root.Secret || this.secretHandle < 0) return;
      if (!this.levels.some(l => l && typeof l.wasmIndex === 'number')) return; // série sans lien WASM
      const present = new Set(this.levels.map(l => l.wasmIndex));
      for (let j = 0; j < root.Secret.levelCount(); j++) {
        if (!present.has(j)) root.Secret.recordWin(this.secretHandle, j);
      }
    }

    // Mot clef de victoire : déchiffré par le module WASM (secret.js), qui ne le renvoie que si
    // TOUS les niveaux de la série ont été franchis à la régulière (registre interne au WASM).
    // Renvoie null sinon : un joueur qui a tout terminé voit le mot, un tricheur non.
    motCle() {
      if (this.mots.length !== this.levels.length || !root.Secret) return null;
      return root.Secret.motCle(this.secretHandle);
    }

    checkHazard() {
      const p = this.player;
      const r = Math.floor(p.y + PLAYER_H / 2);
      const ch = this.contentAt(p.x + PLAYER_W / 2, r);
      if (HAZARDS.indexOf(ch) !== -1) {
        this.deaths++;
        this.lastHazard = ch; // cause de la chute, pour le message affiché au joueur
        // Respawn : le personnage et les blocs du tableau reviennent à leur place de départ, et
        // l'état des commandes est remis à zéro — mais le câblage est conservé (il n'est retiré
        // qu'entre deux tableaux). La chute ne se répète d'elle-même que si une source continue
        // de tirer (ex. l'horloge) ; un interrupteur repasse OFF à chaque respawn.
        this.resetCommands();
        this.spawnPlayer();
        this.resetLevelBlocks(this.levelIndex);
      }
    }

    // Tuile à l'abscisse x de la ligne r. Hors du tableau, c'est un mur. Ne tient pas compte des blocs.
    contentAt(x, r) {
      if (r < 0 || r >= this.rows) return '#';
      const c = Math.floor(x);
      if (c < 0 || c >= COLS) return '#';
      return this.tiles[r][c];
    }

    // Gravité du personnage : celle du monde n'existe plus, seule la gravité propre compte.
    gravDir() {
      return this.charFlip;
    }

    // ---------- collisions avec le personnage ----------

    // Le bloc touche-t-il la boîte du personnage en x ?
    blockOverlapsX(e, x) {
      return e.x < x + PLAYER_W - 1e-9 && e.x + e.w > x + 1e-9;
    }

    // Les bords gauche et droit de l'écran sont des murs ; le haut et le bas du monde aussi.
    collides(x, y) {
      if (x < 0 || x + PLAYER_W > COLS) return true;
      const r0 = Math.floor(y + 1e-6), r1 = Math.floor(y + PLAYER_H - 1e-6);
      const c0 = Math.floor(x + 1e-6), c1 = Math.floor(x + PLAYER_W - 1e-6);
      for (let r = r0; r <= r1; r++) {
        if (r < 0 || r >= this.rows) return true;
        for (let c = c0; c <= c1; c++) {
          if (this.tiles[r][c] === '#') return true;
        }
      }
      for (const e of this.blocks) {
        if (y + PLAYER_H > e.top + 1e-9 && y < e.top + e.h - 1e-9 && this.blockOverlapsX(e, x)) return true;
      }
      return false;
    }

    // Déplace le personnage sur un axe, case par petits pas. Renvoie true si bloqué.
    moveAxis(axis, delta) {
      const p = this.player;
      const n = Math.max(1, Math.ceil(Math.abs(delta) / 0.1));
      const step = delta / n;
      for (let i = 0; i < n; i++) {
        const nx = axis === 'x' ? p.x + step : p.x;
        const ny = axis === 'y' ? p.y + step : p.y;
        if (this.collides(nx, ny)) {
          if (axis === 'x') p.vx = 0;
          return true;
        }
        p.x = nx;
        p.y = ny;
      }
      return false;
    }

    // Vitesse horizontale : la propulsion l'emporte ; sinon le personnage avance ou recule selon les signaux.
    updatePlayer(dt) {
      const p = this.player;
      const g = this.gravDir();
      if (p.dash > 0) {
        p.dash -= dt;
        p.vx = DASH_V;
      } else {
        p.vx = this.req.walk.perso * ADVANCE_V;
      }
      p.vy += GRAVITY * g * dt;
      if (Math.abs(p.vy) > MAX_FALL) p.vy = Math.sign(p.vy) * MAX_FALL;
      this.moveAxis('x', p.vx * dt);
      const dy = p.vy * dt;
      if (this.moveAxis('y', dy)) {
        p.vy = 0;
        p.grounded = Math.sign(dy) === g;
      } else {
        p.grounded = false;
      }
    }

    // ---------- commandes sur les blocs ----------

    // Blocs du tableau courant, d'un groupe.
    blocksOfLevel(group) {
      return this.blocks.filter(e => e.level === this.levelIndex && e.group === group);
    }

    // Saut : les blocs qui reposent sur le sol sautent contre leur gravité propre.
    jumpGroup(group) {
      for (const e of this.blocksOfLevel(group)) {
        if (e.grounded) {
          e.vy = -e.flip * JUMP_V;
          e.grounded = false;
        }
      }
    }

    // Gravité propre : inverse la gravité des blocs du groupe.
    flipGroup(group) {
      for (const e of this.blocksOfLevel(group)) {
        e.flip = -e.flip;
        e.vy = 0;
        e.grounded = false;
      }
    }

    // Propulsion : les blocs du groupe sont projetés vers la droite.
    dashGroup(group) {
      for (const e of this.blocksOfLevel(group)) e.dash = DASH_T;
    }

    // Gravité, marche et propulsion des blocs. Seuls les blocs du tableau courant reçoivent les commandes ;
    // tous les blocs (de tous les tableaux) suivent leur gravité propre.
    updateBlocks(dt) {
      for (const e of this.blocks) {
        const cur = e.level === this.levelIndex;
        let vx = 0;
        if (cur && e.dash > 0) {
          e.dash -= dt;
          vx = DASH_V;
        } else if (cur) {
          vx = this.req.walk[e.group] * ADVANCE_V;
        }
        if (vx) this.moveBlock(e, 'x', vx * dt);
        const g = e.flip;
        e.vy += GRAVITY * g * dt;
        // Poussée d'Archimède : l'eau déplacée pousse le bloc contre sa gravité, proportionnellement à la part
        // immergée f. L'accélération nette est g·(1 − f/ρ) ; une plaque (ρ = 2/3) s'arrête à deux tiers immergée,
        // une colonne (ρ = 1,1) coule. Le frottement de l'eau limite la vitesse de chute.
        const f = this.submergedFraction(e);
        if (f > 0) {
          e.vy -= g * GRAVITY * (f / e.density) * dt;
          e.vy *= Math.max(0, 1 - 4 * dt);
        }
        if (Math.abs(e.vy) > MAX_FALL) e.vy = Math.sign(e.vy) * MAX_FALL;
        const dy = e.vy * dt;
        if (this.moveBlock(e, 'y', dy)) {
          e.vy = 0;
          e.grounded = Math.sign(dy) === g;
        } else {
          e.grounded = false;
        }
      }
    }

    // Part de la surface du bloc (0 à 1) qui est dans l'eau, à sa position actuelle.
    submergedFraction(e) {
      let sum = 0;
      const r0 = Math.floor(e.top), r1 = Math.floor(e.top + e.h - 1e-9);
      for (let r = r0; r <= r1; r++) {
        if (r < 0 || r >= this.rows) continue;
        const oy = Math.min(r + 1, e.top + e.h) - Math.max(r, e.top);
        if (oy <= 0) continue;
        for (let c = Math.floor(e.x); c < e.x + e.w; c++) {
          if (c < 0 || c >= COLS || this.tiles[r][c] !== 'e') continue;
          const ox = Math.min(c + 1, e.x + e.w) - Math.max(c, e.x);
          if (ox > 0) sum += ox * oy;
        }
      }
      return sum / (e.w * e.h);
    }

    // Déplace le bloc par petits pas sur un axe. Renvoie true si bloqué.
    // Tout ou rien : si un pas est bloqué, le bloc et tout ce qu'il a poussé ou emporté reviennent en arrière.
    moveBlock(e, axis, delta, depth = 0) {
      const n = Math.max(1, Math.ceil(Math.abs(delta) / 0.1));
      const step = delta / n;
      for (let i = 0; i < n; i++) {
        const snap = this.snapshot();
        if (axis === 'x') e.x += step; else e.top += step;
        if (this.blockHits(e, axis, step, depth)) {
          this.restore(snap);
          return true;
        }
      }
      return false;
    }

    // Positions de tous les blocs et du personnage, pour annuler un pas bloqué.
    snapshot() {
      return {
        blocks: this.blocks.map(b => [b.x, b.top]),
        player: [this.player.x, this.player.y],
      };
    }

    restore(s) {
      this.blocks.forEach((b, i) => { b.x = s.blocks[i][0]; b.top = s.blocks[i][1]; });
      this.player.x = s.player[0];
      this.player.y = s.player[1];
    }

    // Le bloc, à sa position actuelle, ne peut-il pas avancer de d ?
    // Ce qui repose sur lui (bloc ou personnage) est emporté quand il avance horizontalement ou tombe.
    // Il pousse les autres blocs et le personnage qui le touchent de côté ou par-dessous, s'ils peuvent bouger ;
    // sinon il est arrêté.
    blockHits(e, axis, d, depth = 0) {
      if (this.blockStaticHits(e, e.x, e.top)) return true;
      // Position d'avant le pas : ce qui reposait sur e s'y trouvait à cette hauteur et à cette abscisse.
      const oldX = e.x - (axis === 'x' ? d : 0);
      const oldTop = e.top - (axis === 'y' ? d : 0);
      const carries = axis === 'x' || d > 0;
      const p = this.player;
      if (carries) {
        for (const o of this.blocks) {
          if (o === e || o.level !== e.level) continue;
          if (Math.abs(o.top + o.h - oldTop) > REST_EPS) continue;
          if (!(o.x < oldX + e.w - 1e-9 && oldX < o.x + o.w - 1e-9)) continue;
          if (depth >= MAX_PUSH || this.moveBlock(o, axis, d, depth + 1)) return true;
        }
      }
      for (const o of this.blocks) {
        if (o === e || o.level !== e.level) continue;
        if (!overlapsBlock(e.x, e.top, e.w, e.h, o)) continue;
        // Un bloc qui tombe s'arrête sur celui du dessous : il ne le pousse pas vers le bas.
        if (axis === 'y' && d > 0) return true;
        // moveBlock renvoie true si l'autre bloc est bloqué : alors celui-ci est bloqué aussi.
        if (depth >= MAX_PUSH || this.moveBlock(o, axis, d, depth + 1)) return true;
      }
      const dx = axis === 'x' ? d : 0, dy = axis === 'y' ? d : 0;
      const feetOnE = Math.abs(p.y + PLAYER_H - oldTop) <= REST_EPS
        && p.x < oldX + e.w - 1e-9 && oldX < p.x + PLAYER_W - 1e-9;
      if (carries && feetOnE) {
        // Le personnage posé sur le bloc est emporté avec lui.
        if (this.collides(p.x + dx, p.y + dy)) return true;
        p.x += dx;
        p.y += dy;
        return false;
      }
      const onChar = p.y + PLAYER_H > e.top + 1e-9 && p.y < e.top + e.h - 1e-9 && this.blockOverlapsX(e, p.x);
      if (onChar) {
        if (this.collides(p.x + dx, p.y + dy)) return true;
        p.x += dx;
        p.y += dy;
      }
      return false;
    }

    // Le bloc, à la position donnée, touche-t-il un mur, sort-il de son tableau ou de l'écran ?
    blockStaticHits(e, x, top) {
      const lo = e.level * LEVEL_ROWS, hi = lo + LEVEL_ROWS;
      if (top < lo - 1e-9 || top + e.h > hi + 1e-9) return true;
      if (x < 0 || x + e.w > COLS) return true;
      const c0 = Math.floor(x + 1e-6), c1 = Math.floor(x + e.w - 1e-6);
      const r0 = Math.floor(top + 1e-6), r1 = Math.floor(top + e.h - 1e-6);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (this.tiles[r][c] === '#') return true;
        }
      }
      return false;
    }

    // Le bloc peut-il occuper la place (x, top) ? Pas de mur, pas d'autre bloc, pas le personnage.
    blockFree(e, x, top) {
      if (this.blockStaticHits(e, x, top)) return false;
      for (const o of this.blocks) {
        if (o === e || o.level !== e.level) continue;
        if (overlapsBlock(x, top, e.w, e.h, o)) return false;
      }
      const p = this.player;
      return !(p.y + PLAYER_H > top && p.y < top + e.h && p.x < x + e.w && x < p.x + PLAYER_W);
    }

    // Le bloc touche-t-il la sortie (une case « X ») ?
    blockTouchesExit(e) {
      const c0 = Math.floor(e.x + 1e-6), c1 = Math.floor(e.x + e.w - 1e-6);
      const r0 = Math.floor(e.top + 1e-6), r1 = Math.floor(e.top + e.h - 1e-6);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          if (r >= 0 && r < this.rows && c >= 0 && c < COLS && this.tiles[r][c] === 'X') return true;
        }
      }
      return false;
    }

    // Un bloc qui touche la sortie revient à sa place d'origine, si cette place est libre.
    updateRespawn() {
      for (const e of this.blocks) {
        if (this.blockTouchesExit(e) && this.blockFree(e, e.rest.x, e.rest.top)) this.resetBlock(e);
      }
    }

    // ---------- câblage ----------

    // Validation pure, sans mutation : utilisée par connect() et par l'UI pour
    // savoir quelles entrées sont des cibles valides pendant un glisser.
    canConnect(srcId, dstId, port) {
      port = port || 0;
      const src = this.modules[srcId];
      if (!src || !this.unlocked.has(src.id)) return { ok: false, reason: 'module indisponible' };
      if (srcId === dstId) return { ok: false, reason: 'un module ne peut pas se boucler sur lui-même' };

      if (isEntry(dstId)) {
        if (!this.unlocked.has(dstId)) return { ok: false, reason: 'cible non débloquée' };
        if (src.kind !== 'action') return { ok: false, reason: 'seule une action peut agir sur une cible' };
        return { ok: true, port: 0 };
      }
      const dst = this.modules[dstId];
      if (!dst || !this.unlocked.has(dst.id)) return { ok: false, reason: 'module indisponible' };
      if (src.kind === 'action') return { ok: false, reason: 'une action ne va qu\'à une cible' };
      const n = MODULE_TYPES[dst.type].inputs;
      if (dst.kind === 'source' || port >= n) return { ok: false, reason: 'entrée inexistante' };
      return { ok: true, port };
    }

    connect(srcId, dstId, port) {
      const check = this.canConnect(srcId, dstId, port);
      if (!check.ok) return check;
      port = check.port;

      if (this.wires.some(w => w.src === srcId && w.dst === dstId && w.port === port)) {
        return { ok: true, dup: true };
      }
      // Une entrée de module n'accepte qu'un fil : le nouveau remplace l'ancien.
      // Une cible accepte plusieurs actions (OU).
      if (!isEntry(dstId)) {
        this.wires = this.wires.filter(w => !(w.dst === dstId && w.port === port));
      }
      const wire = { id: 'w' + (++this.wireSeq), src: srcId, dst: dstId, port };
      this.wires.push(wire);
      // Modifier le câblage recommence le tableau et remet les commandes à zéro (câblage conservé).
      this.enterLevel(this.levelIndex);
      return { ok: true, wire };
    }

    // Retirer un fil recommence le tableau.
    disconnect(wireId) {
      const n = this.wires.length;
      this.wires = this.wires.filter(w => w.id !== wireId);
      if (this.wires.length === n) return false;
      this.enterLevel(this.levelIndex);
      return true;
    }

    clearWires() {
      this.wires = [];
    }

    // Clic sur un module : seules les sources (impulsion, interrupteur) réagissent.
    click(id) {
      const m = this.modules[id];
      if (!m || !this.unlocked.has(m.id)) return false;
      if (m.type === 'impulsion') m.pulse = PULSE_T;
      else if (m.type === 'interrupteur') m.latched = !m.latched;
      return true;
    }

    inputOf(id, port) {
      const w = this.wires.find(x => x.dst === id && x.port === port);
      return w ? this.valueOf(w.src) : false;
    }

    // Valeur de sortie d'un module, calculée une fois par pas (mémoïsée).
    valueOf(id) {
      const m = this.modules[id];
      if (!m) return false;
      if (m.kind === 'source' || m.kind === 'action') return m.out;
      if (m.tick === this.tickId) return m.out;
      m.tick = this.tickId;
      switch (m.type) {
        case 'retard': {
          m.buf.push({ t: this.time, v: this.inputOf(id, 0) });
          const cut = this.time - RETARD_T;
          while (m.buf.length > 1 && m.buf[1].t <= cut) m.buf.shift();
          m.out = m.buf[0].t <= cut ? m.buf[0].v : false;
          break;
        }
        case 'non':
          m.out = !this.inputOf(id, 0);
          break;
        case 'et': {
          const a = this.inputOf(id, 0);
          const b = this.inputOf(id, 1);
          m.out = a && b;
          break;
        }
      }
      return m.out;
    }

    fire(m) {
      for (const w of this.wires) {
        if (w.src !== m.id || !isEntry(w.dst)) continue;
        const fx = EFFECTS[m.type + ':' + w.dst];
        if (fx) fx(this);
      }
    }

    // ---------- pas de simulation ----------

    step(dt) {
      this.time += dt;
      this.tickId++;
      this.req = { walk: { perso: 0, orange: 0, bleu: 0 } };

      // 1. sources
      for (const id of this.order) {
        const m = this.modules[id];
        if (m.kind !== 'source') continue;
        switch (m.type) {
          case 'impulsion':
            m.pulse = Math.max(0, m.pulse - dt);
            m.out = m.pulse > 0;
            break;
          case 'horloge':
            m.out = (this.time % HORLOGE_PERIOD) < HORLOGE_HIGH;
            break;
          case 'interrupteur':
            m.out = m.latched;
            break;
          case 'sol':
            m.out = this.player.grounded;
            break;
        }
      }

      // 2. logique
      for (const id of this.order) {
        if (this.modules[id].kind === 'logic') this.valueOf(id);
      }

      // 3. actions : front montant (edge) ou maintien (level)
      for (const id of this.order) {
        const m = this.modules[id];
        if (m.kind !== 'action') continue;
        const cur = this.inputOf(id, 0);
        if (m.mode === 'level') {
          if (cur) this.fire(m);
        } else if (cur && !m.prevIn) {
          this.fire(m);
        }
        m.prevIn = cur;
        m.out = cur;
      }

      // 4. personnage, blocs, piège, sortie
      this.updatePlayer(dt);
      this.updateBlocks(dt);
      this.updateRespawn();
      this.checkHazard();
      this.checkExit();
    }
  }

  const API = {
    Game, MODULE_TYPES, EFFECTS, ENTRIES, BLOCK_GROUPS,
    COLS, LEVEL_ROWS, PLAYER_W, PLAYER_H, ADVANCE_V,
  };
  root.Sim = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof globalThis !== 'undefined' ? globalThis : this);
