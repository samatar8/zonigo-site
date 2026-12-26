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
    nuit: { rue: '#121A33', bloc: '#0B1124', parc: '#0D1A22', seine: '#101D42', place: '#1B2546', tour: '#212D57' },
    nuitAllumee: { rue: '#2F4080', bloc: '#16204A', parc: '#17463A', seine: '#2A5BD0', place: '#FFC454', tour: '#FFC454', fenetres: 'rgba(255,196,84,.6)', pointilles: 'rgba(255,214,140,.85)' },
    jour: { rue: '#C3CEEC', bloc: '#EEF1FB', parc: '#CDE6D5', seine: '#A6C2F6', place: '#E9B24A', tour: '#7C88B8' },
    jourAllume: { rue: '#FFE0A3', bloc: '#FFFBF1', parc: '#BFE6C9', seine: '#7FA9F5', place: '#F0A020', tour: '#C97F0A' },
  };
  // Le jaune des ondes et de la route : plus soutenu de jour, pour rester visible sur la ville claire.
  let OR = jour ? '160,92,0' : '255,196,84';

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
    const pas = 74 * taille;
    const C = COULEURS[jour ? (lumiere ? 'jourAllume' : 'jour') : (lumiere ? 'nuitAllumee' : 'nuit')];
    const rue = C.rue;
    g.fillStyle = rue;
    g.fillRect(0, 0, L, H);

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
      const parc = r() < 0.09;
      g.beginPath();
      q.forEach((p, k) => {
        const x = mx + (p[0] - mx) * 0.86, y = my + (p[1] - my) * 0.86;
        if (k) g.lineTo(x, y); else g.moveTo(x, y);
      });
      g.closePath();
      g.fillStyle = parc ? C.parc : C.bloc;
      g.fill();
      // Fenêtres allumées : seulement visibles sous les phares
      const n = 3 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) {
        const x = mx + (r() - 0.5) * pas * 0.5, y = my + (r() - 0.5) * pas * 0.5;
        if (!C.fenetres || parc) continue;
        g.fillStyle = C.fenetres;
        g.fillRect(x, y, 2.2 * taille, 2.2 * taille);
      }
    }

    // La Seine, puis les avenues par-dessus (elles font les ponts)
    const ySeine = (x) => H * 0.8 + Math.sin(x / L * 5.2 + 0.7) * H * 0.055;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    for (let x = -40; x <= L + 40; x += 12) g.lineTo(x, ySeine(x));
    g.lineWidth = 46 * taille; g.strokeStyle = rue; g.stroke();
    g.lineWidth = 36 * taille; g.strokeStyle = C.seine; g.stroke();

    const etoile = { x: L * 0.3, y: H * 0.2 };
    const avenue = (x1, y1, x2, y2) => {
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
      g.lineWidth = 13 * taille; g.strokeStyle = rue; g.stroke();
      if (!C.pointilles) return;
      g.setLineDash([1, 20 * taille]);
      g.lineWidth = 3 * taille; g.strokeStyle = C.pointilles; g.stroke();
      g.setLineDash([]);
    };
    const loin = Math.hypot(L, H);
    for (let k = 0; k < 7; k++) {
      const a = 0.32 + k * TAU / 7;
      avenue(etoile.x, etoile.y, etoile.x + Math.cos(a) * loin, etoile.y + Math.sin(a) * loin);
    }
    avenue(L * 0.86, -20, L * 0.7, H + 20);
    g.beginPath(); g.arc(etoile.x, etoile.y, 24 * taille, 0, TAU); g.fillStyle = rue; g.fill();
    g.beginPath(); g.arc(etoile.x, etoile.y, 11 * taille, 0, TAU);
    g.fillStyle = C.place; g.fill();

    dessinerTour(g, lumiere);
    return c;
  }

  /** La tour Eiffel, dessinée comme sur un plan touristique. */
  function dessinerTour(g, lumiere) {
    const { x, y, h } = tour;
    g.save();
    g.translate(x, y); g.scale(h, h);
    g.strokeStyle = g.fillStyle = COULEURS[jour ? (lumiere ? 'jourAllume' : 'jour') : (lumiere ? 'nuitAllumee' : 'nuit')].tour;
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 0.045;
    g.beginPath();
    g.moveTo(-0.27, 0); g.quadraticCurveTo(-0.07, -0.34, -0.015, -0.94);
    g.moveTo(0.27, 0); g.quadraticCurveTo(0.07, -0.34, 0.015, -0.94);
    g.moveTo(0, -0.92); g.lineTo(0, -1.05);
    g.moveTo(-0.22, -0.2); g.lineTo(0.22, -0.2);
    g.moveTo(-0.12, -0.44); g.lineTo(0.12, -0.44);
    g.moveTo(-0.14, 0); g.quadraticCurveTo(0, -0.24, 0.14, 0);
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
  let salut = 0;      // secondes d'appels de phares qui restent
  window.__ville = {
    auto,
    /** Allume ou éteint le quartier d'un avis. */
    /** `neuf` : le quartier attend la voiture ; à son passage, il éclate en étincelles (voir `feterQuartiers`). */
    lumiere(id, x, y, oui) { fixes = fixes.filter((f) => f.id !== id); if (oui) { fixes.push({ id, x, y, r: 20, neuf: true }); ondes.push({ x, y, t: 0.35 }); } },
    // La classe « allumee » pose un voile sombre derrière le titre : sur la ville claire, il resterait peu lisible.
    toutAllumer() { toutAllume = true; document.body.classList.add('allumee'); },
    eteindre() { fixes = []; toutAllume = false; clients = []; trace = null; document.body.classList.remove('allumee'); },
    oterPoint() { clients = []; },
    aller(x, y) { but.x = x; but.y = y; dernierGeste = temps; },
    /**
     * Le prix arrive comme un moment (K8) : la voiture part de `a` et trace le trajet jusqu'à `b` en
     * pointillés ; à l'arrivée, `b` s'allume et `arrive` est appelée, une seule fois. Sans arguments : tout s'efface.
     */
    tracer(a, b, arrive) {
      trace = a && b ? { a, b, part: 0, arrive, parti: false } : null;
      fixes = fixes.filter((f) => f.id !== 'arrivee');   // l'arrivée d'un trajet précédent s'éteint
      if (trace) { but.x = a.x; but.y = a.y; dernierGeste = temps; }
    },
    /** Deux appels de phares : la réservation vient d'être finalisée. */
    saluer() { salut = calme.matches ? 0 : 1.1; ondes.push({ x: auto.x, y: auto.y, t: 0.2 }); },
    /** Passe la ville en mode jour (true) ou nuit (false) : mêmes rues, redessinées dans les autres couleurs. */
    mode(clair) {
      if (clair === jour) return;
      jour = clair; OR = jour ? '160,92,0' : '255,196,84';
      // Safari iPhone limite la mémoire des toiles : vider les anciennes avant d'en créer
      for (const t of [sombre, allumee]) if (t) t.width = t.height = 0;
      sombre = dessinerVille(false); allumee = dessinerVille(true);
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
    },
  };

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
    // La part du trajet déjà faite : la position de la voiture, ramenée sur la ligne droite.
    const part = ((auto.x - a.x) * (b.x - a.x) + (auto.y - a.y) * (b.y - a.y)) / (long * long);
    trace.part = Math.max(trace.part, borne(part, 0, 1));
    if (trace.arrive) dernierGeste = temps;   // personne ne reprend la main avant l'arrivée
    if (trace.arrive && Math.hypot(b.x - auto.x, b.y - auto.y) < 30 * taille) {
      const suite = trace.arrive; trace.arrive = null; trace.part = 1;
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
    boite(-27, -13.5, 55, 29, 9, 'rgba(0,0,0,.4)');
    for (const [x, y, braque] of [[14, -11.5, 1], [14, 11.5, 1], [-15, -11.5, 0], [-15, 11.5, 0]]) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(braque * auto.roues);
      boite(-5, -2.5, 10, 5, 2, '#05070F'); ctx.restore();
    }
    boite(-26, -12, 52, 24, 8, '#F4F6FF');
    boite(-26, -2.2, 52, 4.4, 0, '#2557D6');
    boite(3, -9.5, 9, 19, 4, '#141C38');
    boite(-19, -9, 6, 18, 3, '#141C38');
    boite(-12, -9, 15, 18, 3.5, '#DCE3FB');
    boite(-7, -5, 5, 10, 2, '#FFC454');
    boite(22, -10, 4, 5, 2, '#FFE9B8'); boite(22, 5, 4, 5, 2, '#FFE9B8');
    boite(-26.5, -10, 3, 5, 1.5, '#FF5A5F'); boite(-26.5, 5, 3, 5, 1.5, '#FF5A5F');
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

    // CLIENT (K8) : le trajet tracé, en pointillés du départ jusqu'où la voiture est arrivée, et ses deux bouts.
    if (trace) {
      const { a, b, part } = trace, bout = { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
      ctx.lineCap = 'round';
      ctx.setLineDash([0.1, 9 * taille]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(bout.x, bout.y);
      ctx.strokeStyle = `rgb(${OR})`; ctx.lineWidth = 3.5 * taille; ctx.stroke();
      ctx.setLineDash([]);
      for (const [q, plein] of [[a, true], [b, part >= 1]]) {
        ctx.beginPath(); ctx.arc(q.x, q.y, 7 * taille, 0, TAU);
        ctx.fillStyle = plein ? '#FFC454' : jour ? '#EEF1FB' : '#0A0F1E'; ctx.fill();
        ctx.lineWidth = 2.5 * taille; ctx.strokeStyle = plein ? '#0A0F1E' : `rgb(${OR})`; ctx.stroke();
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
    // Sur téléphone, la tour va en bas à droite pour ne pas passer sous les boutons
    tour = L < 760 ? { x: L * 0.8, y: H * 0.965, h: 110 * taille } : { x: L * 0.12, y: H * 0.77, h: 125 * taille };
    // Safari iPhone limite la mémoire des toiles : vider les anciennes avant d'en créer
    for (const t of [sombre, allumee, masque, calque]) if (t) t.width = t.height = 0;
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
  toile.addEventListener('pointerdown', (e) => { viser(e); ondes.push({ x: e.clientX, y: e.clientY, t: 0.55 }); });
  toile.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) viser(e); });
  addEventListener('keydown', (e) => {
    // Avec Alt, Cmd ou Ctrl, la flèche reste un raccourci du navigateur (page précédente…)
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape') { pause = !pause; if (!pause) lancer(); return; }
    // CLIENT : dans un champ de saisie, les flèches déplacent le curseur, pas la voiture
    if (e.target instanceof HTMLInputElement) return;
    if (e.key.startsWith('Arrow')) { touches.add(e.key); e.preventDefault(); }
  });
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
