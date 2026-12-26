/**
 * La vraie carte du trajet d'un client (K11, demande de Sam du 26/12) : au moment du prix, la ville
 * dessinée laisse place aux vraies grandes rues d'Île-de-France, et la voiture suit le vrai chemin
 * du départ à l'arrivée. Quand la réservation part, la page revient à l'illustration.
 *
 * Tout se passe sur le téléphone du client : les rues viennent d'un fichier à nous (`carte-idf.js`,
 * données OpenStreetMap, chargé seulement quand on réserve) et le chemin est calculé ici. Les adresses
 * du client ne partent donc nulle part de plus. Le chemin sert à DESSINER : le prix, lui, reste calculé
 * par le serveur avec la distance et la durée prévues.
 *
 * Si le fichier n'arrive pas, ou si une adresse est hors de la carte, `plan` rend null et la page
 * garde l'illustration, comme avant.
 */
(() => {
  'use strict';

  /** Vitesses de dessin par classe de rue (km/h) : autoroute, grande route, route, rue, bretelle. */
  const VITESSE = [95, 42, 34, 28, 45];
  const LAT = 48.85 * Math.PI / 180;

  // L'adresse de ce fichier, lue tout de suite (plus tard, `document.currentScript` est vide).
  const source = document.currentScript?.src ?? '';
  let carte = null;      // { rues: [{ c, p: Int32Array }], eau: [Int32Array], suivants, grille, mx, my }
  let attente = null;

  /** Charge le fichier des rues, une seule fois. Rend true quand la carte est prête. */
  function charger() {
    attente ??= new Promise((fini) => {
      const pret = () => { try { carte = construire(window.__carteIdf); fini(!!carte); } catch { fini(false); } };
      if (window.__carteIdf) return pret();
      const s = document.createElement('script');
      // Même numéro de version que la page : une mise à jour des rues n'est jamais lue dans un ancien cache.
      s.src = '/carte-idf.js' + (source.match(/\?v=[\w-]+/)?.[0] ?? '');
      s.onload = pret; s.onerror = () => fini(false);
      document.head.append(s);
    });
    return attente;
  }
  /** Déplie le fichier compact : les rues, leurs carrefours, et une grille pour trouver vite la rue la plus proche. */
  function construire(d) {
    if (!d || !Array.isArray(d.E)) return null;
    // Un pas de grille en mètres, vers l'est et vers le nord.
    const mx = d.pas * 111320 * Math.cos(LAT), my = d.pas * 110540;
    const rues = [], noeuds = new Map(), suivants = [];
    const noeud = (x, y) => {
      const cle = x * 65536 + y;
      let n = noeuds.get(cle);
      if (n === undefined) { n = suivants.length; noeuds.set(cle, n); suivants.push([]); }
      return n;
    };
    const E = d.E;
    let ox = 0, oy = 0;
    for (let i = 0; i < E.length;) {
      const c = E[i], n = E[i + 1], p = new Int32Array((n + 1) * 2);
      let x = (ox += E[i + 2]), y = (oy += E[i + 3]);
      p[0] = x; p[1] = y; i += 4;
      let long = 0;
      for (let k = 1; k <= n; k++, i += 2) {
        long += Math.hypot(E[i] * mx, E[i + 1] * my);
        x += E[i]; y += E[i + 1]; p[k * 2] = x; p[k * 2 + 1] = y;
      }
      const a = noeud(p[0], p[1]), b = noeud(x, y), r = rues.length;
      rues.push({ c, p, a, b, long });
      // Le « coût » d'une rue : le temps qu'il faut pour la parcourir.
      const cout = long / VITESSE[c];
      suivants[a].push(b, cout, r); suivants[b].push(a, cout, r);
    }
    // Grille de 64 pas (environ 500 m) : dans chaque case, les rues qui y ont un point (hors autoroutes et bretelles).
    const grille = new Map();
    rues.forEach((rue, r) => {
      if (rue.c === 0 || rue.c === 4) return;
      let avant = -1;
      for (let k = 0; k < rue.p.length; k += 2) {
        const cle = (rue.p[k] >> 6) * 4096 + (rue.p[k + 1] >> 6);
        if (cle === avant) continue; avant = cle;
        const liste = grille.get(cle); if (liste) { if (liste[liste.length - 1] !== r) liste.push(r); } else grille.set(cle, [r]);
      }
    });
    const eau = (d.W ?? []).map((w) => Int32Array.from(w));
    return { rues, eau, suivants, grille, mx, my, lon0: d.lon0, lat0: d.lat0, pas: d.pas };
  }

  /** Le point de rue le plus proche d'un lieu (à moins de 2,5 km), ou null : { r, k, t, x, y }. */
  function accrocher(X, Y) {
    const { rues, grille, mx, my } = carte, cx = Math.floor(X) >> 6, cy = Math.floor(Y) >> 6;
    let mieux = null, dMin = Infinity;
    for (let rayon = 0; rayon <= 5; rayon++) {
      for (let i = cx - rayon; i <= cx + rayon; i++) for (let j = cy - rayon; j <= cy + rayon; j++) {
        if (Math.max(Math.abs(i - cx), Math.abs(j - cy)) !== rayon) continue;
        for (const r of grille.get(i * 4096 + j) ?? []) {
          const p = rues[r].p;
          for (let k = 0; k + 3 < p.length; k += 2) {
            const ax = (p[k] - X) * mx, ay = (p[k + 1] - Y) * my, bx = (p[k + 2] - X) * mx, by = (p[k + 3] - Y) * my;
            const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
            const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
            const d = Math.hypot(ax + dx * t, ay + dy * t);
            if (d < dMin) { dMin = d; mieux = { r, k: k / 2, t, x: p[k] + (p[k + 2] - p[k]) * t, y: p[k + 1] + (p[k + 3] - p[k + 1]) * t }; }
          }
        }
      }
      // Une case de plus par sécurité : une rue de la case voisine peut être plus proche que celle trouvée.
      if (mieux && dMin < rayon * 64 * Math.min(mx, my)) break;
    }
    return dMin <= 2500 ? mieux : null;
  }

  /** Les points d'une rue entre un point accroché et un de ses bouts (`versFin`), dans l'ordre du trajet. */
  function morceau(pt, versFin) {
    const p = carte.rues[pt.r].p, sortie = [pt.x, pt.y];
    if (versFin) for (let k = pt.k + 1; k * 2 < p.length; k++) sortie.push(p[k * 2], p[k * 2 + 1]);
    else for (let k = pt.k; k >= 0; k--) sortie.push(p[k * 2], p[k * 2 + 1]);
    return sortie;
  }
  const longueur = (pts) => { let l = 0; for (let k = 2; k < pts.length; k += 2) l += Math.hypot((pts[k] - pts[k - 2]) * carte.mx, (pts[k + 1] - pts[k - 1]) * carte.my); return l; };

  /** Le chemin le plus rapide entre deux points accrochés, en points de grille [x, y, …] ; null s'il n'y en a pas. */
  function chemin(de, vers) {
    const { rues, suivants } = carte;
    // Même rue : on la suit simplement de l'un à l'autre.
    if (de.r === vers.r) {
      const p = rues[de.r].p, sens = vers.k + vers.t >= de.k + de.t, pts = [de.x, de.y];
      if (sens) for (let k = de.k + 1; k <= vers.k; k++) pts.push(p[k * 2], p[k * 2 + 1]);
      else for (let k = de.k; k > vers.k; k--) pts.push(p[k * 2], p[k * 2 + 1]);
      pts.push(vers.x, vers.y);
      return pts;
    }
    const n = suivants.length, cout = new Float64Array(n).fill(Infinity), par = new Int32Array(n).fill(-1), rue = new Int32Array(n).fill(-1);
    // File de priorité (tas) : toujours le carrefour le moins cher d'abord.
    const tas = [];
    const pousser = (c, i) => { let k = tas.length; tas.push([c, i]); while (k > 0) { const h = (k - 1) >> 1; if (tas[h][0] <= c) break; [tas[h], tas[k]] = [tas[k], tas[h]]; k = h; } };
    const tirer = () => {
      const haut = tas[0], dernier = tas.pop();
      if (tas.length) {
        tas[0] = dernier;
        for (let k = 0; ;) {
          const g = k * 2 + 1, d = g + 1; let m = k;
          if (g < tas.length && tas[g][0] < tas[m][0]) m = g;
          if (d < tas.length && tas[d][0] < tas[m][0]) m = d;
          if (m === k) break; [tas[m], tas[k]] = [tas[k], tas[m]]; k = m;
        }
      }
      return haut;
    };
    // Départ : les deux bouts de la rue du départ, chacun avec le bout de rue qu'il faut déjà faire.
    const v = VITESSE[rues[de.r].c];
    const debuts = [[rues[de.r].a, morceau(de, false)], [rues[de.r].b, morceau(de, true)]];
    for (const [i, pts] of debuts) { const c = longueur(pts) / v; if (c < cout[i]) { cout[i] = c; pousser(c, i); } }
    const w = VITESSE[rues[vers.r].c];
    const fins = [[rues[vers.r].a, morceau(vers, false)], [rues[vers.r].b, morceau(vers, true)]].map(([i, pts]) => ({ i, pts, c: longueur(pts) / w }));
    const vus = new Uint8Array(n);
    let reste = 2;
    while (tas.length && reste) {
      const [c, i] = tirer();
      if (vus[i]) continue; vus[i] = 1;
      if (i === fins[0].i || i === fins[1].i) reste--;
      const s = suivants[i];
      for (let k = 0; k < s.length; k += 3) {
        const j = s[k], cj = c + s[k + 1];
        if (cj < cout[j]) { cout[j] = cj; par[j] = i; rue[j] = s[k + 2]; pousser(cj, j); }
      }
    }
    const fin = fins[0].c + cout[fins[0].i] <= fins[1].c + cout[fins[1].i] ? fins[0] : fins[1];
    if (!Number.isFinite(cout[fin.i])) return null;
    // On remonte du dernier carrefour au premier, puis on déroule les rues dans le bon sens.
    const etapes = [];
    let i = fin.i;
    while (par[i] !== -1) { etapes.push([rue[i], par[i]]); i = par[i]; }
    const pts = [...debuts.find(([d]) => d === i)[1]];
    for (let e = etapes.length - 1; e >= 0; e--) {
      const [r, depuis] = etapes[e], p = rues[r].p, endroit = rues[r].a === depuis;
      if (endroit) for (let k = 2; k < p.length; k += 2) pts.push(p[k], p[k + 1]);
      else for (let k = p.length - 4; k >= 0; k -= 2) pts.push(p[k], p[k + 1]);
    }
    for (let k = fin.pts.length - 2; k >= 0; k -= 2) pts.push(fin.pts[k], fin.pts[k + 1]);
    return pts;
  }

  /**
   * Prépare ce que la ville doit dessiner : les rues, les fleuves et le chemin, déjà placés à l'écran.
   * `cadre` : la bande libre entre le titre et la feuille ({ gauche, droite, haut, bas }, en points d'écran).
   * Le nord est en haut ; l'échelle est celle qui fait tenir tout le trajet dans la bande.
   * Rend null si la carte n'est pas chargée ou si le trajet sort de la carte.
   */
  function plan(depart, arrivee, cadre, largeur, hauteur) {
    if (!carte) return null;
    const { lon0, lat0, pas, mx, my } = carte;
    const X = (l) => (l.longitude - lon0) / pas, Y = (l) => (l.latitude - lat0) / pas;
    const de = accrocher(X(depart), Y(depart)), vers = accrocher(X(arrivee), Y(arrivee));
    if (!de || !vers) return null;
    const route = chemin(de, vers);
    if (!route || route.length < 4) return null;
    // Le vrai départ et la vraie arrivée (la porte du client), reliés à la rue la plus proche.
    const tout = [X(depart), Y(depart), ...route, X(arrivee), Y(arrivee)];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < tout.length; k += 2) { x0 = Math.min(x0, tout[k]); x1 = Math.max(x1, tout[k]); y0 = Math.min(y0, tout[k + 1]); y1 = Math.max(y1, tout[k + 1]); }
    // Pixels par mètre : tout le trajet tient dans la bande ; jamais plus près que 1 point pour 2,5 m.
    const l = Math.max(1, (x1 - x0) * mx), h = Math.max(1, (y1 - y0) * my);
    const e = Math.min((cadre.droite - cadre.gauche) / l, (cadre.bas - cadre.haut) / h, 1 / 2.5);
    const cx = (cadre.gauche + cadre.droite) / 2, cy = (cadre.haut + cadre.bas) / 2, gx = (x0 + x1) / 2, gy = (y0 + y1) / 2;
    const ex = (x) => cx + (x - gx) * mx * e, ey = (y) => cy - (y - gy) * my * e;
    // Le chemin à l'écran, sans les points trop serrés (moins de 3 points d'écran d'écart).
    const trace = [];
    for (let k = 0; k < tout.length; k += 2) {
      const p = { x: ex(tout[k]), y: ey(tout[k + 1]) }, d = trace[trace.length - 1];
      if (!d || k === tout.length - 2 || Math.hypot(p.x - d.x, p.y - d.y) >= 3) trace.push(p);
    }
    // Selon l'échelle, on ne montre pas les petites rues : de loin, elles feraient un gribouillis.
    const metres = 1 / e;   // mètres par point d'écran
    const montrer = [true, true, metres < 110, metres < 45, metres < 30];
    // Ce qui est visible, avec une marge : la partie de la carte que l'écran couvre.
    const m = 40, gauche = gx + (-m - cx) / (mx * e), droite = gx + (largeur + m - cx) / (mx * e);
    const hautY = gy - (-m - cy) / (my * e), basY = gy - (hauteur + m - cy) / (my * e);
    const dedans = (p) => {
      let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
      for (let k = 0; k < p.length; k += 2) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); c = Math.min(c, p[k + 1]); d = Math.max(d, p[k + 1]); }
      return b >= gauche && a <= droite && d >= basY && c <= hautY;
    };
    const versEcran = (p) => { const s = new Float32Array(p.length); for (let k = 0; k < p.length; k += 2) { s[k] = ex(p[k]); s[k + 1] = ey(p[k + 1]); } return s; };
    const rues = [[], [], [], [], []];
    for (const r of carte.rues) if (montrer[r.c] && dedans(r.p)) rues[r.c].push(versEcran(r.p));
    const eau = carte.eau.filter(dedans).map(versEcran);
    return { rues, eau, chemin: trace, a: trace[0], b: trace[trace.length - 1], metres };
  }

  window.__carte = { charger, plan, pret: () => !!carte };
})();
