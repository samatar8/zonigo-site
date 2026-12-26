'use strict';
// Page du client d'un chauffeur (zonigo.fr/c, décision K1 du 25/12/2026) : la ville et la voiture.
// COPIE de site/attente.js (page d'attente), adaptée : un seul point jaune à la fois, placé par le
// parcours (site/client.js) ; des quartiers qui restent allumés ; un titre qui change ; des plaques
// d'avis que la voiture bouscule comme les lettres. Les changements sont marqués « CLIENT ».
// Une correction du dessin de la ville faite dans attente.js est à reporter ici.
/**
 * Page d'attente de zonigo.fr : une petite voiture à conduire dans Paris la nuit.
 *
 * - La voiture suit le doigt, la souris ou les flèches du clavier. Ses phares éclairent la ville,
 *   qui reste allumée un moment derrière elle.
 * - Elle bouscule les lettres du titre, qui reviennent à leur place comme sur un ressort.
 * - Des clients (points jaunes) attendent : quand elle en prend un, le quartier s'allume.
 * - Sans personne aux commandes, elle roule toute seule : c'est ce qui montre qu'on peut jouer.
 *
 * Accessibilité : si le téléphone demande moins d'animations, rien ne bouge tout seul.
 * La touche Échap met en pause. Ce fichier n'envoie et ne garde rien.
 */
(() => {
  const toile = document.getElementById('ville');
  const ctx = toile.getContext('2d');
  if (!ctx) return;
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const borne = (v, a, b) => Math.max(a, Math.min(b, v));

  let L = 0, H = 0, ech = 1;       // largeur, hauteur, pixels par point
  let taille = 1;                  // échelle de la voiture et de la ville
  let sombre, allumee, masque, calque; // ville éteinte, ville allumée, zones éclairées, mélange
  let tour = { x: 0, y: 0, h: 0 }; // tour Eiffel
  const MASQUE = 0.25;             // la lumière est floue : un quart de la taille suffit
  // CLIENT (K8) : en mode jour, la ville est claire et les phares sont éteints. C'est client.js,
  // chargé avant ce fichier, qui pose la classe « jour » sur la page.
  // Le client peut changer de mode sur la page : `jour` et le jaune `OR` ne sont donc pas figés (voir `mode`).
  let jour = document.documentElement.classList.contains('jour');
  // Les couleurs de la ville : de nuit ou de jour, éteinte ou allumée. Mêmes rues, autres couleurs.
  const COULEURS = {
    nuit: { quai: '#1A2447', rue: '#121A33', bloc: '#0B1124', parc: '#0D1A22', seine: '#101D42', place: '#1B2546', tour: '#212D57' },
    nuitAllumee: { quai: '#4A5FA8', rue: '#2F4080', bloc: '#16204A', parc: '#17463A', seine: '#2A5BD0', place: '#FFC454', tour: '#FFC454', fenetres: 'rgba(255,196,84,.6)', lampes: 'rgba(255,214,140,.9)' },
    // De jour (retour de Sam, 26/12 : « beaucoup moins joli que la nuit ») : une ville de pierre claire sous
    // le soleil, avec ses ombres, ses arbres et ses toits ; elle a ses détails comme la nuit a ses lumières.
    jour: { quai: '#F9F4E8', rue: '#EDE4D3', bloc: '#FFFDF7', toit: '#FBF6EA', ombre: 'rgba(120,90,40,.10)', parc: '#C9E6BC', arbre: '#4E9A5B', arbreClair: '#7CC27F', seine: '#8CC3EE', reflet: 'rgba(255,255,255,.55)', place: '#FFC454', tour: '#7A6A52', passage: 'rgba(255,255,255,.9)' },
    jourAllume: { quai: '#FBF6EA', rue: '#F1E5CB', bloc: '#FFFFFF', toit: '#FFF9EA', ombre: 'rgba(120,90,40,.14)', parc: '#B9E4AE', arbre: '#3F9150', arbreClair: '#79CC7D', seine: '#5FA9EE', reflet: 'rgba(255,255,255,.7)', place: '#FFC454', tour: '#C97F0A', passage: 'rgba(255,255,255,.95)' },
  };
  // Le jaune des ondes et de la route : plus soutenu de jour, pour rester visible sur la ville claire.
  let OR = jour ? '160,92,0' : '255,196,84';

  const K = 1.6;                   // rues et pâtés de maisons agrandis : la voiture est à l'échelle de la ville
  // Le cours de la Seine dans Paris, d'ouest en est (longitude, latitude).
  const SEINE = [[2.255, 48.832], [2.268, 48.839], [2.277, 48.847], [2.2875, 48.8555], [2.2925, 48.8605], [2.301, 48.8637], [2.32, 48.8635], [2.333, 48.86], [2.341, 48.857], [2.35, 48.8535], [2.36, 48.85], [2.372, 48.84], [2.39, 48.826], [2.41, 48.82]];
  // Où Paris se pose sur l'écran : `haut` est la hauteur de l'Arc de Triomphe (juste sous le titre), `km` le
  // nombre de points d'écran par kilomètre. Calculés dans `preparer`, quand la taille de l'écran est connue,
  // et revus dans `titre` si un titre plus long descend plus bas.
  const ZONE = { haut: 0, km: 1 };
  function placerParis(sansRemonter) {
    if (!L) return false;
    // Sous le titre : on mesure le bas du titre, on laisse la place de la phrase d'accueil (une ligne) et un peu d'air,
    // sans jamais remonter plus haut que 41,5 % de l'écran.
    const titre = document.getElementById('titre'), bas = titre ? titre.getBoundingClientRect().bottom : 0;
    let haut = Math.max(H * 0.415, bas > 0 && bas < H * 0.55 ? bas + 70 : 0);
    // Entre deux écrans, Paris peut descendre sous un titre plus long mais ne remonte jamais : un titre court
    // de passage (« Un instant… ») ne fait pas sauter la carte.
    if (sansRemonter && ZONE.haut) haut = Math.max(haut, ZONE.haut);
    // 4,05 km séparent l'Arc de Triomphe de Notre-Dame : ils tiennent dans 60 % de la largeur, et Notre-Dame
    // (2,3 km plus au sud) reste au-dessus de la feuille du bas tant que l'écran le permet (jamais sous 34 points par km).
    const km = Math.max(34, Math.min(Math.min(L * 0.6, 520) / 4.05, (H * 0.635 - haut) / 2.3));
    const bouge = Math.abs(haut - ZONE.haut) > 12 || Math.abs(km - ZONE.km) > 3;
    if (bouge) { ZONE.haut = haut; ZONE.km = km; }
    return bouge;
  }
  /** Pose la tour Eiffel, sur la rive gauche. Son pied est un peu sous son vrai point pour ne pas tremper dans la Seine. */
  function poserTour() { const p = geo(2.2985, 48.8584); tour = { x: p.x, y: p.y + 38 * taille, h: 88 * taille }; }
  /** Place un point de Paris sur l'écran, nord en haut, à la même échelle en largeur et en hauteur. */
  function geo(lon, lat) {
    return { x: L * 0.5 + (lon - 2.3225) * 73.2 * ZONE.km, y: ZONE.haut + (48.8738 - lat) * 111.2 * ZONE.km };
  }

  const nouvelleToile = (l, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(l));
    c.height = Math.max(1, Math.round(h));
    return c;
  };

  // ---------- La ville ----------

  /** Hasard toujours identique, pour garder la même ville quand la fenêtre change. */
  function hasard(graine) {
    let a = graine;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Dessine la ville, éteinte ou allumée (mêmes rues, autres couleurs). */
  function dessinerVille(lumiere) {
    const c = nouvelleToile(L * ech, H * ech);
    const g = c.getContext('2d');
    g.scale(ech, ech);
    const r = hasard(75);
    const pas = 74 * K * taille;
    const C = COULEURS[jour ? (lumiere ? 'jourAllume' : 'jour') : (lumiere ? 'nuitAllumee' : 'nuit')];
    const rue = C.rue;
    g.fillStyle = rue;
    g.fillRect(0, 0, L, H);
    // Ce que les détails vivants du jour (passants, bateaux, vélos) ont besoin de savoir de la ville.
    const plan = { trottoirs: [], avenues: [] };

    // Pâtés de maisons : une grille déformée, chaque case un peu rétrécie pour laisser la rue
    const nx = Math.ceil(L / pas) + 3, ny = Math.ceil(H / pas) + 3;
    const pts = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      pts.push([(i - 1 + (r() - 0.5) * 0.5 + (j % 2) * 0.28) * pas, (j - 1 + (r() - 0.5) * 0.5) * pas]);
    }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = [pts[j * nx + i], pts[j * nx + i + 1], pts[(j + 1) * nx + i + 1], pts[(j + 1) * nx + i]];
      const mx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4;
      const my = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
      const parc = r() < 0.09 && my > H * 0.4;   // pas de parc sous le titre : il gêne la lecture
      const coins = q.map((p) => [mx + (p[0] - mx) * 0.87, my + (p[1] - my) * 0.87]);
      const tracer = (dx, dy, k) => {
        g.beginPath();
        coins.forEach((p, n) => {
          const x = mx + (p[0] - mx) * k + dx, y = my + (p[1] - my) * k + dy;
          if (n) g.lineTo(x, y); else g.moveTo(x, y);
        });
        g.closePath();
      };
      // De jour : l'ombre portée de l'immeuble sur la rue, comme sous un soleil de fin de matinée.
      if (C.ombre && !parc) { tracer(4 * taille, 5 * taille, 1); g.fillStyle = C.ombre; g.fill(); }
      tracer(0, 0, 1);
      g.fillStyle = parc ? C.parc : C.bloc;
      g.fill();
      // De jour : le toit, un ton plus soutenu, laisse voir la bordure claire de l'immeuble.
      if (C.toit && !parc) { tracer(0, 0, 0.74); g.fillStyle = C.toit; g.fill(); }
      if (C.arbre) plan.trottoirs.push({ a: coins[0], b: coins[1] }, { a: coins[1], b: coins[2] });
      // Fenêtres allumées : seulement visibles sous les phares
      const n = 3 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) {
        const x = mx + (r() - 0.5) * pas * 0.5, y = my + (r() - 0.5) * pas * 0.5;
        // De jour : des arbres dans les parcs (une ombre, le feuillage, un reflet de soleil).
        if (parc && C.arbre) {
          const t = (5 + ((k * 7) % 3)) * taille * K * 0.9;
          g.fillStyle = C.ombre; g.beginPath(); g.arc(x + 2.5 * taille, y + 3 * taille, t, 0, TAU); g.fill();
          g.fillStyle = C.arbre; g.beginPath(); g.arc(x, y, t, 0, TAU); g.fill();
          g.fillStyle = C.arbreClair; g.beginPath(); g.arc(x - t * 0.28, y - t * 0.3, t * 0.5, 0, TAU); g.fill();
          continue;
        }
        if (!C.fenetres || parc) continue;
        g.fillStyle = C.fenetres;
        g.fillRect(x, y, 2.2 * taille * K * 0.8, 2.2 * taille * K * 0.8);
      }
    }

    // ---------- Paris, à sa vraie place ----------
    // Retour de Sam (26/12) : « il faut une vraie cohérence par rapport à leur géographie ». La Seine, les
    // places et les monuments sont donc posés d'après leurs vraies coordonnées (longitude, latitude), nord en haut.
    const seinePts = SEINE.map(([lo, la]) => geo(lo, la));
    const brut = (x) => {
      if (x <= seinePts[0].x) return seinePts[0].y + (x - seinePts[0].x) * 0.6 * -1;
      for (let n = 1; n < seinePts.length; n++) if (x <= seinePts[n].x) {
        const a = seinePts[n - 1], b = seinePts[n];
        return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
      }
      const d = seinePts[seinePts.length - 1]; return d.y + (x - d.x) * 0.5;
    };
    const lisse = 30 * taille;
    const ySeine = (x) => { let t = 0; for (let n = -4; n <= 4; n++) t += brut(x + n * lisse / 4) * (5 - Math.abs(n)); return t / 25; };
    const largeurSeine = 21 * taille;
    g.lineCap = g.lineJoin = 'round';
    const tracerSeine = () => { g.beginPath(); for (let x = -40; x <= L + 40; x += 6) g.lineTo(x, ySeine(x)); };
    tracerSeine();
    g.lineWidth = largeurSeine + 7 * taille; g.strokeStyle = C.quai || rue; g.stroke();
    g.lineWidth = largeurSeine; g.strokeStyle = C.seine; g.stroke();
    // L'île de la Cité : la Seine s'élargit et l'entoure.
    const cite = geo(2.3475, 48.8548);
    cite.y = ySeine(cite.x);
    const penteCite = Math.atan2(ySeine(cite.x + 10) - ySeine(cite.x - 10), 20);
    g.save(); g.translate(cite.x, cite.y); g.rotate(penteCite);
    const ile = (x, l, h) => { g.beginPath(); g.moveTo(x - l, 0); g.quadraticCurveTo(x - l * 0.2, -h * 1.5, x + l, 0); g.quadraticCurveTo(x - l * 0.2, h * 1.5, x - l, 0); g.closePath(); };
    g.fillStyle = C.quai || rue; g.beginPath(); g.ellipse(4 * taille, 0, 52 * taille, largeurSeine * 0.95, 0, 0, TAU); g.fill();
    g.fillStyle = C.seine; g.beginPath(); g.ellipse(4 * taille, 0, 49 * taille, largeurSeine * 0.8, 0, 0, TAU); g.fill();
    g.fillStyle = C.bloc; ile(-6 * taille, 24 * taille, largeurSeine * 0.36); g.fill();          // île de la Cité
    ile(34 * taille, 12 * taille, largeurSeine * 0.27); g.fill();                              // île Saint-Louis
    g.restore();
    if (C.reflet) {
      g.strokeStyle = C.reflet; g.lineWidth = 1.6 * taille;
      for (let x = 10; x < L; x += 46 * taille) {
        const y = ySeine(x) + (r() - 0.5) * largeurSeine * 0.55, l = (8 + r() * 12) * taille;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (ySeine(x + l) - ySeine(x))); g.stroke();
      }
    }

    // Les ponts : de fins traits clairs en travers du fleuve.
    for (const lo of [2.2875, 2.2925, 2.301, 2.3105, 2.3195, 2.3275, 2.3335, 2.3415, 2.358, 2.366]) {
      const x = geo(lo, 48.86).x, y = ySeine(x), a = Math.atan2(ySeine(x + 6) - ySeine(x - 6), 12) + Math.PI / 2;
      g.beginPath(); g.moveTo(x - Math.cos(a) * largeurSeine * 0.62, y - Math.sin(a) * largeurSeine * 0.62); g.lineTo(x + Math.cos(a) * largeurSeine * 0.62, y + Math.sin(a) * largeurSeine * 0.62);
      g.lineWidth = 3.4 * taille; g.strokeStyle = C.quai || rue; g.stroke();
    }
    const etoile = geo(2.2950, 48.8738);          // place de l'Étoile
    const concorde = geo(2.3212, 48.8656);        // place de la Concorde
    const louvre = geo(2.3358, 48.8610);
    // Les jardins : les Tuileries entre la Concorde et le Louvre, le Champ-de-Mars au pied de la tour.
    const jardin = (a, b, large) => {
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y);
      g.lineCap = 'butt'; g.lineWidth = large + 6 * taille; g.strokeStyle = rue; g.stroke();
      g.lineWidth = large; g.strokeStyle = C.parc; g.stroke(); g.lineCap = 'round';
      if (!C.arbre) return;
      const n = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / (11 * taille)));
      for (let k = 0; k <= n; k++) for (const cote of [-1, 1]) {
        const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n + cote * large * 0.28, t = 3.6 * taille;
        g.fillStyle = C.arbre; g.beginPath(); g.arc(x, y, t, 0, TAU); g.fill();
        g.fillStyle = C.arbreClair; g.beginPath(); g.arc(x - t * 0.3, y - t * 0.3, t * 0.5, 0, TAU); g.fill();
      }
    };
    const avenue = (x1, y1, x2, y2, large = 10 * K) => {
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
      g.lineWidth = large * taille; g.strokeStyle = rue; g.stroke();
      // Les lampadaires : sur les trottoirs, de part et d'autre, en quinconce et bien espacés (jamais au milieu de la route).
      if (!C.lampes) return;
      const long = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / long, uy = (y2 - y1) / long, bord = large * taille / 2 + 1.5 * taille, pasL = 58 * taille;
      g.fillStyle = C.lampes;
      for (let d = 34 * taille, n = 0; d < long; d += pasL, n++) {
        const cote = n % 2 ? 1 : -1, x = x1 + ux * d - uy * bord * cote, y = y1 + uy * d + ux * bord * cote;
        if (x < -5 || x > L + 5 || y < -5 || y > H + 5) continue;
        g.beginPath(); g.arc(x, y, 1.5 * taille, 0, TAU); g.fill();
      }
    };
    const loin = Math.hypot(L, H);
    // Huit avenues partent de l'Étoile ; la première est les Champs-Élysées, qui descendent vers la Concorde.
    const champs = Math.atan2(concorde.y - etoile.y, concorde.x - etoile.x);
    for (let k = 0; k < 8; k++) {
      const a = champs + k * TAU / 8;
      if (k) avenue(etoile.x, etoile.y, etoile.x + Math.cos(a) * loin, etoile.y + Math.sin(a) * loin);
      plan.avenues.push(a);
      if (C.passage) {
        g.save(); g.translate(etoile.x + Math.cos(a) * 40 * taille, etoile.y + Math.sin(a) * 40 * taille); g.rotate(a);
        g.fillStyle = C.passage;
        for (let n = -2; n <= 2; n++) g.fillRect(-3 * taille, n * 2.4 * taille - 0.7 * taille, 6 * taille, 1.4 * taille);
        g.restore();
      }
    }
    avenue(etoile.x, etoile.y, concorde.x, concorde.y, 14 * K);           // les Champs-Élysées, plus larges
    avenue(concorde.x, concorde.y, concorde.x + Math.cos(champs) * loin, concorde.y + Math.sin(champs) * loin, 8 * K); // rue de Rivoli
    const nordSud = geo(2.3485, 48.86).x;                                  // l'axe nord-sud qui traverse l'île
    avenue(nordSud, -20, nordSud, H + 20);
    // Le Champ-de-Mars part du pied de la tour, dans son axe, vers l'École militaire (au sud-est).
    { const km = ZONE.km, d = Math.hypot(0.67, 0.63); jardin({ x: tour.x, y: tour.y + 2 * taille }, { x: tour.x + 0.67 / d * 0.78 * km, y: tour.y + 2 * taille + 0.63 / d * 0.78 * km }, 12 * taille); }
    { const a = geo(2.3245, 48.8648), b = geo(2.3318, 48.8627); jardin(a, b, 9 * taille); }
    g.beginPath(); g.arc(etoile.x, etoile.y, 17 * K * taille, 0, TAU); g.fillStyle = rue; g.fill();
    g.beginPath(); g.arc(etoile.x, etoile.y, 12 * K * taille, 0, TAU); g.fillStyle = C.place; g.fill();
    g.beginPath(); g.arc(concorde.x, concorde.y, 9 * K * taille, 0, TAU); g.fillStyle = rue; g.fill();

    lieux = {
      arc: { x: etoile.x, y: etoile.y + 15 * taille },
      louvre: { x: louvre.x, y: ySeine(louvre.x) - largeurSeine / 2 - 5 * taille },
      dame: { x: cite.x, y: cite.y + 2 * taille },
      concorde, ySeine,
    };
    dessinerMonuments(g, lumiere);
    if (!lumiere) preparerVie(plan, ySeine, etoile);
    return c;
  }

  // ---------- La vie du jour : passants, vélos, bateaux, ombres de nuages ----------
  // La nuit, seules les petites voitures (phares allumés) se voient : ce sont les lumières qui font vivre la ville.
  let vie = null;
  function preparerVie(plan, ySeine, etoile) {
    const r = hasard(311);
    const teintes = ['#C0392B', '#2557D6', '#141C38', '#B36B00', '#7A3E9D'];
    // Les passants longent les immeubles ; on n'en garde que là où l'écran les montre.
    const dedans = plan.trottoirs.filter((t) => t.a[0] > 10 && t.a[0] < L - 10 && t.a[1] > 10 && t.a[1] < H - 10);
    const passants = [];
    for (let k = 0; k < 16 && dedans.length; k++) {
      const t = dedans[Math.floor(r() * dedans.length)];
      passants.push({ a: t.a, b: t.b, p: r(), v: (0.05 + r() * 0.06) * (r() < 0.5 ? 1 : -1), c: teintes[k % teintes.length], saut: 0 });
    }
    vie = {
      passants,
      autos: [1, 2, 4, 6, 7, 3, 0, 5, 1, 7, 0, 4].map((k, n) => ({ a: plan.avenues[k], p: 0.12 + r() * 0.9, v: (0.05 + r() * 0.04) * (n % 2 ? -1 : 1), c: ['#C0392B', '#FFFFFF', '#2557D6', '#3A3F52', '#E0A030', '#FFFFFF'][n % 6] })),
      velos: [0, 3, 5].map((k) => ({ a: plan.avenues[k], p: 0.15 + r() * 0.5, v: 0.04 + r() * 0.03 })),
      bateaux: [{ x: L * 0.55, v: 12 }],
      nuages: [{ x: L * 0.1, y: H * 0.3, l: 150, v: 9 }, { x: L * 0.7, y: H * 0.62, l: 190, v: 6 }],
      ySeine, etoile,
    };
  }
  /** Quelques petites voitures circulent sur les avenues, à droite de la chaussée, vues du dessus. La nuit, phares allumés. */
  function rond(x, y, l, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, l, h, r); else ctx.rect(x, y, l, h); }
  /** 1 loin des monuments et du titre, 0 dessus : les voitures s'effacent en douceur au lieu de rouler sur un monument. */
  function ecart(x, y) {
    let a = Math.min(1, (y - (ZONE.haut - 62 * taille)) / (16 * taille));
    for (const m of [lieux.arc, lieux.louvre, lieux.dame, { x: tour.x, y: tour.y - tour.h * 0.45 }]) a = Math.min(a, (Math.hypot(x - m.x, (y - m.y) * 0.75) - 26 * taille) / (12 * taille));
    return Math.max(0, a);
  }
  function dessinerAutos(bouge) {
    if (!lieux) return;
    for (const v of vie.autos) {
      v.p += v.v * bouge; if (v.p > 1.25) v.p = 0.1; if (v.p < 0.1) v.p = 1.25;
      const d = v.p * Math.min(L, H), sens = v.v < 0 ? -1 : 1, e = 3.2 * taille * sens;
      const x = vie.etoile.x + Math.cos(v.a) * d - Math.sin(v.a) * e, y = vie.etoile.y + Math.sin(v.a) * d + Math.cos(v.a) * e;
      if (x < -20 || x > L + 20 || y < -20 || y > H + 20) continue;
      const visible = ecart(x, y); if (visible <= 0) continue;
      ctx.save(); ctx.globalAlpha = visible; ctx.translate(x, y); ctx.rotate(v.a + (sens < 0 ? Math.PI : 0)); ctx.scale(taille, taille);
      if (jour) { ctx.fillStyle = 'rgba(70,54,24,.25)'; rond(-6.5, -2.4, 15, 7.4, 2.4); ctx.fill(); }
      else {
        // Les phares : deux petits faisceaux jaunes devant, deux feux rouges derrière.
        const f = ctx.createLinearGradient(7, 0, 30, 0); f.addColorStop(0, 'rgba(255,214,140,.55)'); f.addColorStop(1, 'rgba(255,214,140,0)');
        ctx.fillStyle = f; ctx.beginPath(); ctx.moveTo(7, -2.6); ctx.lineTo(30, -8); ctx.lineTo(30, 8); ctx.lineTo(7, 2.6); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = jour ? v.c : '#2A3566'; ctx.strokeStyle = jour ? '#3A3F52' : '#5567A8'; ctx.lineWidth = 0.7; rond(-7.5, -3.6, 15, 7.2, 2.6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = jour ? '#26304F' : '#0E1530'; rond(-3.6, -2.6, 6.6, 5.2, 1.4); ctx.fill();
      if (!jour) { ctx.fillStyle = '#FFE3A8'; ctx.fillRect(6.2, -3, 1.6, 1.8); ctx.fillRect(6.2, 1.2, 1.6, 1.8); ctx.fillStyle = '#FF5A4D'; ctx.fillRect(-7.8, -3, 1.2, 1.6); ctx.fillRect(-7.8, 1.4, 1.2, 1.6); }
      ctx.restore();
    }
  }
  function dessinerVie(dt) {
    if (!vie) return;
    const bouge = calme.matches ? 0 : dt;
    if (!jour) { dessinerAutos(bouge); dessinerNoms(); return; }
    // Les ombres des nuages glissent lentement sur la ville.
    for (const n of vie.nuages) {
      n.x += n.v * bouge; if (n.x - n.l * taille > L) n.x = -n.l * taille;
      ctx.fillStyle = 'rgba(70,54,24,.07)';
      ctx.beginPath(); ctx.ellipse(n.x, n.y, n.l * taille, n.l * 0.38 * taille, -0.2, 0, TAU); ctx.fill();
    }
    // Les bateaux-mouches sur la Seine, avec leur sillage. Assez gros pour être reconnus (Sam, 26/12 :
    // « c'est vraiment petit, on sait même pas c'est quoi ») : coque blanche, pont vitré, toit rouge.
    for (const b of vie.bateaux) {
      // Le bateau ne traverse pas l'île de la Cité : il s'efface juste avant et repart de l'ouest.
      const quai = lieux ? lieux.dame.x - 62 * taille : L + 70;
      b.x += b.v * bouge; if (b.x > quai) b.x = -70; if (b.x < -70) b.x = quai;
      const y = vie.ySeine(b.x), pente = Math.atan2(vie.ySeine(b.x + 6) - y, 6) + (b.v < 0 ? Math.PI : 0);
      ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, (quai - b.x) / (24 * taille))); ctx.translate(b.x, y); ctx.rotate(pente); ctx.scale(taille * 1.05, taille * 1.05);
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-15, -4); ctx.lineTo(-34, -8); ctx.moveTo(-15, 4); ctx.lineTo(-34, 8); ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#3F4A75'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-15, -5.5); ctx.lineTo(9, -5.5); ctx.lineTo(18, 0); ctx.lineTo(9, 5.5); ctx.lineTo(-15, 5.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#C0392B'; ctx.fillRect(-11, -3.4, 17, 6.8);
      ctx.fillStyle = '#BFE3FA'; for (let n = 0; n < 4; n++) ctx.fillRect(-9.5 + n * 4, -2.2, 2.6, 4.4);
      ctx.restore();
    }
    // Deux cyclistes vont et viennent sur les avenues, vus du dessus : deux roues, un cadre, un buste, une tête.
    vie.velos.forEach((v, i) => {
      if (i > 1) return;
      v.p += v.v * bouge; if (v.p > 0.95 || v.p < 0.1) v.v = -v.v;
      const d = v.p * Math.min(L, H), x = vie.etoile.x + Math.cos(v.a) * d + Math.sin(v.a) * 6 * taille, y = vie.etoile.y + Math.sin(v.a) * d - Math.cos(v.a) * 6 * taille;
      if (x < -20 || x > L + 20 || y < -20 || y > H + 20) return;
      ctx.save(); ctx.translate(x, y); ctx.rotate(v.a + (v.v < 0 ? Math.PI : 0)); ctx.scale(taille * 0.7, taille * 0.7);
      ctx.fillStyle = 'rgba(70,54,24,.22)'; ctx.beginPath(); ctx.ellipse(1.5, 2.5, 11, 4.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#141C38'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(-6, 0); ctx.moveTo(6, 0); ctx.lineTo(11, 0); ctx.stroke();   // les roues, vues de dessus
      ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.moveTo(5, -4); ctx.lineTo(5, 4); ctx.stroke();   // cadre et guidon
      ctx.fillStyle = i ? '#2557D6' : '#C0392B'; ctx.beginPath(); ctx.ellipse(-1, 0, 3.4, 4.6, 0, 0, TAU); ctx.fill();   // le buste
      ctx.fillStyle = '#F2C9A0'; ctx.beginPath(); ctx.arc(1.2, 0, 2.5, 0, TAU); ctx.fill();   // la tête
      ctx.restore();
    });
    dessinerAutos(bouge);
    // Les passants marchent le long des immeubles, vus du dessus : épaules, tête, et deux pieds qui alternent.
    // Un sur deux seulement : moins de monde, mais on les reconnaît. Ils sursautent quand la voiture les frôle.
    vie.passants.forEach((p, i) => {
      if (i % 2) return;
      p.p += p.v * bouge; if (p.p > 1 || p.p < 0) { p.v = -p.v; p.p = borne(p.p, 0, 1); }
      const x = p.a[0] + (p.b[0] - p.a[0]) * p.p, y = p.a[1] + (p.b[1] - p.a[1]) * p.p;
      if (!calme.matches && p.saut <= 0 && auto.v > 60 && Math.hypot(x - auto.x, y - auto.y) < 44 * taille) p.saut = 0.4;
      p.saut = Math.max(0, p.saut - dt);
      const haut = Math.sin((p.saut / 0.4) * Math.PI) * 6 * taille;
      const sens = Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]) + (p.v < 0 ? Math.PI : 0);
      const pas = calme.matches ? 0 : Math.sin(temps * 9 + i) * 2.6;
      ctx.fillStyle = 'rgba(70,54,24,.28)'; ctx.beginPath(); ctx.ellipse(x + 1 * taille, y + 1.6 * taille, 3 * taille, 2.3 * taille, 0, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(x, y - haut); ctx.rotate(sens); ctx.scale(taille * 0.5, taille * 0.5);
      ctx.fillStyle = '#141C38';
      ctx.beginPath(); ctx.ellipse(pas, -2.6, 2.6, 1.5, 0, 0, TAU); ctx.ellipse(-pas, 2.6, 2.6, 1.5, 0, 0, TAU); ctx.fill();   // les pieds
      ctx.fillStyle = p.c; ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 6.6, 0, 0, TAU); ctx.fill();                              // les épaules
      ctx.fillStyle = '#F2C9A0'; ctx.beginPath(); ctx.arc(0.6, 0, 3.1, 0, TAU); ctx.fill();                                   // la tête
      ctx.restore();
    });
    dessinerNoms();
  }

  // ---------- Les monuments ----------
  // Dessinés de face, comme sur un plan touristique, assez grands et détaillés pour être reconnus
  // (Sam, 26/12 : « on les reconnaît même pas »). Chacun est posé à sa vraie place (voir `geo`).
  let lieux = null;
  function teintes(lumiere) {
    if (jour) return { trait: '#4A3B22', pierre: '#F4E4C3', blanc: '#FFFFFF', verre: '#BFE3FA', fer: lumiere ? '#A8660A' : '#7A5C3A', creux: '#5A4526', toit: '#8FA0B5', ombre: 'rgba(90,66,24,.22)', nom: '#3A2F1C', halo: '#FFFDF6' };
    if (lumiere) return { trait: '#7A4E00', pierre: '#FFD27A', blanc: '#FFEBC0', verre: '#FFF5D6', fer: '#FFC454', creux: '#7A4E00', toit: '#E0A030', ombre: 'rgba(0,0,0,0)', nom: '#FFE3A8', halo: '#0A0F1E' };
    return { trait: '#A98A4C', pierre: '#4B4258', blanc: '#5A5370', verre: '#3D4C80', fer: '#8A6E3C', creux: '#141B3A', toit: '#39406A', ombre: 'rgba(0,0,0,0)', nom: '#B9C3EA', halo: '#0A0F1E' };
  }
  function dessinerMonuments(g, lumiere) {
    if (!lieux) return;
    const T = teintes(lumiere), u = taille * 1.05;
    const pose = (p, f) => {
      g.save(); g.translate(p.x, p.y); g.scale(u, u);
      g.lineJoin = g.lineCap = 'round'; g.lineWidth = 0.9; g.strokeStyle = T.trait;
      g.fillStyle = T.ombre; g.beginPath(); g.ellipse(3, 1, 22, 4.5, 0, 0, TAU); g.fill();
      f(); g.restore();
    };
    const bloc = (c, x, y, l, h) => { g.fillStyle = c; g.beginPath(); g.rect(x, y, l, h); g.fill(); g.stroke(); };

    // L'Arc de Triomphe : un bloc presque carré, sa grande arche, sa corniche et son attique.
    pose(lieux.arc, () => {
      bloc(T.pierre, -17, -3, 34, 3);
      bloc(T.pierre, -15, -26, 30, 23);
      g.fillStyle = T.creux; g.beginPath(); g.moveTo(-6.5, -3); g.lineTo(-6.5, -14); g.arc(0, -14, 6.5, Math.PI, 0); g.lineTo(6.5, -3); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.rect(-12.5, -13, 3.5, 7); g.rect(9, -13, 3.5, 7); g.stroke();
      bloc(T.pierre, -17, -29, 34, 3);
      bloc(T.pierre, -15, -36, 30, 7);
      g.fillStyle = T.creux; for (let n = -2; n <= 2; n++) { g.beginPath(); g.arc(n * 5.5, -32.5, 1, 0, TAU); g.fill(); }
      bloc(T.pierre, -16, -38, 32, 2);
    });

    // Le Louvre : le palais et ses pavillons, la pyramide de verre devant.
    pose(lieux.louvre, () => {
      const toit = (x, l, bas, h) => { g.fillStyle = T.toit; g.beginPath(); g.moveTo(x - l, bas); g.quadraticCurveTo(x - l * 0.8, bas - h, x, bas - h); g.quadraticCurveTo(x + l * 0.8, bas - h, x + l, bas); g.closePath(); g.fill(); g.stroke(); };
      bloc(T.pierre, -25, -15, 50, 11);
      toit(-21.5, 4.5, -18, 5); bloc(T.pierre, -26, -18, 9, 14);
      toit(21.5, 4.5, -18, 5); bloc(T.pierre, 17, -18, 9, 14);
      toit(0, 6.5, -21, 8); bloc(T.pierre, -6.5, -21, 13, 17);
      g.fillStyle = T.creux; for (let x = -15; x <= 15; x += 3.4) if (Math.abs(x) > 7.5) g.fillRect(x - 0.7, -12, 1.4, 4.5);
      g.fillStyle = T.verre; g.beginPath(); g.moveTo(-12, 0); g.lineTo(0, -15); g.lineTo(12, 0); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 0.7; g.beginPath(); g.moveTo(0, -15); g.lineTo(-4, 0); g.moveTo(0, -15); g.lineTo(4, 0); g.moveTo(-4, -5); g.lineTo(4, -5); g.moveTo(-8, 0); g.lineTo(-4, -5); g.moveTo(8, 0); g.lineTo(4, -5); g.moveTo(-2, -10); g.lineTo(2, -10); g.stroke();
    });

    // Notre-Dame : deux tours carrées, la rosace, trois portails et la flèche derrière.
    pose(lieux.dame, () => {
      g.fillStyle = T.toit; g.beginPath(); g.moveTo(-2.2, -24); g.lineTo(0, -47); g.lineTo(2.2, -24); g.closePath(); g.fill(); g.stroke();
      bloc(T.pierre, -13, -36, 9.5, 16); bloc(T.pierre, 3.5, -36, 9.5, 16);
      g.fillStyle = T.creux; for (const x of [-10.6, -7.4, 5.9, 9.1]) g.fillRect(x - 0.8, -33.5, 1.6, 9);
      bloc(T.pierre, -13, -20, 26, 20);
      g.beginPath(); g.moveTo(-13, -16.5); g.lineTo(13, -16.5); g.stroke();
      g.fillStyle = T.verre; g.beginPath(); g.arc(0, -11.5, 3.8, 0, TAU); g.fill(); g.stroke();
      g.lineWidth = 0.6; g.beginPath(); g.moveTo(-3.8, -11.5); g.lineTo(3.8, -11.5); g.moveTo(0, -15.3); g.lineTo(0, -7.7); g.stroke();
      g.fillStyle = T.creux; for (const x of [-8.3, 0, 8.3]) { g.beginPath(); g.moveTo(x - 2.5, 0); g.lineTo(x - 2.5, -3.5); g.quadraticCurveTo(x, -8.5, x + 2.5, -3.5); g.lineTo(x + 2.5, 0); g.closePath(); g.fill(); }
    });

    dessinerTour(g, lumiere);
    // Le nom de la Seine, couché dans le sens du fleuve.
    const xs = geo(2.3105, 48.86).x, a = Math.atan2(lieux.ySeine(xs + 8) - lieux.ySeine(xs - 8), 16);
    g.save(); g.translate(xs, lieux.ySeine(xs)); g.rotate(a);
    g.font = 'italic 600 ' + Math.round(10.5 * taille) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = jour ? '#2E6FA8' : (lumiere ? '#CFE0FF' : '#3A4F92'); g.fillText('La Seine', 0, 0);
    g.restore();
  }

  /** Les noms des monuments, écrits à chaque image par-dessus les voitures et les bateaux, pour rester lisibles. */
  function dessinerNoms() {
    if (!lieux) return;
    const T = teintes(false), u = taille * 1.05;
    ctx.font = '600 ' + Math.round(11 * taille) + 'px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 3;
    const nom = (t, x, y, cote) => { ctx.textAlign = cote; ctx.strokeStyle = T.halo; ctx.strokeText(t, x, y); ctx.fillStyle = T.nom; ctx.fillText(t, x, y); };
    nom('Arc de Triomphe', lieux.arc.x + 22 * u, lieux.arc.y - 30 * u, 'left');
    nom('Louvre', lieux.louvre.x, lieux.louvre.y - 33 * u, 'center');
    nom('Notre-Dame', lieux.dame.x - 17 * u, lieux.dame.y - 14 * u, 'right');
    nom('Tour Eiffel', tour.x + 0.2 * tour.h, tour.y - 0.3 * tour.h, 'left');
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }

  /** La tour Eiffel : une silhouette pleine, ses quatre pieds, son arche, ses deux étages et son sommet. */
  function dessinerTour(g, lumiere) {
    const { x, y, h } = tour, T = teintes(lumiere);
    g.save();
    g.translate(x, y); g.scale(h, h);
    g.lineCap = g.lineJoin = 'round';
    g.fillStyle = T.ombre; g.beginPath(); g.ellipse(0.04, 0.012, 0.36, 0.06, 0, 0, TAU); g.fill();
    g.fillStyle = T.fer; g.strokeStyle = T.trait; g.lineWidth = 0.011;
    g.beginPath();
    g.moveTo(-0.25, 0); g.quadraticCurveTo(-0.075, -0.36, -0.018, -0.93); g.lineTo(0.018, -0.93);
    g.quadraticCurveTo(0.075, -0.36, 0.25, 0); g.lineTo(0.15, 0); g.quadraticCurveTo(0, -0.3, -0.15, 0); g.closePath();
    g.fill(); g.stroke();
    g.beginPath(); g.rect(-0.175, -0.245, 0.35, 0.032); g.rect(-0.095, -0.49, 0.19, 0.028); g.rect(-0.032, -0.955, 0.064, 0.034); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(0, -0.955); g.lineTo(0, -1.07); g.lineWidth = 0.022; g.stroke();
    // Le treillis : quelques croisillons, pour qu'on lise du fer et pas un triangle plein.
    g.strokeStyle = jour ? 'rgba(255,247,230,.75)' : (lumiere ? 'rgba(122,78,0,.7)' : 'rgba(10,15,30,.8)'); g.lineWidth = 0.014;
    g.beginPath();
    for (const s of [-1, 1]) {
      g.moveTo(s * 0.12, -0.27); g.lineTo(s * -0.05, -0.47); g.moveTo(s * 0.055, -0.53); g.lineTo(s * -0.025, -0.72);
      g.moveTo(s * 0.03, -0.74); g.lineTo(s * -0.015, -0.9); g.moveTo(s * 0.225, -0.03); g.lineTo(s * 0.15, -0.2); g.moveTo(s * 0.165, -0.03); g.lineTo(s * 0.175, -0.2);
    }
    g.stroke();
    g.restore();
  }

  // ---------- Les lettres ----------

  /** Coupe le titre en lettres mobiles ; les lecteurs d'écran gardent la phrase entière. */
  function couperTitre() {
    const h1 = document.getElementById('titre');
    const phrase = h1.textContent;
    const morceau = (noeud) => {
      [...noeud.childNodes].forEach((n) => {
        if (n.nodeType !== 3) { morceau(n); return; }
        const f = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach((mot) => {
          if (!mot.trim()) { f.append(mot); return; }
          const m = document.createElement('span');
          m.style.whiteSpace = 'nowrap';
          [...mot].forEach((l) => {
            const s = document.createElement('span');
            s.className = 'objet'; s.textContent = l;
            m.append(s);
          });
          f.append(m);
        });
        n.replaceWith(f);
      });
    };
    const visuel = document.createElement('span');
    visuel.setAttribute('aria-hidden', 'true');
    visuel.append(...h1.childNodes);
    morceau(visuel);
    const lu = document.createElement('span');
    lu.textContent = phrase;
    lu.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
    h1.append(lu, visuel);
  }
  couperTitre();
  const versLettres = () => [...document.querySelectorAll('.objet')].map((el) => (
    { el, bx: 0, by: 0, rayon: 0, x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, bouge: false }
  ));
  let lettres = versLettres(); // CLIENT : le titre change à chaque étape

  let zones = [];
  function mesurerLettres() {
    lettres.forEach((o) => { o.el.style.transform = ''; o.x = o.y = o.a = o.vx = o.vy = o.va = 0; });
    lettres.forEach((o) => {
      const b = o.el.getBoundingClientRect();
      o.bx = b.left + b.width / 2;
      o.by = b.top + b.height / 2;
      o.rayon = Math.min(42, Math.max(b.width, b.height * 0.5) / 2); // CLIENT : une plaque large ne part pas de trop loin
    });
    // Textes et boutons : aucun client ne se pose dessus
    zones = [...document.querySelectorAll('main > *')].map((el) => el.getBoundingClientRect());
  }

  function bougerLettres(dt) {
    const pousse = 21 * taille;
    for (const o of lettres) {
      const dx = o.bx + o.x - auto.x, dy = o.by + o.y - auto.y;
      const d = Math.hypot(dx, dy) || 1, mini = o.rayon + pousse;
      if (d < mini) {
        const f = (mini - d) * 260 + auto.v * 3;
        o.vx += dx / d * f * dt; o.vy += dy / d * f * dt;
        o.va += (dx > 0 ? 1 : -1) * auto.v * 0.05 * dt;
        o.bouge = true;
      }
      if (!o.bouge) continue;
      const frein = Math.exp(-6 * dt);
      o.vx = (o.vx - o.x * 130 * dt) * frein;
      o.vy = (o.vy - o.y * 130 * dt) * frein;
      o.va = (o.va - o.a * 120 * dt) * frein;
      o.x += o.vx * dt; o.y += o.vy * dt; o.a = borne(o.a + o.va * dt, -1.2, 1.2);
      if (Math.abs(o.x) + Math.abs(o.y) < 0.2 && Math.abs(o.vx) + Math.abs(o.vy) < 3 && Math.abs(o.a) < 0.01) {
        o.x = o.y = o.a = o.vx = o.vy = o.va = 0; o.bouge = false;
        o.el.style.transform = '';
      } else {
        o.el.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) rotate(${o.a.toFixed(3)}rad)`;
      }
    }
  }

  // ---------- La voiture ----------

  const auto = { x: 0, y: 0, a: 0, v: 0, roues: 0 };
  const but = { x: 0, y: 0 };
  const touches = new Set();
  let route = [];                 // derniers points, pour la ligne jaune
  let dernierGeste = -1e9;        // moment de la dernière commande du visiteur
  let clients = [], ondes = [], etincelles = [];
  let scintille = 0, temps = 0, pause = false;
  // CLIENT : lien avec le parcours (défini dans client.js, chargé avant ce fichier)
  const parcours = window.__parcours;
  let fixes = [], toutAllume = false;
  let trace = null;   // le trajet que la voiture est en train de tracer (K8)
  // CLIENT (K11) : la vraie carte du trajet, qui recouvre l'illustration le temps du prix.
  // { plan, sombre, allumee, fondu (0 à 1), cible (1 : elle arrive, 0 : elle repart) }
  let vraie = null;
  const libererVraie = () => { if (vraie) for (const t of [vraie.sombre, vraie.allumee]) t.width = t.height = 0; vraie = null; };
  /** La vraie carte, dans les couleurs de la page : éteinte, ou allumée (ce que les phares révèlent). */
  function dessinerCarte(plan, lumiere) {
    const t = nouvelleToile(L * ech, H * ech), g = t.getContext('2d');
    g.scale(ech, ech);
    // Le jaune vif est gardé pour le trajet : même éclairées, les rues restent bleues la nuit et sable le jour.
    const c = jour
      ? (lumiere ? { fond: '#FFFDF6', eau: '#7FC3EE', rues: ['#E9B768', '#EFCB8E', '#F3D9AE', '#F7E6C8', '#F7E6C8'] } : { fond: '#FFFAF0', eau: '#A9D3EE', rues: ['#E3B873', '#E2CBA2', '#EAD9BF', '#F0E3CC', '#F0E3CC'] })
      : (lumiere ? { fond: '#16204A', eau: '#2A5BD0', rues: ['#9DB0F5', '#6F86D6', '#4660B4', '#34478C', '#34478C'] } : { fond: '#0B1124', eau: '#16296A', rues: ['#3A4C8E', '#2A3970', '#1F2B58', '#182247', '#182247'] });
    g.fillStyle = c.fond; g.fillRect(0, 0, L, H);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const tirer = (lignes, couleur, epaisseur) => {
      g.strokeStyle = couleur; g.lineWidth = epaisseur; g.beginPath();
      for (const p of lignes) { g.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) g.lineTo(p[k], p[k + 1]); }
      g.stroke();
    };
    // De près, tout est plus large ; de loin, les traits restent fins pour ne pas noyer la carte.
    const z = borne(Math.sqrt(18 / plan.metres), 0.55, 2.2) * taille;
    tirer(plan.eau, c.eau, borne(110 / plan.metres, 3, 26));
    // Des plus petites rues aux plus grandes, pour que les grandes passent dessus.
    for (const k of [4, 3, 2, 1, 0]) tirer(plan.rues[k], c.rues[k], [4.2, 3.2, 2.3, 1.5, 1.3][k] * z);
    return t;
  }
  /** Le point du chemin à la distance `s` de son début. */
  function surChemin(s) {
    const c = trace.chemin, cu = trace.cumul;
    let k = trace.i;
    while (k < c.length - 2 && cu[k + 1] < s) k++;
    const l = cu[k + 1] - cu[k] || 1, t = borne((s - cu[k]) / l, 0, 1);
    return { x: c[k].x + (c[k + 1].x - c[k].x) * t, y: c[k].y + (c[k + 1].y - c[k].y) * t, k };
  }
  let salut = 0;      // secondes d'appels de phares qui restent
  window.__ville = {
    auto,
    /** La voiture prend la couleur et la forme de celle du chauffeur (couleur en clair, catégorie de la fiche). */
    peindre,
    /** La robe de la voiture (couleur de la caisse, foncée ou non, bande) : les mini-jeux dessinent la même. */
    robe: () => robe,
    /** Allume ou éteint le quartier d'un avis. */
    /** `neuf` : le quartier attend la voiture ; à son passage, il éclate en étincelles (voir `feterQuartiers`). */
    lumiere(id, x, y, oui) { fixes = fixes.filter((f) => f.id !== id); if (oui) { fixes.push({ id, x, y, r: 20, neuf: true }); ondes.push({ x, y, t: 0.35 }); } },
    // La classe « allumee » pose un voile sombre derrière le titre : sur la ville claire, il resterait peu lisible.
    toutAllumer() { toutAllume = true; document.body.classList.add('allumee'); },
    eteindre() { fixes = []; toutAllume = false; clients = []; trace = null; if (vraie) vraie.cible = 0; document.body.classList.remove('allumee'); },
    oterPoint() { clients = []; },
    aller(x, y) { but.x = x; but.y = y; dernierGeste = temps; },
    /**
     * Le prix arrive comme un moment (K8) : la voiture part de `a` et trace le trajet jusqu'à `b` en
     * pointillés ; à l'arrivée, `b` s'allume et `arrive` est appelée, une seule fois. Sans arguments : tout s'efface.
     */
    tracer(a, b, arrive, chemin) {
      trace = a && b ? { a, b, part: 0, arrive, parti: false } : null;
      // Sur la vraie carte (K11), la voiture suit le chemin, point après point, au lieu d'aller tout droit.
      if (trace && chemin && chemin.length > 1) {
        const cumul = [0];
        for (let k = 1; k < chemin.length; k++) cumul.push(cumul[k - 1] + Math.hypot(chemin[k].x - chemin[k - 1].x, chemin[k].y - chemin[k - 1].y));
        Object.assign(trace, { chemin, cumul, total: cumul[cumul.length - 1] || 1, s: 0, i: 0 });
      }
      if (!trace && vraie) vraie.cible = 0;   // plus de trajet : la vraie carte repart
      fixes = fixes.filter((f) => f.id !== 'arrivee');   // l'arrivée d'un trajet précédent s'éteint
      if (trace) { but.x = a.x; but.y = a.y; dernierGeste = temps; }
    },
    /**
     * La vraie carte du trajet (K11). `plan` vient de `__carte.plan` : rues, fleuves et chemin déjà placés
     * à l'écran. Elle arrive en fondu par-dessus l'illustration ; `null` la fait repartir de la même façon.
     */
    carte(plan) {
      if (!plan) { if (vraie) vraie.cible = 0; return; }
      libererVraie();
      vraie = { plan, sombre: dessinerCarte(plan, false), allumee: dessinerCarte(plan, true), fondu: calme.matches ? 1 : 0, cible: 1 };
    },
    /** Le moment du prix a été écourté : le chemin se montre en entier. */
    boucler() { if (trace) { trace.part = 1; if (trace.chemin) trace.s = trace.total; } },
    /** Deux appels de phares : la réservation vient d'être finalisée. */
    saluer() { salut = calme.matches ? 0 : 1.1; ondes.push({ x: auto.x, y: auto.y, t: 0.2 }); },
    /** Passe la ville en mode jour (true) ou nuit (false) : mêmes rues, redessinées dans les autres couleurs. */
    mode(clair) {
      if (clair === jour) return;
      jour = clair; OR = jour ? '160,92,0' : '255,196,84';
      // Safari iPhone limite la mémoire des toiles : vider les anciennes avant d'en créer
      for (const t of [sombre, allumee]) if (t) t.width = t.height = 0;
      sombre = dessinerVille(false); allumee = dessinerVille(true);
      if (vraie) { const { plan, fondu, cible } = vraie; libererVraie(); vraie = { plan, sombre: dessinerCarte(plan, false), allumee: dessinerCarte(plan, true), fondu, cible }; }
      if (pause) dessiner(0);   // animation en pause (touche Échap) : on montre quand même les nouvelles couleurs
    },
    /**
     * Nouveau titre (une partie blanche, une partie jaune), puis on remesure tout ce que la voiture
     * peut bousculer. Les textes sont posés comme du texte, jamais comme du code : un nom de chauffeur
     * ou un prénom de client ne peut rien injecter dans la page. Sans texte : on remesure seulement.
     */
    titre(blanc, jaune) {
      if (blanc != null) {
        const h1 = document.getElementById('titre'), j = document.createElement('span');
        j.className = 'jaune'; j.textContent = jaune ?? '';
        h1.replaceChildren(document.createTextNode(blanc + ' '), j);
        couperTitre();
      }
      lettres.forEach((o) => { o.el.style.transform = ''; });
      lettres = versLettres(); mesurerLettres();
      // Le titre a changé de hauteur (prénom long, petit écran) : Paris se replace juste dessous, jamais sous les lettres.
      if (placerParis(true)) {
        poserTour();
        for (const t of [sombre, allumee]) if (t) t.width = t.height = 0;
        sombre = dessinerVille(false); allumee = dessinerVille(true);
      }
    },
  };

  // CLIENT : la voiture ne reste pas garée dans le titre (demande de Sam, 26/12). Elle y passe, bouscule
  // les lettres, puis, une fois arrêtée dessus sans doigt ni trajet à suivre, elle revient au centre de la
  // ville encore visible : la phrase se remet en place et reste lisible.
  let doigtPose = false, arretTitre = 0;
  function sortirDuTitre(dt) {
    // Pas pendant le choix des avis : en repartant, la voiture pourrait cocher une plaque sans que le client le veuille.
    if (doigtPose || touches.size || trace || calme.matches || parcours.choisit() || Math.hypot(but.x - auto.x, but.y - auto.y) > 30) { arretTitre = 0; return; }
    const t = document.getElementById('titre').getBoundingClientRect();
    if (auto.x < t.left - 20 || auto.x > t.right + 20 || auto.y < t.top - 20 || auto.y > t.bottom + 20) { arretTitre = 0; return; }
    arretTitre += dt;
    if (arretTitre < 0.35) return;
    arretTitre = 0;
    const haut = document.querySelector('main').getBoundingClientRect().bottom, feuille = document.getElementById('fiche');
    const bas = feuille && feuille.classList.contains('ouverte') ? feuille.getBoundingClientRect().top : H;
    const cadeau = document.getElementById('appat');
    // Le cadeau à gagner occupe la droite de cette bande : la voiture se range alors à gauche.
    but.x = L * (cadeau && !cadeau.hidden ? 0.24 : 0.5);
    but.y = borne(bas - haut > 70 ? (haut + bas) / 2 : haut + 34, 20, H - 20);
    // Elle se range place de la Concorde quand on la voit : un endroit libre, loin des monuments et de leurs noms.
    const place = lieux && lieux.concorde;
    if (place && place.y > haut + 24 && place.y < bas - 40) { but.x = place.x; but.y = place.y; }
  }

  function conduire(dt) {
    const joue = temps - dernierGeste < 3; // CLIENT : 3 secondes
    if (touches.size) {
      const dx = (touches.has('ArrowRight') ? 1 : 0) - (touches.has('ArrowLeft') ? 1 : 0);
      const dy = (touches.has('ArrowDown') ? 1 : 0) - (touches.has('ArrowUp') ? 1 : 0);
      but.x = borne(auto.x + dx * 170, 20, L - 20);
      but.y = borne(auto.y + dy * 170, 20, H - 20);
      dernierGeste = temps;
    } else if (!joue && !calme.matches && clients.length && parcours.seule()) { // CLIENT : pas pendant le choix des avis
      // Personne aux commandes : la voiture va chercher le client le plus proche
      const c = clients.reduce((m, k) => (Math.hypot(k.x - auto.x, k.y - auto.y) < Math.hypot(m.x - auto.x, m.y - auto.y) ? k : m));
      but.x = c.x; but.y = c.y;
    }
    sortirDuTitre(dt);
    const dx = but.x - auto.x, dy = but.y - auto.y, d = Math.hypot(dx, dy);
    let ecart = 0, voulue = 0;
    if (d > 12) {
      ecart = Math.atan2(dy, dx) - auto.a;
      ecart = Math.atan2(Math.sin(ecart), Math.cos(ecart));
      const maxi = (joue ? 620 : 230) * (0.75 + taille * 0.25);
      voulue = Math.min(maxi, d * 3.4) * Math.max(0.28, Math.cos(ecart));
    }
    auto.v += (voulue - auto.v) * (1 - Math.exp(-5 * dt));
    if (d > 12) auto.a += borne(ecart * 7, -5.5, 5.5) * dt * borne(auto.v / 60, 0.25, 1);
    auto.roues += (borne(ecart, -0.5, 0.5) - auto.roues) * (1 - Math.exp(-10 * dt));
    auto.x = borne(auto.x + Math.cos(auto.a) * auto.v * dt, 0, L);
    auto.y = borne(auto.y + Math.sin(auto.a) * auto.v * dt, 0, H);
    if (auto.v > 8) route.push({ x: auto.x, y: auto.y, t: temps });
    while (route.length && temps - route[0].t > 1.3) route.shift();
  }

  // ---------- Les clients ----------

  /** Place un client loin de la voiture, des autres clients et du titre. */
  function nouveauClient() {
    const fixe = parcours.place(); // CLIENT : le parcours décide où est le point
    if (fixe) { clients.push({ ...fixe, ne: temps }); return; }
    const marge = 44;
    let mieux = null, note = -1;
    for (let k = 0; k < 24; k++) {
      const p = { x: marge + Math.random() * (L - marge * 2), y: marge + Math.random() * (H - marge * 2) };
      if (zones.some((z) => p.x > z.left - 26 && p.x < z.right + 26 && p.y > z.top - 26 && p.y < z.bottom + 26)) continue;
      const n = Math.min(Math.hypot(p.x - auto.x, p.y - auto.y), ...clients.map((c) => Math.hypot(c.x - p.x, c.y - p.y)));
      if (n > note) { note = n; mieux = p; }
    }
    if (mieux) clients.push({ ...mieux, ne: temps });
  }

  /** CLIENT : la voiture atteint un quartier qui vient de s'allumer : une onde et des étincelles, une seule fois. */
  function feterQuartiers() {
    const portee = 46 * taille;
    for (const f of fixes) {
      if (!f.neuf || Math.hypot(f.x - auto.x, f.y - auto.y) > portee) continue;
      f.neuf = false;
      ondes.push({ x: f.x, y: f.y, t: 0 });
      scintille = Math.max(scintille, 1.2);
      if (!calme.matches) for (let k = 0; k < 16; k++) {
        const a = Math.random() * TAU, v = 60 + Math.random() * 200;
        etincelles.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, r: 1.4 + Math.random() * 2 });
      }
    }
  }

  /** CLIENT (K8) : la voiture rejoint le départ, puis roule jusqu'à l'arrivée ; le trait la suit. */
  function suivreTrace() {
    if (!trace) return;
    const { a, b } = trace, long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    if (!trace.parti) {
      // Au départ (ou tout près) : on part pour l'arrivée.
      if (Math.hypot(a.x - auto.x, a.y - auto.y) < 26 * taille) { trace.parti = true; but.x = b.x; but.y = b.y; ondes.push({ x: a.x, y: a.y, t: 0.4 }); }
      dernierGeste = temps;
      return;
    }
    if (trace.chemin) {
      // Sur la vraie carte : où en est la voiture le long du chemin (elle ne recule jamais), et le point
      // qu'elle vise, un peu plus loin devant elle.
      const c = trace.chemin, cu = trace.cumul;
      let mieux = Infinity, ou = trace.s, rang = trace.i;
      for (let k = trace.i; k < c.length - 1 && cu[k] <= trace.s + 90 * taille; k++) {
        const dx = c[k + 1].x - c[k].x, dy = c[k + 1].y - c[k].y, l2 = dx * dx + dy * dy || 1;
        const t = borne(((auto.x - c[k].x) * dx + (auto.y - c[k].y) * dy) / l2, 0, 1);
        const d = Math.hypot(c[k].x + dx * t - auto.x, c[k].y + dy * t - auto.y);
        if (d < mieux) { mieux = d; ou = cu[k] + Math.sqrt(l2) * t; rang = k; }
      }
      if (ou > trace.s) { trace.s = ou; trace.i = rang; }
      const devant = surChemin(Math.min(trace.total, trace.s + 64 * taille));
      // Une fois arrivée, la voiture est rendue : le doigt du client et la feuille peuvent de nouveau la déplacer.
      if (trace.arrive) { but.x = devant.x; but.y = devant.y; }
      trace.part = Math.max(trace.part, trace.s / trace.total);
    } else {
      // La part du trajet déjà faite : la position de la voiture, ramenée sur la ligne droite.
      const part = ((auto.x - a.x) * (b.x - a.x) + (auto.y - a.y) * (b.y - a.y)) / (long * long);
      trace.part = Math.max(trace.part, borne(part, 0, 1));
    }
    if (trace.arrive) dernierGeste = temps;   // personne ne reprend la main avant l'arrivée
    if (trace.arrive && Math.hypot(b.x - auto.x, b.y - auto.y) < 30 * taille) {
      const suite = trace.arrive; trace.arrive = null; trace.part = 1; if (trace.chemin) trace.s = trace.total;
      fixes.push({ id: 'arrivee', x: b.x, y: b.y, r: 20, neuf: false });
      ondes.push({ x: b.x, y: b.y, t: 0 }); scintille = Math.max(scintille, 1.2);
      if (!calme.matches) for (let k = 0; k < 18; k++) {
        const an = Math.random() * TAU, v = 60 + Math.random() * 210;
        etincelles.push({ x: b.x, y: b.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v, t: 0, r: 1.4 + Math.random() * 2 });
      }
      suite();
    }
  }

  function prendreClients() {
    feterQuartiers();
    const portee = 32 * taille;
    clients = clients.filter((c) => {
      if (Math.hypot(c.x - auto.x, c.y - auto.y) > portee) return true;
      ondes.push({ x: c.x, y: c.y, t: 0 });
      scintille = 1.6;
      but.x = auto.x; but.y = auto.y; parcours.arrive(c); // CLIENT : la voiture s'arrête, la suite s'ouvre
      if (!calme.matches) for (let k = 0; k < 22; k++) {
        const a = Math.random() * TAU, v = 70 + Math.random() * 230;
        etincelles.push({ x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, r: 1.4 + Math.random() * 2.2 });
      }
      return false;
    });
    while (clients.length < (parcours.attend(auto) ? 1 : 0)) { // CLIENT : un seul point, l'étape en cours
      const avant = clients.length;
      nouveauClient();
      if (clients.length === avant) break;
    }
  }

  // ---------- L'image ----------

  let reste = 0;
  function eclairer(dt) {
    const m = masque.getContext('2d');
    // La ville s'éteint doucement derrière la voiture
    m.globalCompositeOperation = 'destination-out';
    // Par paliers fixes : un effacement trop faible à chaque image ne s'éteindrait jamais tout à fait
    reste += dt;
    while (reste >= 0.09) {
      reste -= 0.09;
      m.fillStyle = 'rgba(0,0,0,.07)';
      m.fillRect(0, 0, masque.width, masque.height);
    }
    m.globalCompositeOperation = 'source-over';
    m.save();
    m.scale(MASQUE, MASQUE);
    const rond = (x, y, r, force) => {
      const d = m.createRadialGradient(x, y, 0, x, y, r);
      d.addColorStop(0, `rgba(255,255,255,${force})`); d.addColorStop(1, 'rgba(255,255,255,0)');
      m.fillStyle = d; m.fillRect(x - r, y - r, r * 2, r * 2);
    };
    // Les phares : allumés la nuit ; de jour, seulement le temps d'un appel de phares (deux éclats).
    const eclat = salut > 0 && (salut > 0.75 || (salut < 0.5 && salut > 0.15));
    const phares = jour ? eclat : !(salut > 0 && !eclat);
    if (phares) rond(auto.x, auto.y, 95 * taille, eclat ? 0.7 : 0.35);
    // CLIENT : les quartiers des avis choisis restent allumés
    for (const f of fixes) { f.r += (150 - f.r) * 0.05; rond(f.x, f.y, f.r * taille, 0.2); }
    if (toutAllume) { m.fillStyle = 'rgba(255,255,255,.1)'; m.fillRect(0, 0, L, H); }
    // Le faisceau des phares
    const p = (eclat ? 380 : 290) * taille;
    m.translate(auto.x, auto.y); m.rotate(auto.a);
    const f = m.createRadialGradient(0, 0, 10, 0, 0, p);
    f.addColorStop(0, 'rgba(255,255,255,.6)'); f.addColorStop(1, 'rgba(255,255,255,0)');
    m.fillStyle = f;
    if (phares) for (const o of [0.46, 0.34, 0.2]) {
      m.beginPath(); m.moveTo(0, 0); m.arc(0, 0, p, -o, o); m.closePath(); m.fill();
    }
    m.restore();
    m.save(); m.scale(MASQUE, MASQUE);
    for (const o of ondes) rond(o.x, o.y, (60 + o.t * 420) * taille, 0.5 * (1 - o.t));
    m.restore();
  }

  // ---------- La voiture du chauffeur : sa couleur et sa forme (K16) ----------
  // Le client reconnaît la voiture qui viendra le chercher. Liste des formes identique aux catégories de la fiche.
  const FORMES = {
    berline: { l: 52, h: 24, r: 8, toit: [-12, 15] },
    break: { l: 54, h: 24, r: 7, toit: [-17, 20] },
    suv: { l: 54, h: 26, r: 7, toit: [-14, 18] },
    van: { l: 58, h: 27, r: 5, toit: [-19, 27] },
  };
  // La couleur est écrite librement par le chauffeur (« Noire », « Blanche », « Gris anthracite ») : on y cherche
  // un mot connu, masculin ou féminin, singulier ou pluriel. Le premier trouvé gagne, du plus précis au plus général.
  // Rien de reconnu : la voiture blanche à bande bleue.
  const TEINTES = [
    ['anthracites?', '#3B3F4A'], ['bordeaux', '#7A1F2B'], ['marines?', '#1B2A5C'], ['noire?s?|black', '#23262F'],
    ['blanc(he)?s?', '#F4F6FF'], ['argent(ee?)?s?', '#C3C9D6'], ['grise?s?', '#7B8290'], ['bleue?s?', '#2557D6'], ['rouges?', '#C0392B'],
    ['verte?s?', '#2E7D4F'], ['beiges?|sables?|champagnes?', '#D9C7A3'], ['marrons?|brune?s?', '#6B4A2F'],
    ['jaunes?|or|doree?s?', '#E0A030'], ['oranges?', '#E07B20'], ['violet(te)?s?', '#6B3FA0'],
  ];
  const ROBE_PAR_DEFAUT = { caisse: '#F4F6FF', toit: '#DCE3FB', fonce: false, bande: true, forme: 'berline' };
  let robe = ROBE_PAR_DEFAUT;
  const enRvb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  /** Mélange une couleur avec du noir (`vers` = 0) ou du blanc (`vers` = 255). */
  const melange = (hex, vers, part) => '#' + enRvb(hex).map((n) => Math.round(n + (vers - n) * part).toString(16).padStart(2, '0')).join('').toUpperCase();
  /** Choisit la peinture d'après les mots du chauffeur. `null` si aucune couleur n'est reconnue. */
  function teinteDe(couleur) {
    const mots = String(couleur ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    // Mot entier seulement : « or » ne doit pas être trouvé dans « bordeaux » ou « orange ».
    const a = (motif) => new RegExp('(^|[^a-z])(' + motif + ')([^a-z]|$)').test(mots);
    const trouve = TEINTES.find(([motif]) => a(motif));
    if (!trouve) return null;
    // « Gris foncé », « bleu nuit », « vert clair » : la teinte s'assombrit ou s'éclaircit.
    if (a('fonce|foncee?s?|sombres?|nuit|minuit')) return melange(trouve[1], 0, 0.45);
    if (a('claire?s?|pale?s?')) return melange(trouve[1], 255, 0.4);
    return trouve[1];
  }
  const luminance = (hex) => { const [r, g, b] = enRvb(hex).map((n) => n / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  /** Une couleur est-elle foncée ? Anthracite, bordeaux et marron le sont : sans liseré clair, ils se perdent dans la nuit. */
  const estFonce = (hex) => luminance(hex) < 0.32;
  function peindre(couleur, forme) {
    const caisse = teinteDe(couleur), f = FORMES[forme] ? forme : 'berline';
    if (!caisse) { robe = { ...ROBE_PAR_DEFAUT, forme: f }; return; }
    const fonce = estFonce(caisse);
    // Le toit : plus clair que la caisse sur une voiture foncée ou colorée, bleuté sur une voiture très claire (sinon il ne se voit pas).
    robe = { caisse, toit: fonce ? melange(caisse, 255, 0.14) : luminance(caisse) > 0.7 ? melange(caisse, 60, 0.12) : melange(caisse, 255, 0.45), fonce, bande: false, forme: f };
  }
  function dessinerVoiture() {
    ctx.save();
    ctx.translate(auto.x, auto.y); ctx.rotate(auto.a); ctx.scale(taille, taille);
    // Lumière des phares, juste devant
    const f = ctx.createLinearGradient(20, 0, 130, 0);
    f.addColorStop(0, 'rgba(255,232,180,.34)'); f.addColorStop(1, 'rgba(255,232,180,0)');
    ctx.fillStyle = f;
    // De jour, les phares sont éteints (sauf pendant un appel de phares).
    const eclat = salut > 0 && (salut > 0.75 || (salut < 0.5 && salut > 0.15));
    if (jour ? eclat : !(salut > 0 && !eclat)) { ctx.beginPath(); ctx.moveTo(20, -9); ctx.lineTo(130, -46); ctx.lineTo(130, 46); ctx.lineTo(20, 9); ctx.fill(); }
    const boite = (x, y, l, h, r, c) => {
      ctx.fillStyle = c; ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, l, h, r); else ctx.rect(x, y, l, h);
      ctx.fill();
    };
    // La forme suit la catégorie du chauffeur : `l` et `h` la caisse, `r` ses coins, `toit` le début et la longueur du toit.
    const F = FORMES[robe.forme] ?? FORMES.berline, d = F.l / 2, m = F.h / 2;
    boite(-d - 1, -m - 1.5, F.l + 3, F.h + 5, F.r + 1, 'rgba(0,0,0,.4)');
    for (const [x, y, braque] of [[d - 12, -m + 0.5, 1], [d - 12, m - 0.5, 1], [-d + 11, -m + 0.5, 0], [-d + 11, m - 0.5, 0]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(braque * auto.roues);
      boite(-5, -2.5, 10, 5, 2, '#05070F'); ctx.restore();
    }
    // Une carrosserie foncée garde un liseré clair : sans lui, elle disparaît dans la ville de nuit.
    if (robe.fonce) boite(-d - 1.2, -m - 1.2, F.l + 2.4, F.h + 2.4, F.r + 1, jour ? '#0A0F1E' : '#C9D2F2');
    boite(-d, -m, F.l, F.h, F.r, robe.caisse);
    // Sans couleur connue, la voiture garde la bande bleue de ZoniGo.
    if (robe.bande) boite(-d, -2.2, F.l, 4.4, 0, '#2557D6');
    const vitre = robe.fonce ? '#7C8DBD' : '#141C38', v = m - 2.6;
    boite(F.toit[0] + F.toit[1], -v - 0.4, 9, 2 * v + 0.8, 4, vitre);        // le pare-brise
    boite(F.toit[0] - 7, -v, 6, 2 * v, 3, vitre);                             // la lunette arrière
    boite(F.toit[0], -v, F.toit[1], 2 * v, 3.5, robe.toit);
    boite(F.toit[0] + F.toit[1] / 2 - 2.5, -5, 5, 10, 2, '#FFC454');          // le repère jaune sur le toit, signature de la page
    boite(d - 4, -m + 2, 4, 5, 2, '#FFE9B8'); boite(d - 4, m - 7, 4, 5, 2, '#FFE9B8');
    boite(-d - 0.5, -m + 2, 3, 5, 1.5, '#FF5A5F'); boite(-d - 0.5, m - 7, 3, 5, 1.5, '#FF5A5F');
    ctx.restore();
  }

  function dessiner(dt) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(sombre, 0, 0);
    // Ville allumée, visible seulement là où il y a de la lumière
    const k = calque.getContext('2d');
    k.globalCompositeOperation = 'copy';
    k.drawImage(masque, 0, 0, calque.width, calque.height);
    k.globalCompositeOperation = 'source-in';
    k.drawImage(allumee, 0, 0);
    ctx.drawImage(calque, 0, 0);
    ctx.setTransform(ech, 0, 0, ech, 0, 0);

    // La tour scintille quand un client monte
    if (scintille > 0 || toutAllume) {
      ctx.globalAlpha = toutAllume ? 1 : Math.min(1, scintille);
      dessinerTour(ctx, true);
      ctx.fillStyle = '#FFF6DF';
      if (!calme.matches) for (let i = 0; i < 9; i++) {
        const h = Math.random(), l = 0.26 * (1 - h) ** 2;
        ctx.fillRect(tour.x + (Math.random() * 2 - 1) * l * tour.h, tour.y - h * tour.h, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    dessinerVie(dt);
    // CLIENT (K11) : la vraie carte passe par-dessus l'illustration, en fondu ; les phares l'éclairent pareil.
    if (vraie) {
      vraie.fondu = borne(vraie.fondu + (vraie.cible ? 1 : -1) * (calme.matches ? 1 : dt / 0.7), 0, 1);
      if (!vraie.cible && vraie.fondu <= 0) libererVraie();
      else {
        const f = vraie.fondu;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = f * f * (3 - 2 * f);   // départ et arrivée en douceur
        ctx.drawImage(vraie.sombre, 0, 0);
        k.globalCompositeOperation = 'copy';
        k.drawImage(masque, 0, 0, calque.width, calque.height);
        k.globalCompositeOperation = 'source-in';
        k.drawImage(vraie.allumee, 0, 0);
        ctx.drawImage(calque, 0, 0);
        ctx.globalAlpha = 1;
        ctx.setTransform(ech, 0, 0, ech, 0, 0);
      }
    }

    // CLIENT (K8) : le trajet tracé, en pointillés du départ jusqu'où la voiture est arrivée, et ses deux bouts.
    if (trace) {
      const { a, b, part } = trace, bout = { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
      ctx.lineCap = 'round';
      if (trace.chemin) {
        // Sur la vraie carte : tout le chemin en pointillés discrets, et la partie déjà faite en trait plein.
        const c = trace.chemin, ici = surChemin(trace.s);
        ctx.lineJoin = 'round';
        ctx.setLineDash([0.1, 8 * taille]);
        ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (let n = 1; n < c.length; n++) ctx.lineTo(c[n].x, c[n].y);
        // De jour, le trajet est bleu (celui de la bande de la voiture) : l'orange se confondait avec les
        // grandes routes couleur sable (retour de Sam, 26/12). De nuit, il reste jaune.
        ctx.strokeStyle = jour ? 'rgba(37,87,214,.85)' : `rgba(${OR},.55)`; ctx.lineWidth = (jour ? 3 : 2.5) * taille; ctx.stroke();
        ctx.setLineDash([]);
        const fait = () => { ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (let n = 1; n <= ici.k; n++) ctx.lineTo(c[n].x, c[n].y); ctx.lineTo(ici.x, ici.y); };
        // Un liseré sombre (clair de jour) sous le trait, pour qu'il se détache des rues.
        fait(); ctx.strokeStyle = jour ? 'rgba(255,250,240,.9)' : 'rgba(10,15,30,.75)'; ctx.lineWidth = (jour ? 9.5 : 8) * taille; ctx.stroke();
        fait(); ctx.strokeStyle = jour ? '#2557D6' : '#FFC454'; ctx.lineWidth = (jour ? 5.2 : 4.2) * taille; ctx.stroke();
      } else {
        ctx.setLineDash([0.1, 9 * taille]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(bout.x, bout.y);
        ctx.strokeStyle = jour ? '#2557D6' : `rgb(${OR})`; ctx.lineWidth = 3.5 * taille; ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const [q, plein] of [[a, true], [b, part >= 1]]) {
        ctx.beginPath(); ctx.arc(q.x, q.y, 7 * taille, 0, TAU);
        ctx.fillStyle = plein ? '#FFC454' : jour ? '#FBF5E9' : '#0A0F1E'; ctx.fill();
        ctx.lineWidth = 2.5 * taille; ctx.strokeStyle = plein ? '#0A0F1E' : jour ? '#2557D6' : `rgb(${OR})`; ctx.stroke();
      }
    }

    // La route parcourue
    ctx.lineCap = 'round';
    for (let i = 1; i < route.length; i++) {
      const p = route[i - 1], q = route[i], vie = 1 - (temps - q.t) / 1.3;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      ctx.strokeStyle = `rgba(${OR},${(vie * 0.75).toFixed(3)})`;
      ctx.lineWidth = (1 + vie * 5) * taille; ctx.stroke();
    }

    for (const c of clients) {
      const age = temps - c.ne, pop = borne(age * 3, 0, 1);
      const t = calme.matches ? 0.5 : (age * 0.7) % 1;
      ctx.beginPath(); ctx.arc(c.x, c.y, (8 + t * 26) * taille, 0, TAU);
      ctx.fillStyle = `rgba(255,196,84,${(0.34 * (1 - t) * pop).toFixed(3)})`; ctx.fill();
      ctx.beginPath(); ctx.arc(c.x, c.y, 7.5 * taille * pop, 0, TAU);
      ctx.fillStyle = '#FFC454'; ctx.fill();
      ctx.lineWidth = 2.5 * taille; ctx.strokeStyle = '#0A0F1E'; ctx.stroke();
    }

    ondes = ondes.filter((o) => (o.t += dt * 1.3) < 1);
    for (const o of ondes) {
      ctx.beginPath(); ctx.arc(o.x, o.y, (14 + o.t * 170) * taille, 0, TAU);
      ctx.strokeStyle = `rgba(${OR},${(0.8 * (1 - o.t)).toFixed(3)})`;
      ctx.lineWidth = 3 * (1 - o.t) + 0.5; ctx.stroke();
    }
    etincelles = etincelles.filter((e) => (e.t += dt * 1.5) < 1);
    for (const e of etincelles) {
      e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= Math.exp(-3 * dt); e.vy *= Math.exp(-3 * dt);
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (1 - e.t) * taille + 0.3, 0, TAU);
      ctx.fillStyle = jour ? '#E39A12' : '#FFE1A1'; ctx.fill();
    }
    dessinerVoiture();
  }

  // ---------- Mise en route ----------

  function preparer() {
    const avant = { L, H };
    L = innerWidth; H = innerHeight;
    // Au plus 2 pixels par point, et moins sur un très grand écran, pour rester fluide
    ech = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(3.2e6 / (L * H))));
    taille = borne(Math.min(L, H) / 520, 0.85, 1.35);
    toile.width = Math.round(L * ech); toile.height = Math.round(H * ech);
    // Paris se place sous le titre, la tour Eiffel à sa vraie place sur la rive gauche.
    ZONE.haut = 0; placerParis(); poserTour();
    // Safari iPhone limite la mémoire des toiles : vider les anciennes avant d'en créer
    for (const t of [sombre, allumee, masque, calque]) if (t) t.width = t.height = 0;
    libererVraie();   // la vraie carte était placée pour l'ancienne taille d'écran : elle part, l'illustration reste
    sombre = dessinerVille(false); allumee = dessinerVille(true);
    masque = nouvelleToile(L * MASQUE, H * MASQUE); calque = nouvelleToile(L * ech, H * ech);
    mesurerLettres();
    if (!avant.L) {
      // Départ en bas : la voiture monte tout de suite vers le titre et bouscule les lettres
      auto.x = L * 0.5; auto.y = H * 0.93; auto.a = -Math.PI / 2;
      but.x = L * 0.52; but.y = calme.matches ? auto.y : H * 0.2;
      dernierGeste = calme.matches ? -1e9 : -1.6;
    } else {
      auto.x *= L / avant.L; auto.y *= H / avant.H; but.x = auto.x; but.y = auto.y;
      // La taille de l'écran change pendant la montée d'ouverture (la barre de Safari se replie, sur iPhone) :
      // la voiture continue de monter vers le titre au lieu de rester en bas, cachée sous la feuille.
      // « -1.6 » : personne n'a encore touché la ville depuis l'ouverture.
      if (dernierGeste === -1.6 && temps < 3) { but.x = L * 0.52; but.y = H * 0.2; }
      route = [];
    }
    clients = [];
    prendreClients();
  }

  const viser = (e) => {
    but.x = borne(e.clientX, 14, L - 14); but.y = borne(e.clientY, 14, H - 14);
    dernierGeste = temps;
  };
  toile.addEventListener('pointerdown', (e) => { doigtPose = true; viser(e); ondes.push({ x: e.clientX, y: e.clientY, t: 0.55 }); });
  toile.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) viser(e); });
  addEventListener('keydown', (e) => {
    // Avec Alt, Cmd ou Ctrl, la flèche reste un raccourci du navigateur (page précédente…)
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape') { pause = !pause; if (!pause) lancer(); return; }
    // CLIENT : dans un champ de saisie, les flèches déplacent le curseur, pas la voiture
    if (e.target instanceof HTMLInputElement) return;
    if (e.key.startsWith('Arrow')) { touches.add(e.key); e.preventDefault(); }
  });
  addEventListener('pointerup', () => { doigtPose = false; }); addEventListener('pointercancel', () => { doigtPose = false; });
  addEventListener('keyup', (e) => { if (e.key === 'Meta') touches.clear(); else touches.delete(e.key); });
  addEventListener('blur', () => touches.clear());

  let avantMs = 0;
  function image(ms) {
    if (pause) return;
    const dt = borne((ms - avantMs) / 1000, 0, 0.04);
    avantMs = ms; temps += dt; scintille = Math.max(0, scintille - dt);
    salut = Math.max(0, salut - dt);
    conduire(dt); suivreTrace(); bougerLettres(dt); prendreClients(); eclairer(dt); dessiner(dt);
    boucle = requestAnimationFrame(image);
  }
  // Une seule boucle à la fois, même si Échap est appuyée deux fois de suite
  let boucle = 0;
  const lancer = () => {
    cancelAnimationFrame(boucle);
    boucle = requestAnimationFrame((ms) => { avantMs = ms; image(ms); });
  };

  let attente = 0;
  addEventListener('resize', () => { clearTimeout(attente); attente = setTimeout(preparer, 120); });
  const police = document.fonts ? document.fonts.load('800 60px Jakarta') : Promise.resolve();
  const demarrer = () => { preparer(); lancer(); };
  police.then(demarrer, demarrer);
})();
