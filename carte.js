'use strict';
/**
 * Carte à imprimer du chauffeur (décision K2 du 25/12/2026).
 *
 * Lit la fiche publique du chauffeur (lire_page_client, la même que la page du client) et
 * dessine une feuille de 10 cartes avec son QR code. Le QR code mène à zonigo.fr/c?k=<code> :
 * c'est le même que dans l'app, et il ne change jamais.
 *
 * Sécurité : le nom et le véhicule sont saisis par le chauffeur. Ils sont posés avec
 * textContent, jamais comme du code.
 */
(() => {
  const BASE = 'https://fmbbmvmkrtfrdrekoggk.supabase.co';
  // Clé PUBLIQUE du projet (la même que dans l'app et dans client.js).
  const CLE = 'sb_publishable_27v3RvO4sKhNFzQNH4iCvg_hbH0XQIg';
  // Mêmes listes que site/client.js et src/utils/pageClient.ts.
  const CATEGORIES = { berline: 'Berline', van: 'Van', suv: 'SUV', break: 'Break' };
  const ENERGIES = { electrique: 'électrique', hybride: 'hybride', thermique: '' };
  const CARTES = 10;

  const $ = (id) => document.getElementById(id);
  const code = (new URLSearchParams(location.search).get('k') ?? '').trim().toLowerCase();

  const dire = (titre, aide) => { $('titre').textContent = titre; $('aide').textContent = aide; };

  /** Le QR code en SVG : un rectangle par suite de carrés noirs, toujours noir sur blanc. */
  function qr(texte) {
    const points = window.toQR(texte), n = Math.sqrt(points.length);
    let d = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!points[y * n + x]) continue;
        const debut = x;
        while (x < n && points[y * n + x]) x++;
        d += `M${debut} ${y}h${x - debut}v1h${debut - x}z`;
      }
    }
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'), trace = document.createElementNS(NS, 'path');
    // Marge blanche de 2 carrés : la carte est blanche, elle complète la marge.
    svg.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'QR code de ma page');
    svg.setAttribute('shape-rendering', 'crispEdges');
    trace.setAttribute('d', d);
    trace.setAttribute('fill', '#000');
    svg.append(trace);
    return svg;
  }

  function carte(chauffeur) {
    const el = (nom, texte) => { const e = document.createElement(nom); e.textContent = texte; return e; };
    const energie = ENERGIES[chauffeur.energie] ?? '';
    const categorie = [CATEGORIES[chauffeur.categorie] ?? '', energie].filter(Boolean).join(' ');
    const boite = document.createElement('div'), textes = document.createElement('div');
    boite.className = 'carte';
    textes.append(
      el('strong', `${chauffeur.nom}, votre chauffeur.`), el('b', 'Scannez.'),
      el('p', `${chauffeur.marque} ${chauffeur.modele} · ${categorie}`),
      el('small', 'Propulsé par ZoniGo'));
    boite.append(qr(`https://zonigo.fr/c?k=${code}`), textes);
    return boite;
  }

  async function ouvrir() {
    if (!/^[a-z0-9]{10}$/.test(code)) { dire('Cette carte n’existe pas.', 'Ouvre-la depuis « Mes clients » dans ZoniGo.'); return; }
    let chauffeur;
    try {
      const reponse = await fetch(`${BASE}/rest/v1/rpc/lire_page_client`, {
        method: 'POST',
        headers: { apikey: CLE, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_code: code }),
        signal: AbortSignal.timeout(12000), // pas d'attente sans fin
      });
      if (!reponse.ok) throw new Error(String(reponse.status));
      chauffeur = await reponse.json();
    } catch {
      dire('Pas de connexion.', 'Vérifie ta connexion, puis recharge la page.');
      return;
    }
    if (!chauffeur || typeof chauffeur.nom !== 'string') {
      dire('Ta page n’est pas en ligne.', 'Remontre ta page depuis « Ma fiche » dans ZoniGo, puis reviens ici.');
      return;
    }
    document.title = `La carte de ${chauffeur.nom}`;
    dire('Ta carte à imprimer', 'Une feuille de 10 cartes, à découper sur les pointillés. Le QR code est le même que dans l’app : il suit ton réglage, la carte n’est jamais à refaire.');
    $('feuille').replaceChildren(...Array.from({ length: CARTES }, () => carte(chauffeur)));
    $('imprimer').hidden = false;
    $('imprimer').addEventListener('click', () => window.print());
  }

  void ouvrir();
})();
