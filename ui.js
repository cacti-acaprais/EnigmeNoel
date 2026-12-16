/* ui.js — affichage (canvas du niveau, panneau DOM, fils SVG) et interactions. */
(function (root) {
  'use strict';

  const Sim = root.Sim;
  const DATA = root.GAME_DATA;
  const STEP = 1 / 60;        // pas de simulation fixe
  const MARGE = 2; // la vue montre 2 lignes du niveau précédent et 2 lignes du niveau suivant
  const VIEW_ROWS = Sim.LEVEL_ROWS + 2 * MARGE;

  // Icônes seules : aucun nom d'effet à l'écran. Pictogrammes SVG inline (stroke = currentColor,
  // donc la couleur des cibles orange/bleu vient toujours des classes CSS .entry.orange/.bleu).
  const svg = inner => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  const ICONS = {
    impulsion: svg('<circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/><path d="M7.2 7.2a6.8 6.8 0 0 0 0 9.6M16.8 7.2a6.8 6.8 0 0 1 0 9.6M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15"/>'),
    horloge: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'),
    interrupteur: svg('<path d="M12 4v7"/><path d="M7.2 7.5a7.5 7.5 0 1 0 9.6 0"/>'),
    sol: svg('<path d="M4 19h16"/><circle cx="12" cy="14.5" r="3"/><path d="M12 17.5v1.5"/>'),
    retard: svg('<path d="M7 4h10l-5 8 5 8H7l5-8z"/><path d="M12 12v3"/><path d="M9.6 17h4.8L12 20z" fill="currentColor" stroke="none"/>'),
    non: svg('<circle cx="12" cy="12" r="6.5"/><path d="M7.5 7.5l9 9"/>'),
    et: svg('<path d="M5 6h6a6 6 0 0 1 0 12H5z"/>'),
    saut: svg('<path d="M5 19h14"/><path d="M12 16V6M8 10l4-4 4 4"/>'),
    propulsion: svg('<path d="M3 9h5M3 15h5"/><path d="M9 12h11M15 7l5 5-5 5"/>'),
    gravite: svg('<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>'),
    avancer: svg('<path d="M6 6l6 6-6 6M12 6l6 6-6 6"/>'),
    reculer: svg('<path d="M18 6l-6 6 6 6M12 6l-6 6 6 6"/>'),
    perso: svg('<circle cx="12" cy="8" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/>'),
    orange: svg('<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>'),
    bleu: svg('<rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" stroke="none"/>'),
  };
  const ENTRY_IDS = ['perso', 'orange', 'bleu'];

  const params = new URLSearchParams(root.location.search);
  // Série de niveaux : une seule série, « chat » (défaut et ?serie=chat). Le mot clef de
  // victoire est déchiffré par le module WASM embarqué dans secret.js.
  let series = DATA.SERIES.find(s => s.id === params.get('serie'))
    || DATA.SERIES.find(s => s.id === DATA.DEFAULT_SERIES)
    || DATA.SERIES[0];
  let game = new Sim.Game(series.levels, DATA.PANEL, series.id);

  // Pour tester un tableau directement : index.html?niveau=3 (dans la série choisie)
  const wanted = Number(params.get('niveau'));
  if (wanted >= 1 && wanted <= series.levels.length) game.enterLevel(wanted - 1);

  const $ = s => document.querySelector(s);
  const ui = {
    canvas: $('#world'), stage: $('#stage'), modules: $('#modules'), entries: $('#entries'),
    body: $('#panel-body'), svg: $('#wires'), hud: $('#hud'), overlay: $('#overlay'), status: $('#status'),
    bubble: $('#bubble'), motclef: $('#mot-clef'),
  };
  const ctx = ui.canvas.getContext('2d');

  let tile = 32;
  let camY = 0;
  let lastLevel = -1;
  // Caméra pour un tableau : le tableau en entier plus MARGE lignes au-dessus et en dessous,
  // bornée aux limites du monde (premier/dernier tableau : la marge manquante est rognée).
  function camTop(levelIndex) {
    const top = levelIndex * Sim.LEVEL_ROWS;
    return Math.max(0, Math.min(game.rows - VIEW_ROWS, top - MARGE));
  }
  let wireViews = [];
  let drag = null;
  let dragEndedAt = 0;
  let statusTimer = 0;
  let lastDeaths = 0;

  // ---------- utilitaires DOM ----------

  function mk(tag, cls) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    return n;
  }

  function svgEl(tag, attrs) {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  function port(dir, owner, index, count) {
    const p = mk('div', 'port port-' + dir);
    p.dataset.owner = owner;
    p.dataset.index = String(index);
    if (dir === 'in') p.style.top = ((index + 1) / (count + 1) * 100) + '%';
    return p;
  }

  // Un message « durable » (par exemple une chute) reste affiché jusqu'au prochain message.
  function setStatus(msg, durable = false) {
    ui.status.textContent = msg;
    clearTimeout(statusTimer);
    if (!durable) statusTimer = setTimeout(() => { ui.status.textContent = ''; }, 2600);
  }

  // ---------- panneau ----------

  function buildPanel() {
    ui.modules.innerHTML = '';
    ui.entries.innerHTML = '';
    for (const id of game.order) {
      const m = game.modules[id];
      if (!game.unlocked.has(m.id)) continue;
      const info = Sim.MODULE_TYPES[m.type];
      const node = mk('div', 'module');
      node.dataset.id = id;
      const icon = mk('span', 'icon');
      icon.innerHTML = ICONS[m.type];
      node.appendChild(icon);
      for (let i = 0; i < info.inputs; i++) node.appendChild(port('in', id, i, info.inputs));
      node.appendChild(port('out', id, 0, 1));
      ui.modules.appendChild(node);
    }
    for (const id of ENTRY_IDS) {
      if (!game.unlocked.has(id)) continue;
      const node = mk('div', 'entry ' + id);
      node.dataset.id = id;
      const icon = mk('span', 'icon');
      icon.innerHTML = ICONS[id];
      node.appendChild(icon);
      node.appendChild(port('in', id, 0, 1));
      ui.entries.appendChild(node);
    }
    drawWires();
  }

  function portCenter(elm, body) {
    if (!elm) return null;
    const r = elm.getBoundingClientRect();
    return { x: r.left + r.width / 2 - body.left, y: r.top + r.height / 2 - body.top };
  }

  function curve(a, b) {
    const k = Math.max(40, Math.abs(b.x - a.x) * 0.5);
    return `M${a.x},${a.y} C${a.x + k},${a.y} ${b.x - k},${b.y} ${b.x},${b.y}`;
  }

  function drawWires() {
    const body = ui.body.getBoundingClientRect();
    ui.svg.setAttribute('viewBox', `0 0 ${body.width} ${body.height}`);
    ui.svg.querySelectorAll('path.wire').forEach(n => n.remove());
    wireViews = [];
    for (const w of game.wires) {
      const a = portCenter(ui.body.querySelector(`.port-out[data-owner="${w.src}"]`), body);
      const b = portCenter(ui.body.querySelector(`.port-in[data-owner="${w.dst}"][data-index="${w.port}"]`), body);
      if (!a || !b) continue;
      const path = svgEl('path', { class: 'wire', d: curve(a, b) });
      path.addEventListener('click', () => {
        if (game.disconnect(w.id)) setStatus('Câble retiré : tableau recommencé.');
        drawWires();
      });
      ui.svg.appendChild(path);
      wireViews.push({ path, src: w.src });
    }
  }

  // Zone de dépôt élargie autour de chaque entrée : on relie à l'entrée la plus
  // proche dans ce rayon, sans aimantation au-delà. L'entrée visée se surbrille.
  const SNAP_RADIUS = 22;

  function nearestInput(x, y, validOnly) {
    const body = ui.body.getBoundingClientRect();
    let best = null, bestD = SNAP_RADIUS;
    ui.body.querySelectorAll('.port-in').forEach(p => {
      if (validOnly && !game.canConnect(drag.src, p.dataset.owner, Number(p.dataset.index)).ok) return;
      const c = portCenter(p, body);
      if (!c) return;
      const d = Math.hypot(c.x - x, c.y - y);
      if (d <= bestD) { bestD = d; best = p; }
    });
    return best;
  }

  function clearHints() {
    ui.body.querySelectorAll('.port-in.near').forEach(p => p.classList.remove('near'));
    ui.body.querySelectorAll('.drop, .dropbad').forEach(n => n.classList.remove('drop', 'dropbad'));
  }

  // Pendant un glisser, tout le module (ou la cible) survolé sert de zone de dépôt,
  // pas seulement le petit point d'entrée.
  function hoveredModule(e) {
    const el = e.target.closest('.module, .entry');
    return el && el.dataset.id !== drag.src ? el : null;
  }

  // Entrée valide la plus proche du pointeur dans ce module ; reason explique l'échec sinon.
  function bestInputOf(mod, x, y) {
    const body = ui.body.getBoundingClientRect();
    let best = null, bestD = Infinity;
    mod.querySelectorAll('.port-in').forEach(p => {
      if (!game.canConnect(drag.src, mod.dataset.id, Number(p.dataset.index)).ok) return;
      const c = portCenter(p, body);
      if (!c) return;
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestD) { bestD = d; best = p; }
    });
    let reason = '';
    if (!best) reason = game.canConnect(drag.src, mod.dataset.id, 0).reason || 'entrée inexistante';
    return { port: best, reason };
  }

  function resolveTarget(e, validOnly) {
    const body = ui.body.getBoundingClientRect();
    const x = e.clientX - body.left, y = e.clientY - body.top;
    const mod = hoveredModule(e);
    if (mod) return { mod, ...bestInputOf(mod, x, y) };
    return { mod: null, port: nearestInput(x, y, validOnly) };
  }

  function moveDrag(e) {
    const body = ui.body.getBoundingClientRect();
    const a = portCenter(ui.body.querySelector(`.port-out[data-owner="${drag.src}"]`), body);
    if (!a) return;
    const x = e.clientX - body.left, y = e.clientY - body.top;
    clearHints();
    const t = resolveTarget(e, true);
    if (t.mod) t.mod.classList.add(t.port ? 'drop' : 'dropbad');
    if (t.port) {
      t.port.classList.add('near');
      drag.path.setAttribute('d', curve(a, portCenter(t.port, body)));
    } else {
      drag.path.setAttribute('d', curve(a, { x, y }));
    }
  }

  ui.body.addEventListener('pointerdown', e => {
    const p = e.target.closest('.port-out');
    if (!p) return;
    e.preventDefault();
    drag = { src: p.dataset.owner, path: svgEl('path', { class: 'tmp' }) };
    ui.svg.appendChild(drag.path);
    ui.body.classList.add('dragging');
    moveDrag(e);
  });

  window.addEventListener('pointermove', e => {
    if (drag) moveDrag(e);
  });

  window.addEventListener('pointerup', e => {
    if (!drag) return;
    const t = resolveTarget(e, false);
    if (t.mod && !t.port) {
      // Module survolé mais aucune entrée valide : on dit pourquoi.
      t.mod.classList.add('bad');
      setTimeout(() => t.mod.classList.remove('bad'), 500);
      setStatus(t.reason);
    } else if (t.port) {
      const owner = t.mod ? t.mod.dataset.id : t.port.dataset.owner;
      const r = game.connect(drag.src, owner, Number(t.port.dataset.index));
      if (!r.ok) {
        const flash = t.mod || t.port;
        flash.classList.add('bad');
        setTimeout(() => flash.classList.remove('bad'), 500);
        setStatus(r.reason);
      } else if (!r.dup) {
        setStatus('Câblage modifié : tableau recommencé.');
      }
    }
    clearHints();
    ui.body.classList.remove('dragging');
    drag.path.remove();
    drag = null;
    dragEndedAt = performance.now();
    drawWires();
  });

  // Clic sur un module : seules les sources (impulsion, interrupteur) réagissent.
  ui.modules.addEventListener('click', e => {
    if (performance.now() - dragEndedAt < 80) return;
    if (e.target.closest('.port')) return;
    const node = e.target.closest('.module');
    if (!node) return;
    game.click(node.dataset.id);
    node.classList.add('press');
    setTimeout(() => node.classList.remove('press'), 120);
  });

  function updateLit() {
    for (const id of game.order) {
      const node = ui.modules.querySelector(`.module[data-id="${id}"]`);
      if (node) node.classList.toggle('on', game.modules[id].out);
    }
    for (const v of wireViews) {
      v.path.classList.toggle('lit', game.modules[v.src].out);
    }
  }

  // ---------- rendu du niveau ----------

  function resize() {
    const w = ui.stage.clientWidth, h = ui.stage.clientHeight;
    tile = Math.max(12, Math.min(Math.floor((w - 40) / Sim.COLS), Math.floor((h - 40) / VIEW_ROWS)));
    const dpr = window.devicePixelRatio || 1;
    const W = tile * Sim.COLS, H = tile * VIEW_ROWS;
    ui.canvas.width = Math.round(W * dpr);
    ui.canvas.height = Math.round(H * dpr);
    ui.canvas.style.width = W + 'px';
    ui.canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWires();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawTile(ch, c, r, t) {
    const x = c * tile, y = (r - camY) * tile;
    if (ch === '#') {
      ctx.fillStyle = '#2a2f4d';
      ctx.fillRect(x, y, tile, tile);
      ctx.strokeStyle = '#3d4574';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
    } else if (ch === 'e') {
      // eau : le personnage s'y noie ; les plaques y flottent, les colonnes y coulent
      ctx.fillStyle = 'rgba(56,189,248,0.28)';
      ctx.fillRect(x, y, tile, tile);
      ctx.strokeStyle = 'rgba(56,189,248,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + 0.5);
      ctx.lineTo(x + tile, y + 0.5);
      ctx.stroke();
    } else if (ch === 'v') {
      // lave : piques rouges dressés vers le haut
      ctx.fillStyle = 'rgba(239,68,68,0.16)';
      ctx.fillRect(x, y, tile, tile);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const sx = x + tile * (i + 0.5) / 3;
        ctx.moveTo(sx - tile / 6, y + tile);
        ctx.lineTo(sx, y + tile * 0.55);
        ctx.lineTo(sx + tile / 6, y + tile);
      }
      ctx.fill();
    } else if (ch === '^') {
      // piques au plafond : triangles gris acier suspendus au haut de la case
      ctx.fillStyle = 'rgba(203,213,225,0.12)';
      ctx.fillRect(x, y, tile, tile);
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const sx = x + tile * (i + 0.5) / 3;
        ctx.moveTo(sx - tile / 6, y);
        ctx.lineTo(sx, y + tile * 0.45);
        ctx.lineTo(sx + tile / 6, y);
      }
      ctx.fill();
    } else if (ch === 'X') {
      ctx.fillStyle = '#05060a';
      ctx.fillRect(x, y, tile, tile);
      const a = 0.5 + 0.5 * Math.sin(t * 3);
      ctx.strokeStyle = `rgba(163,230,53,${0.4 + 0.5 * a})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
    } else if (ch === 'S') {
      ctx.strokeStyle = 'rgba(255,209,102,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + tile / 2, y + tile / 2, tile * 0.22, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawPlayer() {
    const p = game.player;
    const g = game.gravDir();
    const x = p.x * tile, y = (p.y - camY) * tile;
    const w = Sim.PLAYER_W * tile, h = Sim.PLAYER_H * tile;
    ctx.fillStyle = '#ffd166';
    roundRect(x, y, w, h, tile * 0.15);
    ctx.fill();
    // Les yeux sont du côté de la tête, c'est-à-dire opposé à la gravité.
    const ey = y + (g > 0 ? h * 0.35 : h * 0.65);
    ctx.fillStyle = '#1b1f33';
    ctx.beginPath();
    ctx.arc(x + w * 0.35, ey, tile * 0.06, 0, Math.PI * 2);
    ctx.arc(x + w * 0.65, ey, tile * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }

  function render(dt, t) {
    // Caméra fixe sur le tableau courant (plus les marges) : le niveau est toujours affiché en entier.
    camY = camTop(game.levelIndex);

    const W = tile * Sim.COLS, H = tile * VIEW_ROWS;
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#171a2c');
    bg.addColorStop(1, '#0d0f19');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const r0 = Math.max(0, Math.floor(camY));
    const r1 = Math.min(game.rows - 1, Math.ceil(camY + VIEW_ROWS));
    for (let r = r0; r <= r1; r++) {
      for (let c = 0; c < Sim.COLS; c++) drawTile(game.tiles[r][c], c, r, t);
    }
    // Blocs : objets physiques, dessinés à leur position réelle. Un bloc qui flotte oscille doucement de bas en
    // haut : c'est un effet visuel, la simulation n'en tient pas compte.
    for (const e of game.blocks) {
      const wet = game.submergedFraction(e) > 0;
      const bob = wet ? Math.sin(t * 2 * Math.PI / 2.4) * 0.06 : 0;
      ctx.fillStyle = e.group === 'bleu' ? '#38bdf8' : '#f97316';
      ctx.fillRect(e.x * tile + 1, (e.top - camY + bob) * tile + 1, e.w * tile - 2, e.h * tile - 2);
    }
    drawPlayer();

    const lv = game.levels[game.levelIndex];
    ui.hud.textContent = `${series.name} · ${lv.name} / ${game.levels.length}` + (game.deaths ? ` · chutes : ${game.deaths}` : '');
  }

  // ---------- bulles de dialogue ----------
  // Répliques automatiques du personnage. Règles : une seule bulle à la fois (elles ne
  // s'empilent jamais) ; elle reste affichée SHOW_MS pour être lisible, puis une pause de
  // PAUSE_MS bloque tout nouveau dialogue. Seule une mort est prioritaire : elle interrompt
  // la bulle en cours.
  const SHOW_MS = 3600;  // durée d'affichage d'une bulle, en ms
  const PAUSE_MS = 4000; // pause entre deux bulles, en ms
  const WAIT_S = 12;     // inactivité (en s de jeu) avant une réplique « longue attente »

  // Tous les dialogues et leurs déclencheurs. Le choix de la réplique est aléatoire.
  const DIALOGUES = [
    { trigger: 'attente',      lines: ["un autre joueur va gagner avant nous", "t'es lent non ?", "tu fais quoi, là ?"] },
    { trigger: 'mort',         lines: ["t'abuse", "sérieusement ?", "encore une chute..."] },
    { trigger: 'mort:lave',    lines: ["t'es au courant que ça brûle ?", "ça chauffe ici !"] },
    { trigger: 'mort:eau',      lines: ["je sais pas nager !", "au secours, je coule !"] },
    { trigger: 'mort:piques',  lines: ["aïe, le plafond !", "ces piques sont neuves ?"] },
    { trigger: 'avancer',       lines: ["aller, j'avance !", "c'est parti !", "en route !"] },
    { trigger: 'reculer',       lines: ["je recule...", "demi-tour !"] },
    { trigger: 'saut',          lines: ["je saute haut !", "hop !", "wouhou !"] },
    { trigger: 'propulsion',   lines: ["hop super rapide !", "vitesse max !"] },
    { trigger: 'gravite',      lines: ["tête en bas !", "tout tourne..."] },
    { trigger: 'niveau',       lines: ["allez, encore un !", "on continue !"] },
  ];

  const bubble = { until: 0, readyAt: 0, idleSince: 0, prev: {} };

  function say(trigger, now, priority = false) {
    const d = DIALOGUES.find(x => x.trigger === trigger);
    if (!d) return;
    if (now < bubble.readyAt && !priority) return; // bulle en cours ou pause entre deux bulles
    ui.bubble.textContent = d.lines[Math.floor(Math.random() * d.lines.length)];
    ui.bubble.classList.toggle('flip', game.gravDir() < 0); // la bulle est du côté de la tête
    ui.bubble.hidden = false;
    bubble.until = now + SHOW_MS;
    bubble.readyAt = bubble.until + PAUSE_MS;
  }

  // Détecte les déclencheurs : chute, nouveau tableau, actions du personnage, longue attente.
  function evaluateDialogues(now) {
    const p = game.player;
    const st = bubble.prev;
    if (st.x === undefined) {
      st.x = p.x; st.y = p.y; st.walk = 0; st.dash = false;
      st.grounded = true; st.flip = game.gravDir(); st.level = game.levelIndex; st.deaths = 0;
    }
    // Tableau recommencé (câblage modifié, « Recommencer », nouveau tableau) : le temps repart de zéro.
    if (game.time < bubble.idleSince) bubble.idleSince = game.time;
    let trigger = null, priority = false;
    if (!game.won) {
      if (game.deaths > st.deaths) {
        const hz = game.lastHazard;
        trigger = hz === 'e' ? 'mort:eau' : hz === 'v' ? 'mort:lave' : hz === '^' ? 'mort:piques' : 'mort';
        priority = true;
      } else if (game.levelIndex !== st.level) {
        trigger = 'niveau';
      } else if (game.req.walk.perso > 0 && st.walk <= 0) trigger = 'avancer';
      else if (game.req.walk.perso < 0 && st.walk >= 0) trigger = 'reculer';
      else if (p.dash > 0 && !st.dash) trigger = 'propulsion';
      else if (!p.grounded && st.grounded && p.vy * game.gravDir() < 0) trigger = 'saut';
      else if (game.gravDir() !== st.flip) trigger = 'gravite';
      else if (game.time - bubble.idleSince > WAIT_S) trigger = 'attente';
    }
    if (trigger) {
      say(trigger, now, priority);
      bubble.idleSince = game.time;
    }
    if (Math.abs(p.x - st.x) > 1e-9 || Math.abs(p.y - st.y) > 1e-9) bubble.idleSince = game.time; // le personnage bouge
    st.x = p.x; st.y = p.y; st.walk = game.req.walk.perso; st.dash = p.dash > 0;
    st.grounded = p.grounded; st.flip = game.gravDir(); st.level = game.levelIndex; st.deaths = game.deaths;
  }

  // La bulle suit la tête du personnage : au-dessus de lui, en dessous si la gravité est inversée.
  function positionBubble() {
    if (ui.bubble.hidden) return;
    const p = game.player;
    const cr = ui.canvas.getBoundingClientRect();
    const sr = ui.stage.getBoundingClientRect();
    const cx = cr.left - sr.left + (p.x + Sim.PLAYER_W / 2) * tile;
    const cy = cr.top - sr.top + (p.y - camY) * tile;
    ui.bubble.style.left = Math.max(110, Math.min(sr.width - 110, cx)) + 'px';
    ui.bubble.style.top = cy + 'px';
  }

  // ---------- boucle ----------

  let last = performance.now(), acc = 0;

  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      game.step(STEP);
      acc -= STEP;
    }
    evaluateDialogues(now);
    if (game.deaths > lastDeaths) setStatus('Chute : retour au départ. Corrigez le câblage pour arrêter la boucle.', true);
    lastDeaths = game.deaths;
    if (game.levelIndex !== lastLevel) {
      lastLevel = game.levelIndex;
      camY = camTop(game.levelIndex);   // la caméra saute directement sur le nouveau tableau
      buildPanel();
      setStatus('Tableau ' + (game.levelIndex + 1) + ' : câbles retirés entre deux tableaux.');
    }
    ui.overlay.hidden = !game.won;
    // Mot clef de victoire : affiché seulement si la partie est gagnée ET validée (tous les
    // niveaux franchis à la régulière, graine complète -> bonne clef de décryptage).
    const mot = game.won ? game.motCle() : null;
    ui.motclef.hidden = !mot;
    if (mot) ui.motclef.textContent = 'Mot clef : ' + mot;
    if (debugSeries.value !== series.id) debugSeries.value = series.id;
    if (debugSelect.value !== String(game.levelIndex) && debugSelect.options.length) {
      debugSelect.value = String(game.levelIndex);
    }
    updateLit();
    render(dt, now / 1000);
    if (!ui.bubble.hidden && now >= bubble.until) ui.bubble.hidden = true;
    positionBubble();
    requestAnimationFrame(frame);
  }

  // ---------- commandes ----------

  function newGame() {
    game.newGame();
    ui.overlay.hidden = true;
    ui.motclef.hidden = true;
    lastLevel = game.levelIndex;
    buildPanel();
    setStatus('Nouvelle partie (' + series.name + ').');
  }

  // Charge une autre série de niveaux (mode debug) : nouveau monde, panneau reconstruit.
  function loadSeries(id) {
    const s = DATA.SERIES.find(x => x.id === id);
    if (!s || s === series) return;
    series = s;
    game = new Sim.Game(series.levels, DATA.PANEL, series.id);
    const w = Number(params.get('niveau'));
    if (w >= 1 && w <= series.levels.length) game.enterLevel(w - 1);
    ui.overlay.hidden = true;
    ui.motclef.hidden = true;
    lastLevel = game.levelIndex;
    buildPanel();
    setStatus('Série « ' + series.name + ' » chargée.');
  }

  $('#btn-reset').addEventListener('click', () => {
    game.restartLevel();
    setStatus('Tableau recommencé, câbles conservés.');
  });
  $('#btn-clear').addEventListener('click', () => {
    game.clearWires();
    game.restartLevel();
    drawWires();
    setStatus('Câbles effacés : tableau recommencé.');
  });
  $('#btn-new').addEventListener('click', newGame);
  $('#btn-replay').addEventListener('click', newGame);

  // Mode debug (index.html?debug) : choix de la série puis du tableau, sans recommencer la partie.
  const debugSeries = $('#debug-series');
  const debugSelect = $('#debug-level');
  if (params.has('debug')) {
    $('#debug').hidden = false;
    // Test manuel des bulles depuis la console : __say('mort:eau')
    root.__say = t => say(t, performance.now(), true);
    // Test : accès à la partie depuis la console (mode debug)
    root.__game = () => game;
    DATA.SERIES.forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      debugSeries.appendChild(opt);
    });
    debugSeries.value = series.id;
    const fillLevels = () => {
      debugSelect.innerHTML = '';
      series.levels.forEach((lv, k) => {
        const opt = document.createElement('option');
        opt.value = String(k);
        opt.textContent = lv.name;
        debugSelect.appendChild(opt);
      });
      debugSelect.value = String(game.levelIndex);
    };
    fillLevels();
    debugSeries.addEventListener('change', () => {
      loadSeries(debugSeries.value);
      fillLevels();
    });
    debugSelect.addEventListener('change', () => {
      if (game.selectLevel(Number(debugSelect.value))) {
        ui.overlay.hidden = true;
        lastLevel = game.levelIndex;
        buildPanel();
        setStatus('Tableau ' + (game.levelIndex + 1) + ' sélectionné (debug).');
      }
    });
  }

  window.addEventListener('resize', resize);
  window.addEventListener('load', drawWires);
  // Quand le panneau change de hauteur (un en-tête ou un statut qui passe sur deux lignes), les fils suivent.
  if (window.ResizeObserver) new ResizeObserver(() => drawWires()).observe(ui.body);

  resize();
  buildPanel();
  lastLevel = game.levelIndex;
  setStatus('Câblez les modules : toute modification recommence le tableau.');
  requestAnimationFrame(frame);
})(typeof globalThis !== 'undefined' ? globalThis : this);
