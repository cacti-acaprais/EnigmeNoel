/* levels.js — données du jeu : modules du panneau et série « Chat ».
 *
 * Légende des cartes (16 colonnes × 10 lignes par tableau) :
 *   '#' mur            '.' vide           'S' entrée (haut-gauche)
 *   'X' sortie : trou en bas à droite, mène au tableau suivant
 *   'v' piège : le personnage y tombe, le tableau recommence
 *   'b' bloc orange, 'B' bloc bleu : une zone contiguë forme un bloc rigide (colonne,
 *       ligne ou plaque). Les blocs tombent, sautent, avancent, se poussent et s'empilent.
 *   'e' eau : le personnage s'y noie (le tableau recommence). '^' piques au plafond.
 *
 * Les cartes et les déblocages ne sont PAS en clair dans ce fichier : ils sont stockés
 * masqués (XOR) dans le module WASM embarqué dans secret.js, et reconstruits à la volée
 * via Secret.mapCell / Secret.unlockBits. Les tableaux sont empilés verticalement ;
 * le personnage ne se commande pas au clavier : il avance, recule, saute ou est
 * projeté par le panneau de câblage.
 */
(function (root) {
  'use strict';

  // En Node (tests), secret.js est chargé via require ; dans le navigateur, par la
  // balise <script src="secret.js"> placée AVANT levels.js dans index.html.
  if (typeof module !== 'undefined' && module.exports && !root.Secret) require('./secret.js');
  const Secret = root.Secret;

  // Modules disponibles sur le panneau. Chaque module a un identifiant lisible,
  // qui sert au déblocage. Les modules non débloqués restent masqués.
  const PANEL = [
    { id: 'impulsion', type: 'impulsion' },
    { id: 'horloge', type: 'horloge' },
    { id: 'interrupteur', type: 'interrupteur' },
    { id: 'sol', type: 'sol' },
    { id: 'retard', type: 'retard' },
    { id: 'non', type: 'non' },
    { id: 'et', type: 'et' },
    { id: 'saut', type: 'saut' },
    { id: 'propulsion', type: 'propulsion' },
    { id: 'gravite', type: 'gravite' },
    { id: 'avancer', type: 'avancer' },
    { id: 'reculer', type: 'reculer' },
  ];

  const ENTRY_IDS = ['perso', 'orange', 'bleu'];

  // Niveaux retirés du jeu : N3, N4, N6, N8, N9 de la campagne d'origine (voir
  // PLAN-NIVEAUX.md). On ne garde que les indices WASM KEEP ci-dessous, renumérotés N1..N5.
  const KEEP = [0, 1, 4, 6, 9]; // indices WASM des niveaux conservés (campagne d'origine)

  // Noms des tableaux (affichés dans le debug) — la carte et les déblocages de chaque
  // niveau viennent du WASM (voir buildChat ci-dessous).
  const NOMS = [
    'N1 · Premier pas', 'N2 · Le mur', 'N3 · Aller-retour',
    'N4 · Radeau', 'N5 · Double pilier',
  ];

  /* Reconstruit la série « Chat » depuis le WASM : carte = Secret.mapCell(k, r, c),
   * déblocage = Secret.unlockBits(k) (bit i = module PANEL[i], bit 12+i = entrée i).
   * Chaque niveau conservé garde son indice WASM d'origine (wasmIndex) : c'est cet indice
   * qui est enregistré dans le registre des victoires (sim.js). Son déblocage est cumulatif
   * sur les indices WASM d'origine 0..wasmIndex : les modules débloqués par les niveaux
   * retirés (ex. propulsion, parti avec N3) restent disponibles à partir du niveau conservé
   * qui les suivait, sinon les niveaux restants seraient infranchissables. */
  function buildChat() {
    const n = Secret.levelCount(), rows = Secret.mapRows(), cols = Secret.mapCols();
    const moduleIds = PANEL.map(p => p.id);
    const all = [];
    let cum = 0;
    for (let k = 0; k < n; k++) {
      cum |= Secret.unlockBits(k);
      const map = [];
      for (let r = 0; r < rows; r++) {
        let line = '';
        for (let c = 0; c < cols; c++) line += String.fromCharCode(Secret.mapCell(k, r, c));
        map.push(line);
      }
      all.push({
        wasmIndex: k,
        unlock: {
          modules: moduleIds.filter((_, i) => (cum >>> i) & 1),
          entries: ENTRY_IDS.filter((_, i) => (cum >>> (moduleIds.length + i)) & 1),
        },
        map,
      });
    }
    return KEEP.map((k, i) => ({
      name: NOMS[i], wasmIndex: all[k].wasmIndex, unlock: all[k].unlock, map: all[k].map,
    }));
  }

  // Une seule série de niveaux : « Chat » (5 niveaux conservés sur les 10 de la campagne,
  // PLAN-NIVEAUX.md). Le mode debug permet de choisir le niveau dans la série.
  const CHAT = buildChat();
  const SERIES = [
    { id: 'chat', name: 'Chat', levels: CHAT },
  ];

  // Série lancée par défaut à l'ouverture de index.html.
  const DATA = { CHAT, PANEL, SERIES, DEFAULT_SERIES: 'chat' };
  root.GAME_DATA = DATA;
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
