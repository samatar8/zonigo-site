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
    // De jour (retour de Sam, 26/12 : « beaucoup moins joli que la nuit ») : une ville de pierre claire sous
    // le soleil, avec ses ombres, ses arbres et ses toits ; elle a ses détails comme la nuit a ses lumières.
    jour: { rue: '#EAD9BF', bloc: '#FFFAF0', toit: '#FBF1DE', ombre: 'rgba(120,90,40,.15)', parc: '#BFE2B0', arbre: '#4E9A5B', arbreClair: '#7CC27F', seine: '#8CC3EE', reflet: 'rgba(255,255,255,.55)', place: '#E9B24A', tour: '#7A6A52', passage: 'rgba(255,255,255,.85)' },
    jourAllume: { rue: '#FFD88F', bloc: '#FFFDF6', toit: '#FFF1CF', ombre: 'rgba(150,96,10,.24)', parc: '#A8DE9C', arbre: '#3F9150', arbreClair: '#79CC7D', seine: '#5FA9EE', reflet: 'rgba(255,255,255,.7)', place: '#F0A020', tour: '#C97F0A', passage: 'rgba(255,255,255,.95)' },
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
      const parc = r() < 0.09;
      const coins = q.map((p) => [mx + (p[0] - mx) * 0.86, my + (p[1] - my) * 0.86]);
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
          const t = (5 + ((k * 7) % 3)) * taille;
          g.fillStyle = C.ombre; g.beginPath(); g.arc(x + 2.5 * taille, y + 3 * taille, t, 0, TAU); g.fill();
          g.fillStyle = C.arbre; g.beginPath(); g.arc(x, y, t, 0, TAU); g.fill();
          g.fillStyle = C.arbreClair; g.beginPath(); g.arc(x - t * 0.28, y - t * 0.3, t * 0.5, 0, TAU); g.fill();
          continue;
        }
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
    // De jour : des reflets de soleil sur l'eau.
    if (C.reflet) {
      g.strokeStyle = C.reflet; g.lineWidth = 1.6 * taille;
      for (let x = 10; x < L; x += 46 * taille) {
        const y = ySeine(x) + (r() - 0.5) * 20 * taille, l = (8 + r() * 12) * taille;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (ySeine(x + l) - ySeine(x))); g.stroke();
      }
    }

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
      plan.avenues.push(a);
      // De jour : un passage piéton au pied de chaque avenue, près de la place.
      if (C.passage) {
        g.save(); g.translate(etoile.x + Math.cos(a) * 40 * taille, etoile.y + Math.sin(a) * 40 * taille); g.rotate(a);
        g.fillStyle = C.passage;
        for (let n = -2; n <= 2; n++) g.fillRect(-3 * taille, n * 2.4 * taille - 0.7 * taille, 6 * taille, 1.4 * taille);
        g.restore();
      }
    }
    avenue(L * 0.86, -20, L * 0.7, H + 20);
    g.beginPath(); g.arc(etoile.x, etoile.y, 24 * taille, 0, TAU); g.fillStyle = rue; g.fill();
    g.beginPath(); g.arc(etoile.x, etoile.y, 11 * taille, 0, TAU);
    g.fillStyle = C.place; g.fill();

    dessinerTour(g, lumiere);
    if (!lumiere) preparerVie(plan, ySeine, etoile);
    return c;
  }

  // ---------- La vie du jour : passants, vélos, bateaux, ombres de nuages ----------
  // Rien de tout cela ne se voit la nuit, où ce sont les lumières qui font vivre la ville.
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
      velos: [0, 3, 5].map((k) => ({ a: plan.avenues[k], p: 0.15 + r() * 0.5, v: 0.04 + r() * 0.03 })),
      bateaux: [{ x: L * 0.2, v: 14 }, { x: L * 0.75, v: -10 }],
      nuages: [{ x: L * 0.1, y: H * 0.3, l: 150, v: 9 }, { x: L * 0.7, y: H * 0.62, l: 190, v: 6 }],
      ySeine, etoile,
    };
  }
  function dessinerVie(dt) {
    if (!vie || !jour) return;
    const bouge = calme.matches ? 0 : dt;
    // Les ombres des nuages glissent lentement sur la ville.
    for (const n of vie.nuages) {
      n.x += n.v * bouge; if (n.x - n.l * taille > L) n.x = -n.l * taille;
      ctx.fillStyle = 'rgba(70,54,24,.07)';
      ctx.beginPath(); ctx.ellipse(n.x, n.y, n.l * taille, n.l * 0.38 * taille, -0.2, 0, TAU); ctx.fill();
    }
    // Les bateaux sur la Seine, avec leur sillage.
    for (const b of vie.bateaux) {
      b.x += b.v * bouge; if (b.x > L + 40) b.x = -40; if (b.x < -40) b.x = L + 40;
      const y = vie.ySeine(b.x), pente = Math.atan2(vie.ySeine(b.x + 6) - y, 6) + (b.v < 0 ? Math.PI : 0);
      ctx.save(); ctx.translate(b.x, y); ctx.rotate(pente); ctx.scale(taille, taille);
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-15, -4); ctx.lineTo(-34, -9); ctx.moveTo(-15, 4); ctx.lineTo(-34, 9); ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#3F4A75'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-15, -5); ctx.lineTo(9, -5); ctx.lineTo(17, 0); ctx.lineTo(9, 5); ctx.lineTo(-15, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#C0392B'; ctx.fillRect(-9, -3, 12, 6);
      ctx.restore();
    }
    // Les vélos vont et viennent sur trois avenues.
    for (const v of vie.velos) {
      v.p += v.v * bouge; if (v.p > 0.95 || v.p < 0.1) v.v = -v.v;
      const d = v.p * Math.min(L, H), x = vie.etoile.x + Math.cos(v.a) * d + Math.sin(v.a) * 4 * taille, y = vie.etoile.y + Math.sin(v.a) * d - Math.cos(v.a) * 4 * taille;
      if (x < -10 || x > L + 10 || y < -10 || y > H + 10) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(v.a + (v.v < 0 ? Math.PI : 0)); ctx.scale(taille, taille);
      ctx.strokeStyle = '#141C38'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(-4, 0, 2.4, 0, TAU); ctx.moveTo(6.4, 0); ctx.arc(4, 0, 2.4, 0, TAU); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke();
      ctx.fillStyle = '#C0392B'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // Les passants marchent le long des immeubles ; ils sursautent quand la voiture les frôle.
    for (const p of vie.passants) {
      p.p += p.v * bouge; if (p.p > 1 || p.p < 0) { p.v = -p.v; p.p = borne(p.p, 0, 1); }
      const x = p.a[0] + (p.b[0] - p.a[0]) * p.p, y = p.a[1] + (p.b[1] - p.a[1]) * p.p;
      if (!calme.matches && p.saut <= 0 && auto.v > 60 && Math.hypot(x - auto.x, y - auto.y) < 34 * taille) p.saut = 0.4;
      p.saut = Math.max(0, p.saut - dt);
      const haut = Math.sin((p.saut / 0.4) * Math.PI) * 6 * taille;
      ctx.fillStyle = 'rgba(70,54,24,.3)'; ctx.beginPath(); ctx.arc(x + 1.5 * taille, y + 2 * taille, 2.4 * taille, 0, TAU); ctx.fill();
      ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(x, y - haut, 2.6 * taille, 0, TAU); ctx.fill();
    }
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
  // CLIENT : le jeu « Allumez Paris ». La ville est découpée en cases ; chaque case où passe la voiture
  // s'allume et reste allumée (`peint` garde cette lumière). `compte` : faux quand la partie est finie.
  // `piste` : le chemin de la voiture, en jaune, qui reste dessiné sur les rues jusqu'à la fin du jeu.
  let jeu = null, peint = null, piste = null;
  const PISTE = 0.5;   // la piste est dessinée à demi-taille : elle est large et douce
  const caseDuJeu = (i, j) => ({ x: (i + 0.5) * L / jeu.cols, y: (j + 0.5) * jeu.bas * H / jeu.rangs });
  function tamponner(x, y, r, force) {
    const p = peint.getContext('2d');
    p.save(); p.scale(MASQUE, MASQUE);
    const d = p.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, `rgba(255,255,255,${force})`); d.addColorStop(1, 'rgba(255,255,255,0)');
    p.fillStyle = d; p.fillRect(x - r, y - r, r * 2, r * 2);
    p.restore();
  }
  /** La voiture allume la case où elle se trouve ; une case neuve fait deux étincelles. */
  function allumerRues() {
    if (!jeu || !peint) return;
    if (auto.v > 8) {
      tamponner(auto.x, auto.y, 44 * taille, 0.35);
      // Le chemin parcouru reste en jaune : c'est lui qui montre, d'un coup d'œil, les rues déjà allumées.
      const g = piste.getContext('2d');
      g.setTransform(ech * PISTE, 0, 0, ech * PISTE, 0, 0);
      g.lineCap = g.lineJoin = 'round'; g.lineWidth = 9 * taille;
      g.strokeStyle = jour ? '#F0A020' : '#FFC454';
      g.beginPath(); g.moveTo(jeu.x ?? auto.x, jeu.y ?? auto.y); g.lineTo(auto.x, auto.y); g.stroke();
    }
    jeu.x = auto.x; jeu.y = auto.y;
    if (!jeu.compte) return;
    const i = Math.floor(auto.x / (L / jeu.cols)), j = Math.floor(auto.y / (jeu.bas * H / jeu.rangs));
    if (i < 0 || i >= jeu.cols || j < 0 || j >= jeu.rangs || jeu.vues[j * jeu.cols + i]) return;
    jeu.vues[j * jeu.cols + i] = 1; jeu.n++;
    if (!calme.matches) for (let k = 0; k < 2; k++) {
      const a = Math.random() * TAU, v = 50 + Math.random() * 120;
      etincelles.push({ x: auto.x, y: auto.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.3, r: 1.2 + Math.random() * 1.6 });
    }
    // À mi-chemin, la tour scintille ; tout allumé, une grande onde part de la voiture.
    if (jeu.n === Math.ceil(jeu.vues.length / 2)) scintille = Math.max(scintille, 2);
    if (jeu.n === jeu.vues.length) { ondes.push({ x: auto.x, y: auto.y, t: 0 }); scintille = 3; }
  }
  window.__ville = {
    auto,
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
    /**
     * Le jeu « Allumez Paris ». `bas` (un nombre) : une partie commence, sur la ville du haut de l'écran
     * jusqu'à cette hauteur. `false` : la partie est finie, la ville reste allumée. `null` : tout s'éteint.
     */
    jeu(bas) {
      if (bas === false) { if (jeu) jeu.compte = false; return; }
      if (peint) { peint.width = peint.height = 0; peint = null; }
      if (piste) { piste.width = piste.height = 0; piste = null; }
      jeu = null;
      if (typeof bas !== 'number') return;
      const cote = 46 * taille, cols = Math.max(3, Math.round(L / cote)), rangs = Math.max(2, Math.round(bas / cote));
      jeu = { cols, rangs, bas: bas / H, vues: new Uint8Array(cols * rangs), n: 0, compte: true };
      peint = nouvelleToile(L * MASQUE, H * MASQUE);
      piste = nouvelleToile(L * ech * PISTE, H * ech * PISTE);
    },
    /** La part de la ville déjà allumée dans la partie en cours, de 0 à 1. */
    part: () => (jeu ? jeu.n / jeu.vues.length : 0),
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
    // CLIENT : les rues allumées pendant le jeu ne s'éteignent pas.
    if (peint) m.drawImage(peint, 0, 0);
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
    // CLIENT : les rues allumées pendant le jeu, en jaune.
    if (piste) { ctx.globalAlpha = 0.8; ctx.drawImage(piste, 0, 0, L, H); ctx.globalAlpha = 1; }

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
        ctx.strokeStyle = `rgba(${OR},.55)`; ctx.lineWidth = 2.5 * taille; ctx.stroke();
        ctx.setLineDash([]);
        const fait = () => { ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (let n = 1; n <= ici.k; n++) ctx.lineTo(c[n].x, c[n].y); ctx.lineTo(ici.x, ici.y); };
        // Un liseré sombre (clair de jour) sous le trait, pour qu'il se détache des rues.
        fait(); ctx.strokeStyle = jour ? 'rgba(255,250,240,.9)' : 'rgba(10,15,30,.75)'; ctx.lineWidth = 8 * taille; ctx.stroke();
        fait(); ctx.strokeStyle = jour ? '#C97A00' : '#FFC454'; ctx.lineWidth = 4.2 * taille; ctx.stroke();
      } else {
        ctx.setLineDash([0.1, 9 * taille]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(bout.x, bout.y);
        ctx.strokeStyle = `rgb(${OR})`; ctx.lineWidth = 3.5 * taille; ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const [q, plein] of [[a, true], [b, part >= 1]]) {
        ctx.beginPath(); ctx.arc(q.x, q.y, 7 * taille, 0, TAU);
        ctx.fillStyle = plein ? '#FFC454' : jour ? '#FBF5E9' : '#0A0F1E'; ctx.fill();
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
    libererVraie();   // la vraie carte était placée pour l'ancienne taille d'écran : elle part, l'illustration reste
    sombre = dessinerVille(false); allumee = dessinerVille(true);
    masque = nouvelleToile(L * MASQUE, H * MASQUE); calque = nouvelleToile(L * ech, H * ech);
    // L'écran change de taille pendant une partie : les cases déjà allumées le restent, à leur nouvelle place.
    if (jeu && peint) {
      peint.width = peint.height = 0; peint = nouvelleToile(L * MASQUE, H * MASQUE);
      piste.width = piste.height = 0; piste = nouvelleToile(L * ech * PISTE, H * ech * PISTE); jeu.x = jeu.y = undefined;
      jeu.vues.forEach((vue, n) => { if (vue) { const c = caseDuJeu(n % jeu.cols, Math.floor(n / jeu.cols)); tamponner(c.x, c.y, 44 * taille, 0.9); } });
    }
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
    conduire(dt); suivreTrace(); allumerRues(); bougerLettres(dt); prendreClients(); eclairer(dt); dessiner(dt);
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
