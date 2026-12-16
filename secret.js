/* secret.js — FICHIER GÉNÉRÉ, ne pas éditer (source WAT privée, hors du repo).
 * WASM embarqué en base64 : cartes des niveaux (XOR), mots de la graine (XOR), constante
 * chiffrée + empreinte, registre des victoires par partie, honeypots. Module < 4 Ko :
 * instanciation synchrone, fonctionne en file://. API : begin/recordWin/winCount/
 * levelCount/mapRows/mapCols/mapCell/unlockBits/motCle. */
(function (root) {
'use strict';
var B = 'AGFzbQEAAAABHAVgAn9/AX9gAAF/YAF/AX9gAn9/AGADf39/AX8DExIAAQIBAQIBAwIAAQEBBAICAgEFAwEAAQYGAX8BQQALB2sOBm1lbW9yeQIAAmUwAAYC'+'ZTEABwJlMgAIAmUzAAkCZTQACgJlNQANAmU2AA4CZTcACwJlOAAMDG1vdENsZUZhY2lsZQAPCWRlY3J5cHRWMAAQDmRlYnVnVW5sb2NrQWxsABEFYmVuY2gA'+'AgqRBxI7AQJ/QcW78oh4IQICQANAIAMgAU8NASACIAAgA2otAABzIQIgAkGTg4AIbCECIANBAWohAwwACwsgAgtYAQJ/IwBB9fOt6QZqJAAjACEAIAAgAEEP'+'dnNBASAAcmwhASABIAEgAUEHdnNBPSABcmxqIAFzIQEgASABQQ52c7hEAAAAAAAA8EGjRAAAAAAAAHBAopyqCykBAn8CQANAIAEgAE8NASACQYAOQcAAEABq'+'IQIgAUEBaiEBDAALCyACCxgAQQdBI2pBBkEHbEYEf0EBBUHoBxACCwuSAQEFf0GAwAAhAAJAA0AgAUEKTw0BQQAgAUEEbGooAgAhAkEAIAFBAWpBBGxqKAIA'+'IQMgAiEEAkADQCAEIANPDQEgAEEsIARqLQAAQaUBczoAACAAQQFqIQAgBEEBaiEEDAALCyABQQFqIQEgAUEKSQRAIABBLToAACAAQQFqIQALDAALCyAAQYDA'+'AGtBABADbGoLCwBBgCAgAEEMbGoLSgECfwJAA0AgAEGAAk8NASAAEAUhASABKAIARQRAIAFBATYCACABQQRqQQA2AgAgAUEIakEANgIAIAAPCyAAQQFqIQAM'+'AAsLQX8LaQECfyAAQQBOIABBgAJJcQRAIAAQBSECIAIoAgAgAUEATiABQQpJcXEEQEEBIAF0IQMgAkEEaigCACADcUUEQCACQQRqIAJBBGooAgAgA3I2AgAg'+'AkEIaiACQQhqKAIAQQFqNgIACwsLCy8BAX8gAEEATiAAQYACSXEEfyAAEAUhASABKAIABH8gAUEIaigCAAVBAAsFQQALC4YBAQN/IABBAE4gAEGAAklxBH8g'+'ABAFIQIgAigCACACQQhqKAIAQQpGcQR/EAQhA0GAwAAgAxAAJAACQANAIARBB08NASABIARqQeAAIARqLQAAEAFzOgAAIARBAWohBAwACwsgAUEHEABBwNHh'+'731GBH9BB0EAEANsagVBAAsFQQALBUEACwsEAEEKCwQAQQoLBABBEAscAEGQASAAQaABbCABQRBsIAJqamotAABBwwFzCw4AQegAIABBBGxqKAIACzEBAX8C'+'QANAIAFBCU8NASAAIAFqQeANIAFqLQAAQaUBczoAACABQQFqIQEMAAsLQQkLOAEBf0Hv/bb1fSQAAkADQCABQQhPDQEgACABakHQDSABai0AABABczoAACAB'+'QQFqIQEMAAsLQQgLBABBAAsLhxABAEEAC4AQAAAAAAMAAAAHAAAADQAAABEAAAAXAAAAGgAAACEAAAAnAAAALQAAADMAAAD15Pbo8PeX4+r29uCX7eTw8ffg'+'8erw9/bq6ffk4eDk8Jf3/PHt6ODq9+Tr4uDj7Ovk6eAAFC/zDj4OPwAEFAAAgQAAAAABAAAAAgAAIAgAAEgAAAAQIAAAAgAAAABAAAAAAAAA4JDt7e3t7e3t'+'7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDg7e3t7e3t7e3t7e3t7e3g4O3t7e3t7e3t7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDg7e3t7e3t7e3t7e3t7e3g4O3t'+'7e3t7e3t7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDg4ODg4ODg4ODg4ODg4O3g4ODg4ODg4ODg4ODg4OCb4ODt7e3t7e3t7e3t7e3t7eDg7e3t7e3t7e3t7e3t'+'7e3g4O3t7e3t7e3t7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDg7e3t7e3t7e3t7e3t7e3g4O3t7e3t7e3t7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDgkO3t4O3t'+'7e3t7e3t7e3g4ODg4ODg4ODg4ODg4ODt4ODg4ODg4ODg4ODg4ODgm+Dg7e3t7e3t7e3t7e3t7e3g4O3t7e3t7e3t7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDg'+'7e3t7e3t7e3t7e3t7e3g4O3t7e3t7e3t7e3t7e3t4OCQ7e3t7e3t7e3t7e3t7eDg7e3ttbW17e3t7e3t7e3g4O3t7bW1te3t7e3t7e3t4ODg4OC1tbXg4ODg'+'4ODg7eDg4ODg4ODg4ODg4ODg4Jvg4JDt7eDg4O3t7e3t7e3t4ODt7e3g4ODt7e3t7e3t7eDg7e3t7e3t7e3t4O3t7e3g4O3t7e3t7e3t7eDt7e3t4ODt7e3t'+'7e3t7e3g7e3t7eDg7e3t7e3t7e3t4O3t7e3g4ODg4LW1teDg4ODg4ODt4ODg4OC1tbXg4ODg4ODg7eDg4ODgtbW14ODg4ODg4O3g4ODg4ODg4ODg4ODg4OCb'+'4OCQ7e3t7e3t7e3t7e3t7eDg7e3t7e3t7e3t7e3t7e3g4ODg4OC1tbXg4ODg4ODt4ODt7e3t7e3t7e3t7e3t7eDg7e3t7e3t7e3t7e3t7e3g4O3t4ODg4ODg'+'4ODg4ODg4ODt7e3t7e3t7e3t7e3t7eDg4ODg4ODg4ODg4ODg4O3g4ODg4ODg4ODg4ODg4ODt4ODg4ODg4ODg4ODg4ODgm+DgkO3tnZ2d7e3t7e3t7e3g4O3t'+'7Z2dne3t7e3t7e3t4ODt7e3t7e3t7e3g7e3t7eDg7e3t7e3t7e3t4O3t7e3g4O3t7e3t7e3t7eDt7e3t4ODt7e3t7e3t7e3g7e3t7eDg4ODgtbW14ODg4ODg'+'4O3g4ODg4LW1teDg4ODg4ODt4ODg4OC1tbXg4ODg4ODg7eDg4ODg4ODg4ODg4ODg4Jvg4JDtnZ2dne3t7eDt7e3t4ODt7Z2dnZ3t7e3g7e3t7eDg7e3t7e3t'+'7e3t4O3t7e3g4O3t7e3t7e3t7eDt7e3t4ODt7e3t7e3t7e3g7e3t7eDg7e3t7e3t7e3t4O3t7e3g4ODg7e3t7e3t7e3t7eDt4ODg4KGhoe3t7e3t7e3g7eDg'+'4OCmpqampqampqam4O3g4ODg4ODg4ODg4ODg4OCb4OCQ7e3t7e3t7e3t7e3t7eDg7e3t7e3t7e3t7e3t7e3g4O3t7e3t7e3t7e3t7e3t4ODt7e3t7e3t7e3t'+'7e3t7eDg7e3t7e3t7e3t7e3g7e3g4O3t7e3t7e3t7e3t4O3t4ODt7e3t7e3t7e3t7eDt7eDg7e3t7e3g7e3t7e3g7e3g4ODg4ODg4ODg4ODg4ODt4ODg4ODg'+'4ODg4ODg4ODgm+DgkO3t7e3t7e3t7e3t7e3g4O3t7e3t7e3t7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDg7e3t7e3t7e3t7e3t7e3g4O3t7e3t7e3t7e3t7e3t'+'4ODt7e3t7e3t7e3t7e3t7eDg4ODg4ODg4LW1tbXtoe3g4ODg4ODg4OC1tbW17aHt4ODg4ODg4ODgtbW1te2h7eDg4ODg4ODg4ODg4ODg4Jvg4JDt7e3t7e3t'+'7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDg4ODgtbW14ODg4ODg4O3g4O3t7e3t7e3t7e3t7e3t4ODt7e3t7e3t7e3t7e3t7eDg7e3g4ODg4ODg4ODg4ODg4O3t'+'7e3t7e3g7e3t7e3t4ODt7e3t7e2h7YHt7e3t7eDg4ODg4ODg4ODg4ODg4O3g4ODg4ODg4ODg4ODg4OCb4Joxx1gCfhHUAAAAAAAAAADjkfD9iOiV8YQAAAAA'+'AAAAAAAAAAAAAAAAAAAAAAAAAAWqx70bgCVdxkxlDNuMOliDxENpisttk/MMqUc+rRs0SKqlepwGqYlFZ5ZKcWvyvufMfUTuYVYpHXEIqFKjQ4xCKGhz9tra'+'K4NPURBB3HT7z3rH9+BAROnxXyuCCeIWI0zjQuMuQMJa3gLfBIAcBqaf5ItwRPgFWJrpNkZAuQnvT1bzGIaQKDBjvh5lyYq0MBOhUkznGjtaaZZYx+z/lSiI'+'xuL3Jia7Cw3oTJNK4cHY5U7CXZSvFE6Dr32DXye+lj6Iv8MVJ37YZl6WD6JVyuVKRFHj41A5iGaNghjSKcRVVWe93fHhJgHCfv8+qLeRL95ccI7NJrPYEfgM'+'tkRlGRs=', OUT = 12288;
function bytes() {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(B, 'base64'));
  var s = atob(B), u = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
var ex = null;
try { ex = new WebAssembly.Instance(new WebAssembly.Module(bytes()), {}).exports; } catch (e) { ex = null; }
var api = {
  ready: Promise.resolve(),
  ok: function () { return ex !== null; },
  begin: function () { return ex ? ex.e0() : -1; },
  recordWin: function (h, k) { if (ex) ex.e1(h | 0, k | 0); },
  winCount: function (h) { return ex ? ex.e2(h | 0) : 0; },
  levelCount: function () { return ex ? ex.e4() : 0; },
  mapRows: function () { return ex ? ex.e7() : 0; },
  mapCols: function () { return ex ? ex.e8() : 0; },
  mapCell: function (l, r, c) { return ex ? ex.e5(l | 0, r | 0, c | 0) : 0; },
  unlockBits: function (l) { return ex ? ex.e6(l | 0) >>> 0 : 0; },
  motCle: function (h) {
    if (!ex) return null;
    var n = ex.e3(h | 0, OUT);
    if (n <= 0) return null;
    return new TextDecoder().decode(new Uint8Array(ex.memory.buffer, OUT, n));
  }
};
root.Secret = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
