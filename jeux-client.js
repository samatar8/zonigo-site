// Les trois petits jeux de la page du client (choix de Sam, 26/12) : « Chauffeur express », « Dernier
// client » et « Créneau parfait ». Chacun se comprend en une seconde : un geste, un danger, un score.
// Ils se dessinent sur leur propre toile, posée par-dessus la ville. Rien ne part au serveur : le score
// est rendu à client.js, qui garde le record sur le téléphone.
//
// window.__jeux.lancer(nom, toile, { jour, tu, suivre, finir }) démarre un jeu et rend { arreter() }.
//   tu : tutoyer (page d'attente, lue par des chauffeurs) ; sinon « vous » (page du client).
//   suivre({ score, milieu }) : appelé quand un chiffre change (`milieu` : le temps restant ou les essais).
//   finir(score) : appelé une seule fois, à la fin de la partie.
(() => {
  'use strict';
  const NUIT = { fond: '#0B1124', route: '#16204A', trait: '#4660B4', client: '#FFC454', bord: '#0A0F1E', cone: '#FF7A45', mot: '#FFC454', pale: '#B9C3EA', gare: '#34478C', vert: '#2E9E5B', blanc: '#FFFFFF', bande: '#3A62D8', vitre: '#27356B' };
  const JOUR = { fond: '#F3EAD9', route: '#D8CCB6', trait: '#FFFFFF', client: '#E09A1A', bord: '#1B2550', cone: '#D9481C', mot: '#8A5200', pale: '#4A5578', gare: '#9AA6C8', vert: '#2E8E55', blanc: '#FFFFFF', bande: '#3A62D8', vitre: '#27356B' };
  const hasard = (a, b) => a + Math.random() * (b - a);
  const borne = (v, a, b) => Math.max(a, Math.min(b, v));

  /** Un rectangle aux coins ronds, pour les navigateurs qui n'ont pas encore `roundRect`. */
  function rond(g, x, y, l, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.arcTo(x + l, y, x + l, y + h, r); g.arcTo(x + l, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + l, y, r); g.closePath();
  }
  /** La voiture du chauffeur, vue de dessus, le nez vers `angle` (0 = vers le haut). */
  function voiture(g, c, x, y, angle) {
    g.save(); g.translate(x, y); g.rotate(angle);
    rond(g, -15, -25, 30, 50, 10); g.fillStyle = c.client; g.fill();
    // La même voiture que dans la ville : la couleur de celle du chauffeur (K16). Sans couleur connue, blanche à bande bleue.
    const robe = window.__ville?.robe?.() ?? { caisse: c.blanc, bande: true, fonce: false };
    rond(g, -12, -22, 24, 44, 8); g.fillStyle = robe.bande ? c.blanc : robe.caisse; g.fill();
    if (robe.bande) { g.fillStyle = c.bande; g.fillRect(-4, -22, 8, 44); }
    rond(g, -9, -13, 18, 11, 3); g.fillStyle = robe.fonce ? '#7C8DBD' : c.vitre; g.fill();
    g.restore();
  }
  /** Un client qui attend : un rond plein dans un halo. `vie` de 1 (il vient d'arriver) à 0 (il s'en va). */
  function client(g, c, x, y, vie = 1) {
    g.globalAlpha = 0.25 * vie; g.fillStyle = c.client;
    g.beginPath(); g.arc(x, y, 19, 0, 7); g.fill();
    g.globalAlpha = 0.35 + 0.65 * vie;
    g.beginPath(); g.arc(x, y, 11, 0, 7); g.fillStyle = c.client; g.fill();
    g.lineWidth = 3; g.strokeStyle = c.bord; g.stroke();
    g.globalAlpha = 1;
  }
  function cone(g, c, x, y) {
    g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 13, y + 12); g.lineTo(x - 13, y + 12); g.closePath();
    g.fillStyle = c.cone; g.fill();
    g.fillStyle = c.blanc; g.fillRect(x - 7, y + 1, 14, 4);
  }
  /** Les petits mots qui montent (« +1 », « −3 s », « Parfait ») et s'effacent en moins d'une seconde. */
  function mots(g, c, liste, dt) {
    g.textAlign = 'center'; g.font = '800 20px Jakarta, system-ui, sans-serif';
    for (const m of liste) {
      m.t += dt; m.y -= 46 * dt;
      g.globalAlpha = Math.max(0, 1 - m.t / 0.8); g.fillStyle = m.mal ? c.cone : c.mot;
      g.fillText(m.mot, m.x, m.y);
    }
    g.globalAlpha = 1;
    for (let i = liste.length - 1; i >= 0; i--) if (liste[i].t > 0.8) liste.splice(i, 1);
  }
  /** Le geste à faire, écrit en haut de la toile tant que la partie n'a pas commencé (le bas porte le pied de page). */
  function geste(g, c, L, H, mot, t) {
    g.globalAlpha = 0.65 + 0.35 * Math.sin(t * 5);
    g.textAlign = 'left'; g.font = '800 17px Jakarta, system-ui, sans-serif'; g.fillStyle = c.mot;
    g.fillText(mot, 18, 30);   // à gauche : « Quitter le jeu » occupe le coin droit
    g.globalAlpha = 1;
  }

  // ---------- Chauffeur express : la route défile, on change de voie pour prendre les clients ----------
  function express(j) {
    const DUREE = 25, objets = [], pops = [];
    let voie = 1, x = 0, reste = DUREE, prochain = 0.4, score = 0, secousse = 0, defile = 0;
    const route = () => { const l = Math.min(j.L - 56, 300); return { g: (j.L - l) / 2, l, v: l / 3 }; };
    const viser = (px) => { const r = route(); voie = borne(Math.floor((px - r.g) / r.v), 0, 2); };
    j.toucher = (px) => { j.partir(); viser(px); };
    j.glisser = (px) => viser(px);
    j.touche = (cle) => { if (cle === 'ArrowLeft') { j.partir(); voie = Math.max(0, voie - 1); } if (cle === 'ArrowRight') { j.partir(); voie = Math.min(2, voie + 1); } };
    j.image = (g, c, dt) => {
      const r = route(), yAuto = j.H - 86, centre = (v) => r.g + r.v * (v + 0.5);
      const vitesse = j.parti ? 230 + 200 * (1 - reste / DUREE) : 90;
      if (!x) x = centre(voie);
      x += (centre(voie) - x) * Math.min(1, dt * 14);
      defile = (defile + vitesse * dt) % 36;
      if (j.parti) {
        reste -= dt; prochain -= dt;
        if (prochain <= 0) {
          prochain = hasard(0.42, 0.7) * (0.75 + 0.5 * reste / DUREE);
          // Jamais deux objets collés dans la même voie : on choisit une voie libre en haut.
          const libres = [0, 1, 2].filter((v) => !objets.some((o) => o.v === v && o.y < 70));
          if (libres.length) objets.push({ v: libres[Math.floor(Math.random() * libres.length)], y: -20, client: Math.random() < 0.62 });
        }
      }
      secousse = Math.max(0, secousse - dt);
      g.save(); if (secousse) g.translate(Math.sin(secousse * 70) * 5, 0);
      g.fillStyle = c.route; g.fillRect(r.g, 0, r.l, j.H);
      g.strokeStyle = c.trait; g.lineWidth = 3; g.setLineDash([16, 20]); g.lineDashOffset = -defile;
      for (const k of [1, 2]) { g.beginPath(); g.moveTo(r.g + r.v * k, -40); g.lineTo(r.g + r.v * k, j.H); g.stroke(); }
      g.setLineDash([]);
      for (let i = objets.length - 1; i >= 0; i--) {
        const o = objets[i]; o.y += vitesse * dt;
        const ox = centre(o.v);
        if (Math.abs(o.y - yAuto) < 30 && Math.abs(ox - x) < r.v * 0.45) {
          if (o.client) { score++; pops.push({ mot: '+1', x: ox, y: yAuto - 34, t: 0 }); }
          else { reste -= 3; secousse = 0.35; pops.push({ mot: '−3 s', x: ox, y: yAuto - 34, t: 0, mal: true }); }
          objets.splice(i, 1); j.suivre({ score, milieu: Math.max(0, reste) }); continue;
        }
        if (o.y > j.H + 30) { objets.splice(i, 1); continue; }
        if (o.client) client(g, c, ox, o.y); else cone(g, c, ox, o.y);
      }
      voiture(g, c, x, yAuto, (centre(voie) - x) * 0.012);
      mots(g, c, pops, dt);
      g.restore();
      if (!j.parti) geste(g, c, j.L, j.H, j.tu ? '← glisse →' : '← glissez →', j.t);
      j.suivre({ score, milieu: Math.max(0, reste) });
      if (reste <= 0) j.finir(score);
    };
  }

  // ---------- Dernier client : on touche un client, la voiture y fonce avant qu'il ne s'en aille ----------
  function dernier(j) {
    const DUREE = 20, VIE = 2.4, clients = [], pops = [];
    let reste = DUREE, prochain = 0, score = 0, auto = null, cible = null, cap = 0;
    const poser = () => {
      for (let essai = 0; essai < 12; essai++) {
        const p = { x: hasard(34, j.L - 34), y: hasard(34, Math.max(40, j.H - 70)), t: 0 };
        if (p.x > j.L - 150 && p.y < 70) continue;   // ce coin est sous « Quitter le jeu »
        if (clients.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 70) && (!auto || Math.hypot(auto.x - p.x, auto.y - p.y) > 60)) { clients.push(p); return; }
      }
    };
    j.toucher = (px, py) => {
      j.partir();
      // Le doigt est large : le client le plus proche à moins de 44 points est celui qu'on voulait.
      let mieux = null, d = 44;
      for (const o of clients) { const k = Math.hypot(o.x - px, o.y - py); if (k < d) { d = k; mieux = o; } }
      if (mieux) cible = mieux;
    };
    // Au clavier : Entrée ou Espace envoie la voiture vers le client le plus proche.
    j.touche = (cle) => {
      if ((cle !== ' ' && cle !== 'Enter') || !auto) return;
      j.partir();
      const loin = (o) => Math.hypot(o.x - auto.x, o.y - auto.y);
      if (!cible && clients.length) cible = clients.reduce((m, o) => (loin(o) < loin(m) ? o : m));
    };
    j.image = (g, c, dt) => {
      if (!auto) auto = { x: j.L / 2, y: j.H / 2 };
      auto.x = borne(auto.x, 20, j.L - 20); auto.y = borne(auto.y, 20, j.H - 20);
      // Le décor : quatre rues qui se croisent.
      g.fillStyle = c.route;
      for (const k of [0.3, 0.72]) { g.fillRect(j.L * k - 8, 0, 16, j.H); g.fillRect(0, j.H * k - 8, j.L, 16); }
      if (clients.length < 2) prochain = Math.min(prochain, 0.15);
      prochain -= dt;
      if (prochain <= 0 && clients.length < 4) { poser(); prochain = hasard(0.45, 0.8); }
      if (j.parti) reste -= dt;
      for (let i = clients.length - 1; i >= 0; i--) {
        const o = clients[i];
        if (j.parti) o.t += dt;
        if (o.t >= VIE) { if (cible === o) cible = null; clients.splice(i, 1); continue; }
        client(g, c, o.x, o.y, 1 - o.t / VIE);
        if (cible === o) { g.strokeStyle = c.mot; g.lineWidth = 2; g.setLineDash([5, 6]); g.beginPath(); g.moveTo(auto.x, auto.y); g.lineTo(o.x, o.y); g.stroke(); g.setLineDash([]); }
      }
      if (cible) {
        const dx = cible.x - auto.x, dy = cible.y - auto.y, d = Math.hypot(dx, dy), pas = 760 * dt;
        cap = Math.atan2(dx, -dy);
        if (d <= pas + 14) {
          score++; pops.push({ mot: '+1', x: cible.x, y: cible.y - 22, t: 0 });
          auto.x = cible.x; auto.y = cible.y; clients.splice(clients.indexOf(cible), 1); cible = null;
        } else { auto.x += dx / d * pas; auto.y += dy / d * pas; }
      }
      voiture(g, c, auto.x, auto.y, cap);
      mots(g, c, pops, dt);
      if (!j.parti) geste(g, c, j.L, j.H, j.tu ? 'touche un client' : 'touchez un client', j.t);
      j.suivre({ score, milieu: Math.max(0, reste) });
      if (reste <= 0) j.finir(score);
    };
  }

  // ---------- Créneau parfait : un seul doigt, au bon moment ----------
  function creneau(j) {
    const ESSAIS = 3, pops = [];
    let score = 0, rates = 0, phase = 0.1, sens = 1, gare = 0, cale = 0, zone = null;
    // La place se resserre à chaque créneau réussi, et le curseur va plus vite.
    const nouvelle = () => { const l = Math.max(0.09, 0.26 - score * 0.035); zone = { l, g: hasard(0.12, 0.88 - l) }; };
    nouvelle();
    const jouer = () => {
      j.partir();
      if (gare > 0 || cale > 0) return;
      const dedans = phase >= zone.g && phase <= zone.g + zone.l;
      if (dedans) {
        const parfait = Math.abs(phase - (zone.g + zone.l / 2)) < zone.l * 0.2;
        score++; gare = 0.75;
        pops.push({ mot: parfait ? 'Parfait' : 'Garé', x: j.L / 2, y: j.H * 0.3, t: 0 });
      } else {
        rates++; cale = 0.5;
        pops.push({ mot: 'Raté', x: j.L / 2, y: j.H * 0.3, t: 0, mal: true });
      }
      j.suivre({ score, milieu: ESSAIS - rates });
    };
    j.toucher = jouer;
    j.touche = (cle) => { if (cle === ' ' || cle === 'Enter') jouer(); };
    j.image = (g, c, dt) => {
      const yRue = j.H * 0.42, hRue = 76, yPlace = yRue - 52, lPlace = 40 + 190 * zone.l;
      // La rue, les deux voitures garées et la place libre entre elles.
      g.fillStyle = c.route; g.fillRect(0, yRue, j.L, hRue);
      g.fillStyle = c.gare;
      rond(g, j.L / 2 - lPlace / 2 - 62, yPlace, 52, 30, 9); g.fill();
      rond(g, j.L / 2 + lPlace / 2 + 10, yPlace, 52, 30, 9); g.fill();
      g.strokeStyle = c.mot; g.lineWidth = 3; g.setLineDash([7, 6]);
      rond(g, j.L / 2 - lPlace / 2, yPlace - 4, lPlace, 38, 8); g.stroke(); g.setLineDash([]);
      // La voiture : dans la rue, puis elle monte dans la place quand le créneau est réussi.
      let k = 0;
      if (gare > 0) { gare -= dt; k = Math.min(1, (0.75 - gare) / 0.4); if (gare <= 0) { nouvelle(); k = 0; } }
      if (cale > 0) { cale -= dt; if (cale <= 0 && rates >= ESSAIS) { j.finir(score); return; } }
      const tremble = cale > 0 ? Math.sin(cale * 60) * 4 : 0;
      voiture(g, c, j.L / 2 + tremble, yRue + hRue / 2 - k * (hRue / 2 + 37), Math.PI / 2);
      // Le curseur va et vient sur la jauge ; le vert est la place.
      if (gare <= 0 && cale <= 0) {   // il bouge dès l'ouverture : le premier toucher est déjà un vrai essai
        phase += sens * dt * (0.75 + score * 0.11);
        if (phase > 1) { phase = 1; sens = -1; } if (phase < 0) { phase = 0; sens = 1; }
      }
      const gx = 30, gl = j.L - 60, gy = Math.min(j.H - 46, yRue + hRue + 70);
      rond(g, gx, gy, gl, 28, 14); g.fillStyle = c.fond; g.fill();
      g.fillStyle = c.vert; g.fillRect(gx + gl * zone.g, gy + 2, gl * zone.l, 24);
      rond(g, gx, gy, gl, 28, 14); g.strokeStyle = c.mot; g.lineWidth = 2; g.stroke();
      rond(g, gx + gl * phase - 3, gy - 7, 6, 42, 3); g.fillStyle = c.bord === '#0A0F1E' ? c.blanc : c.bord; g.fill();
      mots(g, c, pops, dt);
      if (!j.parti) geste(g, c, j.L, j.H, j.tu ? 'touche au bon moment' : 'touchez au bon moment', j.t);
    };
    j.suivre({ score: 0, milieu: ESSAIS });
  }

  const JEUX = { express, dernier, creneau };

  /** Démarre le jeu `nom` sur la toile. Le chrono ne part qu'au premier geste du client. */
  function lancer(nom, toile, { jour = false, tu = false, suivre = () => {}, finir = () => {} } = {}) {
    const g = toile.getContext('2d'), c = jour ? JOUR : NUIT;
    let vivant = true, avant = 0, dernierEtat = '';
    const j = {
      L: 0, H: 0, t: 0, parti: false, tu,
      partir() { j.parti = true; },
      toucher() {}, glisser() {}, touche() {}, image() {},
      // Le compteur de la page n'est réécrit que si un chiffre visible a changé.
      suivre(e) { const s = `${e.score}|${Math.ceil(e.milieu)}`; if (s !== dernierEtat) { dernierEtat = s; suivre(e); } },
      finir(score) { if (!vivant) return; arreter(); finir(score); },
    };
    JEUX[nom](j);
    const point = (e) => { const r = toile.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    let appui = false;
    const bas = (e) => { e.preventDefault(); appui = true; j.toucher(...point(e)); };
    const bouge = (e) => { if (appui) j.glisser(...point(e)); };
    const haut = () => { appui = false; };
    const clavier = (e) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return; j.touche(e.key); };
    toile.addEventListener('pointerdown', bas); toile.addEventListener('pointermove', bouge);
    addEventListener('pointerup', haut); addEventListener('pointercancel', haut); addEventListener('keydown', clavier);
    function arreter() {
      vivant = false;
      toile.removeEventListener('pointerdown', bas); toile.removeEventListener('pointermove', bouge);
      removeEventListener('pointerup', haut); removeEventListener('pointercancel', haut); removeEventListener('keydown', clavier);
    }
    const tour = (maintenant) => {
      if (!vivant) return;
      // Une page mise de côté ne fait pas filer le temps : une image compte au plus pour un vingtième de seconde.
      const dt = Math.min(0.05, avant ? (maintenant - avant) / 1000 : 0); avant = maintenant; j.t += dt;
      const r = toile.getBoundingClientRect(), ech = Math.min(2, devicePixelRatio || 1);
      if (toile.width !== Math.round(r.width * ech) || toile.height !== Math.round(r.height * ech)) { toile.width = Math.round(r.width * ech); toile.height = Math.round(r.height * ech); }
      j.L = r.width; j.H = r.height;
      g.setTransform(ech, 0, 0, ech, 0, 0);
      g.fillStyle = c.fond; g.fillRect(0, 0, j.L, j.H);
      if (j.L > 0 && j.H > 0) j.image(g, c, dt);
      if (vivant) requestAnimationFrame(tour);
    };
    requestAnimationFrame(tour);
    return { arreter };
  }

  window.__jeux = { lancer };
})();
