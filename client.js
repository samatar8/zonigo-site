'use strict';
/**
 * Page du client d'un chauffeur : le parcours (décision K1 du 25/12/2026).
 *
 * La ville, la voiture, les phares et les lettres bousculées viennent de ville-client.js
 * (copie adaptée de la page d'attente), chargé APRÈS ce fichier.
 *   1. accueil : un premier point jaune apprend à conduire, puis on demande le prénom (facultatif).
 *   2. avis    : cinq plaques dans la ville. S'y arrêter choisit, y revenir enlève.
 *   3. suite   : au point « J'ai fini », la proposition de garder le chauffeur
 *                (ou « quelque chose a manqué ? » si rien n'a été choisi).
 *   4. fin     : l'avis part chez le chauffeur ; le client peut garder la page sur son écran d'accueil.
 *
 * Échanges avec le serveur, et rien d'autre : la fiche du chauffeur (lire_page_client), l'avis
 * (envoyer_retour_client), la réservation (fonction « reservation » : adresses, prix, réserver) et
 * son suivi (suivre_reservation). Aucun cookie. Sont gardés sur le téléphone du client, et nulle part ailleurs chez lui :
 * la clé de suivi de ses réservations, son prénom, son choix du mode jour ou nuit, son cadeau et son record au jeu.
 *
 * Sécurité : le nom du chauffeur, son véhicule et le prénom du client sont des textes saisis par
 * des personnes. Ils sont TOUJOURS posés avec textContent (fonction el), jamais avec innerHTML.
 *
 * Les listes ci-dessous doivent rester identiques à src/utils/pageClient.ts et à la migration
 * 20261225120000_pages_clients.sql (vérifié par tests/pageClient.test.ts).
 *
 * Deux façons d'arriver ici (décision L1 du 27/12/2026) : l'ancien lien `zonigo.fr/c?k=<code>`, qui
 * reste celui des QR codes déjà imprimés, et le lien au nom du chauffeur, `sam.zonigo.fr`. Dans le
 * second cas, on demande d'abord au serveur le code de la page (`code_page_par_lien`), puis tout se
 * passe comme avant. La règle de lecture du nom suit src/utils/lienPage.ts.
 */
(() => {
  const BASE = 'https://fmbbmvmkrtfrdrekoggk.supabase.co';
  // Clé PUBLIQUE du projet (la même que dans l'app et dans compteur.js) : elle ne donne accès
  // qu'aux deux fonctions ouvertes aux visiteurs.
  const CLE = 'sb_publishable_27v3RvO4sKhNFzQNH4iCvg_hbH0XQIg';

  const CATEGORIES = { berline: 'Berline', van: 'Van', suv: 'SUV', break: 'Break' };
  const ENERGIES = { electrique: 'électrique', hybride: 'hybride', thermique: '' };
  const PAIEMENTS = { carte: 'carte', especes: 'espèces', virement: 'virement' };
  const MANQUES = { conduite: 'La conduite', voiture: 'La voiture', ponctualite: 'La ponctualité', autre: 'Autre chose' };

  const $ = (id) => document.getElementById(id);
  const fiche = $('fiche'), guide = $('guide'), coffre = $('coffre');
  const poses = [...document.querySelectorAll('#avis .pose')], plaques = poses.map((p) => p.firstElementChild);
  const poseEtiquette = $('poseEtiquette'), etiquette = $('etiquette');
  const V = () => window.__ville;

  const adresse = new URLSearchParams(location.search);
  // « Bonjour » entre 6 h et 19 h à Paris, « Bonsoir » ensuite : le salut suit l'heure, pas les couleurs.
  const heure = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const SALUT = heure >= 6 && heure < 19 ? 'Bonjour' : 'Bonsoir';
  // Mode jour ou nuit (K8, choix de Sam le 26/12) : la page suit le réglage du téléphone (clair ou sombre),
  // et le client peut en changer avec le bouton en haut à droite. Son choix est gardé sur son téléphone.
  // « ?ville=jour » ou « ?ville=nuit » force l'un ou l'autre, pour les essais.
  // La classe « jour » est posée ici, avant que ville-client.js ne dessine la ville.
  const CLE_MODE = 'zonigo.mode';
  const reglageClair = window.matchMedia('(prefers-color-scheme: light)');
  const modeChoisi = () => {
    if (adresse.get('ville') === 'jour' || adresse.get('ville') === 'nuit') return adresse.get('ville');
    try { const m = localStorage.getItem(CLE_MODE); return m === 'jour' || m === 'nuit' ? m : null; } catch { return null; }
  };
  let clair = (modeChoisi() ?? (reglageClair.matches ? 'jour' : 'nuit')) === 'jour';
  const boutonMode = $('mode');
  function poserMode() {
    document.documentElement.classList.toggle('jour', clair);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', clair ? '#FBF5E9' : '#0A0F1E');
    $('ville').setAttribute('aria-label', `Paris, ${clair ? 'de jour' : 'la nuit'}. Glissez le doigt pour conduire la voiture jusqu’au point jaune.`);
    boutonMode.setAttribute('aria-label', clair ? 'Passer en mode nuit' : 'Passer en mode jour');
    window.__ville?.mode(clair);
  }
  poserMode();
  boutonMode.addEventListener('click', () => {
    clair = !clair;
    try { localStorage.setItem(CLE_MODE, clair ? 'jour' : 'nuit'); } catch { /* navigation privée */ }
    poserMode(); eclairerAccueil();
  });
  // Le téléphone passe en clair ou en sombre pendant la visite : la page suit, sauf si le client a choisi lui-même.
  reglageClair.addEventListener?.('change', () => { if (modeChoisi() === null) { clair = reglageClair.matches; poserMode(); eclairerAccueil(); } });
  // `let` : avec un lien au nom du chauffeur, le code n'est connu qu'après la réponse du serveur.
  let code = (adresse.get('k') ?? '').trim().toLowerCase();
  /**
   * « sam.zonigo.fr » → « sam » ; null sur zonigo.fr, www.zonigo.fr ou un autre site. Les mots
   * réservés (voir src/utils/lienPage.ts) ne sont pas recopiés ici : le serveur ne leur trouve aucune page.
   */
  function nomDansAdresse(hote) {
    const h = hote.toLowerCase(), fin = '.zonigo.fr';
    if (!h.endsWith(fin)) return null;
    const nom = h.slice(0, -fin.length);
    return nom.length >= 3 && nom.length <= 30 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(nom) && nom !== 'www' ? nom : null;
  }
  // Sur une adresse au nom d'un chauffeur, c'est le nom qui décide : un « k » ajouté à la main est
  // ignoré (sinon sam.zonigo.fr/?k=… pourrait montrer la page d'un autre).
  const nomChauffeur = nomDansAdresse(location.hostname);
  if (nomChauffeur) code = '';
  /**
   * L'adresse de cette page, à remettre dans la barre ou à partager. Arrivé par le nom du chauffeur,
   * on garde son nom (jamais le code) ; sinon le code, comme avant. `suite` : « r=1 », « b=<clé> »…
   */
  const adressePage = (suite = '') =>
    nomChauffeur ? `${location.pathname}${suite ? `?${suite}` : ''}` : `${location.pathname}?k=${encodeURIComponent(code)}${suite ? `&${suite}` : ''}`;
  // « r » : la page a été gardée sur l'écran d'accueil, le client revient voir son chauffeur.
  const revient = adresse.get('r') === '1';

  let chauffeur = null;            // la fiche reçue du serveur
  let etat = 'chargement';         // chargement, absent, menu, accueil, question (une fiche est ouverte), avis, trajet, fin, suivi, jeu
  let point = { x: 0, y: 0 };      // le point jaune de l'étape
  let retour = false;              // on revient d'une fiche : le point attend que la voiture s'éloigne
  let prenomDit = '', manque = null;
  let pret = false;                // rien ne se choisit avant le premier geste du client sur cette étape
  const dedans = plaques.map(() => false);
  const depuis = plaques.map(() => 0);   // depuis quand la voiture est sur la plaque
  const POSE = 220;                       // millisecondes à l'arrêt sur la plaque : la traverser ne la change pas
  const prenom = () => (prenomDit ? ', ' + prenomDit : '');
  const choisis = () => plaques.filter((b) => b.classList.contains('choisi'));

  /** Fabrique un élément. Les textes passent par textContent : rien de ce qu'une personne a écrit n'est lu comme du code. */
  function el(nom, proprietes = {}, ...enfants) {
    const e = document.createElement(nom);
    for (const [cle, v] of Object.entries(proprietes)) {
      if (v === undefined || v === null || v === false) continue;
      if (cle.startsWith('on')) e.addEventListener(cle.slice(2), v);
      else e.setAttribute(cle, v === true ? '' : v);
    }
    for (const enfant of enfants.flat(Infinity)) {
      if (enfant === undefined || enfant === null || enfant === false) continue;
      e.append(typeof enfant === 'string' ? document.createTextNode(enfant) : enfant);
    }
    return e;
  }
  const bouton = (texte, onclick, classe) => el('button', { type: 'button', class: classe, onclick }, texte);

  // ---------- Le signe de chargement (demande de Sam, 26/12) ----------
  // Dès qu'une réponse du serveur tarde (adresses, prix, envoi, suivi, avis, bon), une petite boucle le
  // dit, juste au-dessus de la feuille. Sans réseau, elle laisse la place à une phrase claire, qui s'en va
  // toute seule quand le réseau revient : le client ne croit plus à une panne de la page.
  const charge = $('charge'), chargeMot = $('chargeMot');
  let attentes = 0, minuterieCharge = 0, minuterieLente = 0, coupe = false;
  function montrerCharge(mot, sansBoucle) {
    chargeMot.textContent = mot;
    charge.classList.toggle('coupe', !!sansBoucle);
    // Juste au-dessus de la feuille, ou en bas de l'écran quand elle est fermée.
    const haut = fiche.classList.contains('ouverte') ? fiche.getBoundingClientRect().top : innerHeight - 40;
    charge.style.setProperty('top', Math.max(70, Math.round(haut) - 46) + 'px');
    charge.hidden = false;
  }
  let minuterieCoupe = 0;
  function cacherCharge() {
    clearTimeout(minuterieCoupe);
    if (!coupe) { charge.hidden = true; return; }
    // Téléphone hors ligne : la phrase reste jusqu'au retour du réseau. Sinon c'est le serveur qui n'a
    // pas répondu : elle le dit, puis s'efface toute seule.
    const horsLigne = navigator.onLine === false;
    montrerCharge(horsLigne ? 'Pas de réseau. Vérifiez votre connexion.' : 'Pas de réponse. Vérifiez votre connexion.', true);
    if (!horsLigne) minuterieCoupe = setTimeout(() => { coupe = false; if (attentes <= 0) charge.hidden = true; }, 6000);
  }
  /** Un appel part : la boucle n'apparaît que s'il dure plus d'un tiers de seconde. */
  function attendre() {
    // Un nouvel essai alors que le téléphone a du réseau : la boucle reprend sa place.
    if (coupe && navigator.onLine !== false) { coupe = false; clearTimeout(minuterieCoupe); charge.hidden = true; }
    if (attentes++ > 0) return;
    minuterieCharge = setTimeout(() => { if (!coupe) montrerCharge('Chargement…'); }, 350);
    minuterieLente = setTimeout(() => { if (!coupe) montrerCharge('Connexion lente, un instant…'); }, 5000);
  }
  /** Un appel est fini. `reseau` : vrai s'il a eu une réponse, faux si le réseau n'a pas répondu. */
  function finAttente(reseau) {
    if (reseau) coupe = false; else coupe = true;
    if (--attentes > 0) { if (!reseau) cacherCharge(); else if (!charge.hidden && charge.classList.contains('coupe')) montrerCharge('Chargement…'); return; }
    if (attentes <= 0) { attentes = 0; clearTimeout(minuterieCharge); clearTimeout(minuterieLente); }
    cacherCharge();
  }
  addEventListener('offline', () => { coupe = true; cacherCharge(); });
  addEventListener('online', () => { coupe = false; if (attentes > 0) montrerCharge('Chargement…'); else cacherCharge(); });

  /** Appelle une fonction du serveur. Abandonne après 12 secondes. */
  async function appeler(nom, corps) {
    const controle = new AbortController();
    const minuterie = setTimeout(() => controle.abort(), 12000);
    let repondu = false;
    attendre();
    try {
      const r = await fetch(`${BASE}/rest/v1/rpc/${nom}`, {
        method: 'POST',
        headers: { apikey: CLE, 'Content-Type': 'application/json' },
        body: JSON.stringify(corps),
        signal: controle.signal,
      });
      repondu = true;
      if (!r.ok) {
        // Un refus expliqué par le serveur (« Indiquez votre prénom. ») est écrit pour le client : on le garde.
        const refus = await r.json().catch(() => null);
        const erreur = new Error(`Serveur : ${r.status}`);
        if (refus && refus.code === 'P0001' && typeof refus.message === 'string') erreur.pourLeClient = refus.message;
        throw erreur;
      }
      return r.status === 204 ? null : await r.json();
    } finally {
      clearTimeout(minuterie); finAttente(repondu);
    }
  }

  // ---------- Les textes tirés de la fiche ----------

  const categorie = () => [CATEGORIES[chauffeur.categorie] ?? 'Véhicule', ENERGIES[chauffeur.energie] ?? ''].filter(Boolean).join(' ');
  const vehicule = () => `${chauffeur.marque} ${chauffeur.modele}`;
  const paiements = () => {
    const noms = (chauffeur.paiements ?? []).map((p) => PAIEMENTS[p]).filter(Boolean);
    if (!noms.length) return '';
    const liste = noms.length === 1 ? noms[0] : `${noms.slice(0, -1).join(', ')} ou ${noms[noms.length - 1]}`;
    return liste.charAt(0).toUpperCase() + liste.slice(1);
  };
  /** Badges que le chauffeur a choisis pour son parcours. Liste identique à la base (enregistrer_parcours_client). */
  const BADGES = { ponctuel: 'Ponctuel', conduite_souple: 'Conduite souple', voiture_impeccable: 'Voiture impeccable', discret: 'Discret', serviable: 'Serviable', anglais: 'Parle anglais' };
  /** « Toyota Camry noire » : la voiture telle que le client la cherchera. */
  /** « ★ 4,9 · 3 200 courses déclarées » : seulement ce que le chauffeur a déclaré, et la page le dit (choix de Sam, 26/12). */
  const preuveEnClair = () => { const p = chauffeur.parcours ?? {}; return [p.note ? `★ ${String(p.note).replace('.', ',')}` : '', p.courses ? `${nombre(p.courses)} course${p.courses > 1 ? 's' : ''} déclarée${p.courses > 1 ? 's' : ''}` : p.note ? 'note déclarée' : ''].filter(Boolean).join(' · '); };
  const preuveEnMots = () => { const p = chauffeur.parcours ?? {}; return [p.note ? `noté ${String(p.note).replace('.', ',')} sur 5` : '', p.courses ? `${nombre(p.courses)} course${p.courses > 1 ? 's' : ''} déclarée${p.courses > 1 ? 's' : ''}` : ''].filter(Boolean).join(', '); };
  const voitureEnClair = () => vehicule() + (chauffeur.couleur ? ` ${chauffeur.couleur.toLowerCase()}` : '');
  /** « 6 200 » : un grand nombre avec son espace. */
  const nombre = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  /** « 26 décembre 2026 » à partir de « 2026-12-26 ». */
  const jourEnClair = (iso) => { const d = new Date(iso + 'T12:00:00'); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); };

  // Le cadeau de bienvenue (K5) : débloqué à la fin de l'avis ou par l'un des trois jeux (Sam, 26/12),
  // si le chauffeur en offre un. Un seul cadeau, quel que soit le chemin. Le téléphone
  // s'en souvient jusqu'à la première réservation ; c'est le serveur qui l'applique, une fois par numéro.
  const CLE_CADEAU = () => 'zonigo.cadeau.' + code;
  const aCadeau = () => { try { return localStorage.getItem(CLE_CADEAU()) === '1' && chauffeur.cadeau > 0; } catch { return false; } };
  /** Le cadeau a déjà servi sur ce téléphone : on ne le repromet pas. */
  const cadeauServi = () => { try { return localStorage.getItem(CLE_CADEAU()) === '0'; } catch { return false; } };
  const garderCadeau = (oui) => { try { localStorage.setItem(CLE_CADEAU(), oui ? '1' : '0'); } catch { /* navigation privée */ } };
  /** Ce client peut-il encore gagner le cadeau ? Pas s'il l'a déjà (gagné ou servi), ni s'il a déjà réservé ici. */
  const cadeauAGagner = () => chauffeur.cadeau > 0 && chauffeur.reservation === true && !cadeauServi() && !aCadeau() && !lesSuivis().length && !lesBons().length;

  // L'attention à bord (W6) : ce que les jeux font gagner à tous les autres clients, pour leur prochain trajet. Le
  // chauffeur choisit celles qu'il offre. Gardée sur le téléphone, puis inscrite sur la réservation dès qu'il y en a une.
  const ATTENTIONS = {
    musique: { nom: 'Votre musique', ligne: 'Votre musique à bord' },
    eau: { nom: 'Une bouteille d’eau', ligne: 'Une bouteille d’eau à bord' },
    arret: { nom: 'Un arrêt en route', ligne: 'Un arrêt en route' },
  };
  const CLE_ATTENTION = () => 'zonigo.attention.' + code;
  const attentionsOffertes = () => (Array.isArray(chauffeur.attentions) ? chauffeur.attentions.filter((a) => Object.hasOwn(ATTENTIONS, a)) : []);
  const attentionGardee = () => { try { const a = localStorage.getItem(CLE_ATTENTION()); return attentionsOffertes().includes(a) ? a : null; } catch { return null; } };
  // Les réservations qui ne peuvent pas porter d'attention (la base a dit non) : on n'y propose plus d'en gagner.
  const sansAttention = new Set();
  const garderAttention = (a) => { try { if (a) localStorage.setItem(CLE_ATTENTION(), a); else localStorage.removeItem(CLE_ATTENTION()); } catch { /* navigation privée */ } };
  /** Ce qu'une partie jouée depuis l'accueil fait gagner : la remise de bienvenue d'abord, sinon une attention. */
  const aGagner = () => (cadeauAGagner() ? 'remise' : chauffeur.reservation === true && attentionsOffertes().length && !attentionGardee() ? 'attention' : null);

  const initiale = () => (Array.from(chauffeur.nom.trim())[0] ?? '?').toUpperCase();
  /** « 06 12 34 56 78 » pour un numéro français, sinon tel quel. */
  const telephoneLisible = (t) => (/^0\d{9}$/.test(t) ? t.replace(/(\d{2})(?=\d)/g, '$1 ') : t);

  /** Boutons pour joindre le chauffeur, s'il a choisi de montrer son numéro. */
  function contact(fort = false) {
    const t = chauffeur.telephone;
    if (!t) return [];
    return [
      el('a', { class: fort ? 'bouton fort' : 'bouton', href: `tel:${t}` }, `Appeler ${chauffeur.nom}`),
      el('a', { class: 'bouton', href: `sms:${t}` }, `Écrire au ${telephoneLisible(t)}`),
    ];
  }

  /** Le récapitulatif du chauffeur : véhicule, catégorie, places, paiement, secteur. */
  function recap() {
    const ligne = (titre, valeur) => (valeur ? [el('dt', {}, titre), el('dd', {}, valeur)] : []);
    const valises = chauffeur.valises > 0 ? `, ${chauffeur.valises} valise${chauffeur.valises > 1 ? 's' : ''}` : '';
    return el('dl', { class: 'recap' },
      ligne('Véhicule', vehicule() + (chauffeur.couleur ? `, ${chauffeur.couleur.toLowerCase()}` : '')),
      ligne('Catégorie', categorie()),
      ligne('Places', `${chauffeur.places} passager${chauffeur.places > 1 ? 's' : ''}${valises}`),
      ligne('Paiement', paiements() && `${paiements()}, directement au chauffeur`),
      ligne('Secteur', chauffeur.secteur));
  }

  // ---------- Les plaques d'avis ----------

  /** La voiture est-elle sur la plaque ? Taille réelle de la plaque, même pendant son apparition. */
  const sur = (p, x, y, marge) => Math.abs(x - parseFloat(p.style.left)) < p.offsetWidth / 2 + marge && Math.abs(y - parseFloat(p.style.top)) < p.offsetHeight / 2 + marge;

  /** Place les plaques et le point jaune entre le titre et le bas de l'écran. */
  function placer() {
    const haut = document.querySelector('main').getBoundingClientRect().bottom + 34, bas = innerHeight - 64;
    const pas = (bas - haut) / 6, L = innerWidth, bord = Math.min(L * 0.29, 150);
    poses.forEach((p, i) => { p.style.left = (i % 2 ? L - bord : bord) + 'px'; p.style.top = haut + pas * (i + 0.5) + 'px'; });
    // Accueil : en bas à gauche, pour qu'aucune plaque n'apparaisse ensuite sous la voiture.
    point = etat === 'avis' || etat === 'question' ? { x: L - bord, y: haut + pas * 5.5 } : { x: bord, y: haut + pas * 5.5 };
    poseEtiquette.style.left = point.x + 'px'; poseEtiquette.style.top = point.y + 34 + 'px';
  }

  function basculer(i, voulu) {
    const b = plaques[i], oui = voulu ?? !b.classList.contains('choisi');
    b.classList.toggle('choisi', oui); b.setAttribute('aria-pressed', oui);
    V().lumiere('avis' + i, parseFloat(poses[i].style.left), parseFloat(poses[i].style.top), oui);
    compter();
  }
  function compter() {
    const n = choisis().length;
    guide.textContent = n === 0 ? 'Roulez jusqu’à ce qui vous a plu. Revenez dessus pour l’enlever.'
      : (n === 1 ? '1 choisi. ' : n + ' choisis. ') + 'Revenez dessus pour enlever. Fini ? Touchez « J’ai fini ».';
    // Le bouton « J’ai fini » se remplit de jaune dès qu'un compliment est choisi : c'est l'étape suivante.
    etiquette.classList.toggle('pret', n > 0);
  }

  /** La voiture s'arrête un instant sur une plaque : on la choisit ou on l'enlève. */
  function surveiller() {
    if (etat === 'avis' && pret) {
      const a = V().auto;
      poses.forEach((p, i) => {
        const y = sur(p, a.x, a.y, 8);
        const t = performance.now();
        if (!y) { dedans[i] = false; depuis[i] = 0; }
        else if (!dedans[i] && a.v > 90) depuis[i] = 0;   // elle ne fait que passer
        else if (!dedans[i]) {
          if (!depuis[i]) depuis[i] = t;
          if (t - depuis[i] > POSE) { dedans[i] = true; basculer(i); }
        }
        plaques[i].classList.toggle('vise', y && !dedans[i]);
      });
    }
    requestAnimationFrame(surveiller);
  }
  // Toucher une plaque sur laquelle la voiture est déjà arrêtée la bascule aussi
  $('ville').addEventListener('pointerdown', (e) => {
    if (etat !== 'avis') return;
    pret = true;
    poses.forEach((p, i) => { if (dedans[i] && sur(p, e.clientX, e.clientY, 0)) basculer(i); });
  });
  // Au clavier ou au lecteur d'écran : les plaques et le point sont de vrais boutons
  plaques.forEach((b, i) => b.addEventListener('click', () => { if (etat === 'avis') basculer(i); }));
  addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) pret = true; });
  // « Par ici » envoie la voiture au point ; « J’ai fini » ouvre la suite tout de suite, sans attendre la voiture.
  etiquette.addEventListener('click', () => { if (etat === 'accueil') V().aller(point.x, point.y); else if (etat === 'avis') proposer(); });

  // ---------- La feuille du bas ----------

  // ---------- « Ajouter Sam à mes chauffeurs » (K18, 29/12/2026) ----------
  // Remplace « Oui, je garde Sam » (Sam : « le client te garde, c'est pas le meilleur terme »). Un vrai
  // geste : le client laisse son prénom et son e-mail, reçoit le lien de la page, et son chauffeur le
  // voit arriver avec la date. Le téléphone du client retient seulement la clé de l'ajout, sa date et
  // s'il reçoit encore les messages : la page le reconnaît à son retour.
  const CLE_AJOUT = () => 'zonigo.ajout.' + code;
  // `jeton` peut manquer : le serveur n'en rend pas quand l'adresse avait déjà ajouté ce chauffeur.
  const lAjout = () => { try { const a = JSON.parse(localStorage.getItem(CLE_AJOUT()) ?? 'null'); return a && typeof a === 'object' ? a : null; } catch { return null; } };
  const noterAjout = (a) => { try { localStorage.setItem(CLE_AJOUT(), JSON.stringify(a)); } catch { /* navigation privée */ } };
  /** Le bouton se montre si le service l'offre et si ce téléphone n'a pas déjà ajouté ce chauffeur. */
  const ajoutPossible = () => chauffeur.ajout === true && !lAjout();
  /** « 29 décembre » à partir de la date de l'ajout. */
  const jourAjout = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }); };

  /**
   * La feuille de l'ajout : prénom, e-mail, un bouton. `suite(fait)` reçoit vrai si l'ajout est
   * enregistré, faux si le client a choisi « Pas cette fois ». `connu` : un prénom déjà donné.
   */
  function demanderAjout(origine, suite, connu = '') {
    const champPrenom = el('input', { id: 'ajout-prenom', autocomplete: 'given-name', maxlength: '30', placeholder: 'Votre prénom', 'aria-label': 'Votre prénom', 'aria-describedby': 'ajout-alerte', enterkeyhint: 'next' });
    const champEmail = el('input', { id: 'ajout-email', type: 'email', inputmode: 'email', autocapitalize: 'none', autocomplete: 'email', maxlength: '120', placeholder: 'Votre e-mail', 'aria-label': 'Votre e-mail', 'aria-describedby': 'ajout-alerte', enterkeyhint: 'send' });
    champPrenom.value = prenomDit || connu || '';
    const alerte = el('p', { id: 'ajout-alerte', class: 'alerte', role: 'alert' });
    const envoi = el('button', { class: 'fort', type: 'submit' }, `Ajouter ${chauffeur.nom}`);
    // Pendant l'envoi, « Pas cette fois » ne répond plus : sinon la feuille pourrait se conclure deux fois.
    const refus = bouton('Pas cette fois', () => { if (enCours) return; fermerFiche(); suite(false); });
    const formulaire = el('form', { id: 'f-ajout', novalidate: '' }, champPrenom, champEmail,
      el('p', { class: 'mention' }, `${chauffeur.reservation ? 'Vous recevez son lien pour réserver' : 'Vous recevez le lien de sa page'}, et parfois un mot de ${chauffeur.nom}. Vous arrêtez quand vous voulez.`),
      alerte, choix(envoi, refus));
    let enCours = false;   // un double appui n'envoie pas deux fois
    // Le refus s'efface dès que le client corrige.
    [champPrenom, champEmail].forEach((c) => c.addEventListener('input', () => { alerte.textContent = ''; }));
    formulaire.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (enCours) return;
      const lePrenom = champPrenom.value.trim().slice(0, 30), lEmail = champEmail.value.trim();
      if (!lePrenom) { alerte.textContent = 'Indiquez votre prénom.'; champPrenom.focus(); return; }
      if (!/^[^@\s<>,;"]+@[^@\s<>,;"]+\.[^@\s<>,;"]+$/.test(lEmail)) { alerte.textContent = 'Indiquez un e-mail valide.'; champEmail.focus(); return; }
      enCours = true; envoi.disabled = true; refus.disabled = true; alerte.textContent = '';
      try {
        const recu = await servir('ajouter', { prenom: lePrenom, email: lEmail, origine });
        noterAjout({ jeton: typeof recu.jeton === 'string' ? recu.jeton : null, le: recu.ajoute_le, messages: true });
        if (!prenomDit) prenomDit = lePrenom;
        fermerFiche(); suite(true);
      } catch (e) {
        alerte.textContent = e.pourLeClient ?? 'Pas de connexion ? Réessayez dans un instant.';
        enCours = false; envoi.disabled = false; refus.disabled = false;
      }
    });
    ouvrirFiche(el('h2', {}, `Ajouter ${chauffeur.nom} à mes chauffeurs`), formulaire);
  }

  /** Juste après l'ajout : c'est dit, et la page se propose pour l'écran d'accueil. */
  function ajoutFait(retour) {
    V().titre(`C’est noté${prenom()}.`, 'À très vite.');
    ouvrirFiche(el('h2', {}, `${chauffeur.nom} fait partie de vos chauffeurs`),
      // Sans clé, l'adresse avait déjà ajouté ce chauffeur : aucun e-mail ne repart, on ne l'annonce pas.
      lAjout()?.jeton ? el('p', {}, 'Vous recevez son lien par e-mail.') : null,
      choix(!installee() ? bouton(`Garder ${chauffeur.nom} sur mon écran d’accueil`, () => { fermerFiche(); setTimeout(installer, 350); }, 'fort') : null,
        bouton('Continuer', () => { fermerFiche(); setTimeout(retour, 350); }, installee() ? 'fort' : undefined)));
    fermable(() => setTimeout(retour, 350));
  }

  /** Dans le menu, pour un client qui a déjà ajouté ce chauffeur : la date, et l'arrêt des messages. */
  function dejaAjoute() {
    const a = lAjout();
    if (!a) return null;
    const jour = jourAjout(a.le);
    return el('p', { class: 'declare ajoute' }, el('b', {}, `${chauffeur.nom} fait partie de vos chauffeurs.`), jour ? ` Ajouté le ${jour}.` : '',
      // Sans clé sur ce téléphone, l'arrêt se fait par le lien de l'e-mail.
      a.jeton && a.messages !== false ? bouton('Ne plus recevoir ses messages', () => void arreterMessages(a.jeton, false), 'lien') : null);
  }

  /** Le client arrête les messages de son chauffeur. `parLien` : il arrive par le lien de l'e-mail. */
  async function arreterMessages(jeton, parLien, duPilote) {
    let fait = true;
    // `duPilote` : la clé vient d'un message du pilote (P1), pas de l'e-mail d'ajout.
    try { await appeler(duPilote ? 'arreter_messages_pilote' : 'arreter_messages_chauffeur', { p_jeton: jeton }); } catch { fait = false; }
    const a = lAjout();
    if (fait && a && (duPilote || a.jeton === jeton)) noterAjout({ ...a, messages: false });
    else if (duPilote) { /* un client qui a seulement roulé : rien à retenir sur ce téléphone */ }
    // Arrivé par l'e-mail sur un autre téléphone : il retient l'ajout, pour ne pas le reproposer.
    else if (fait && parLien && !a) noterAjout({ jeton, le: null, messages: false });
    if (parLien) { if (fait) V().titre('C’est noté.', ''); else V().titre('Votre demande', 'n’est pas partie.'); }
    ouvrirFiche(el('h2', {}, fait ? 'Vous ne recevrez plus ses messages' : 'Pas de connexion ?'),
      el('p', {}, fait ? (duPilote && !a ? `La page de ${chauffeur.nom} reste ouverte pour vos prochains trajets.` : `${chauffeur.nom} reste dans vos chauffeurs : sa page vous attend ici.`) : 'Votre demande n’est pas partie. Réessayez dans un instant.'),
      choix(fait ? null : bouton('Réessayer', () => { fermerFiche(); void arreterMessages(jeton, parLien, duPilote); }, 'fort'), bouton('Continuer', () => { fermerFiche(); setTimeout(menu, 350); }, fait ? 'fort' : undefined)));
    fermable(() => setTimeout(menu, 350));
  }

  /**
   * Le client confirme, par le lien de son e-mail, qu'il veut recevoir les messages de son chauffeur
   * (P1). Son accord ne compte qu'après ce clic. La base répond « non » s'il les a arrêtés depuis.
   */
  async function confirmerMessages(jeton) {
    let fait = null;
    try { fait = (await appeler('confirmer_messages_chauffeur', { p_jeton: jeton })) === true; } catch { fait = null; }
    const a = lAjout();
    if (fait && a && a.jeton === jeton) noterAjout({ ...a, messages: true });
    else if (fait && !a) noterAjout({ jeton, le: null, messages: true });
    if (fait) V().titre('C’est noté.', ''); else V().titre('Votre demande', fait === null ? 'n’est pas partie.' : 'n’a pas abouti.');
    ouvrirFiche(el('h2', {}, fait ? `Vous recevrez les messages de ${chauffeur.nom}` : fait === null ? 'Pas de connexion ?' : 'Ce lien ne sert plus'),
      el('p', {}, fait ? 'Deux par mois au plus. Chaque message porte un lien pour arrêter.'
        : fait === null ? 'Votre demande n’est pas partie. Réessayez dans un instant.'
          : `Vous aviez arrêté ses messages : rien ne vous sera envoyé. ${chauffeur.nom} reste dans vos chauffeurs.`),
      choix(fait === null ? bouton('Réessayer', () => { fermerFiche(); void confirmerMessages(jeton); }, 'fort') : null, bouton('Continuer', () => { fermerFiche(); setTimeout(menu, 350); }, fait === null ? undefined : 'fort')));
    fermable(() => setTimeout(menu, 350));
  }

  /**
   * Sous une réservation : un seul lien de fidélité. D'abord « Ajouter Sam à mes chauffeurs » ; une
   * fois fait, la page sur l'écran d'accueil.
   */
  function lienFidelite(prenomConnu) {
    const quitter = () => { clearTimeout(veille); arreterJeu(); fermerFiche(); };
    if (ajoutPossible()) return bouton(`Ajouter ${chauffeur.nom} à mes chauffeurs`, () => { quitter(); setTimeout(() => demanderAjout('reservation', (fait) => (fait ? ajoutFait(() => void suivreReservation()) : void suivreReservation()), prenomConnu), 350); }, 'lien');
    return !installee() ? bouton(`Garder ${chauffeur.nom} sur mon écran d’accueil`, () => { quitter(); setTimeout(installer, 350); }, 'lien') : null;
  }

  // ---------- Pourquoi ce chauffeur (K17, 28/12/2026) ----------
  // La vision dite au client, en trois idées courtes : le même chauffeur à chaque fois, en direct, un
  // indépendant que l'on fait travailler. Jamais de comparaison avec un concurrent nommé, jamais de promesse
  // de « meilleur » ; l'idée du collègue qui prend le relais attend que le passage de course existe.
  /** Les arguments : [la ligne courte de l'accueil, le titre dans « Son profil », la phrase qui l'explique]. */
  const arguments_ = () => [
    ['Le même chauffeur, à chaque fois.', 'Le même chauffeur, à chaque fois', `Vous savez qui vient : ${chauffeur.nom}, sa voiture, sa façon de conduire.`],
    ['En direct, sans intermédiaire.', 'En direct, sans surprise', chauffeur.reservation ? `Le prix s’affiche avant de réserver. Vous traitez avec ${chauffeur.nom}.` : `Vous traitez avec ${chauffeur.nom}, sans intermédiaire.`],
    ['Vous soutenez un indépendant.', 'Un indépendant que vous faites travailler', 'Comme on choisit son artisan.'],
  ];
  let tourArguments = 0;
  /**
   * À l'accueil, une seule idée à la fois sous le titre : la ligne change toute seule. Elle s'arrête dès
   * qu'une autre phrase prend sa place (la ligne n'est plus là) ou que l'on quitte l'accueil. Avec les
   * animations réduites, la première idée reste, sans bouger.
   */
  function tournerArguments() {
    clearInterval(tourArguments);
    // Le mot de bienvenue d'avant reste, en premier : « Ravi de vous revoir. » pour qui revient,
    // « Merci pour ce trajet. » quand le chauffeur ne prend pas de réservation ici.
    const bienvenue = revient || installee() ? 'Ravi de vous revoir.' : chauffeur.reservation ? null : 'Merci pour ce trajet.';
    const lignes = [bienvenue, ...arguments_().map(([court]) => court)].filter(Boolean);
    let i = 0, vues = 0;
    const poser = () => guide.replaceChildren(el('span', { class: 'arg' }, lignes[i]));
    poser();
    if (calme.matches) return;
    tourArguments = setInterval(() => {
      if (etat !== 'menu' || !guide.querySelector('.arg')) { clearInterval(tourArguments); return; }
      if (document.hidden) return;
      i = (i + 1) % lignes.length; poser();
      // Deux tours complets, puis la ligne s'arrête sur la première phrase : rien ne bouge sans fin.
      vues += 1;
      if (vues >= lignes.length * 2) clearInterval(tourArguments);
    }, 3800);
  }
  /** Les arguments en entier, dans « Son profil ». */
  const pourquoi = () => el('div', { class: 'pourquoi' }, el('h3', {}, `Pourquoi réserver avec ${chauffeur.nom}`),
    el('ul', {}, arguments_().map(([, gros, petit]) => el('li', {}, el('b', {}, gros), petit))));

  let tourParcours = 0;   // la minuterie de l'animation du parcours : toute nouvelle feuille l'arrête
  // Refermer une feuille (K8) : plus de bouton « Fermer ». On touche la poignée en haut de la feuille,
  // on glisse la feuille vers le bas, ou on touche la ville. `aLaFermeture` dit ce qui se passe ensuite.
  let aLaFermeture = null, villeFerme = false;
  function ouvrirFiche(...contenu) { clearTimeout(tourParcours); aLaFermeture = null; fiche.classList.remove('parcours', 'papier', 'sous'); fiche.replaceChildren(...contenu.flat(Infinity).filter(Boolean)); fiche.classList.add('ouverte'); etat = 'question'; coffre.toggleAttribute('hidden', true); }
  function fermerFiche() { coffre.toggleAttribute('hidden', true); if (document.activeElement) document.activeElement.blur(); fiche.classList.remove('ouverte'); }
  function refermer() {
    if (!aLaFermeture || !fiche.classList.contains('ouverte')) return;
    const suite = aLaFermeture; aLaFermeture = null;
    fermerFiche(); suite();
  }
  /**
   * Rend la feuille ouverte refermable. La poignée est un vrai bouton (clavier, lecteur d'écran).
   * `parLaVille` : toucher la ville la referme aussi ; faux quand la ville sert à conduire.
   */
  function fermable(suite, parLaVille = true) {
    aLaFermeture = suite; villeFerme = parLaVille;
    fiche.prepend(el('button', { type: 'button', class: 'poignee', 'aria-label': 'Fermer', onclick: refermer }));
  }
  // Glisser la feuille vers le bas : seulement si elle est en haut de son contenu, et pas depuis une ligne à remplir.
  let glisse = null;
  fiche.addEventListener('touchstart', (e) => { glisse = aLaFermeture && fiche.scrollTop <= 0 && !(e.target instanceof HTMLInputElement) ? e.touches[0].clientY : null; }, { passive: true });
  fiche.addEventListener('touchend', (e) => { if (glisse !== null && e.changedTouches[0].clientY - glisse > 60) refermer(); glisse = null; }, { passive: true });
  $('ville').addEventListener('pointerdown', () => { if (villeFerme) refermer(); });
  const choix = (...boutons) => el('div', { class: 'choix' }, boutons);

  function demanderPrenom() {
    poseEtiquette.classList.remove('la');
    const champ = el('input', { id: 'prenom', autocomplete: 'given-name', maxlength: '30', placeholder: 'Votre prénom', 'aria-label': 'Votre prénom' });
    const suite = (v) => { prenomDit = v; fermerFiche(); lancerAvis(); };
    const formulaire = el('form', { id: 'f' }, champ,
      choix(el('button', { class: 'fort', type: 'submit' }, 'Continuer'), bouton('Continuer sans prénom', () => suite(''))));
    formulaire.addEventListener('submit', (ev) => { ev.preventDefault(); suite(champ.value.trim().slice(0, 30)); });
    ouvrirFiche(el('h2', {}, 'On fait connaissance ?'), el('p', {}, `Votre prénom, si vous voulez bien. Seul ${chauffeur.nom} le verra.`), formulaire);
  }

  function lancerAvis() {
    etat = 'avis'; retour = true; pret = false; manque = null;
    placer();
    // Une plaque qui apparaît sous la voiture ne se choisit pas toute seule : il faudra y revenir
    const v = V().auto;
    poses.forEach((p, i) => { dedans[i] = sur(p, v.x, v.y, 45); });
    poses.forEach((p, i) => setTimeout(() => p.classList.add('la'), 120 + i * 110));
    etiquette.textContent = 'J’ai fini'; etiquette.classList.add('fini'); poseEtiquette.classList.add('la');
    V().titre('Qu’avez-vous', `apprécié${prenom()} ?`);
    compter();
    setTimeout(() => V().titre(), 900);   // remesurer une fois les plaques en place
  }

  function proposer() {
    poseEtiquette.classList.remove('la');
    const c = choisis();
    const revenir = (texte) => bouton(texte, () => { fermerFiche(); etat = 'avis'; retour = true; poseEtiquette.classList.add('la'); }, 'lien');
    if (!c.length) {
      ouvrirFiche(el('h2', {}, 'Quelque chose a manqué ?'), el('p', {}, `Votre réponse reste entre ${chauffeur.nom} et vous.`),
        el('div', { class: 'choix deux' }, Object.entries(MANQUES).map(([id, nom]) => bouton(nom, () => { manque = id; fermerFiche(); finir(false); }))),
        revenir('Revenir aux choix'));
    } else {
      // K18 : « Oui, je garde Sam » est devenu un vrai geste, « Ajouter Sam à mes chauffeurs ».
      // Déjà ajouté, ou bouton coupé pour tous : l'avis part sans cette question.
      if (!ajoutPossible()) {
        ouvrirFiche(el('h2', {}, `Votre avis part chez ${chauffeur.nom}`),
          el('p', {}, `${c[0].dataset.m}. ${chauffeur.nom} est seul à le lire.`),
          choix(bouton('Envoyer mon avis', () => { fermerFiche(); finir(false); }, 'fort')),
          revenir('Modifier mes choix'));
        return;
      }
      ouvrirFiche(el('h2', {}, `La prochaine fois${prenom()}, je vous emmène ?`),
        el('p', {}, `${c[0].dataset.m}, et vous me retrouvez en un geste.`),
        choix(bouton(`Ajouter ${chauffeur.nom} à mes chauffeurs`, () => { fermerFiche(); finir(true); }, 'fort'), bouton('Pas cette fois', () => { fermerFiche(); finir(false); })),
        revenir('Modifier mes choix'));
    }
  }

  /** L'avis part chez le chauffeur. Renvoie vrai s'il est bien arrivé. */
  async function envoyer() {
    try {
      // « p_garde » reste à faux : l'ajout aux chauffeurs du client s'enregistre à part (K18).
      await appeler('envoyer_retour_client', {
        p_code: code, p_prenom: prenomDit || null, p_apprecie: choisis().map((b) => b.dataset.id), p_manque: manque, p_garde: false,
      });
      return true;
    } catch {
      return false;
    }
  }

  let envoiEnCours = false;   // un double appui ne doit pas envoyer deux avis
  async function finir(oui) {
    if (envoiEnCours) return;
    envoiEnCours = true;
    etat = 'fin';
    const decu = !!manque, c = choisis();
    poses.forEach((p) => p.classList.remove('la'));
    guide.textContent = '';
    V().titre('Un instant…', '');
    const parti = await envoyer();
    envoiEnCours = false;
    if (!parti) {
      V().titre('Votre avis', 'n’est pas parti.');
      ouvrirFiche(el('h2', {}, 'Pas de connexion ?'), el('p', {}, 'Votre avis n’a pas pu être envoyé. Vos choix sont gardés.'),
        choix(bouton('Réessayer', () => { fermerFiche(); void finir(oui); }, 'fort')));
      etat = 'fin';
      return;
    }
    // Le client veut ajouter son chauffeur : son prénom et son e-mail, puis la fin habituelle.
    if (oui && !decu) {
      V().toutAllumer();
      V().titre(`Merci${prenom()}.`, 'On se retrouve ?');
      setTimeout(() => demanderAjout('avis', (fait) => conclure(fait, c)), 600);
      return;
    }
    conclure(false, c);
  }

  /** La fin de l'avis. `oui` : le client vient d'ajouter ce chauffeur à ses chauffeurs. */
  function conclure(oui, c) {
    const decu = !!manque;
    etat = 'fin';
    if (!decu) V().toutAllumer();                 // toute la ville et la tour Eiffel
    if (decu) V().titre(`Merci${prenom()}.`, 'Je ferai mieux.');
    // Le cadeau se débloque pour un client qui a ajouté ce chauffeur : à l'instant, ou avant cet avis.
    else if ((oui || lAjout()) && cadeauAGagner()) {
      // Le moment surprise : la ville s'allume et un cadeau apparaît, sans que le client l'ait cherché.
      garderCadeau(true);
      V().titre(`Merci${prenom()}.`, 'Un cadeau pour vous.');
      setTimeout(() => {
        ouvrirFiche(
          el('div', { class: 'cadeau', 'aria-hidden': 'true' }, el('i', {}), el('b', {})),
          el('div', { class: 'prix' }, el('b', {}, `−${chauffeur.cadeau} %`), el('div', {}, el('strong', {}, 'Sur votre première réservation'), el('span', {}, `Offert par ${chauffeur.nom}`))),
          choix(bouton('Réserver avec mon cadeau', () => { devis = null; fermerFiche(); setTimeout(lancerTrajet, 350); }, 'fort'),
            !installee() ? bouton(`Garder ${chauffeur.nom} sur mon écran d’accueil`, () => { fermerFiche(); setTimeout(installer, 350); }) : null,
            bouton('Plus tard', () => { fermerFiche(); setTimeout(menu, 350); })));
        etat = 'fin';
      }, 700);
      return;
    }
    else if (oui) V().titre(`C’est noté${prenom()}.`, 'À très vite.');
    else V().titre(`Merci${prenom()}.`, 'Bonne route.');
    setTimeout(() => {
      ouvrirFiche(
        el('h2', {}, decu ? `${chauffeur.nom} est seul à lire votre avis` : oui ? `${chauffeur.nom} fait partie de vos chauffeurs` : `Votre avis est parti chez ${chauffeur.nom}`),
        el('p', {}, decu ? 'Merci de votre franchise.' : oui ? (chauffeur.reservation ? 'Réservez votre prochain trajet ici, quand vous voulez.' : 'Sa page vous attend ici, pour le retrouver en un geste.') : 'Sa page reste ouverte si vous changez d’avis.'),
        c.length ? el('div', { class: 'puces' }, c.map((b) => el('span', {}, b.textContent))) : null,
        choix(oui ? boutonTrajet() : null,
          oui && !installee() ? bouton(`Garder ${chauffeur.nom} sur mon écran d’accueil`, () => { fermerFiche(); setTimeout(installer, 350); }, chauffeur.reservation ? undefined : 'fort') : null,
          oui ? bouton('Son profil', () => { fermerFiche(); setTimeout(() => { voirChauffeur(true); }, 350); }) : null));
      fermable(() => setTimeout(menu, 350));
      etat = 'fin';
    }, 700);
  }

  // ---------- La fiche du chauffeur (ouverte en touchant son nom, en haut) ----------

  /** Tout ce que le client veut retrouver : qui, quelle voiture, quelle catégorie, comment payer. */
  function voirChauffeur(force) {
    if (!chauffeur || envoiEnCours || etat === 'jeu') return;   // pendant un envoi ou une partie, on attend
    arreterJeu(); oterAppat();
    if (force !== true && fiche.classList.contains('ouverte')) return;   // une question est déjà posée : on ne la remplace pas
    const avant = etat;
    poseEtiquette.classList.remove('la');
    oterTrace();
    V().oterPoint();   // pas de point jaune sous la fiche : la voiture ne doit pas « arriver » pendant qu'on lit
    // « Son parcours » (K5) : ce que le chauffeur déclare (courses, note, ancienneté, badges), montré
    // étape par étape pendant que la voiture allume un quartier pour chacune. Quatre étapes au plus.
    const p = chauffeur.parcours ?? {};
    const etapes = [
      p.courses ? [nombre(p.courses), 'courses sur les plateformes VTC'] : null,
      p.note ? [`${String(p.note).replace('.', ',')} sur 5`, 'note de ses passagers'] : null,
      p.depuis ? [`Depuis ${p.depuis}`, 'chauffeur professionnel'] : null,
    ].filter(Boolean);
    const badges = (p.badges ?? []).map((b) => BADGES[b]).filter(Boolean);
    // K18 : le nombre de clients qui ont ajouté ce chauffeur (« gardent » : nom lu par les anciennes fiches).
    const ajoutes = chauffeur.ajoutes ?? chauffeur.gardent ?? 0;
    const gardent = ajoutes > 0 ? `Sur ZoniGo : ${ajoutes > 1 ? `${ajoutes} clients l’ont ajouté à leurs chauffeurs` : '1 client l’a ajouté à ses chauffeurs'}.` : '';
    const releve = p.releve ? jourEnClair(p.releve) : '';
    const declare = etapes.length || badges.length ? `Déclaré par ${chauffeur.nom}${releve ? `, relevé le ${releve}` : ''}.` : '';
    // Le parcours s'ouvre par-dessus une réservation en cours sans rien en perdre : on y revient en fermant.
    const retourner = () => {
      [0, 1, 2].forEach((i) => V().lumiere('parcours' + i, 0, 0, false));
      clearTimeout(tourParcours);
      if (avant === 'trajet') { setTimeout(lancerTrajet, 350); return true; }
      if (avant === 'suivi') { setTimeout(suivreReservation, 350); return true; }
      return false;
    };
    guide.textContent = '';   // la phrase de l'accueil ne reste pas sous les chiffres
    if (etapes.length) V().titre(etapes[0][0] + (etapes[0][1].startsWith('courses') ? ' courses.' : '.'), etapes[1] ? etapes[1][0] + '.' : '');
    // Rien de déclaré : le titre dit l'idée (K17).
    // Seulement depuis l'accueil ou la fin d'un avis, où le titre est reposé à la fermeture.
    else if (avant === 'menu' || avant === 'fin') V().titre('Votre chauffeur.', 'Pas un chauffeur au hasard.');
    ouvrirFiche(el('h2', {}, `${chauffeur.nom}, votre chauffeur`),
      etapes.length ? el('div', { class: 'etapes' }, etapes.map(([gros, petit], i) => { const e = el('div', { class: 'etape' }, el('b', {}, gros), petit); e.style.setProperty('--i', String(i)); return e; })) : null,
      badges.length ? el('div', { class: 'puces badges' }, badges.map((b) => el('span', {}, b))) : null,
      declare || gardent ? el('p', { class: 'declare' }, [declare, gardent].filter(Boolean).join(' ')) : null,
      // Le bouton qui fait avancer reste sous les yeux ; le détail du véhicule et le contact se lisent en dessous.
      choix(avant === 'menu' || avant === 'fin' ? boutonTrajet() : null,
        // Pendant une réservation, le retour reste un vrai bouton : c'est la suite attendue.
        avant === 'trajet' || avant === 'suivi' ? bouton(avant === 'trajet' ? 'Revenir à mon trajet' : 'Revenir à ma réservation', refermer, 'fort') : null),
      pourquoi(), recap(), choix(contact()));
    fermable(() => {
      if (retourner()) return;
      if (avant === 'menu' || avant === 'fin') { setTimeout(menu, 350); return; }
      etat = avant;
      if (avant === 'accueil' || avant === 'avis') { retour = true; poseEtiquette.classList.add('la'); }
    });
    // Feuille moins haute : la ville reste visible au-dessus, là où la voiture allume un quartier par étape.
    fiche.classList.add('parcours'); fiche.scrollTop = 0;
    jouerParcours(etapes.length);
  }
  /** La voiture passe d'étape en étape : chaque quartier s'allume quand le chiffre apparaît, et éclate à son passage. */
  function jouerParcours(combien) {
    clearTimeout(tourParcours);
    const haut = document.querySelector('main').getBoundingClientRect().bottom + 20;
    const bas = Math.max(haut + 40, fiche.getBoundingClientRect().top - 46);
    const pas = (i) => {
      if (i >= combien || !fiche.classList.contains('ouverte')) return;
      const x = innerWidth * (0.2 + 0.3 * i), y = i % 2 ? haut : bas;
      V().lumiere('parcours' + i, x, y, true);
      if (!calme.matches) V().aller(x, y);
      tourParcours = setTimeout(() => pas(i + 1), 900);
    };
    tourParcours = setTimeout(() => pas(0), 700);
  }
  // L'en-tête se touche à tout moment : avant, pendant ou après une réservation (sauf pendant un envoi).
  let parcoursArrive = false;
  $('chauffeur').addEventListener('click', () => {
    if (parcoursArrive || fiche.classList.contains('parcours')) return;
    const libre = etat === 'trajet' || etat === 'suivi';
    if (libre) { clearTimeout(veille); fermerFiche(); parcoursArrive = true; setTimeout(() => { parcoursArrive = false; voirChauffeur(true); }, 350); return; }
    // Depuis l'accueil ou la fin d'un avis : le parcours remplace la feuille.
    const force = etat === 'menu' || etat === 'fin';
    voirChauffeur(force);
  });

  // ---------- Garder la page du chauffeur sur l'écran d'accueil ----------

  /** La page est-elle déjà ouverte depuis l'écran d'accueil ? */
  const installee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  /** Il n'y a pas d'app pour le client : la page s'ajoute à l'écran d'accueil, à l'initiale du chauffeur. */
  function installer() {
    // L'icône gardée rouvrira la page en mode « je reviens voir mon chauffeur ».
    try { history.replaceState(null, '', adressePage('r=1')); } catch { /* adresse inchangée */ }
    const pomme = /iPhone|iPad|iPod/.test(navigator.userAgent);
    V().titre(`${chauffeur.nom},`, 'à portée de main.');
    guide.textContent = 'Sa page devient une icône sur votre téléphone.';
    ouvrirFiche(el('h2', {}, `Ajouter ${chauffeur.nom} à l’écran d’accueil`),
      el('div', { class: 'icone' }, photo ? el('span', { class: 'sceau photo', 'aria-hidden': 'true' }, el('img', { src: photo, alt: '' })) : el('span', { class: 'sceau', 'aria-hidden': 'true' }, initiale()), el('span', {}, chauffeur.nom)),
      el('ol', { class: 'pas' }, pomme
        ? [el('li', {}, 'Touchez le bouton ', el('b', {}, 'Partager'), ' de votre navigateur.'), el('li', {}, 'Choisissez ', el('b', {}, 'Sur l’écran d’accueil'), '.'), el('li', {}, 'Touchez ', el('b', {}, 'Ajouter'), '.')]
        : [el('li', {}, 'Ouvrez le ', el('b', {}, 'menu'), ' de votre navigateur (les trois points).'), el('li', {}, 'Choisissez ', el('b', {}, 'Ajouter à l’écran d’accueil'), '.'), el('li', {}, 'Validez.')]),
      choix(bouton('C’est fait', () => { fermerFiche(); setTimeout(menu, 350); }, 'fort')));
    etat = 'fin';
  }

  /**
   * La photo ou le logo du chauffeur (K8), à la place de son initiale. Elle est lue à part, après la
   * fiche, pour ne pas retarder la page. C'est une image JPEG gardée par ZoniGo : on vérifie qu'elle en
   * a bien la forme avant de la montrer. Si elle manque ou ne se lit pas, l'initiale reste.
   */
  let photo = '';
  async function montrerPhoto() {
    let recue;
    try { recue = await appeler('photo_page_client', { p_code: code }); } catch { return; }
    if (typeof recue !== 'string' || !recue.startsWith('/9j/') || !/^[A-Za-z0-9+/=]+$/.test(recue)) return;
    const image = new Image();
    image.onload = () => {
      photo = image.src;
      // Purement décorative ici : le nom du chauffeur est écrit juste à côté.
      $('sceau').replaceChildren(el('img', { src: photo, alt: '' }));
      $('sceau').classList.add('photo');
      if (V()) V().titre();   // l'en-tête a grandi : la ville remesure ce que la voiture peut bousculer
      // L'icône de l'écran d'accueil prend aussi son visage, recadré en carré.
      try {
        const toile = el('canvas', { width: '180', height: '180' }), g = toile.getContext('2d');
        const c = Math.min(image.naturalWidth, image.naturalHeight);
        g.drawImage(image, (image.naturalWidth - c) / 2, (image.naturalHeight - c) / 2, c, c, 0, 0, 180, 180);
        document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', toile.toDataURL('image/jpeg', 0.85));
      } catch { /* l'icône à l'initiale reste */ }
    };
    image.src = 'data:image/jpeg;base64,' + recue;
  }

  /** Icône et nom utilisés par le téléphone quand la page est ajoutée à l'écran d'accueil. */
  function preparerIcone() {
    document.title = `${chauffeur.nom}, votre chauffeur`;
    const titre = el('meta', { name: 'apple-mobile-web-app-title', content: chauffeur.nom });
    document.head.append(titre);
    try {
      const toile = el('canvas', { width: '180', height: '180' }), g = toile.getContext('2d');
      g.fillStyle = '#FFC454'; g.fillRect(0, 0, 180, 180);
      g.fillStyle = '#0A0F1E'; g.font = '800 104px Jakarta, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(initiale(), 90, 98);
      document.head.append(el('link', { rel: 'apple-touch-icon', href: toile.toDataURL('image/png') }));
    } catch { /* sans icône : le téléphone prendra une capture de la page */ }
  }

  // ---------- Début et recommencement ----------

  /** Première visite : on apprend à conduire, puis les avis. */
  function accueillir() {
    etat = 'accueil'; placer();
    etiquette.textContent = 'Par ici'; etiquette.classList.remove('fini', 'pret'); poseEtiquette.classList.add('la');
    V().titre(`Je suis ${chauffeur.nom},`, 'votre chauffeur.');
    guide.textContent = 'Merci pour ce trajet. Glissez le doigt : la voiture vous suit jusqu’au point jaune.';
  }

  /**
   * L'arrivée sur la page, et là où l'on revient toujours : le chauffeur, et ce qu'on peut faire avec lui.
   * La réservation est en premier (K3) ; la fiche et l'avis sont juste à côté.
   */
  /**
   * La lumière de l'accueil pour un client qui revient. De jour, la ville est tout allumée, comme avant.
   * De nuit, elle reste sombre : ce sont les phares qui la dévoilent (Sam, 26/12 : « la nuit ne
   * s'illumine plus par les phares »). Elle ne s'allume en entier qu'en récompense (finalisée, avis, cadeau).
   */
  function eclairerAccueil() {
    if (etat !== 'menu' || !V() || !(revient || installee())) return;
    if (clair) V().toutAllumer(); else V().eteindre();
  }
  function menu() {
    etat = 'menu';
    arreterJeu();
    poses.forEach((p) => p.classList.remove('la')); poseEtiquette.classList.remove('la');
    oterTrace();
    if (V()) V().oterPoint();
    eclairerAccueil();
    // Le chauffeur se présente comme tel dès le titre (demande de Sam, 26/12).
    V().titre(`${SALUT}.`, `C’est ${chauffeur.nom}, votre chauffeur.`);
    // Le mot d'accueil du chauffeur (K8), s'il en a écrit un : c'est lui qui parle, et c'est dit.
    const mot = typeof chauffeur.accueil === 'string' && chauffeur.accueil.trim() ? chauffeur.accueil.trim() : '';
    // Sous le titre : pourquoi ce chauffeur, une idée à la fois (K17). Remplace la phrase d'accueil fixe.
    tournerArguments();
    setTimeout(() => {
      if (etat !== 'menu') return;
      // Deux actions seulement (K8) : réserver, donner un avis. La fiche du chauffeur s'ouvre en touchant sa photo.
      ouvrirFiche(
        mot ? el('figure', { class: 'mot' }, el('blockquote', {}, `«\u00A0${mot}\u00A0»`), el('figcaption', {}, `Écrit par ${chauffeur.nom}`)) : null,
        choix(boutonTrajet(),
          lesBons().length ? bouton('Mon dernier bon de commande', () => void voirBon(lesBons().at(-1), menu)) : null,
          bouton('Donner un avis', () => { oterAppat(); fermerFiche(); V().eteindre(); plaques.forEach((b, i) => { b.classList.remove('choisi'); b.setAttribute('aria-pressed', 'false'); dedans[i] = false; }); manque = null; accueillir(); }, chauffeur.reservation ? 'lien' : 'fort'),
          // K18 : le client ajoute son chauffeur d'ici aussi (arrivée par le QR code), ou voit qu'il l'a déjà fait.
          ajoutPossible() ? bouton(`Ajouter ${chauffeur.nom} à mes chauffeurs`, () => { oterAppat(); fermerFiche(); setTimeout(() => demanderAjout('page', (fait) => (fait ? ajoutFait(menu) : menu())), 350); }, 'lien') : null),
        dejaAjoute());
      etat = 'menu';
      // Le cadeau à gagner se pose dans la ville, entre le titre et la feuille (voir « Les trois jeux »).
      setTimeout(() => { if (etat === 'menu') poserAppat(); }, 450);
    }, 500);
  }

  // ---------- Réserver un trajet (K3, puis K4 le 26/12/2026 : prix immédiat) ----------
  // Tout tient sur une feuille, avec un seul bouton (Sam a refusé le parcours « une question à la fois »).
  // Le client choisit ses adresses dans une liste, le jour et l'heure, et voit tout de suite son prix,
  // calculé par le serveur avec le tarif de son chauffeur. Il réserve ; le chauffeur finalise ensuite
  // dans l'app, et la page suit la réservation (Sam : une étape qui finalise la commande, jamais une
  // attente de réponse). C'est la ville qui s'anime toute seule : chaque ligne remplie allume un quartier.

  /** L'avance de l'heure de Paris sur l'heure universelle à l'instant `t`, en millisecondes (été ou hiver). */
  function avanceDeParis(t) {
    const p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(t)).forEach((x) => { p[x.type] = Number(x.value); });
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 60000) * 60000;
  }
  /**
   * Le jour et l'heure choisis se lisent TOUJOURS à l'heure de Paris, même si le téléphone du client
   * est réglé sur un autre pays : le chauffeur l'attend à l'heure d'ici. Rend null si la saisie est vide.
   */
  function heureDeParis(saisie) {
    const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(saisie ?? '');
    if (!m) return null;
    const mur = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return new Date(mur - avanceDeParis(mur - avanceDeParis(mur)));
  }

  const trajet = { depart: '', arrivee: '', quand: '', prenom: '', telephone: '', email: '', propose: '' };
  let sansMerci = false;           // le client a refusé le mot de merci d'après le trajet (pilote, P1)
  /** Le lieu choisi dans la liste pour le départ et pour l'arrivée (sans lui, pas de prix). */
  const lieux = { depart: null, arrivee: null };
  /** Le prix reçu du serveur pour ce départ, cette arrivée et ce moment : { prix, km, minutes, quand }. */
  let devis = null;
  /**
   * La feuille a deux temps, sur le même écran (Sam, 26/12) : d'abord le trajet et son prix, puis,
   * quand le client a touché « Continuer », son nom et son téléphone. Le prix s'affirme, on ne demande
   * pas « ça vous va ? » : une question inviterait à marchander.
   */
  let suite = false;
  // « Proposer un autre prix » (K7) : le second temps demande aussi le prix que le client propose.
  let offre = false;
  /** Le numéro sans espaces ni points ; « +33 (0)6… » devient « +336… » (mêmes règles que reserver_trajet). */
  const numeroPropre = (t) => t.replace(/[\s\u00A0\u202F.\-()]/g, '').replace(/^\+330/, '+33');
  /** Le moment choisi, ou null s'il manque ou s'il est à moins de 30 minutes. */
  const moment = () => {
    const d = heureDeParis(trajet.quand);
    return d && d.getTime() - Date.now() > 30 * 60000 ? d : null;
  };
  /** Les lignes de la feuille, dans l'ordre. Le titre est celui qu'on montre tant que la ligne est vide. */
  const LIGNES = [
    { cle: 'depart', nom: 'Départ', aide: 'Adresse, gare, hôtel', mini: 3, maxi: 120, auto: 'off', blanc: 'Où est-ce que', jaune: 'je vous emmène ?', manque: 'Choisissez votre adresse de départ dans la liste.' },
    { cle: 'arrivee', nom: 'Arrivée', aide: 'Où allez-vous ?', mini: 3, maxi: 120, auto: 'off', blanc: 'Et où', jaune: 'allez-vous ?', manque: 'Choisissez votre adresse d’arrivée dans la liste.' },
    { cle: 'quand', nom: 'Quand', aide: '', mini: 2, maxi: 20, auto: 'off', type: 'datetime-local', blanc: 'Quand', jaune: 'partez-vous ?', manque: 'Choisissez le jour et l’heure, au moins 30 minutes à l’avance.' },
    { cle: 'prenom', nom: 'Prénom et nom', aide: 'Léa Martin', mini: 2, maxi: 60, auto: 'name', blanc: 'Parfait.', jaune: 'À quel nom ?', manque: 'Indiquez votre prénom et votre nom.' },
    { cle: 'telephone', nom: 'Téléphone', aide: '06…', mini: 9, maxi: 20, auto: 'tel', type: 'tel', blanc: 'Parfait.', jaune: 'À quel nom ?', manque: 'Ce numéro ne semble pas complet.' },
    // Demandé (Sam, 26/12) : c'est par e-mail que la confirmation et le bon de commande arrivent si le
    // client a refermé la page. La ligne dit pourquoi on le demande.
    { cle: 'email', nom: 'E-mail, pour recevoir votre confirmation', aide: 'lea@exemple.fr', mini: 6, maxi: 120, auto: 'email', type: 'email', blanc: 'Parfait.', jaune: 'À quel nom ?', manque: 'Indiquez votre e-mail : votre confirmation et votre bon de commande y arrivent.' },
  ];
  /** La ligne est-elle bien remplie ? Mêmes règles que le serveur (fonction « reservation » et reserver_trajet). */
  const ligneBonne = (l) => {
    const v = trajet[l.cle].trim();
    if (l.cle === 'telephone') return /^\+?[0-9]{9,15}$/.test(numeroPropre(v));
    if (l.cle === 'email') return /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(v);
    if (l.cle === 'quand') return moment() !== null;
    if (l.cle === 'depart' || l.cle === 'arrivee') return lieux[l.cle] !== null;
    return v.length >= l.mini;
  };
  /** Les quatre quartiers du trajet : départ, arrivée, quand, à quel nom (nom et téléphone ensemble). */
  const quartierBon = (i) => (i < 3 ? ligneBonne(LIGNES[i]) : ligneBonne(LIGNES[3]) && ligneBonne(LIGNES[4]));
  const allumes = [false, false, false, false];
  let titreTrajet = '';   // le dernier titre posé, pour ne pas le rejouer à chaque lettre
  // Le prix arrive comme un moment (K8) : la feuille se baisse, la voiture trace le trajet, l'arrivée
  // s'allume, puis la feuille remonte, repliée sur le prix. `replie` : les trois lignes du trajet sont cachées.
  let replie = false;
  let momentJoue = '';    // le trajet (départ et arrivée) dont le moment a déjà été joué : il ne se rejoue pas
  let momentEnCours = 0;  // la minuterie de secours du moment
  let remontrerCarte = null;   // remet la vraie carte sous le prix déjà affiché ; posé par la feuille du trajet
  let finDuMoment = null; // ce qui termine le moment en cours (montre le prix, remonte la feuille) ; null hors d'un moment
  const reperes = [$('repereA'), $('repereB')];
  /** Efface le trajet tracé dans la ville et ses deux étiquettes. */
  function oterTrace() {
    clearTimeout(momentEnCours); finDuMoment = null;
    reperes.forEach((r) => r.classList.remove('la'));
    // Sans trajet, la vraie carte repart aussi (la ville s'en charge, en fondu).
    if (V()) V().tracer();
  }
  /**
   * Où poser le départ et l'arrivée dans la ville : dans la bande visible entre le titre et la feuille
   * repliée, en gardant la VRAIE direction du trajet (le nord en haut). Seule la longueur est adaptée à l'écran.
   */
  const bandeDuTrajet = () => {
    const haut = document.querySelector('main').getBoundingClientRect().bottom + 34;
    return { haut, bas: Math.max(haut + 80, innerHeight - 395), gauche: 46, droite: innerWidth - 46 };
  };
  function boutsDuTrajet(depart, arrivee) {
    const { haut, bas, gauche, droite } = bandeDuTrajet();
    let dx = (arrivee.longitude - depart.longitude) * Math.cos(depart.latitude * Math.PI / 180), dy = depart.latitude - arrivee.latitude;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < 1e-9) { dx = 1; dy = -0.4; }
    // La plus grande longueur qui tient dans la bande, sans dépasser ce qui reste agréable à suivre des yeux.
    const k = Math.min((droite - gauche) / Math.abs(dx || 1e-9), (bas - haut) / Math.abs(dy || 1e-9), 340 / Math.hypot(dx, dy));
    const cx = (gauche + droite) / 2, cy = (haut + bas) / 2;
    return [{ x: cx - dx * k / 2, y: cy - dy * k / 2 }, { x: cx + dx * k / 2, y: cy + dy * k / 2 }];
  }
  /** Pose une étiquette près d'un bout du trajet, du côté opposé à l'autre bout, sans sortir de l'écran. */
  function poserRepere(r, texte, ici, autre) {
    r.textContent = texte;
    // Au-dessus du point. Pour le point du bas, quand les deux sont presque l'un sous l'autre, l'étiquette
    // se met À CÔTÉ du point (vers le milieu de l'écran) : en dessous, elle passait sous la feuille du prix.
    const aCote = ici.y > autre.y && Math.abs(ici.x - autre.x) < 120;
    const cote = ici.x < innerWidth / 2 ? 1 : -1;
    const x = aCote ? ici.x + cote * (r.offsetWidth / 2 + 22) : ici.x;
    r.style.setProperty('left', Math.max(70, Math.min(innerWidth - 70, x)) + 'px');
    r.style.setProperty('top', (aCote ? ici.y : ici.y - 26) + 'px');
    r.classList.add('la');
  }
  /** Le client a demandé moins d'animations à son téléphone : les quartiers s'allument, la voiture ne part pas seule. */
  const calme = matchMedia('(prefers-reduced-motion: reduce)');

  /** Appelle la fonction serveur « reservation ». Un refus expliqué par le serveur est écrit pour le client. */
  async function servir(action, corps) {
    const controle = new AbortController();
    const minuterie = setTimeout(() => controle.abort(), 12000);
    let repondu = false;
    attendre();
    try {
      const r = await fetch(`${BASE}/functions/v1/reservation`, {
        method: 'POST',
        headers: { apikey: CLE, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, code, ...corps }),
        signal: controle.signal,
      });
      repondu = true;
      const recu = await r.json().catch(() => null);
      if (!r.ok) {
        const erreur = new Error(`Serveur : ${r.status}`);
        if (recu && typeof recu.erreur === 'string') erreur.pourLeClient = recu.erreur;
        erreur.recu = recu;
        throw erreur;
      }
      return recu;
    } finally {
      clearTimeout(minuterie); finAttente(repondu);
    }
  }

  // La clé de suivi de la réservation reste sur le téléphone du client (et nulle part ailleurs chez lui) :
  // c'est elle qui lui permet de retrouver sa réservation en rouvrant la page, sans compte.
  const CLE_SUIVI = () => 'zonigo.reservation.' + code;
  // Plusieurs réservations peuvent se suivre (cinq au plus). Le client peut en faire une autre sans
  // attendre que la première soit finalisée (retour de Sam, 26/12) : l'accueil les liste toutes.
  // `courant` : la clé de celle que la page montre ; sans elle, c'est la dernière faite.
  let courant = null;
  const lesSuivis = () => { try { const s = JSON.parse(localStorage.getItem(CLE_SUIVI()) ?? '[]'); return Array.isArray(s) ? s.filter((x) => x && typeof x.jeton === 'string') : []; } catch { return []; } };
  const lireSuivi = () => { const tous = lesSuivis(); return tous.find((x) => x.jeton === courant) ?? tous.at(-1) ?? null; };
  const ecrireSuivis = (tous) => {
    try { if (tous.length) localStorage.setItem(CLE_SUIVI(), JSON.stringify(tous.slice(-5))); else localStorage.removeItem(CLE_SUIVI()); } catch { /* navigation privée : on continue sans mémoire */ }
  };
  /** Garde une réservation, qui devient celle qu'on montre. */
  const garderSuivi = (s) => { ecrireSuivis([...lesSuivis().filter((x) => x.jeton !== s.jeton), s]); courant = s.jeton; };
  /** Oublie UNE réservation, désignée par sa clé : jamais « celle qu'on montre », qui a pu changer entre-temps. */
  const oublierSuivi = (jeton) => { ecrireSuivis(lesSuivis().filter((x) => x.jeton !== jeton)); if (courant === jeton) courant = null; };
  /** Complète une réservation gardée (vue, résumé) sans changer sa place dans la liste. */
  const noterSuivi = (jeton, plus) => ecrireSuivis(lesSuivis().map((x) => (x.jeton === jeton ? { ...x, ...plus } : x)));

  // Les réservations passées (K6) : la page ne les suit plus, mais garde leur clé pour que le client
  // retrouve son bon de commande. Cinq au plus. Une clé n'est jamais oubliée sur une réponse vide : le bon
  // peut simplement ne pas être encore établi (le chauffeur n'a pas fini d'écrire son identité).
  const CLE_BONS = () => 'zonigo.bons.' + code;
  const lesBons = () => { try { const s = JSON.parse(localStorage.getItem(CLE_BONS()) ?? '[]'); return Array.isArray(s) ? s.filter((j) => typeof j === 'string') : []; } catch { return []; } };
  const garderBons = (liste) => { try { if (liste.length) localStorage.setItem(CLE_BONS(), JSON.stringify(liste.slice(-5))); else localStorage.removeItem(CLE_BONS()); } catch { /* navigation privée */ } };
  const ajouterBon = (jeton) => garderBons([...lesBons().filter((j) => j !== jeton), jeton]);

  /**
   * Les boutons d'entrée. « Réserver un trajet » est toujours là si le chauffeur prend des réservations,
   * même quand une réservation est déjà en cours ; les réservations déjà faites se retrouvent juste dessous,
   * même si le chauffeur n'en prend plus de nouvelles.
   */
  /**
   * Sur iPhone, le clavier ne s'ouvre que pendant le geste du doigt. La feuille du trajet arrive 350 ms plus tard :
   * une ligne invisible prend donc le clavier tout de suite, puis le passe à la ligne « Arrivée ».
   */
  function ouvrirDestination() {
    arreterJeu();
    const relais = el('input', { class: 'relais', type: 'text', tabindex: '-1', 'aria-label': 'Votre destination' });
    fermerFiche();   // d'abord : fermer la feuille retire la main à ce qui l'avait
    if (!trajet.arrivee) { document.body.append(relais); relais.focus({ preventScroll: true }); }
    setTimeout(() => {
      // Quoi qu'il arrive à la feuille, la ligne invisible ne reste pas : elle garderait le clavier ouvert.
      try { lancerTrajet(); if (relais.isConnected && !trajet.arrivee) $('trajet-arrivee')?.focus({ preventScroll: true }); } finally { relais.remove(); }
    }, 350);
  }
  function boutonTrajet() {
    const n = lesSuivis().length;
    const reserver = chauffeur.reservation
      // Le titre demande « Où est-ce que je vous emmène ? » : la réponse s'écrit ici (K16). Le bouton a l'allure d'une
      // ligne à remplir et ouvre la feuille du trajet, le curseur déjà sur l'arrivée.
      ? el('button', { type: 'button', class: 'destination', 'aria-label': aCadeau() ? `Votre destination, −${chauffeur.cadeau} % : réserver un trajet avec votre réduction` : 'Votre destination : réserver un trajet', onclick: ouvrirDestination },
        el('span', {}, aCadeau() ? `Votre destination · −${chauffeur.cadeau} %` : 'Votre destination'), el('i', { 'aria-hidden': 'true' }))
      : null;
    if (!n) return reserver;
    const voir = n === 1
      ? bouton('Ma réservation', () => { courant = null; statutVu = ''; fermerFiche(); setTimeout(suivreReservation, 350); }, reserver ? undefined : 'fort')
      : el('button', { type: 'button', class: reserver ? undefined : 'fort', onclick: () => { fermerFiche(); setTimeout(listerReservations, 350); } }, 'Mes réservations', el('small', { class: 'compte' }, String(n)));
    return [reserver, voir];
  }

  /** Plusieurs réservations en cours : la liste, la plus récente en premier. Un appui ouvre son suivi. */
  function listerReservations() {
    const tous = lesSuivis().reverse();
    if (tous.length < 2) { courant = null; void suivreReservation(); return; }
    V().titre('Vos', 'réservations.');
    guide.textContent = '';
    ouvrirFiche(el('h2', {}, `${tous.length} réservations avec ${chauffeur.nom}`),
      choix(tous.map((x, i) => bouton(typeof x.resume === 'string' && x.resume ? x.resume : `Réservation ${tous.length - i}`,
        () => { courant = x.jeton; statutVu = ''; fermerFiche(); setTimeout(suivreReservation, 350); }))));
    fermable(() => setTimeout(menu, 350));
  }

  /** Où poser le quartier d'une ligne : en zigzag dans ce qui reste visible de la ville, au-dessus de la feuille. */
  function quartier(i) {
    const haut = document.querySelector('main').getBoundingClientRect().bottom + 18;
    const bas = Math.max(haut + 40, fiche.getBoundingClientRect().top - 46);
    return { x: innerWidth * (0.17 + 0.22 * i), y: i % 2 ? bas : haut };
  }

  // La feuille monte ou grandit (le prix apparaît, le clavier s'ouvre) : la voiture monte avec elle
  // au lieu de disparaître dessous. C'est ce mouvement qui donne la vie au parcours (retour de Sam, 26/12).
  new ResizeObserver(() => {
    if (etat !== 'trajet' || calme.matches || !V()) return;
    const bord = fiche.getBoundingClientRect().top - 46, a = V().auto;
    if (a.y > bord) V().aller(a.x, Math.max(bord, 60));
  }).observe(fiche);

  /** Après chaque changement : la ville suit ce qui est écrit, sans rien demander au client. */
  function animerTrajet() {
    if (etat !== 'trajet') return;
    let dernier = -1;
    allumes.forEach((etait, i) => {
      const bon = quartierBon(i);
      if (bon === etait) return;
      allumes[i] = bon;
      const q = quartier(i);
      V().lumiere('trajet' + i, q.x, q.y, bon);
      if (bon) dernier = i;
    });
    // La voiture rejoint toute seule le quartier qui vient de s'allumer : sa ligne jaune dessine le trajet.
    if (dernier >= 0 && !calme.matches) { const q = quartier(dernier); V().aller(q.x, q.y); }
    const manquante = LIGNES.find((l) => !ligneBonne(l));
    // Dès que le prix est là, c'est lui le titre : le client n'attend rien.
    const [blanc, jaune] = devis && suite && offre ? ['Votre prix,', `${chauffeur.nom} vous répond.`] : devis && !(suite && manquante) ? [`${devis.prix} €.`, 'Prix fixe.'] : manquante ? [manquante.blanc, manquante.jaune] : ['Un instant…', ''];
    if (blanc + jaune !== titreTrajet) { titreTrajet = blanc + jaune; V().titre(blanc, jaune); }
  }

  /** La feuille unique. `refus` : ce que le serveur a répondu à un premier envoi. */
  function lancerTrajet(refus) {
    oterAppat(); delete fiche.dataset.suivi;
    // Les vraies rues se chargent pendant que le client écrit ses adresses (K11). Sans elles, rien ne casse.
    if (!calme.matches) void window.__carte?.charger();
    poses.forEach((p) => p.classList.remove('la')); poseEtiquette.classList.remove('la');
    oterTrace();
    V().eteindre(); allumes.fill(false); titreTrajet = ''; replie = false;
    guide.textContent = '';
    const alerte = el('p', { class: 'alerte', role: 'alert', id: 'trajet-alerte' }, refus ?? '');
    const envoyer = el('button', { class: 'fort', type: 'submit' }, 'Continuer');
    // Le prix : vide tant que départ, arrivée et moment ne sont pas choisis.
    // Le montant monte de zéro au prix : il n'est pas lu chiffre par chiffre, le lecteur d'écran reçoit le prix entier.
    const montant = el('b', { 'aria-hidden': 'true' }), detail = el('span', {}), enMots = el('span', { class: 'vu' });
    const prix = el('div', { class: 'prix', role: 'status', hidden: true }, montant, enMots, el('div', {}, el('strong', {}, 'Prix fixe, tout compris'), detail));
    /** Le prix monte de zéro jusqu'à lui, en moins d'une seconde. */
    const monter = (jusqua) => {
      const debut = performance.now();
      const pas = (t) => {
        if (!devis || devis.prix !== jusqua) return;
        const k = Math.min(1, (t - debut) / 800);
        montant.textContent = `${Math.round(jusqua * (1 - (1 - k) ** 3))} €`;
        if (k < 1) requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    };
    let attente = 0, numero = 0;
    let montrer = () => {};   // défini plus bas, quand les lignes existent

    /** Montre le prix reçu, ou l'efface. */
    const poserDevis = (d) => {
      devis = d;
      prix.hidden = !d;
      noteMerci.hidden = !(d && d.merci);
      // Le moment est redit en mots, à l'heure de Paris : le client voit ce qu'il réserve avant d'envoyer.
      if (d) { montant.textContent = enMots.textContent = `${d.prix} €`; detail.textContent = `${d.quand} · ${String(d.km).replace('.', ',')} km · environ ${d.minutes} min`; }
      // Plus de prix (le trajet a changé) : on revient au premier temps, les lignes du trajet reviennent.
      if (!d) { suite = false; replie = false; oterTrace(); }
      montrer();
      titreTrajet = ''; animerTrajet();
    };
    /** Départ, arrivée et moment choisis : on demande le prix. Une réponse en retard sur un autre trajet est ignorée. */
    const chiffrer = async () => {
      const quand = moment(), moi = ++numero;
      poserDevis(null);
      if (!lieux.depart || !lieux.arrivee || !quand) return;
      try {
        const d = await servir('prix', { depart: lieux.depart, arrivee: lieux.arrivee, moment: quand.toISOString(), cadeau: aCadeau() });
        if (moi !== numero || etat !== 'trajet') return;
        // Premier prix de ce trajet : il arrive comme un moment. Ensuite (autre heure, retour sur la feuille), il s'affiche simplement.
        const cle = lieux.depart.sceau + lieux.arrivee.sceau;
        if (calme.matches || document.documentElement.classList.contains('clavier')) { poserDevis(d); return; }
        // Le client est encore dans une ligne (il règle l'heure, par exemple) : on ne lui retire pas la
        // feuille des mains. Le prix s'affiche, et le moment se joue quand il quitte la ligne.
        const enMain = document.activeElement;
        if (enMain instanceof HTMLInputElement && fiche.contains(enMain)) {
          poserDevis(d);
          enMain.addEventListener('blur', () => setTimeout(() => {
            if (moi !== numero || etat !== 'trajet' || devis !== d || suite || !fiche.classList.contains('ouverte')) return;
            if (document.activeElement instanceof HTMLInputElement && fiche.contains(document.activeElement)) return;
            // Trajet déjà montré (seule l'heure a changé) : la carte revient, sans rejouer le moment.
            if (momentJoue === cle) { if (!document.documentElement.classList.contains('clavier')) reprendreCarte(d); return; }
            momentJoue = cle; jouerMoment(d, moi);
          }, 250), { once: true });
          return;
        }
        // Même trajet repris après une modification (autre heure, par exemple) : la vraie carte revient en
        // fondu avec le chemin déjà tracé, et le prix se replie dessous. On ne refait pas attendre la voiture.
        if (cle === momentJoue) { reprendreCarte(d); return; }
        momentJoue = cle;
        jouerMoment(d, moi);
      } catch (e) {
        if (moi === numero) alerte.textContent = e.pourLeClient ?? 'Le prix n’a pas pu être calculé. Vérifiez votre connexion.';
      }
    };

    /** Le prix d'un trajet déjà montré : la carte et le chemin reviennent tout de suite (retour de Sam, 26/12). */
    const reprendreCarte = (d) => {
      const depart = lieux.depart, arrivee = lieux.arrivee;
      // Les quartiers des lignes s'éteignent : sur la vraie carte, seul le trajet est éclairé.
      [0, 1, 2].forEach((i) => V().lumiere('trajet' + i, 0, 0, false)); allumes[0] = allumes[1] = allumes[2] = true;
      replie = true;
      poserDevis(d);
      let plan = null;
      try { plan = window.__carte?.plan(depart, arrivee, bandeDuTrajet(), innerWidth, innerHeight) ?? null; } catch { plan = null; }
      // Sans vraie carte (hors Île-de-France, fichier absent) : le prix replié suffit, comme avant.
      if (!plan) return;
      V().carte(plan);
      V().tracer(plan.a, plan.b, null, plan.chemin); V().boucler();
      poserRepere(reperes[0], bref(depart.nom), plan.a, plan.b);
      poserRepere(reperes[1], bref(arrivee.nom), plan.b, plan.a);
    };

    /**
     * Le moment du prix : la feuille se baisse, la voiture va au départ puis trace le trajet jusqu'à
     * l'arrivée, qui s'allume ; le prix monte alors de zéro et la feuille remonte toute seule, repliée
     * sur lui. Le client n'a rien à toucher. S'il part ou change le trajet entre-temps, tout s'arrête.
     */
    const jouerMoment = (d, moi) => {
      const depart = lieux.depart, arrivee = lieux.arrivee;
      clearTimeout(attente);
      fermerFiche();
      // Les quartiers des lignes s'éteignent : la ville ne montre plus que le trajet.
      V().eteindre(); allumes.fill(false); allumes[0] = allumes[1] = allumes[2] = true;
      // Un titre court, posé AVANT de mesurer la place qui reste : le trajet se dessine sous lui.
      titreTrajet = 'moment'; V().titre('Votre trajet', 'se dessine.');
      // La vraie carte (K11) : les vraies rues et le vrai chemin, si le fichier des rues est arrivé et que le
      // trajet est dedans. Sinon, l'illustration et un trait droit, comme avant.
      let plan = null;
      try { plan = window.__carte?.plan(depart, arrivee, bandeDuTrajet(), innerWidth, innerHeight) ?? null; } catch { plan = null; }
      const [a, b] = plan ? [plan.a, plan.b] : boutsDuTrajet(depart, arrivee);
      if (plan) V().carte(plan);
      poserRepere(reperes[0], bref(depart.nom), a, b);
      reperes[1].classList.remove('la');
      let fini = false;
      /** `arrivee` : la voiture est vraiment arrivée (sinon c'est le secours, ou l'écran qui a changé). */
      const fin = (estArrivee) => {
        if (fini) return; fini = true;
        clearTimeout(momentEnCours); finDuMoment = null;
        if (moi !== numero || etat !== 'trajet') { oterTrace(); return; }
        if (!estArrivee) V().boucler();   // moment écourté : le chemin se montre quand même en entier
        // « … s’allume » seulement si le quartier s'est vraiment allumé.
        poserRepere(reperes[1], estArrivee ? `${bref(arrivee.nom)} s’allume` : bref(arrivee.nom), b, a);
        replie = true;
        poserDevis(d); monter(d.prix);
        fiche.classList.add('ouverte');
        // Le clavier physique et le lecteur d'écran reprennent là où l'on continue.
        envoyer.focus({ preventScroll: true });
      };
      finDuMoment = fin;
      V().tracer(a, b, () => fin(true), plan?.chemin);
      // Secours : si la voiture est détournée (le client a touché la ville), le prix arrive quand même.
      // Sur la vraie carte, le chemin est plus long qu'un trait droit : on lui laisse un peu plus de temps.
      momentEnCours = setTimeout(() => fin(false), plan ? 6000 : 3600);
    };

    const texteMerci = el('span', {});
    const boutonMerci = el('button', { type: 'button', class: 'lien' });
    const noteMerci = el('p', { class: 'merci-prevenu', hidden: '' }, texteMerci, ' ', boutonMerci);
    /** La phrase et son lien, selon que le client garde ou refuse le merci. */
    const direMerci = () => {
      texteMerci.textContent = sansMerci ? `Entendu, ${chauffeur.nom} ne vous écrira pas après le trajet.` : `Après le trajet, ${chauffeur.nom} vous envoie un mot de merci, et rien de plus.`;
      boutonMerci.textContent = sansMerci ? 'Finalement, je veux bien' : 'Je préfère ne rien recevoir';
    };
    boutonMerci.addEventListener('click', () => { sansMerci = !sansMerci; direMerci(); });
    direMerci();
    const champs = LIGNES.map((l) => {
      const adresse = l.cle === 'depart' || l.cle === 'arrivee';
      const champ = el('input', { id: 'trajet-' + l.cle, type: l.type ?? 'text', inputmode: l.type === 'tel' ? 'tel' : l.type === 'email' ? 'email' : undefined, autocapitalize: l.type === 'email' ? 'none' : undefined, autocomplete: l.auto, maxlength: l.type === 'datetime-local' ? undefined : String(l.maxi), placeholder: l.aide || undefined, 'aria-describedby': 'trajet-alerte', enterkeyhint: l.cle === 'email' ? 'send' : 'next' });
      champ.value = trajet[l.cle];
      // Adresses : pas de correction automatique. Sur iPhone, une correction pas encore validée (« Eiffel » proposé
      // au-dessus du clavier) se validait juste après le choix d'une adresse et l'annulait.
      if (adresse) { champ.setAttribute('autocorrect', 'off'); champ.setAttribute('spellcheck', 'false'); }
      const dejaCherche = new Map();   // les recherches déjà faites pendant cette visite : la liste revient tout de suite
      if (l.cle === 'quand') {
        // Pas avant dans 30 minutes ; à l'heure de Paris, au format qu'attend ce champ.
        const tot = new Date(Date.now() + 35 * 60000 + avanceDeParis(Date.now()));
        champ.min = tot.toISOString().slice(0, 16);
      }
      const liste = adresse ? el('div', { class: 'lieux', role: 'listbox', 'aria-label': `Adresses proposées pour ${l.nom.toLowerCase()}` }) : null;
      const ligne = el('label', { class: 'ligne', for: 'trajet-' + l.cle }, el('small', {}, l.nom), champ);
      // Sous l'e-mail (pilote, P1) : le client est prévenu du merci et peut le refuser d'un appui. La note
      // n'apparaît que si le chauffeur de cette page envoie des mercis (le serveur le dit avec le prix).
      const bloc = adresse ? el('div', {}, ligne, liste) : l.cle === 'email' ? el('div', {}, ligne, noteMerci) : ligne;
      let recherche = 0, tour = 0;
      /** Les lieux proposés sous la ligne ; en toucher un le choisit. */
      // Pendant que des adresses sont proposées (retour de Sam, 26/12) : la feuille ne garde que la ligne
      // qu'on écrit et quatre adresses au plus. La ligne reste ainsi visible juste au-dessus du clavier, au
      // lieu d'être poussée hors de l'écran par la liste. Les autres lignes reviennent dès qu'on a choisi.
      const seule = (oui) => { bloc.classList.toggle('ici', oui); formulaire.classList.toggle('cherche', oui); };
      const vider = () => { liste.replaceChildren(); seule(false); };
      const proposer = (trouves) => {
        seule(trouves.length > 0 && document.activeElement === champ);
        liste.replaceChildren(...trouves.slice(0, 4).map((t) => {
          const texte = t.adresse && !t.adresse.startsWith(t.nom) ? `${t.nom}, ${t.adresse}` : t.adresse || t.nom;
          const b = el('button', { type: 'button', role: 'option' }, el('b', {}, t.nom), t.adresse ? el('span', {}, t.adresse) : null);
          // Sur iPhone, l'appui fait d'abord quitter la ligne : le clavier se ferme, la feuille descend, et le
          // « clic » tombe à côté de l'adresse (retour de Sam, 26/12 : « je n'arrive pas à sélectionner »).
          // On choisit donc dès que le doigt se lève sur l'adresse, sans laisser la ligne perdre la main.
          let choisi = false;
          const garder = (ev) => ev.preventDefault();
          b.addEventListener('pointerdown', garder); b.addEventListener('mousedown', garder);
          // Le doigt a glissé (défilement de la feuille, geste pour la refermer) : ce n'est pas un choix.
          let pose = null;
          b.addEventListener('touchstart', (ev) => { const t = ev.touches[0]; pose = t ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
          b.addEventListener('touchend', (ev) => {
            const t = ev.changedTouches[0];
            if (!ev.cancelable || !pose || !t || Math.hypot(t.clientX - pose.x, t.clientY - pose.y) > 10) return;
            ev.preventDefault(); choisir();
          });
          b.addEventListener('click', () => choisir());
          const choisir = () => {
            if (choisi) return; choisi = true;
            champ.value = texte.slice(0, l.maxi); trajet[l.cle] = champ.value;
            // Le lieu repart tel que le serveur l'a proposé, avec son sceau : c'est lui qui fait foi pour le prix.
            lieux[l.cle] = t;
            // Une recherche encore en route ne doit pas rouvrir la liste.
            ++tour; clearTimeout(recherche);
            vider(); ligne.classList.add('ok');
            void chiffrer();
            // La ligne suivante encore vide prend la main : le client enchaîne sans chercher.
            const apres = champs.find((c) => !ligneBonne(c.l));
            if (apres && apres.l.cle !== 'quand') apres.champ.focus(); else champ.blur();
          };
          return b;
        }));
      };
      const suivre = (toutDeSuite) => {
        trajet[l.cle] = champ.value.trim().slice(0, l.maxi);
        ligne.classList.toggle('ok', ligneBonne(l));
        clearTimeout(attente);
        // Un court silence après la dernière lettre : le quartier ne clignote pas à chaque frappe.
        attente = setTimeout(animerTrajet, toutDeSuite ? 0 : 500);
      };
      champ.addEventListener('input', () => {
        alerte.textContent = '';
        if (adresse) {
          // Un changement arrivé après le choix, alors que la ligne n'a plus la main (correction automatique
          // du téléphone) : ce n'est pas le client qui écrit. Le choix tient, son texte est remis.
          if (lieux[l.cle] && document.activeElement !== champ) { champ.value = trajet[l.cle]; return; }
          // Le texte a changé : le lieu choisi ne vaut plus, et le prix non plus.
          if (lieux[l.cle]) { lieux[l.cle] = null; void chiffrer(); }
          clearTimeout(recherche);
          const texte = champ.value.trim(), moi = ++tour;
          if (texte.length < 3) vider();
          else recherche = setTimeout(async () => {
            try {
              const cle = texte.toLowerCase();
              const trouves = dejaCherche.get(cle) ?? (await servir('adresses', { q: texte })).lieux ?? [];
              if (trouves.length) dejaCherche.set(cle, trouves);   // une liste vide (panne passagère) ne se garde pas
              if (moi === tour) proposer(trouves);
            } catch { /* pas de liste : le client réessaie en écrivant */ }
          }, 220);   // un court silence après la dernière lettre (350 ms avant : la liste tardait)
        }
        suivre(false);
      });
      champ.addEventListener('change', () => { suivre(true); if (l.cle === 'quand') void chiffrer(); });
      if (adresse) {
        // Le client quitte la ligne sans choisir : les autres lignes reviennent (après l'appui sur une adresse,
        // qui fait lui aussi quitter la ligne). Il y revient : la liste reprend toute la feuille.
        champ.addEventListener('blur', () => setTimeout(() => { if (bloc.classList.contains('ici') && document.activeElement !== champ) seule(false); }, 250));
        champ.addEventListener('focus', () => { if (liste.childElementCount) seule(true); });
      }
      // « Suivant » sur le clavier passe à la ligne d'après ; seule la dernière ligne envoie.
      champ.addEventListener('keydown', (ev) => {
        const apres = document.getElementById('trajet-' + (LIGNES[LIGNES.indexOf(l) + 1] ?? {}).cle);
        // Les autres lignes reviennent d'abord : une ligne cachée ne peut pas prendre la main.
        if (ev.key === 'Enter' && apres) { ev.preventDefault(); if (adresse) seule(false); apres.focus(); }
      });
      ligne.classList.toggle('ok', ligneBonne(l));
      return { l, champ, ligne, bloc };
    });
    const paire = el('div', { class: 'paire' }, champs[3].bloc, champs[4].bloc);
    // La proposition de prix (K7) : une ligne de plus au second temps, seulement si le client l'a demandée.
    const champPropose = el('input', { id: 'trajet-propose', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: '4', placeholder: '€', 'aria-describedby': 'trajet-alerte', enterkeyhint: 'next' });
    champPropose.value = trajet.propose;
    const lignePropose = el('label', { class: 'ligne', for: 'trajet-propose' }, el('small', {}, 'Votre proposition, en euros'), champPropose);
    /** Le prix proposé : un nombre entier d'euros, sous le prix du chauffeur. Sinon null. */
    const proposition = () => { const n = /^\d{1,4}$/.test(trajet.propose) ? Number(trajet.propose) : 0; return devis && n >= 1 && n < devis.prix ? n : null; };
    champPropose.addEventListener('input', () => { alerte.textContent = ''; champPropose.removeAttribute('aria-invalid'); trajet.propose = champPropose.value.replace(/[^\d]/g, ''); lignePropose.classList.toggle('ok', proposition() !== null); });
    champPropose.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); champs[3].champ.focus(); } });
    // Le lien discret sous « Continuer » : jamais une question, le prix s'affirme. Absent si le chauffeur
    // n'en prend pas, ou si le prix porte déjà son cadeau de bienvenue.
    const proposer = bouton('Proposer un autre prix', () => { offre = true; suite = true; alerte.textContent = ''; montrer(); titreTrajet = ''; animerTrajet(); champPropose.focus(); }, 'lien');
    // Au second temps d'une proposition : revenir au prix du chauffeur, sans rien ressaisir.
    // Il réserve vraiment : la feuille part au prix du chauffeur (ou montre la ligne qui manque).
    const plein = bouton('', () => { offre = false; alerte.textContent = ''; montrer(); titreTrajet = ''; animerTrajet(); envoyer.focus(); formulaire.requestSubmit(envoyer); }, 'lien');
    const fin = el('p', { class: 'fin' }, `${chauffeur.nom} seul voit vos coordonnées.`);
    // Second temps : le trajet se replie dans la ligne du prix ; ce lien le rouvre.
    const modifier = bouton('Modifier le trajet', () => { suite = false; offre = false; replie = false; alerte.textContent = ''; montrer(); titreTrajet = ''; animerTrajet(); }, 'lien');
    /** Met la feuille dans son temps : le trajet et « Continuer », ou le nom et « Réserver à … ». */
    montrer = () => {
      // Après le moment du prix, les trois lignes du trajet se replient : il reste le prix et « Continuer ».
      const cache = suite || (replie && Boolean(devis));
      champs.slice(0, 3).forEach((c) => { c.bloc.hidden = cache; });
      paire.hidden = champs[5].bloc.hidden = fin.hidden = !suite;
      modifier.hidden = !cache;
      const peutProposer = Boolean(devis) && chauffeur.propositions === true && !devis.remise;
      if (!peutProposer) offre = false;
      proposer.hidden = suite || !peutProposer;
      lignePropose.hidden = plein.hidden = !(suite && offre);
      lignePropose.classList.toggle('ok', proposition() !== null);
      if (devis) plein.textContent = `Réserver à ${devis.prix} € tout de suite`;
      const fort = prix.querySelector('strong');
      if (devis && suite) {
        fort.textContent = `${court(lieux.depart.nom)} vers ${court(lieux.arrivee.nom)}`;
        detail.textContent = devis.quand;
      } else if (devis) {
        fort.textContent = devis.remise ? `Cadeau de ${chauffeur.nom} compris (−${devis.remise} %)` : 'Prix fixe, tout compris';
        detail.textContent = `${devis.remise ? `au lieu de ${devis.plein} € · ` : ''}${devis.quand} · ${String(devis.km).replace('.', ',')} km · environ ${devis.minutes} min`;
      }
      envoyer.textContent = suite && devis ? (offre ? 'Envoyer ma proposition' : `Réserver à ${devis.prix} €`) : 'Continuer';
      // Le prix du chauffeur reste affiché en grand, même pendant une proposition : c'est lui la référence.
    };
    const formulaire = el('form', { class: 'trajet', novalidate: true },
      champs.slice(0, 3).map((c) => c.bloc),
      prix,
      lignePropose,
      paire,
      champs[5].bloc,
      alerte,
      envoyer,
      proposer,
      plein,
      fin,
      modifier);
    formulaire.addEventListener('submit', (ev) => {
      ev.preventDefault();
      clearTimeout(attente);
      // On relit ce qui est affiché : un remplissage automatique ne prévient pas toujours la page.
      champs.forEach((c) => { trajet[c.l.cle] = c.champ.value.trim().slice(0, c.l.maxi); c.ligne.classList.toggle('ok', ligneBonne(c.l)); c.champ.removeAttribute('aria-invalid'); });
      // Premier temps : seules les trois lignes du trajet comptent.
      const fautive = champs.slice(0, suite ? 6 : 3).find((c) => !ligneBonne(c.l));
      if (fautive && fautive.bloc.hidden) { replie = false; montrer(); }
      if (fautive) { alerte.textContent = fautive.l.manque; fautive.champ.setAttribute('aria-invalid', 'true'); fautive.champ.focus(); animerTrajet(); return; }
      if (!devis) { alerte.textContent = 'Un instant, le prix arrive.'; void chiffrer(); return; }
      // Une proposition se fait sous le prix du chauffeur : au-dessus, autant réserver.
      if (suite && offre && proposition() === null) {
        alerte.textContent = `Proposez un prix sous ${devis.prix} €, en euros entiers, ou réservez à ${devis.prix} €.`;
        champPropose.setAttribute('aria-invalid', 'true'); champPropose.focus(); return;
      }
      champPropose.removeAttribute('aria-invalid');
      // « Continuer » : la même feuille passe au nom et au téléphone, sans changer d'écran.
      if (!suite) {
        suite = true; alerte.textContent = ''; montrer(); titreTrajet = ''; animerTrajet();
        if (!trajet.prenom) champs[3].champ.focus();
        return;
      }
      fermerFiche();
      void envoyerTrajet();
    });
    ouvrirFiche(el('div', { class: 'entete' }, el('h2', { class: 'discret' }, 'Votre trajet'),
      bouton('Annuler', () => { clearTimeout(attente); numero++; etat = 'menu'; fermerFiche(); oterTrace(); V().eteindre(); setTimeout(menu, 350); }, 'lien')), formulaire);
    etat = 'trajet';
    // La feuille revient après un refus : le prix déjà reçu (ou mis à jour par le serveur) est remontré.
    // Feuille rouverte après « Annuler » ou après un refus : la vraie carte et le chemin reviennent avec le prix
    // (demandé par Sam le 26/12). Sans trajet complet ou avec les animations réduites, le prix seul.
    if (devis && lieux.depart && lieux.arrivee && !calme.matches) {
      allumes[0] = allumes[1] = allumes[2] = true;   // la ville ne montre que le trajet, pas les quartiers des lignes
      momentJoue = lieux.depart.sceau + lieux.arrivee.sceau;
      reprendreCarte(devis);
    } else if (devis) poserDevis(devis); else void chiffrer();
    // Clavier refermé ou écran tourné : la carte, effacée parce que ses points ne tombaient plus juste, revient.
    remontrerCarte = () => { if (etat === 'trajet' && devis && replie && lieux.depart && lieux.arrivee && !finDuMoment) reprendreCarte(devis); };
    // Quand la feuille a fini de monter : la voiture vient se garer près d'elle, puis la ville suit ce qui est déjà écrit.
    setTimeout(() => { if (etat !== 'trajet') return; if (!calme.matches && !(devis && replie)) { const q = quartier(0); V().aller(q.x, q.y); } animerTrajet(); }, 450);
  }

  /** Le prénom, pour s'adresser au client : le premier mot de son nom. */
  const prenomDe = (nom) => nom.trim().split(/\s+/)[0] ?? '';

  async function envoyerTrajet() {
    if (envoiEnCours) return;
    envoiEnCours = true; etat = 'fin';
    V().titre('Un instant…', '');
    let refus = null, recu = null;
    try {
      recu = await servir('reserver', {
        nom: trajet.prenom, telephone: numeroPropre(trajet.telephone), email: trajet.email.trim(),
        depart: lieux.depart, arrivee: lieux.arrivee, moment: moment().toISOString(), prix: devis.prix,
        // Une proposition ne s'ajoute jamais au cadeau (le lien n'est d'ailleurs pas montré avec lui).
        cadeau: aCadeau() && !offre, propose: offre ? Number(trajet.propose) : undefined,
        sans_merci: sansMerci && devis.merci === true ? true : undefined,
      });
    } catch (e) {
      refus = e.pourLeClient ?? 'La réservation n’est pas partie. Vérifiez votre connexion, puis renvoyez-la.';
      // Le prix a changé entre-temps : le serveur renvoie le nouveau, que la feuille remontre.
      if (e.recu && typeof e.recu.prix === 'number') devis = { merci: devis?.merci, prix: e.recu.prix, plein: e.recu.plein, remise: e.recu.remise, km: e.recu.km, minutes: e.recu.minutes, quand: e.recu.quand };
      // Le cadeau avait déjà servi avec ce numéro : on l'oublie, le prix remontré est le prix normal.
      if (e.recu && e.recu.cadeauServi) garderCadeau(false);
    }
    envoiEnCours = false;
    // Refus ou panne : la même feuille revient, encore remplie, avec l'explication au-dessus du bouton.
    if (refus || !recu || !recu.jeton) { lancerTrajet(refus ?? 'La réservation n’est pas partie. Renvoyez-la.'); return; }
    prenomDit = prenomDe(trajet.prenom);
    if (!offre) garderCadeau(false);   // le cadeau a servi
    garderSuivi({ jeton: recu.jeton, prenom: prenomDit }); statutVu = ''; delete fiche.dataset.suivi;
    trajet.depart = ''; trajet.arrivee = ''; trajet.quand = ''; trajet.propose = ''; lieux.depart = null; lieux.arrivee = null; devis = null; suite = false; offre = false;
    void suivreReservation();
  }

  // ---------- Les trois jeux (choix de Sam, 26/12 : « Chauffeur express », « Dernier client », « Créneau parfait ») ----------
  // Règle de Sam (31/12) : chaque jeu fait gagner quelque chose. La remise de bienvenue pour un nouveau client si le
  // chauffeur en offre une, sinon une attention à bord ; le coffre de la voiture s'ouvre dessus.
  // Le client choisit son jeu : depuis l'accueil pour débloquer ce qu'il y a à gagner (tout le monde
  // gagne, et le pourcentage est dit avant : ni hasard ni lot variable), ou pendant que le chauffeur
  // finalise sa réservation. Les jeux se dessinent dans jeux-client.js, sur leur propre toile posée sur la
  // ville. Le record de chaque jeu reste sur le téléphone : aucun appel au serveur ne parle du jeu.
  const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
  const JEUX = {
    express: { nom: 'Chauffeur express', suite: 'Évitez les travaux.', court: 'Changez de voie, prenez les clients.', regle: 'Glissez pour changer de voie. Prenez les clients, évitez les travaux.', mot: 'Clients', milieu: 'Temps', bilan: (n) => `${pluriel(n, 'client pris', 'clients pris')} en charge.` },
    dernier: { nom: 'Dernier client', suite: 'Prenez-les tous.', court: 'Touchez les clients avant qu’ils partent.', regle: 'Touchez un client : la voiture y fonce. Ils ne restent pas longtemps.', mot: 'Clients', milieu: 'Temps', bilan: (n) => `${pluriel(n, 'client pris', 'clients pris')} en charge.` },
    creneau: { nom: 'Créneau parfait', suite: 'Un seul doigt.', court: 'Touchez au bon moment pour vous garer.', regle: 'Touchez quand le curseur est dans le vert. Trois ratés, et c’est fini.', mot: 'Garés', milieu: 'Essais', bilan: (n) => `${pluriel(n, 'créneau réussi', 'créneaux réussis')}.` },
  };
  const cleRecord = (cle) => `zonigo.jeu.record.${cle}`;
  const lireRecord = (cle) => { try { const n = Number(localStorage.getItem(cleRecord(cle))); return Number.isInteger(n) && n > 0 && n < 1000 ? n : 0; } catch { return 0; } };
  const hud = $('jeu'), toileJeux = $('jeux'), jeuMot = $('jeuMot'), jeuScore = $('jeuScore'), jeuMilieuMot = $('jeuMilieuMot'), jeuMilieu = $('jeuMilieu'), jeuRecord = $('jeuRecord'), jeuBouton = $('jeuBouton');
  // La partie en cours : { cle, gain ('remise', 'attention' ou null), retour (où revenir ensuite), moteur, finie }.
  let partie = null;
  // Le client joue pendant que son chauffeur finalise : la réservation reste relue toutes les 20 secondes.
  // Dès que son statut change (finalisée, prix proposé…), le jeu s'arrête et la réservation revient.
  let jeuDepuisSuivi = false;
  setInterval(async () => {
    if (etat !== 'jeu' || !jeuDepuisSuivi || document.hidden) return;
    const suivi = lireSuivi();
    if (!suivi) return;
    try {
      const r = await appeler('suivre_reservation', { p_jeton: suivi.jeton });
      if (etat !== 'jeu' || !jeuDepuisSuivi || !r || r.statut === statutVu) return;
      arreterJeu(); fermerFiche(); void suivreReservation();
    } catch { /* on réessaiera dans 20 secondes */ }
  }, 20000);
  const minutes = (s) => `0:${String(Math.max(0, Math.ceil(s))).padStart(2, '0')}`;
  /** La toile des jeux commence sous le titre et le compteur, et va jusqu'en bas de l'écran. */
  const placerJeux = () => toileJeux.style.setProperty('--haut', Math.round(document.querySelector('main').getBoundingClientRect().bottom) + 'px');
  /** Le client choisit l'un des trois jeux. `gain` : ce que la partie fait gagner ('remise', 'attention' ou null). `retour` : où revenir ensuite. */
  function choisirJeu(gain, retour = menu) {
    arreterJeu(); oterAppat(); clearTimeout(veille);
    jeuDepuisSuivi = retour !== menu;
    etat = 'jeu'; fermerFiche();
    V().titre(gain ? 'Jouez,' : 'À vous de jouer.', gain === 'remise' ? `gagnez −${chauffeur.cadeau} %.` : gain ? 'une attention à gagner.' : 'Trois jeux, au choix.');
    guide.textContent = '';
    setTimeout(() => {
      if (etat !== 'jeu' || partie) return;
      ouvrirFiche(el('h2', {}, 'Choisissez votre jeu'),
        gain === 'remise' ? el('p', {}, `Une partie, et vos ${chauffeur.cadeau} % sont débloqués, quel que soit le score.`)
          : gain ? el('p', {}, `Une partie suffit, quel que soit le score. ${chauffeur.nom} vous offre une attention à bord.`) : null,
        el('div', { class: 'jeux' }, Object.entries(JEUX).map(([cle, j]) => el('button', { type: 'button', class: 'jeu', onclick: () => lancerJeu(cle, gain, retour) }, el('b', {}, j.nom), el('span', {}, j.court)))),
        // Pour qui ne peut pas jouer (lecteur d'écran, clavier seul) : le cadeau s'obtient aussi sans partie.
        gain ? bouton(gain === 'remise' ? 'Débloquer mon cadeau sans jouer' : 'Choisir mon attention sans jouer', () => gagner(gain, null, undefined, retour), 'lien') : null);
      fermable(() => setTimeout(retour, 350), false);
      etat = 'jeu';
    }, 350);
  }
  /** La partie commence : le titre dit le jeu, la phrase dit le geste, et le chrono part au premier toucher. */
  function lancerJeu(cle, gain, retour) {
    const j = JEUX[cle];
    arreterJeu(); fermerFiche(); etat = 'jeu';
    // Le fichier des jeux n'est pas arrivé (réseau) : on ne laisse personne devant un écran vide.
    if (!window.__jeux) { if (gain) gagner(gain, null, undefined, retour); else retour(); return; }
    // Petit écran : le nom du jeu seul, pour laisser la hauteur à la toile ; le geste est écrit dessus.
    const petit = innerHeight < 620;
    V().titre(`${j.nom}.`, petit ? '' : j.suite);
    guide.textContent = petit ? '' : j.regle;
    // La voiture de la ville se range sous la toile du jeu : une seule voiture à l'écran.
    V().aller(innerWidth / 2, innerHeight * 0.8);
    jeuMot.textContent = j.mot; jeuMilieuMot.textContent = j.milieu; jeuScore.textContent = '0'; jeuMilieu.textContent = '';
    const record = lireRecord(cle);
    jeuRecord.textContent = record ? String(record) : '—';
    hud.hidden = false; hud.classList.remove('fini');
    jeuBouton.hidden = false;
    placerJeux(); toileJeux.hidden = false;
    const moteur = window.__jeux.lancer(cle, toileJeux, {
      jour: document.documentElement.classList.contains('jour'),
      suivre: ({ score, milieu }) => { jeuScore.textContent = String(score); jeuMilieu.textContent = cle === 'creneau' ? String(milieu) : minutes(milieu); },
      finir: finirJeu,
    });
    partie = { cle, gain, retour, moteur, finie: false };
  }
  function arreterJeu() {
    toileJeux.hidden = true;
    if (!partie) return;
    partie.moteur.arreter();
    partie = null; hud.hidden = true;
    if (V()) V().titre();
  }
  function finirJeu(score) {
    if (!partie || partie.finie) return;
    partie.finie = true;
    const { cle, gain, retour } = partie;
    hud.classList.add('fini');
    const nouveau = score > lireRecord(cle);
    if (nouveau) { try { localStorage.setItem(cleRecord(cle), String(score)); } catch { /* navigation privée */ } jeuRecord.textContent = String(score); }
    if (gain) { gagner(gain, score, cle, retour); return; }
    guide.textContent = `${JEUX[cle].bilan(score)}${nouveau ? ' Nouveau record.' : ''}`;
    jeuBouton.hidden = true;
    placerJeux();   // la phrase du bilan peut agrandir le haut de la page
    // Une feuille propose la suite : rejouer, changer de jeu, ou revenir là d'où l'on vient.
    setTimeout(() => {
      if (etat !== 'jeu' || !partie || !partie.finie) return;
      const partir = () => { arreterJeu(); setTimeout(retour, 350); };
      ouvrirFiche(el('h2', {}, nouveau ? 'Nouveau record' : JEUX[cle].bilan(score)),
        choix(bouton('Rejouer', () => lancerJeu(cle, null, retour), 'fort'), bouton('Changer de jeu', () => choisirJeu(null, retour)),
          bouton(retour === menu ? 'Revenir à l’accueil' : 'Revenir à ma réservation', () => { fermerFiche(); partir(); }, 'lien')));
      fermable(partir, false);
      etat = 'jeu';
    }, 600);
  }
  // « Quitter le jeu » : on revient là d'où l'on vient (l'accueil, ou sa réservation).
  jeuBouton.addEventListener('click', () => {
    if (!partie) return;
    const { retour } = partie;
    arreterJeu(); retour();
  });

  // Le cadeau à gagner, posé dans la ville à l'accueil : il rebondit deux fois, la voiture lui fait un
  // appel de phares. C'est un vrai bouton (clavier, lecteur d'écran).
  const poseAppat = $('poseAppat'), appat = $('appat');
  function oterAppat() { poseAppat.classList.remove('la'); appat.hidden = true; }
  /** Sans cadeau à gagner, le même bouton invite simplement à jouer (sauf si le téléphone demande moins d'animations). */
  const jeuLibre = () => !aGagner() && !calme.matches && !!window.__jeux;
  function poserAppat() {
    const gain = chauffeur ? aGagner() : null, cadeau = !!gain, remise = gain === 'remise';
    if (!chauffeur || (!cadeau && !jeuLibre()) || !fiche.classList.contains('ouverte')) { oterAppat(); return; }
    const haut = document.querySelector('main').getBoundingClientRect().bottom, bas = fiche.getBoundingClientRect().top;
    // Pas la place entre le titre et la feuille (petit écran, long mot d'accueil) : le bouton passe dans la feuille.
    if (bas - haut < 84) {
      oterAppat();
      const mot = !cadeau ? 'Jouer' : !remise ? (calme.matches ? 'Choisir mon attention à bord' : 'Jouer pour gagner une attention') : calme.matches ? `Mon cadeau : −${chauffeur.cadeau} %` : `Jouer pour recevoir mon cadeau : −${chauffeur.cadeau} %`;
      if (!fiche.querySelector('.jouer')) fiche.querySelector('.choix')?.append(bouton(mot, jouerCadeau, 'jouer'));
      return;
    }
    fiche.querySelector('.jouer')?.remove();   // la place est revenue (écran tourné) : un seul bouton
    // Le dessin et les mots suivent le contexte : une boîte et le cadeau à recevoir, ou une manette.
    appat.classList.toggle('libre', !cadeau);
    // Déjà joué sur ce téléphone (un record existe) : le bouton reste, mais ne se trémousse plus.
    appat.classList.toggle('calme', Object.keys(JEUX).some((cle) => lireRecord(cle) > 0));
    // Le bénéfice d'abord, l'effort ensuite (K16) : « −10 % offerts », puis comment l'avoir.
    $('appatMot').textContent = remise ? `−${chauffeur.cadeau} % offerts` : cadeau ? 'Un cadeau à bord' : 'Jouez';
    $('appatSous').textContent = !cadeau ? (attentionGardee() ? 'votre attention est gardée' : '3 mini-jeux') : !remise ? (calme.matches ? 'pour votre trajet' : 'à gagner en jouant') : calme.matches ? 'sur votre premier trajet' : 'sur votre 1er trajet, en jouant';
    appat.setAttribute('aria-label', !cadeau ? 'Jouer à un mini-jeu' : !remise ? (calme.matches ? 'Choisir une attention à bord pour mon trajet' : 'Jouer pour gagner une attention à bord pour mon trajet') : calme.matches ? `Débloquer mon cadeau : ${chauffeur.cadeau} % sur mon premier trajet` : `Jouer pour recevoir mon cadeau : ${chauffeur.cadeau} % sur mon premier trajet`);
    appat.hidden = false;
    // Accroché au bord haut de la feuille, à cheval dessus, calé à droite : il ne cache plus la carte
    // et reste toujours au même endroit, sous le pouce.
    const cadre = fiche.getBoundingClientRect(), demi = appat.offsetWidth / 2;
    poseAppat.style.setProperty('left', Math.round(Math.max(Math.max(12, cadre.left) + demi, Math.min(innerWidth - 12, cadre.right) - 16 - demi)) + 'px');
    poseAppat.style.setProperty('top', Math.round(bas - 5) + 'px');
    const deja = poseAppat.classList.contains('la');
    // Le bouton vient de réapparaître : la classe est posée à l'image suivante, pour que son arrivée s'anime.
    requestAnimationFrame(() => { if (etat === 'menu' && !appat.hidden) poseAppat.classList.add('la'); });
    if (!deja && !calme.matches) setTimeout(() => { if (etat === 'menu') V().saluer(); }, 500);
  }
  // Le fichier des jeux arrive après l'accueil sur un réseau lent : le bouton « Jouez » se pose à ce moment-là.
  document.querySelector('script[src*="jeux-client"]')?.addEventListener('load', () => { if (etat === 'menu') poserAppat(); });
  /** Le client touche le bouton : il choisit un jeu. S'il y a un cadeau, il est au bout de la partie, quel que soit le score. */
  function jouerCadeau() {
    if (etat !== 'menu' || (!aGagner() && !jeuLibre())) return;
    const gain = aGagner();
    oterAppat(); fermerFiche();
    // Moins d'animations demandées au téléphone : pas de jeu, le cadeau tout de suite.
    if (calme.matches) { if (gain) gagner(gain, null, undefined, menu); return; }
    V().eteindre();
    choisirJeu(gain);
  }
  appat.addEventListener('click', jouerCadeau);
  /** Pose le coffre entre le titre et la feuille, une fois celle-ci montée. Pas la place : on s'en passe. */
  function poserCoffre() {
    setTimeout(() => {
      if (etat !== 'fin' || !fiche.classList.contains('ouverte')) return;
      const haut = document.querySelector('main').getBoundingClientRect().bottom, h = Math.min(250, fiche.getBoundingClientRect().top - haut - 12);
      if (h < 90) return;
      coffre.style.setProperty('--h', `${Math.round(h)}px`);
      coffre.style.setProperty('--y', `${Math.round(fiche.getBoundingClientRect().top - h - 4)}px`);
      coffre.toggleAttribute('hidden', false);
    }, calme.matches ? 0 : 420);
  }
  const gagner = (gain, score, cle, retour) => (gain === 'remise' ? gagnerCadeau(score, cle) : gagnerAttention(score, cle, retour));

  /** Le dessin d'une attention (défini dans c.html). */
  function dessin(a) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
    u.setAttribute('href', `#a-${a}`); svg.setAttribute('aria-hidden', 'true'); svg.append(u);
    return svg;
  }
  /** L'attention inscrite sur une réservation, rappelée au client. */
  const ligneAttention = (a) => (Object.hasOwn(ATTENTIONS, a ?? '')
    ? el('div', { class: 'gagnee' }, dessin(a), el('span', {}, el('b', {}, ATTENTIONS[a].ligne), el('small', {}, 'Offerte par votre chauffeur'))) : null);

  /** Une attention est gagnée : le coffre s'ouvre et le client choisit parmi celles que son chauffeur offre. */
  function gagnerAttention(score, cle, retour) {
    const offertes = attentionsOffertes(), enAttente = retour !== menu;
    let choisie = offertes[0];
    arreterJeu(); fermerFiche();
    etat = 'fin';
    V().toutAllumer();
    V().titre(score === null ? 'C’est pour vous.' : 'Bien joué.', offertes.length > 1 ? 'Choisissez.' : 'C’est offert.');
    guide.textContent = score === null ? '' : JEUX[cle].bilan(score);
    setTimeout(() => {
      if (etat !== 'fin') return;
      const cases = offertes.map((a) => el('button', { type: 'button', class: 'attention', 'aria-pressed': String(a === choisie), onclick: () => {
        choisie = a; cases.forEach((c, i) => c.setAttribute('aria-pressed', String(offertes[i] === a)));
      } }, dessin(a), ATTENTIONS[a].nom));
      // `suite` : où aller une fois l'attention gardée. Fermer la feuille la garde aussi : elle est gagnée.
      const garder = (suite) => () => { garderAttention(choisie); fermerFiche(); setTimeout(suite, 350); };
      ouvrirFiche(
        el('h2', {}, `Offert par ${chauffeur.nom}, à bord`),
        offertes.length > 1 ? el('div', { class: 'attentions', role: 'group', 'aria-label': 'Votre attention à bord' }, cases) : ligneAttention(choisie),
        choix(enAttente ? bouton('Garder cette attention', garder(retour), 'fort') : bouton('Réserver avec cette attention', garder(() => { devis = null; lancerTrajet(); }), 'fort'),
          enAttente ? null : bouton('La garder pour plus tard', garder(menu), 'lien')));
      fermable(() => { garderAttention(choisie); setTimeout(retour, 350); }, false);
      etat = 'fin';
      poserCoffre();
    }, 700);
  }

  /** Le cadeau est gagné : la ville s'allume, la boîte s'ouvre, et la remise se verra dans le prix. `score` : null sans partie. */
  function gagnerCadeau(score, cle) {
    garderCadeau(true);
    arreterJeu(); fermerFiche();
    etat = 'fin';
    V().toutAllumer();
    V().titre(score === null ? 'Un cadeau' : 'Bien joué.', score === null ? 'pour vous.' : `−${chauffeur.cadeau} % débloqués.`);
    guide.textContent = score === null ? '' : JEUX[cle].bilan(score);
    setTimeout(() => {
      if (etat !== 'fin') return;
      ouvrirFiche(
        el('h2', {}, 'Votre cadeau de bienvenue'),
        el('p', {}, `${chauffeur.cadeau} % sur votre premier trajet avec ${chauffeur.nom}. Il s’applique tout seul au prix.`),
        choix(bouton(`Réserver avec −${chauffeur.cadeau} %`, () => { devis = null; fermerFiche(); setTimeout(lancerTrajet, 350); }, 'fort'),
          calme.matches ? null : bouton('Rejouer', () => choisirJeu(null))));
      fermable(() => setTimeout(menu, 350), false);
      etat = 'fin';
      poserCoffre();
    }, 700);
  }
  // ---------- Suivre sa réservation ----------
  let veille = 0;   // la relecture régulière, tant que la réservation n'est pas finalisée

  let statutVu = '';   // le dernier statut montré pendant cette visite : sert à voir la finalisation arriver
  let auRetour = false;   // le client rouvre la page d'une réservation qu'il a déjà vue finalisée

  /** « Orly » plutôt que « Aéroport de Paris-Orly » : le nom d'un lieu, au plus court, pour un titre ou une étiquette. */
  const bref = (lieu) => court(lieu).replace(/^Aéroport (de |d’|d')?(Paris[- ])?/i, '').trim() || court(lieu);
  /** Le jour de Paris d'un instant, compté en jours entiers. */
  const jourDeParis = (t) => Math.floor((t + avanceDeParis(t)) / 86400000);
  /** « J-3 avant Orly. », « C’est demain. », « C’est aujourd’hui. » : ce qui reste avant le trajet. */
  const compteARebours = (r) => {
    const n = jourDeParis(new Date(r.moment).getTime()) - jourDeParis(Date.now());
    if (n <= 0) return 'C’est aujourd’hui.';
    if (n === 1) return 'C’est demain.';
    // « Orly » plutôt que « Aéroport de Paris-Orly » ; un nom encore trop long pour un titre laisse la place à « votre trajet ».
    const ou = bref(r.arrivee);
    return `J-${n} avant ${ou.length >= 2 && ou.length <= 14 ? ou : 'votre trajet'}.`;
  };
  /**
   * « 3e trajet avec Sam » et ses pastilles (K8). Le rang vient du serveur, compté sur les réservations
   * FINALISÉES de ce client avec ce chauffeur : jamais un chiffre inventé. Sans rang, rien n'est montré.
   */
  const trajetsFaits = (rang) => {
    if (!Number.isInteger(rang) || rang < 1) return null;
    const premier = rang <= 4 ? 1 : rang - 3;
    return el('div', { class: 'trajets' },
      el('small', {}, `${rang === 1 ? '1er' : `${rang}e`} trajet avec ${chauffeur.nom}`),
      el('div', { class: 'pastilles', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map((i) => el('i', { class: premier + i <= rang ? 'plein' : undefined }, String(premier + i)))));
  };

  /** Un fichier de calendrier pour ce trajet (une heure par défaut si la durée manque). */
  function calendrier(r) {
    const date = (d) => d.toISOString().replace(/[-:]|\.\d+/g, '');
    const debut = new Date(r.moment), fin = new Date(debut.getTime() + Math.max(15, r.minutes || 60) * 60000);
    const propre = (t) => String(t).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\s+/g, ' ');
    const texte = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ZoniGo//Reservation//FR', 'BEGIN:VEVENT',
      `UID:${lireSuivi()?.jeton ?? Date.now()}@zonigo.fr`, `DTSTAMP:${date(new Date())}`, `DTSTART:${date(debut)}`, `DTEND:${date(fin)}`,
      `SUMMARY:${propre(`Trajet avec ${chauffeur.nom}`)}`, `LOCATION:${propre(r.depart)}`,
      `DESCRIPTION:${propre(`De ${r.depart} à ${r.arrivee}. Prix fixe : ${r.prix} €.`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const adresse = URL.createObjectURL(new Blob([texte], { type: 'text/calendar' }));
    const lien = el('a', { href: adresse, download: 'trajet.ics' });
    document.body.append(lien); lien.click(); lien.remove();
    setTimeout(() => URL.revokeObjectURL(adresse), 60000);
  }

  /** « Mairie d’Issy » au lieu de l'adresse entière, pour le résumé. */
  const court = (lieu) => String(lieu).split(',')[0];

  /** Lit la réservation gardée sur ce téléphone et montre où elle en est. Se relit seule tant qu'elle n'est pas finalisée. */
  async function suivreReservation() {
    clearTimeout(veille);
    oterTrace();
    const suivi = lireSuivi();
    if (!suivi) { statutVu = ''; menu(); return; }
    etat = 'suivi';
    const qui = suivi.prenom ? `, ${suivi.prenom}` : '';
    let r;
    try {
      r = await appeler('suivre_reservation', { p_jeton: suivi.jeton });
      if (r && r.code_origine === code) transmis.add(suivi.jeton);
    } catch {
      if (etat !== 'suivi') return;
      V().titre('Pas de', 'connexion.');
      setTimeout(() => { ouvrirFiche(el('h2', {}, 'Votre envoi est bien parti'), el('p', {}, 'Il n’a pas pu être relu pour le moment.'), choix(bouton('Réessayer', () => { fermerFiche(); void suivreReservation(); }, 'fort'))); fermable(() => setTimeout(menu, 350)); etat = 'suivi'; }, 400);
      return;
    }
    // Le client est parti ailleurs pendant la lecture (autre trajet, autre réservation) : on ne touche à rien.
    if (etat !== 'suivi' || lireSuivi()?.jeton !== suivi.jeton) return;
    // Effacée par le chauffeur, trop ancienne, ou trajet passé depuis plus de trois heures : on repart de zéro.
    if (!r || r.statut === 'sans_suite' || new Date(r.moment).getTime() < Date.now() - 3 * 3600000) {
      // Le trajet est passé : son bon reste retrouvable depuis l'accueil.
      if (r && r.statut === 'finalisee') ajouterBon(suivi.jeton);
      oublierSuivi(suivi.jeton); statutVu = ''; menu(); return;
    }
    // Une attention gagnée attend sur ce téléphone : elle s'inscrit sur cette réservation, si elle n'en a pas déjà une.
    const gardee = !r.attention && new Date(r.moment).getTime() > Date.now() && ['nouvelle', 'finalisee'].includes(r.statut) && !r.transmise_par && !r.assure_par ? attentionGardee() : null;
    if (gardee) {
      try {
        r.attention = await appeler('choisir_attention', { p_jeton: suivi.jeton, p_attention: gardee });
        // Refusée ici : elle reste gagnée, pour le prochain trajet.
        if (r.attention) garderAttention(null); else sansAttention.add(suivi.jeton);
      } catch { /* sans réseau, elle reste sur le téléphone et repartira à la prochaine lecture */ }
      if (etat !== 'suivi' || lireSuivi()?.jeton !== suivi.jeton) return;
    }
    // Pendant une proposition, aucun prix n'est encore convenu : le résumé n'en porte pas.
    const enProposition = ['proposee', 'contre', 'refusee'].includes(r.statut);
    const resume = el('p', { class: 'resume' }, `${r.quand[0].toUpperCase()}${r.quand.slice(1)} · ${court(r.depart)} vers ${court(r.arrivee)}${enProposition ? '' : ` · ${r.prix} €`}`);
    // Ce qui nomme cette réservation dans la liste de l'accueil, quand il y en a plusieurs.
    const nomme = `${r.quand[0].toUpperCase()}${r.quand.slice(1)} · ${bref(r.arrivee)}`;
    if (suivi.resume !== nomme) noterSuivi(suivi.jeton, { resume: nomme });
    // Réserver un autre trajet reste possible à tout moment, même avant la finalisation de celui-ci.
    const autreTrajet = (classe) => (chauffeur.reservation ? bouton('Réserver un autre trajet', () => { clearTimeout(veille); arreterJeu(); fermerFiche(); setTimeout(lancerTrajet, 350); }, classe) : null);
    /** Le client répond au chauffeur (K7) : oui = il réserve à ce prix ; non = rien n'est réservé. */
    const repondre = async (oui) => {
      clearTimeout(veille);
      try { await appeler('repondre_chauffeur', { p_jeton: suivi.jeton, p_ok: oui }); } catch (e) {
        // Rien n'est oublié tant que la réponse n'est pas partie : le client le lit et peut réessayer.
        const note = fiche.querySelector('p.alerte') ?? el('p', { class: 'alerte', role: 'alert' });
        note.textContent = e && e.pourLeClient ? e.pourLeClient : 'Votre réponse n’est pas partie. Vérifiez votre connexion, puis réessayez.';
        fiche.querySelector('.choix')?.before(note);
        return;
      }
      delete fiche.dataset.suivi;
      if (oui) { void suivreReservation(); return; }
      oublierSuivi(suivi.jeton); statutVu = ''; fermerFiche(); V().eteindre(); setTimeout(menu, 350);
    };
    // Règle entre chauffeurs (C6) : la demande a été transmise au premier chauffeur du client. On le dit, avec son nom.
    const transmise = (x) => (x.transmise_par && x.chauffeur
      ? el('p', {}, `${x.transmise_par} a transmis votre demande à ${x.chauffeur}, votre premier chauffeur, qui vous conduira. Même trajet, même heure, même prix.`) : null);
    const appelerChauffeur = chauffeur.telephone ? el('a', { class: 'bouton', href: 'tel:' + chauffeur.telephone }, `Appeler ${chauffeur.nom}`) : null;
    // Refermer la feuille ramène à l'accueil, d'où « Ma réservation » la rouvre.
    // Pendant que le chauffeur finalise ou répond : trois petits jeux, puis retour à cette réservation.
    // Pas de jeu si le téléphone demande moins d'animations.
    // La partie fait gagner une attention si cette réservation n'en porte pas encore (W6).
    // Un autre chauffeur roule (C3, C6) : ce n'est pas à lui d'offrir ce que promet cette page.
    const gain = !r.attention && !attentionGardee() && !sansAttention.has(suivi.jeton) && !r.transmise_par && !r.assure_par && attentionsOffertes().length ? 'attention' : null;
    const prendreAttention = () => bouton('Choisir mon attention à bord', () => { clearTimeout(veille); gagnerAttention(null, undefined, () => void suivreReservation()); });
    const jouerEnAttendant = () => (calme.matches ? (gain ? choix(prendreAttention()) : null) : choix(bouton(gain ? 'Jouer, une attention à gagner' : 'Jouer en attendant', () => choisirJeu(gain, () => void suivreReservation()))));
    const versAccueil = () => { clearTimeout(veille); arreterJeu(); setTimeout(menu, 350); };
    // `conduire` : la feuille reste petite et la ville sert à conduire ; la toucher ne referme donc rien.
    let contenu, fermeture = versAccueil, conduire = false;
    // La phrase du jeu (consigne, puis score) reste pendant les relectures.
    if (!partie) guide.textContent = '';
    if (r.statut === 'finalisee') {
      arreterJeu();
      // La finalisation arrive sous les yeux du client : deux appels de phares, puis toute la ville s'allume.
      const enDirect = statutVu !== '' && statutVu !== 'finalisee';
      if (enDirect && !calme.matches) { V().saluer(); setTimeout(() => { if (etat === 'suivi') V().toutAllumer(); }, 900); } else V().toutAllumer();
      // Le client revient plus tard (K8) : on le salue et on compte les jours. La première fois, les mots validés par Sam.
      // C'est décidé une fois par visite : une relecture ne change pas le titre en cours de route.
      if (statutVu === '') auRetour = suivi.vue === true; else if (enDirect) auRetour = false;
      const dejaVue = auRetour;
      // Course confiée à un collègue (C3) : le nom du chauffeur du client reste devant, et on dit qui vient.
      if (r.assure_par) V().titre(`Votre trajet avec ${chauffeur.nom},`, `assuré par ${r.assure_par}.`);
      // Demande transmise au premier chauffeur du client (C6) : on dit qui vient.
      else if (r.transmise_par && r.chauffeur) V().titre(`À ${r.quand.split(' ')[0]}${qui}.`, `${r.chauffeur} sera là.`);
      else if (dejaVue) V().titre(`${SALUT}${qui}.`, compteARebours(r));
      else V().titre(`À ${r.quand.split(' ')[0]}${qui}.`, `${chauffeur.nom} sera là.`);
      if (suivi.vue !== true) noterSuivi(suivi.jeton, { vue: true });
      contenu = [el('h2', {}, 'Réservation finalisée'), resume, ligneAttention(r.attention),
        r.assure_par ? el('p', {}, `${chauffeur.nom} ne peut pas assurer ce trajet et a choisi ${r.assure_par}, ${r.assure_confiance === false ? 'un collègue' : 'un collègue de confiance'}, pour vous conduire. Même trajet, même heure, même prix.`) : null,
        transmise(r),
        r.voiture ? el('p', { class: 'voiture' }, el('small', {}, r.assure_par || r.chauffeur ? `Votre chauffeur ce jour-là : ${r.assure_par || r.chauffeur}` : 'Votre voiture'), r.voiture, r.plaque ? el('span', { class: 'immat' }, r.plaque) : null) : null,
        trajetsFaits(r.rang),
        // Le merci (K17) : dit une fois, quand le client découvre sa réservation finalisée.
        dejaVue ? null : el('p', { class: 'merci' }, el('b', {}, `Merci${qui}.`), 'Vous faites travailler directement un chauffeur indépendant.'),
        // Le bon de commande passe devant dès qu'il est prêt (identité du chauffeur écrite).
        choix(r.bon ? bouton('Mon bon de commande', () => { clearTimeout(veille); void voirBon(suivi.jeton, () => void suivreReservation()); }, 'fort') : null,
          // Au retour du client, le calendrier a déjà été proposé : il laisse la place.
          dejaVue ? null : bouton('Ajouter à mon calendrier', () => calendrier(r), r.bon ? undefined : 'fort'), r.chauffeur ? null : appelerChauffeur,
          autreTrajet(dejaVue && !r.bon ? 'fort' : undefined),
          // Le client reste libre : si ce changement ne lui convient pas, il annule ici (C3).
          // La réservation a été finalisée pendant la partie : l'attention promise reste à prendre ici (W6).
          gain ? prendreAttention() : null,
          r.annulable ? bouton('Annuler cette réservation', () => { clearTimeout(veille); annulerReservation(suivi, r); }) : null)];
      // Relue de temps en temps : si le chauffeur ne peut finalement plus l'assurer, le client le voit.
      veille = setTimeout(() => { if (etat === 'suivi' && !document.hidden) void suivreReservation(); }, 60000);
    } else if (r.statut === 'indisponible') {
      arreterJeu();
      V().eteindre();
      V().titre(`Désolé${qui}.`, 'Ce moment est pris.');
      contenu = [el('h2', {}, `${chauffeur.nom} ne peut pas assurer ce trajet`), resume,
        el('p', {}, 'Rien n’est réservé. Choisissez un autre moment, ou appelez-le.'),
        choix(bouton('Choisir un autre moment', () => { oublierSuivi(suivi.jeton); statutVu = ''; fermerFiche(); setTimeout(lancerTrajet, 350); }, 'fort'), appelerChauffeur)];
    } else if (r.statut === 'proposee') {
      // Sa proposition est chez le chauffeur. Rien n'est réservé tant qu'il n'a pas répondu.
      V().eteindre();
      V().titre(`C’est envoyé${qui}.`, `${chauffeur.nom} vous répond.`);
      conduire = true;
      contenu = [el('h2', {}, `Votre proposition : ${r.propose} €`), resume, ligneAttention(r.attention),
        el('p', {}, `La réponse de ${chauffeur.nom} arrive ici. Rien n’est réservé pour l’instant.`),
        jouerEnAttendant(),
        autreTrajet('lien'),
        lienFidelite(suivi.prenom)];
      veille = setTimeout(() => { if (etat === 'suivi' && !document.hidden) void suivreReservation(); }, 20000);
    } else if (r.statut === 'contre') {
      arreterJeu();
      // Le chauffeur propose un prix entre les deux : un oui réserve tout de suite, un non ne réserve rien.
      V().titre(`${chauffeur.nom} vous propose`, `${r.contre} €.`);
      fermeture = null;   // une réponse est attendue : oui ou non
      contenu = [el('h2', {}, `${r.contre} € pour ce trajet`), resume,
        el('p', {}, `Vous aviez proposé ${r.propose} €. À ${r.contre} €, votre réservation est finalisée tout de suite.`),
        choix(bouton(`Réserver à ${r.contre} €`, () => void repondre(true), 'fort'), bouton('Non merci', () => void repondre(false)), appelerChauffeur)];
    } else if (r.statut === 'refusee') {
      arreterJeu();
      // Le chauffeur garde son prix : le client peut encore réserver à ce prix, en un geste.
      V().titre(`Le prix de ${chauffeur.nom} :`, `${r.prix} €.`);
      fermeture = null;   // une réponse est attendue : oui ou non
      contenu = [el('h2', {}, `${chauffeur.nom} garde son prix`), resume,
        el('p', {}, `Votre proposition de ${r.propose} € n’a pas été retenue. Rien n’est réservé.`),
        choix(bouton(`Réserver à ${r.prix} €`, () => void repondre(true), 'fort'), bouton('Non merci', () => void repondre(false)), appelerChauffeur)];
    } else {
      // Pendant que le chauffeur finalise (K8) : la feuille reste petite, la ville est au client, qui peut
      // y conduire la voiture. Elle s'allumera toute entière à la finalisation.
      conduire = true;
      V().eteindre();
      V().titre(`C’est noté${qui}.`, 'Dernière étape.');
      contenu = [el('h2', {}, 'Réservation enregistrée'), resume, ligneAttention(r.attention),
        transmise(r),
        el('p', {}, `${r.chauffeur || chauffeur.nom} finalise votre réservation. Votre confirmation arrive ici.`),
        jouerEnAttendant(),
        // Le client reste libre : si ce changement ne lui convient pas, il annule ici (C6).
        r.chauffeur && r.annulable ? choix(bouton('Annuler cette réservation', () => { clearTimeout(veille); annulerReservation(suivi, r); })) : null,
        autreTrajet('lien'),
        lienFidelite(suivi.prenom)];
      // On relit toutes les 20 secondes tant que la page est regardée.
      veille = setTimeout(() => { if (etat === 'suivi' && !document.hidden) void suivreReservation(); }, 20000);
    }
    // Une relecture qui ne change rien ne rejoue pas la feuille.
    statutVu = r.statut;
    // Une course confiée ou reprise sous les yeux du client change la feuille (C3) : elle entre dans la signature.
    const signature = suivi.jeton + r.statut + r.quand + (r.bon ? 'b' : '') + (r.rang ?? '') + (r.assure_par ?? '') + (r.chauffeur ?? '') + (r.annulable ? 'a' : '') + (r.attention ?? '');
    if (fiche.dataset.suivi === signature && fiche.classList.contains('ouverte')) { etat = 'suivi'; return; }
    setTimeout(() => {
      if (etat !== 'suivi') return;   // le client est parti ailleurs pendant la lecture
      ouvrirFiche(contenu); fiche.dataset.suivi = signature;
      // La feuille s'arrête sous le titre (« À samedi, Léa. Sam sera là. ») : il reste lisible, le reste défile.
      fiche.style.setProperty('--sous', Math.round(document.querySelector('main').getBoundingClientRect().bottom) + 'px');
      fiche.classList.add('sous'); fiche.scrollTop = 0;
      if (fermeture) fermable(fermeture, !conduire);
      etat = 'suivi';
    }, fiche.classList.contains('ouverte') ? 0 : 600);
  }
  /** « 06 12 34 56 78 » : un numéro français se lit par paires ; les autres restent tels quels. */
  const telEnClair = (n) => (/^0\d{9}$/.test(n ?? '') ? n.replace(/(\d{2})(?=\d)/g, '$1 ') : n ?? '');
  /** « 26 décembre 2026 à 1 h 52 », à l'heure de Paris. */
  const jourEtHeure = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const jour = d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' });
    const [h, m] = d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hour12: false }).split(':');
    return `${jour} à ${Number(h)} h ${m}`;
  };

  /**
   * Le bon de commande (K6), lu avec la clé de la réservation : sur la page, sans téléchargement.
   * « Enregistrer » ouvre l'impression du téléphone (qui propose « Enregistrer en PDF ») : seul le bon
   * s'imprime (voir client.css). `retour` : où revenir en fermant.
   */
  /**
   * Le client annule une réservation confiée à un collègue (C3). Une question d'abord : un appui de
   * trop ne doit rien annuler. Les deux chauffeurs sont prévenus par le serveur.
   */
  function annulerReservation(suivi, r) {
    etat = 'question';
    const retour = () => setTimeout(() => void suivreReservation(), 350);
    const alerte = el('p', { class: 'alerte', role: 'alert' });
    const oui = bouton('Oui, annuler', async () => {
      if (oui.disabled) return;
      oui.disabled = true; alerte.textContent = '';
      try { await appeler('annuler_reservation_client', { p_jeton: suivi.jeton }); } catch (e) {
        oui.disabled = false;
        alerte.textContent = e && e.pourLeClient ? e.pourLeClient : 'L’annulation n’est pas partie. Vérifiez votre connexion, puis réessayez.';
        return;
      }
      oublierSuivi(suivi.jeton); statutVu = ''; V().eteindre();
      V().titre('C’est annulé.', 'Rien n’est réservé.');
      ouvrirFiche(el('h2', {}, 'Réservation annulée'),
        el('p', {}, r.assure_par ? `${chauffeur.nom} et ${r.assure_par} sont prévenus. Vous pouvez réserver un autre moment avec ${chauffeur.nom}.` : `${r.chauffeur} est prévenu. Vous pouvez réserver un autre moment avec ${chauffeur.nom}.`),
        choix(chauffeur.reservation ? bouton('Choisir un autre moment', () => { fermerFiche(); setTimeout(lancerTrajet, 350); }, 'fort') : null));
      fermable(() => setTimeout(menu, 350));
    }, 'fort');
    ouvrirFiche(el('h2', {}, 'Annuler cette réservation ?'),
      el('p', {}, r.assure_par ? `Votre trajet de ${r.quand} avec ${r.assure_par} sera annulé. ${chauffeur.nom} et ${r.assure_par} seront prévenus.` : `Votre trajet de ${r.quand} avec ${r.chauffeur} sera annulé. ${r.chauffeur} sera prévenu.`),
      alerte, choix(oui, bouton('Garder ma réservation', () => { fermerFiche(); retour(); })));
    fermable(retour);
  }

  // Les réservations faites sur cette page puis transmises au premier chauffeur du client (C6).
  const transmis = new Set();

  async function voirBon(jeton, retour) {
    oterAppat();   // le bouton de jeu de l'accueil ne reste pas posé sur le bon
    etat = 'question';
    let b;
    try { b = await appeler('lire_bon_commande', { p_jeton: jeton }); } catch { b = undefined; }
    const fermeture = () => setTimeout(retour, 350);
    // Un bon établi par un autre chauffeur n'a rien à faire sur cette page.
    // Sauf une demande transmise au premier chauffeur du client (C6) : elle a été faite ici, le bon est au nom de celui qui vient.
    if (b && b.code !== code && !transmis.has(jeton)) b = null;
    if (!b) {
      // Effacé, ou pas encore établi : on le dit simplement, sans oublier la clé (il peut arriver plus tard).
      ouvrirFiche(el('h2', {}, b === null ? 'Ce bon n’est pas disponible' : 'Pas de connexion ?'),
        el('p', {}, b === null ? `Demandez-le à ${chauffeur.nom} : il peut vous l’envoyer.` : 'Le bon n’a pas pu être lu pour le moment.'),
        choix(b === null ? null : bouton('Réessayer', () => void voirBon(jeton, retour), 'fort')));
      fermable(fermeture);
      return;
    }
    const ligne = (nom, ...valeurs) => el('div', {}, el('small', {}, nom), valeurs.filter(Boolean).map((v) => el('span', {}, v)));
    const lien = `${location.origin}${adressePage(`b=${encodeURIComponent(jeton)}`)}`;
    const partager = navigator.share
      ? bouton('Partager', () => { navigator.share({ title: `Bon de commande ${b.numero}`, text: `Ma réservation avec ${b.chauffeur}, ${b.quand}`, url: lien }).catch(() => {}); })
      : null;
    ouvrirFiche(
      el('div', { class: 'bon', id: 'bon' },
        el('h2', {}, 'Bon de commande'),
        el('small', {}, `N° ${b.numero} · réservé le ${jourEtHeure(b.reserve_le)}`),
        ligne('Client', `${b.client} · ${telEnClair(b.telephone)}`),
        ligne('Prise en charge', b.quand[0].toUpperCase() + b.quand.slice(1), b.depart),
        ligne('Destination', b.arrivee),
        ligne('Exploitant', b.exploitant, b.adresse, telEnClair(b.telephone_chauffeur)),
        ligne('Registre des VTC et SIREN', `${b.registre} · SIREN ${b.siren}`),
        ligne('Chauffeur et véhicule', `${b.chauffeur} · ${b.voiture}${b.plaque ? ` · ${b.plaque}` : ''}`),
        // La trace du passage (C3) : le bon est au nom de celui qui roule, la réservation a été prise par un autre.
        b.confie_par ? ligne('Réservation', `Prise par ${b.confie_par}, confiée à ${b.chauffeur}${b.confie_le ? ` le ${jourEtHeure(b.confie_le)}` : ''}`) : null,
        el('p', { class: 'total' }, el('span', {}, 'Prix fixe'), el('b', {}, `${b.prix} €`))),
      choix(bouton('Enregistrer (PDF)', () => print(), 'fort'), partager));
    fermable(fermeture);
    fiche.classList.add('papier'); fiche.scrollTop = 0;
  }

  // Le client revient sur la page laissée ouverte : on relit tout de suite.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && etat === 'suivi' && lireSuivi()) void suivreReservation(); });

  function absent(blanc, jaune, aide, reessayer) {
    etat = 'absent';
    V().titre(blanc, jaune);
    guide.textContent = aide;
    if (reessayer) ouvrirFiche(el('h2', {}, 'Pas de connexion ?'), el('p', {}, 'La page de votre chauffeur n’a pas pu être lue.'), choix(bouton('Réessayer', () => location.reload(), 'fort')));
    etat = 'absent';
  }

  async function ouvrir() {
    // Lien au nom du chauffeur : le serveur dit quelle page c'est (rien si elle n'est plus en ligne).
    if (nomChauffeur) {
      let trouve;
      try {
        trouve = await appeler('code_page_par_lien', { p_lien: nomChauffeur });
      } catch {
        absent('Pas de', 'connexion.', '', true);
        return;
      }
      if (typeof trouve !== 'string') {
        absent('Cette page', 'n’est plus en ligne.', 'Demandez à votre chauffeur de vous redonner son lien.');
        return;
      }
      code = trouve;
    }
    if (!/^[a-z0-9]{10}$/.test(code)) {
      absent('Cette page', 'n’existe pas.', 'Demandez à votre chauffeur de vous remontrer son QR code.');
      return;
    }
    let recu;
    try {
      recu = await appeler('lire_page_client', { p_code: code });
    } catch {
      absent('Pas de', 'connexion.', '', true);
      return;
    }
    if (!recu || typeof recu.nom !== 'string') {
      // La page n'est plus en ligne, mais un « ne plus recevoir » venu d'un e-mail doit quand même être noté.
      const cleArret = [[adresse.get('x'), 'arreter_messages_chauffeur'], [adresse.get('y'), 'arreter_messages_pilote']]
        .find(([c]) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test((c ?? '').trim().toLowerCase()));
      if (cleArret) {
        try {
          await appeler(cleArret[1], { p_jeton: cleArret[0].trim().toLowerCase() });
          absent('C’est noté.', '', 'Vous ne recevrez plus ses messages.');
        } catch {
          absent('Votre demande', 'n’est pas partie.', 'Rouvrez le lien de l’e-mail dans un instant.', true);
        }
        return;
      }
      absent('Cette page', 'n’est plus en ligne.', 'Demandez à votre chauffeur de vous remontrer son QR code.');
      return;
    }
    chauffeur = recu;
    $('sceau').textContent = initiale();
    $('nom').textContent = chauffeur.nom;
    // Une ligne courte (K8) : la voiture à reconnaître. La catégorie et le reste sont dans « Son parcours ».
    // Le nom, puis la voiture. « Votre chauffeur » n'est plus répété ici : le titre le dit juste en dessous.
    $('vehicule').textContent = voitureEnClair();
    // La preuve, sous la voiture (K16) : la note et le nombre de courses que le chauffeur a déclarés dans
    // « Mon parcours ». Rien de déclaré : pas de ligne. Le détail reste dans « Son profil ».
    const preuve = preuveEnClair();
    $('preuve').textContent = preuve; $('preuve').hidden = !preuve;
    // La voiture qui roule dans la ville est la sienne : même couleur, même forme.
    V()?.peindre(chauffeur.couleur, chauffeur.categorie);
    $('chauffeur').setAttribute('aria-label', `${chauffeur.nom}, votre chauffeur, ${voitureEnClair()}${preuve ? `, ${preuveEnMots()}` : ''}. Voir son profil`);
    $('chauffeur').hidden = false;
    preparerIcone();
    if (chauffeur.photo === true) void montrerPhoto();
    // Arrivée par le lien privé de l'e-mail (K6) : la clé de la réservation est dans l'adresse. On la range
    // sur ce téléphone, on l'ôte de l'adresse (elle ne reste ni à l'écran ni dans un partage), puis on montre
    // la réservation si elle est à venir, sinon directement le bon.
    // « b » et non « r » : « r=1 » veut déjà dire « la page est sur l'écran d'accueil ».
    // Arrivée par « Ne plus recevoir ses messages » de l'e-mail (K18) : la clé « x » arrête les messages,
    // quitte l'adresse, puis la page s'ouvre comme d'habitude.
    const arret = (adresse.get('x') ?? '').trim().toLowerCase();
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(arret)) {
      try { history.replaceState(null, '', adressePage(revient ? 'r=1' : '')); } catch { /* adresse inchangée */ }
      void arreterMessages(arret, true);
      return;
    }
    // Les deux liens du pilote (P1) : « ok » confirme l'accord aux messages, « y » arrête ceux du pilote.
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const accord = (adresse.get('ok') ?? '').trim().toLowerCase();
    const arretPilote = (adresse.get('y') ?? '').trim().toLowerCase();
    if (UUID.test(accord) || UUID.test(arretPilote)) {
      try { history.replaceState(null, '', adressePage(revient ? 'r=1' : '')); } catch { /* adresse inchangée */ }
      if (UUID.test(arretPilote)) void arreterMessages(arretPilote, true, true); else void confirmerMessages(accord);
      return;
    }
    const cle = (adresse.get('b') ?? '').trim().toLowerCase();
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(cle)) {
      let r = null;
      try { r = await appeler('suivre_reservation', { p_jeton: cle }); } catch { /* on retombe sur l'accueil */ }
      // La clé quitte l'adresse une fois lue, sans toucher au reste (« r=1 » reste s'il y était).
      try { history.replaceState(null, '', adressePage(revient ? 'r=1' : '')); } catch { /* adresse inchangée */ }
      // Un lien d'un autre chauffeur, ouvert avec le code de celui-ci : on l'ignore.
      if (r && r.code !== code && r.code_origine !== code) r = null;
      if (r && r.code_origine === code) transmis.add(cle);
      if (r && new Date(r.moment).getTime() >= Date.now() - 3 * 3600000) {
        // Cette réservation passe en dernier (c'est elle qu'on montre), même si le téléphone la suivait déjà.
        const connu = lesSuivis().find((s) => s.jeton === cle);
        garderSuivi(connu ?? { jeton: cle, prenom: '' });
        void suivreReservation(); return;
      }
      if (r && r.statut === 'finalisee') { ajouterBon(cle); V().titre('Votre bon', 'de commande.'); void voirBon(cle, menu); return; }
    }
    // Une réservation en cours sur ce téléphone : on la montre tout de suite.
    if (lireSuivi()) void suivreReservation(); else menu();
  }

  // Ce que la ville demande : faut-il un point jaune, où, et que faire quand la voiture l'atteint ?
  window.__parcours = {
    attend(a) {
      if (etat === 'accueil') return true;
      if (etat !== 'avis') return false;   // pendant la réservation : aucun point à atteindre, le client ne conduit pas
      if (retour && Math.hypot(a.x - point.x, a.y - point.y) < 90) return false;
      retour = false; return true;
    },
    place: () => ({ x: point.x, y: point.y }),
    seule: () => etat === 'accueil',   // seule vers le premier point seulement
    choisit: () => etat === 'avis',    // le client choisit ses avis : la voiture ne bouge pas toute seule
    arrive() { if (etat === 'accueil') demanderPrenom(); else if (etat === 'avis') proposer(); },
  };

  /** Écran tourné, clavier ouvert ou refermé : tout se replace, et les quartiers du trajet suivent la feuille. */
  function replacer() {
    placer();
    if (partie) placerJeux();
    if (!V()) return;
    // Un moment du prix en cours ne se perd pas : on le termine tout de suite (le prix s'affiche, la
    // feuille remonte), puis on efface le tracé, dont les points ne correspondent plus à l'écran.
    if (finDuMoment) finDuMoment(false);
    oterTrace();
    V().oterPoint();
    if (etat === 'menu') poserAppat();
    // Sous un prix déjà affiché, c'est la vraie carte qui revient ; sinon, les quartiers des lignes remplies.
    const carteAttendue = etat === 'trajet' && devis && replie && !calme.matches && !document.documentElement.classList.contains('clavier');
    if (etat === 'trajet' && !carteAttendue) allumes.forEach((oui, i) => { if (oui) { const q = quartier(i); V().lumiere('trajet' + i, q.x, q.y, true); } });
    if (carteAttendue) remontrerCarte?.();
  }
  let apresTaille = 0;   // un seul replacement, même si la taille change plusieurs fois de suite
  addEventListener('resize', () => { clearTimeout(apresTaille); apresTaille = setTimeout(replacer, 200); });
  // Sur iPhone, le clavier passe par-dessus la page sans la redimensionner : on remonte la feuille
  // juste au-dessus de lui, pour que les lignes et le bouton restent visibles pendant la saisie.
  if (window.visualViewport) {
    let apresClavier = 0;
    const suivreClavier = () => {
      if (Math.abs(visualViewport.scale - 1) > 0.01) return;   // un zoom à deux doigts n'est pas un clavier
      const cache = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop);
      document.documentElement.style.setProperty('--clavier', cache + 'px');
      // Clavier ouvert : la feuille se fait plus courte (voir client.css) pour laisser voir la ville.
      document.documentElement.classList.toggle('clavier', cache > 80);
      clearTimeout(apresClavier); apresClavier = setTimeout(replacer, 250);
    };
    visualViewport.addEventListener('resize', suivreClavier);
    visualViewport.addEventListener('scroll', suivreClavier);
  }
  // La ville démarre quand sa police est chargée : on attend qu'elle soit là avant de lui parler.
  function demarrer() {
    if (!V()) { setTimeout(demarrer, 50); return; }
    placer(); V().oterPoint(); requestAnimationFrame(surveiller);
    void ouvrir();
  }
  addEventListener('load', demarrer);
})();
