'use strict';
/**
 * Back office ZoniGo (zonigo.fr/gestion), réservé à l'administrateur.
 *
 * Cette page ne contient aucun secret : la clé ci-dessous est publique (la même que dans
 * l'app). C'est la base qui protège tout : lecture réservée au compte administrateur, et
 * chaque action passe par une fonction « bo_* » inscrite au journal.
 * Aucun texte venu de la base n'est traité comme du code (textContent partout).
 */
const BASE = 'https://fmbbmvmkrtfrdrekoggk.supabase.co';
const CLE = 'sb_publishable_27v3RvO4sKhNFzQNH4iCvg_hbH0XQIg';
const $ = (id) => document.getElementById(id);

// Page affichée à l'intérieur d'un autre site : on refuse (clics piégés).
if (window.top !== window.self) document.documentElement.hidden = true;

// --- Petits outils ---------------------------------------------------------------

/** Crée un élément : el('p', { class: 'doux' }, 'texte', autreElement…). */
function el(nom, proprietes = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [cle, v] of Object.entries(proprietes)) {
    if (v === undefined || v === null || v === false) continue;
    if (cle.startsWith('on')) e.addEventListener(cle.slice(2), v);
    else if (cle === 'value') e.value = v;
    else e.setAttribute(cle, v === true ? '' : v);
  }
  e.append(...enfants.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
/** Bouton du thème. Genres : '' (contour), principal, discret, danger. */
const GENRES_BOUTON = { '': 'outline', principal: 'primary', discret: 'ghost', danger: 'destructive' };
const bouton = (texte, action, genre = '') => {
  const b = el('button', { type: 'button', class: 'btn', 'data-variant': GENRES_BOUTON[genre], 'data-size': 'sm' }, texte);
  b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await action(b);
    } catch (e) {
      dire(e.message);
    } finally {
      b.disabled = false;
    }
  });
  return b;
};
const envoyer = (texte) => el('button', { class: 'btn', 'data-variant': 'primary' }, texte);
const etiquette = (texte, ton) => el('span', { class: 'badge', 'data-variant': ton === 'erreur' ? 'destructive' : ton === 'principal' ? 'primary' : ton ? 'outline' : 'secondary', 'data-ton': ton }, texte);
const champTexte = (proprietes) => el('input', { class: 'input', ...proprietes });
const champ = (nom, controle) => el('label', { class: 'field' }, el('span', { class: 'fort' }, nom), controle);
const choixDans = (options, valeur, proprietes = {}) => {
  const c = el('select', { class: 'select', ...proprietes }, options.map(([id, nom]) => el('option', { value: id }, nom)));
  c.value = valeur;
  return c;
};
const chercher = (texte) => champTexte({ type: 'search', placeholder: texte, 'aria-label': texte });

/** Icônes au trait (24 × 24), dessinées pour cette page. */
const TRACES = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  aujourdhui: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  evenements: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  lieux: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  chauffeurs: 'M5 16v-4l2-5h10l2 5v4M3 16h18M7 16v3M17 16v3M6 12h12',
  avis: 'M4 5h16v11H10l-4 4v-4H4z',
  pages: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h3v3h-3zM20 14v6h-6',
  emails: 'M4 6h16v12H4zM4 7l8 6 8-6',
  utilisation: 'M4 20h16M5 16l4-5 4 3 6-8',
  fonctionnalites: 'M9 18h6M10 21h4M8.5 15C7 13.8 6 12 6 10a6 6 0 1 1 12 0c0 2-1 3.8-2.5 5z',
  couts: 'M17 6.5A6.5 6.5 0 1 0 17 17.5M4 10.5h9M4 13.5h8',
  sources: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  reglages: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  journal: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
};
function icone(nom) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const trait = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icone');
  svg.setAttribute('aria-hidden', 'true');
  trait.setAttribute('d', TRACES[nom]);
  svg.append(trait);
  return svg;
}

/** Fenêtre du thème. `remplir(fermer)` donne le contenu ; elle disparaît de la page une fois fermée. */
function fenetre(titre, aide, remplir) {
  const d = el('dialog', { class: 'dialog', 'aria-label': titre });
  d.append(el('div', {}, el('header', {}, el('h2', {}, titre), aide ? el('p', {}, aide) : null), remplir(() => d.close())));
  d.addEventListener('close', () => setTimeout(() => d.remove(), 250));
  document.body.append(d);
  d.showModal();
}
/** Question avant une action qui se voit chez les chauffeurs. Répond vrai ou faux. */
function demander(question, aide, action) {
  return new Promise((repondre) => {
    const d = el('dialog', { class: 'alert-dialog', role: 'alertdialog', 'aria-label': question });
    const oui = el('button', { type: 'button', class: 'btn', 'data-variant': 'destructive', onclick: () => d.close('oui') }, action);
    const non = el('button', { type: 'button', class: 'btn', 'data-variant': 'outline', autofocus: true, onclick: () => d.close() }, 'Annuler');
    d.append(el('div', {}, el('header', {}, el('h2', {}, question), el('p', {}, aide)), el('footer', {}, non, oui)));
    d.addEventListener('close', () => { repondre(d.returnValue === 'oui'); setTimeout(() => d.remove(), 250); });
    document.body.append(d);
    d.showModal();
  });
}

/**
 * Tableau du thème. Chaque ligne = une liste de cases (texte, élément ou liste d'éléments) ;
 * la dernière contient les boutons. Sur téléphone, chaque ligne devient un bloc (gestion.css).
 */
function tableau(entetes, lignes, vide, classePremiere) {
  if (!lignes.length) return el('p', { class: 'vide' }, vide);
  const cases = (l) => l.map((c, i) => el('td', { class: i === 0 ? classePremiere : null }, [c].flat()));
  return el('div', { class: 'cadre-table' }, el('table', { class: 'table' },
    el('thead', {}, el('tr', {}, entetes.map((t) => el('th', { scope: 'col' }, t)))),
    el('tbody', {}, lignes.map((l) => el('tr', {}, cases(l))))));
}
const actions = (...boutons) => el('div', { class: 'actions' }, boutons);
const nomme = (titre, ...details) => [el('p', { class: 'fort' }, titre), ...details.flat().filter(Boolean).map((d) => (typeof d === 'string' ? el('p', { class: 'petit doux' }, d) : d))];
const section = (titre, aide) => el('div', { class: 'section' }, el('h2', {}, titre), aide ? el('p', { class: 'doux petit' }, aide) : null);

let minuteurMessage;
function dire(texte) {
  clearTimeout(minuteurMessage);
  // Refermé puis rouvert : le message passe au-dessus d'une fenêtre déjà ouverte.
  if ($('message').matches(':popover-open')) $('message').hidePopover();
  $('message').showPopover();
  $('message').replaceChildren(el('p', {}, texte));
  minuteurMessage = setTimeout(() => $('message').hidePopover(), 6000);
}

const PARIS = { timeZone: 'Europe/Paris' };
const quand = (iso) =>
  iso ? new Date(iso).toLocaleString('fr-FR', { ...PARIS, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'jamais';
const heure = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { ...PARIS, hour: '2-digit', minute: '2-digit' });
/** « 2027-01-14 » → « jeu. 14 janv. » (date sans heure : pas de décalage horaire). */
const jour = (j) => new Date(`${j}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const aujourdhui = () => new Intl.DateTimeFormat('fr-CA', PARIS).format(new Date());
const nombre = (n, un, plusieurs = `${un}s`) => `${Number(n).toLocaleString('fr-FR')} ${n > 1 ? plusieurs : un}`;
const dollars = (n) => `${Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;

// --- Connexion (code par e-mail, comme dans l'app) ------------------------------------

const RANGEMENT = 'zonigo.gestion';
let session = null;
try {
  session = JSON.parse(localStorage.getItem(RANGEMENT));
} catch {
  /* première visite */
}
function garder(s) {
  session = s && { jeton: s.access_token, renouveler: s.refresh_token, fin: Date.now() + (s.expires_in - 60) * 1000 };
  if (session) localStorage.setItem(RANGEMENT, JSON.stringify(session));
  else localStorage.removeItem(RANGEMENT);
}

async function compte(chemin, corps) {
  const r = await fetch(`${BASE}/auth/v1/${chemin}`, {
    method: 'POST',
    headers: { apikey: CLE, 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  });
  const retour = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(retour.msg || retour.error_description || 'Connexion impossible.'), { status: r.status });
  return retour;
}

let renouvellement = null;
async function jeton() {
  if (!session) throw new Error('Reconnecte-toi.');
  if (Date.now() > session.fin) {
    // Une seule demande à la fois : un jeton de renouvellement ne sert qu'une fois.
    renouvellement ??= compte('token?grant_type=refresh_token', { refresh_token: session.renouveler })
      .then(garder, (e) => {
        if (e.status) { garder(null); ecranConnexion(); }
        throw new Error(e.status ? 'Ta connexion a expiré. Reconnecte-toi.' : 'Pas de connexion à Internet.');
      })
      .finally(() => { renouvellement = null; });
    await renouvellement;
  }
  return session.jeton;
}

async function appeler(chemin, options = {}) {
  const j = await jeton();
  let r;
  try {
    r = await fetch(`${BASE}/rest/v1/${chemin}`, {
      ...options,
      headers: { apikey: CLE, Authorization: `Bearer ${j}`, 'Content-Type': 'application/json' },
    });
  } catch {
    throw new Error('Pas de connexion à Internet. Réessaie.');
  }
  const texte = await r.text();
  const retour = texte ? JSON.parse(texte) : null;
  if (!r.ok) throw new Error(retour?.message || `La base a répondu ${r.status}. Réessaie.`);
  return retour;
}
const lire = (table, parametres) => appeler(`${table}?${new URLSearchParams(parametres)}`);
const faire = (fonction, corps = {}) => appeler(`rpc/${fonction}`, { method: 'POST', body: JSON.stringify(corps) });

function ecranConnexion() {
  $('entete').hidden = $('menu').hidden = true;
  const email = champTexte({ type: 'email', autocomplete: 'email', required: true });
  const etape1 = el('form', { class: 'connexion formulaire' },
    el('h2', { class: 'fort' }, 'Gestion de ZoniGo'),
    el('p', { class: 'doux' }, 'Réservé à l’administrateur. Un code à 6 chiffres arrive sur ton adresse.'),
    champ('Ton adresse e-mail', email),
    envoyer('Recevoir le code'));
  etape1.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = etape1.querySelector('button');
    b.disabled = true;
    try {
      await compte('otp', { email: email.value.trim(), create_user: false });
      ecranCode(email.value.trim());
    } catch (erreur) {
      dire(erreur.status === 429 ? 'Trop de demandes : attends une minute.' : 'Le code n’est pas parti. Vérifie l’adresse et réessaie.');
      b.disabled = false;
    }
  });
  $('page').replaceChildren(etape1);
}

function ecranCode(email) {
  const code = champTexte({ inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: 6, required: true });
  const etape2 = el('form', { class: 'connexion formulaire' },
    el('h2', { class: 'fort' }, 'Entre le code'),
    el('p', { class: 'doux' }, `Envoyé à ${email}. Regarde aussi dans les spams.`),
    champ('Code à 6 chiffres', code),
    envoyer('Me connecter'),
    bouton('Changer d’adresse', ecranConnexion, 'discret'));
  etape2.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      garder(await compte('verify', { type: 'email', email, token: code.value.trim() }));
      await demarrer();
    } catch (erreur) {
      dire(erreur.status ? 'Code incorrect ou expiré.' : erreur.message);
    }
  });
  $('page').replaceChildren(etape2);
  code.focus();
}

// --- Rubriques -----------------------------------------------------------------------

const RUBRIQUES = [
  ['aujourdhui', 'Aujourd’hui', pageAujourdhui, 'Sur la carte'],
  ['evenements', 'Événements', pageEvenements, 'Sur la carte'],
  ['lieux', 'Lieux', pageLieux, 'Sur la carte'],
  ['chauffeurs', 'Chauffeurs', pageChauffeurs, 'Communauté'],
  ['avis', 'Feedbacks et signaux', pageAvis, 'Communauté'],
  ['pages', 'Pages des clients', pagePagesClients, 'Communauté'],
  ['emails', 'E-mails de la sortie', pageEmails, 'Communauté'],
  ['utilisation', 'Utilisation', pageUtilisation, 'L’app'],
  ['fonctionnalites', 'Fonctionnalités à venir', pageFonctionnalites, 'L’app'],
  ['couts', 'Coûts et offres', pageCouts, 'L’app'],
  ['sources', 'Sources', pageSources, 'L’app'],
  ['reglages', 'Réglages', pageReglages, 'L’app'],
  ['journal', 'Journal', pageJournal, 'L’app'],
];

/** Menu de gauche ; `aVoir` = nombre à regarder par rubrique (pastille). */
function dessinerMenu(aVoir) {
  const groupes = [...new Set(RUBRIQUES.map((r) => r[3]))];
  $('onglets').replaceChildren(...groupes.map((g) => el('div', { role: 'group', 'aria-label': g }, el('h3', {}, g),
    el('ul', {}, RUBRIQUES.filter((r) => r[3] === g).map(([id, nom]) => el('li', {},
      el('button', { type: 'button', 'data-id': id, onclick: () => ouvrir(id) }, icone(id), el('span', {}, nom), aVoir[id] ? etiquette(String(aVoir[id]), 'principal') : null)))))));
}

let demande = 0;
async function ouvrir(id) {
  const rubrique = RUBRIQUES.find(([r]) => r === id) ?? RUBRIQUES[0];
  if (location.hash !== `#${rubrique[0]}`) history.replaceState(null, '', `#${rubrique[0]}`);
  for (const b of $('onglets').querySelectorAll('button')) {
    if (b.dataset.id === rubrique[0]) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  // Même rubrique (après une action) : on garde la place dans la page.
  const hauteur = $('titre').textContent === rubrique[1] ? scrollY : 0;
  $('titre').textContent = rubrique[1];
  const numero = ++demande;
  if (!hauteur) { $('outils').replaceChildren(); $('page').replaceChildren(el('p', { class: 'doux' }, 'Chargement…')); }
  try {
    const contenu = await rubrique[2]();
    if (numero !== demande) return; // une autre rubrique a été ouverte entre-temps
    $('page').replaceChildren(...contenu.filter(Boolean));
    scrollTo(0, hauteur);
  } catch (e) {
    if (numero !== demande || !session) return;
    $('page').replaceChildren(el('p', { class: 'erreur' }, e.message), actions(bouton('Réessayer', () => ouvrir(rubrique[0]))));
  }
}

async function demarrer() {
  if (!session) return ecranConnexion();
  let r;
  let offresAVoir;
  try {
    [r, offresAVoir] = await Promise.all([faire('bo_resume'), faire('bo_offres_a_voir')]);
  } catch (e) {
    if (/administrateur/.test(e.message)) {
      garder(null);
      ecranConnexion();
      return dire('Ce compte n’est pas administrateur.');
    }
    if (!session) return undefined;
    $('page').replaceChildren(el('p', { class: 'erreur' }, e.message), bouton('Réessayer', demarrer));
    return undefined;
  }
  $('entete').hidden = $('menu').hidden = false;
  dessinerMenu({ evenements: r.a_verifier, avis: r.avis_a_traiter, couts: offresAVoir, sources: r.sources_en_panne });
  return ouvrir(location.hash.slice(1));
}

const chiffre = (valeur, legende, vers) => el('button', { type: 'button', onclick: () => ouvrir(vers) }, el('b', {}, String(valeur)), el('span', { class: 'petit doux' }, legende));

/** Choix d'une seule liste parmi plusieurs (onglets du thème). */
function filtres(choix, actif, changer) {
  const barre = el('div', { role: 'tablist', 'aria-label': 'Choisir la liste' },
    choix.map(([id, nom]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(id === actif), tabindex: id === actif ? 0 : -1, onclick: () => { changer(id); $('page').querySelector('[role=tab][aria-selected=true]')?.focus(); } }, nom)));
  barre.addEventListener('keydown', (e) => {
    const pas = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (pas) changerDe(pas);
  });
  const changerDe = (pas) => {
    const rang = choix.findIndex(([id]) => id === actif);
    barre.children[(rang + pas + choix.length) % choix.length].click();
  };
  return el('div', { class: 'tabs defile' }, barre);
}

// --- Aujourd'hui -----------------------------------------------------------------------

const CATEGORIES = { sport: 'Sport', concert: 'Concert', spectacle: 'Spectacle', salon: 'Salon' };
const SOURCES_LIGNE = { veille: 'veille', 'football-data': 'matchs', openagenda: 'agenda public', manuel: 'à la main' };

async function pageAujourdhui() {
  const dans48h = new Date(Date.now() + 48 * 3600_000).toISOString();
  const [r, lignes] = await Promise.all([
    faire('bo_resume'),
    lire('evenements', {
      select: 'id,titre,lieu,categorie,sortie_estimee,moment,horaire_estime,source,masque,dossier',
      annule: 'eq.false', moment: 'neq.midi', and: `(sortie_estimee.gt.${new Date().toISOString()},sortie_estimee.lt.${dans48h})`, order: 'sortie_estimee', limit: '150',
    }),
  ]);
  const depense = Object.values(r.depenses).reduce((t, d) => t + Number(d.cout), 0);
  const pannes = [...(r.autres_sources ?? []), ...(r.vols ?? [])].filter((s) => s.erreur).length + r.sources_en_panne;
  const aFaire = [
    r.a_verifier ? [`${nombre(r.a_verifier, 'événement')} à vérifier`, 'evenements'] : null,
    r.avis_a_traiter ? [`${nombre(r.avis_a_traiter, 'feedback')} à lire`, 'avis'] : null,
    pannes ? [`${nombre(pannes, 'source')} en panne`, 'sources'] : null,
    r.veille_active ? null : ['La mise à jour automatique est arrêtée', 'reglages'],
  ].filter(Boolean);

  const parJour = new Map();
  for (const e of lignes) {
    const j = new Intl.DateTimeFormat('fr-CA', PARIS).format(new Date(e.sortie_estimee));
    parJour.set(j, [...(parJour.get(j) ?? []), e]);
  }
  const demain = new Intl.DateTimeFormat('fr-CA', PARIS).format(new Date(Date.now() + 86_400_000));
  const nomJour = (j) => (j === aujourdhui() ? 'Sorties d’aujourd’hui' : j === demain ? 'Sorties de demain' : `Sorties du ${jour(j)}`);
  const cacher = async (e) => {
    if (e.dossier) {
      if (!(await demander(`Cacher « ${e.titre} » ?`, 'Il disparaît de l’app à toutes ses dates. Tu pourras le republier dans Événements.', 'Cacher'))) return;
      await faire('bo_evenement', { p_id: e.dossier, p_action: 'masquer' });
    } else await faire('bo_masquer_ligne', { p_id: e.id, p_masque: !e.masque });
    await ouvrir('aujourdhui');
  };

  return [
    aFaire.length
      ? el('div', { class: 'actions' }, el('span', { class: 'alerte' }, 'À regarder'), aFaire.map(([t, vers]) => bouton(t, () => ouvrir(vers))))
      : el('p', { class: 'ok' }, 'Tout va bien, rien à faire.'),
    el('div', { class: 'chiffres' },
      chiffre(r.chauffeurs, `${r.chauffeurs > 1 ? 'chauffeurs actifs' : 'chauffeur actif'}, ${r.vus_24h} depuis 24 h`, 'chauffeurs'),
      chiffre(r.signaux_24h, 'signaux en 24 h', 'avis'),
      chiffre(r.publies, 'événements en ligne', 'evenements'),
      chiffre(r.sans_horaire, 'sans horaire, en recherche', 'evenements'),
      chiffre(dollars(depense), 'd’IA ce mois-ci', 'couts')),
    ...(parJour.size ? [...parJour].flatMap(([j, ev]) => [
      section(nomJour(j)),
      tableau(['Sortie', 'Événement', 'Type', 'Trouvé par', ''], ev.map((e) => [
        [heure(e.sortie_estimee), e.horaire_estime || e.moment === 'sortie' ? el('span', { class: 'petit doux' }, ' estimé') : null],
        nomme(e.titre, e.lieu),
        e.masque ? etiquette('Caché', 'alerte') : etiquette(CATEGORIES[e.categorie] ?? e.categorie),
        el('span', { class: 'petit doux secondaire' }, SOURCES_LIGNE[e.source] ?? e.source),
        actions(bouton(e.masque ? 'Remontrer' : 'Cacher', () => cacher(e))),
      ]), '', 'heure'),
    ]) : [el('p', { class: 'vide' }, 'Aucune sortie connue dans les 48 heures.')]),
  ];
}

// --- Événements ------------------------------------------------------------------------

const ETATS = [['a_verifier', 'À vérifier'], ['publie', 'En ligne'], ['a_completer', 'Sans horaire'], ['caches', 'Cachés et annulés']];
const AIDE_ETATS = {
  a_verifier: 'L’horaire trouvé n’est pas assez sûr. Rien n’est affiché aux chauffeurs sans ton accord, et la recherche continue.',
  publie: 'Visibles dans l’app au bon moment. « Heure habituelle » : celle de la salle d’ordinaire, le temps de trouver la vraie.',
  a_completer: 'L’horaire n’est pas encore annoncé ou pas trouvé. La recherche reprend toute seule.',
  caches: 'Invisibles dans l’app.',
};
const PUBLICS = {
  pro_international: 'Professionnels, beaucoup d’étrangers', pro: 'Professionnels', sante: 'Congrès médical',
  grand_public: 'Grand public', famille: 'Familles', etudiants: 'Lycéens et étudiants', sport: 'Sportifs',
};
let etatChoisi = null;

async function pageEvenements() {
  const [dossiers, salles] = await Promise.all([
    lire('dossiers_evenements', { select: '*', au: `gte.${aujourdhui()}`, order: 'du', limit: '1000' }),
    lire('salles_evenements', { select: 'id,nom' }),
  ]);
  const noms = Object.fromEntries(salles.map((s) => [s.id, s.nom]));
  const dans = (id) => dossiers.filter((d) => (id === 'caches' ? ['masque', 'annule'].includes(d.etat) : d.etat === id));
  etatChoisi ??= dans('a_verifier').length ? 'a_verifier' : 'publie';
  const recherche = chercher('Chercher un titre ou un lieu');
  const onglets = el('div', { class: 'defile' });
  const zone = el('div', { class: 'formulaire' });
  const dessiner = () => {
    const q = simple(recherche.value);
    const choisis = dans(etatChoisi).filter((d) => simple(`${d.titre} ${noms[d.salle] ?? d.lieu}`).includes(q));
    onglets.replaceChildren(filtres(ETATS.map(([id, nom]) => [id, `${nom} (${dans(id).length})`]), etatChoisi, (id) => { etatChoisi = id; dessiner(); }));
    zone.replaceChildren(
      el('p', { class: 'doux' }, AIDE_ETATS[etatChoisi]),
      tableau(['Événement', 'Dates et horaires', 'Public', ''], choisis.map((d) => ligneEvenement(d, noms[d.salle] ?? d.lieu)), q ? 'Aucun événement ne correspond.' : 'Rien ici pour l’instant.'));
  };
  recherche.addEventListener('input', dessiner);
  dessiner();
  return [el('div', { class: 'barre' }, onglets, recherche), zone, ...(await blocManifestations())];
}

// Grosses manifestations (E18) : zones à éviter, trouvées par la veille (presse et RadarManif).
const ETATS_MANIF = { publie: 'En ligne', a_verifier: 'À vérifier', masque: 'Cachée' };
async function blocManifestations() {
  const manifs = await lire('manifestations', { select: '*', jour: `gte.${aujourdhui()}`, order: 'debut', limit: '200' });
  const heureParis = (iso) => iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }) : null;
  const agir = (m, etat, texte) => async () => { await faire('bo_manifestation', { p_id: m.id, p_etat: etat }); dire(texte); await ouvrir('evenements'); };
  return [
    el('h2', {}, 'Manifestations à éviter'),
    el('p', { class: 'doux' }, 'Grosses manifs des 14 prochains jours, trouvées chaque nuit dans la presse et chez RadarManif. Les chauffeurs voient celles « En ligne », et ZoniGo IA n’envoie personne dans leur secteur. Une manif que tu publies ou caches n’est plus touchée par l’IA.'),
    tableau(['Manifestation', 'Quand', 'État', ''], manifs.map((m) => [
      nomme(m.titre, m.arrivee && m.arrivee !== m.depart ? `De ${m.depart} à ${m.arrivee}` : m.depart,
        m.raison ? el('p', { class: 'petit alerte' }, m.raison) : null,
        m.source === 'radarmanif' ? 'Source : RadarManif' : 'Source : presse',
        /^https:\/\//.test(m.page ?? '') ? el('p', { class: 'petit' }, el('a', { class: 'lien', href: m.page, target: '_blank', rel: 'noopener noreferrer' }, 'Article')) : null),
      [el('p', {}, jour(m.jour)), el('p', { class: 'petit doux' }, `${heureParis(m.debut)}${m.fin ? ` à ${heureParis(m.fin)}` : ' (fin estimée)'}`)],
      el('p', { class: 'petit' }, ETATS_MANIF[m.etat] ?? m.etat),
      actions(
        m.etat !== 'publie' && m.depart_lat && m.arrivee_lat ? bouton('Publier', agir(m, 'publie', `« ${m.titre} » est en ligne.`), 'principal') : null,
        m.etat !== 'masque' ? bouton('Cacher', agir(m, 'masque', `« ${m.titre} » est cachée.`), 'discret') : null),
    ]), 'Aucune grosse manif annoncée pour l’instant.'),
  ];
}
const simple = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function resumeSeances(d) {
  if (!d.seances.length) return 'Aucun horaire';
  const horaires = new Set(d.seances.map((s) => `${s.debut.slice(11)}${s.fin ? ` à ${s.fin.slice(11)}` : ' (fin estimée)'}`));
  if (horaires.size === 1) return `${d.seances.length > 1 ? 'Tous les jours, ' : ''}${[...horaires][0]}`;
  return d.seances.slice(0, 8).map((s) => `${jour(s.debut.slice(0, 10))} ${s.debut.slice(11)}${s.fin ? ` à ${s.fin.slice(11)}` : ''}`).join(' · ') + (d.seances.length > 8 ? ' …' : '');
}

function ligneEvenement(d, lieu) {
  const fini = async (texte) => { dire(texte); await ouvrir('evenements'); };
  const agir = (action, texte) => async () => { await faire('bo_evenement', { p_id: d.id, p_action: action }); await fini(texte); };
  const dates = d.du === d.au ? jour(d.du) : `${jour(d.du)} au ${jour(d.au)}`;
  return [
    nomme(d.titre, `${lieu}, ${CATEGORIES[d.categorie].toLowerCase()}`,
      d.raison ? el('p', { class: 'petit alerte' }, d.raison) : null,
      d.verrouille ? 'Corrigé par toi : l’IA n’y touche plus.' : null,
      /^https:\/\//.test(d.page ?? '') ? el('p', { class: 'petit' }, el('a', { class: 'lien', href: d.page, target: '_blank', rel: 'noopener noreferrer' }, 'Page de l’horaire')) : null),
    [el('p', {}, dates), el('p', { class: 'petit doux' }, resumeSeances(d), { estime: ' (estimé)', habituel: ' (heure habituelle)', recoupe: ' (d’après une billetterie ou un agenda)' }[d.horaires] ?? '')],
    [el('p', { class: 'petit' }, PUBLICS[d.public] ?? 'Pas encore connu'), d.visiteurs ? el('p', { class: 'petit doux' }, nombre(d.visiteurs, 'visiteur')) : null],
    actions(
      d.etat !== 'publie' && d.seances.length ? bouton('Publier', agir('publier', `« ${d.titre} » est en ligne.`), 'principal') : null,
      bouton(d.seances.length ? 'Corriger' : 'Donner l’horaire', corriger),
      ['a_verifier', 'annule', 'masque'].includes(d.etat) ? bouton('Chercher encore', agir('relancer', 'La recherche reprendra au prochain passage.')) : null,
      ['masque', 'annule'].includes(d.etat) ? null : bouton('Cacher', async () => {
        if (await demander(`Cacher « ${d.titre} » ?`, 'Il disparaît de l’app à toutes ses dates. Tu pourras le republier.', 'Cacher')) await agir('masquer', `« ${d.titre} » est caché.`)();
      }, 'discret')),
  ];

  function corriger() {
    const titre = champTexte({ value: d.titre, maxlength: 90, required: true });
    const publicVise = choixDans(Object.entries(PUBLICS), d.public ?? 'grand_public');
    const jours = el('div', { class: 'formulaire' });
    const ajouter = (j, debut, fin) => {
      const ligne = el('fieldset', { class: 'seance' },
        champ('Jour', champTexte({ type: 'date', value: j, required: true })),
        champ('Début', champTexte({ type: 'time', value: debut, required: true })),
        champ('Fin', champTexte({ type: 'time', value: fin })),
        bouton('Retirer', () => ligne.remove(), 'discret'));
      jours.append(ligne);
    };
    if (d.seances.length) d.seances.forEach((s) => ajouter(s.debut.slice(0, 10), s.debut.slice(11), s.fin?.slice(11) ?? ''));
    else ajouter(d.du, '', '');
    const formulaire = el('form', { class: 'formulaire' },
      champ('Titre', titre),
      champ('Qui vient ?', publicVise),
      jours,
      actions(bouton('Ajouter un jour', () => {
        const dernier = jours.lastElementChild?.querySelectorAll('input');
        const suivant = dernier?.[0].value ? new Date(Date.parse(`${dernier[0].value}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : d.du;
        ajouter(suivant, dernier?.[1].value ?? '', dernier?.[2].value ?? '');
      })),
      envoyer('Enregistrer et publier'));
    formulaire.addEventListener('submit', async (e) => {
      e.preventDefault();
      const seances = [...jours.children].map((l) => {
        const [j, debut, fin] = [...l.querySelectorAll('input')].map((i) => i.value);
        // Une fin plus petite que le début : après minuit, donc le lendemain.
        const jourFin = fin && fin <= debut ? new Date(Date.parse(`${j}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : j;
        return { debut: `${j}T${debut}`, fin: fin ? `${jourFin}T${fin}` : null };
      });
      try {
        await faire('bo_evenement', { p_id: d.id, p_action: 'publier', p_seances: seances, p_titre: titre.value, p_public: publicVise.value });
        fermer();
        await fini(`« ${titre.value} » est corrigé et en ligne.`);
      } catch (erreur) {
        dire(erreur.message);
      }
    });
    let fermer;
    fenetre('Corriger l’événement', 'Le public change l’intérêt affiché aux chauffeurs. Sans heure de fin, la durée habituelle est utilisée.', (f) => {
      fermer = f;
      formulaire.append(bouton('Annuler', f, 'discret'));
      return formulaire;
    });
  }
}

// --- Lieux ---------------------------------------------------------------------------------

const JOURS_COURTS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const JOURS_LONGS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 12-19 » → « 19 déc. ». */
const moisJour = (mmjj) => `${Number(mmjj.slice(3))} ${MOIS_COURTS[Number(mmjj.slice(0, 2)) - 1]}`;
/**
 * Quand un site est ouvert, en clair : un même lieu peut avoir plusieurs lignes
 * (saison, fêtes, nocturnes) ; sans ce détail, elles se ressemblent toutes.
 */
function calendrier(l) {
  const morceaux = [];
  if (l.periodes?.length) morceaux.push(l.periodes.map((p) => `du ${moisJour(p.slice(0, 5))} au ${moisJour(p.slice(6))}`).join(' et '));
  else if (l.mois?.length && l.mois.length < 12) morceaux.push(l.mois.map((m) => MOIS_COURTS[m - 1]).join(', '));
  if (l.jours?.length === 6) morceaux.push(`fermé le ${JOURS_LONGS.find((_, i) => !l.jours.includes(i + 1))}`);
  else if (l.jours?.length && l.jours.length < 6) morceaux.push(l.jours.map((j) => JOURS_COURTS[j - 1]).join(', '));
  else if (l.jours && !l.jours.length) morceaux.push('seulement les activités autour');
  return morceaux.join(', ');
}

const GENRES = [['site', 'Sites visités'], ['quartier', 'Quartiers'], ['salle', 'Salles et parcs d’expo'], ['toilette', 'Toilettes']];

/** Toutes les toilettes (plus de 1 000 : la base n'en rend que 1 000 à la fois). */
async function lireToilettes() {
  const toutes = [];
  for (let debut = 0; ; debut += 1000) {
    const page = await lire('toilettes', {
      select: 'id,type,adresse,commune,ouvre,ferme,parc,gratuit,repere,lieu,interieur,actif', order: 'commune,adresse', limit: '1000', offset: String(debut),
    });
    toutes.push(...page);
    if (page.length < 1000) return toutes;
  }
}

const NOMS_TOILETTES = { sanisette: 'Sanisette', toilettes: 'Toilettes publiques', urinoir: 'Urinoir', lavatory: 'Toilettes payantes', ratp: 'Toilettes RATP' };
/** 360 → « 6h », 1005 → « 16h45 ». */
const heureMinutes = (m) => `${Math.floor(m / 60) % 24}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
function horairesToilette(t) {
  if (t.parc) return 'Horaires du jardin';
  if (t.ouvre === null || t.ferme === null) return 'Horaires inconnus';
  if (t.ouvre === 0 && t.ferme >= 1440) return '24 h sur 24';
  return `${heureMinutes(t.ouvre)} à ${t.ferme >= 1440 ? 'minuit' : heureMinutes(t.ferme)}`;
}
/** Heures d'un site. Une boîte a ses heures nuit par nuit : « mer. 23:00 à 05:00 · ven. minuit à 07:00 ». */
const NUITS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
function heuresSite(l) {
  if (l.genre === 'boite' && l.horaires) {
    const nuits = Object.entries(l.horaires).map(([j, [de, a]]) => `${NUITS[j - 1]} ${de === '24:00' ? 'minuit' : de} à ${a}`);
    return `Boîte de nuit : ${nuits.join(' · ')}`;
  }
  return [l.ouvre ? `${l.ouvre.slice(0, 5)} à ${l.ferme?.slice(0, 5)}` : null, calendrier(l)].filter(Boolean).join(', ');
}

let genreChoisi = 'site';

async function pageLieux() {
  const [site, quartier, salle, toilettesLues] = await Promise.all([
    lire('sites_visites', { select: 'id,nom,type,genre,ouvre,ferme,horaires,jours,mois,periodes,actif,contexte', order: 'nom', limit: '1000' }),
    lire('zones_habituelles', { select: 'id,nom,moments,actif,contexte', order: 'nom', limit: '1000' }),
    lire('salles_evenements', { select: 'id,nom,places,actif,transports', order: 'nom', limit: '1000' }),
    lireToilettes(),
  ]);
  // Une toilette n'a pas de nom : son type, son adresse et sa commune en tiennent lieu.
  // Dans un aéroport ou un centre commercial (estimé d'après la position) : le lieu d'abord.
  const toilette = toilettesLues.map((t) => ({
    ...t,
    nom: t.lieu
      ? `${t.interieur === 'centre' ? 'Centre commercial ' : ''}${t.lieu} · ${t.commune} (n° ${t.id.split('-').pop()})`
      : `${NOMS_TOILETTES[t.type] ?? 'Toilettes'} · ${t.adresse ? `${t.adresse}, ` : ''}${t.commune}`,
  }));
  const tous = { site, quartier, salle, toilette };
  const detail = {
    site: (l) => [heuresSite(l), l.contexte],
    quartier: (l) => [l.contexte],
    salle: (l) => [l.places ? nombre(l.places, 'place') : null, l.transports ? `Transports : ${l.transports}` : null],
    toilette: (l) => [horairesToilette(l), [l.gratuit === false ? 'Payante' : null, l.repere].filter(Boolean).join(' · ') || null],
  };
  const recherche = chercher('Chercher un lieu');
  const onglets = el('div', { class: 'defile' });
  const zone = el('div');
  const dessiner = () => {
    const q = simple(recherche.value);
    onglets.replaceChildren(filtres(GENRES.map(([id, nom]) => [id, `${nom} (${tous[id].length})`]), genreChoisi, (id) => { genreChoisi = id; dessiner(); }));
    zone.replaceChildren(tableau(['Lieu', 'À savoir', 'Dans l’app', ''], tous[genreChoisi].filter((l) => simple(l.nom).includes(q)).map((l) => {
      const [chiffres, contexte] = genreChoisi === 'quartier' ? [null, ...detail.quartier(l)] : detail[genreChoisi](l);
      return [
        nomme(l.nom, chiffres),
        el('span', { class: 'petit doux' }, contexte ?? ''),
        l.actif ? etiquette('Visible', 'ok') : etiquette('Caché', 'alerte'),
        actions(bouton(l.actif ? 'Cacher' : 'Remontrer', async () => {
          if (l.actif && !(await demander(`Cacher ${l.nom} ?`, 'Le lieu disparaît de la carte de tous les chauffeurs en quelques minutes. Tu pourras le remontrer.', 'Cacher'))) return;
          await faire('bo_lieu', { p_genre: genreChoisi, p_id: l.id, p_actif: !l.actif });
          l.actif = !l.actif;
          dire(l.actif ? `${l.nom} est de nouveau visible.` : `${l.nom} est caché.`);
          dessiner();
        })),
      ];
    }), 'Aucun lieu ne correspond.'));
  };
  recherche.addEventListener('input', dessiner);
  dessiner();
  return [el('p', { class: 'doux' }, 'Les lieux « d’habitude » de la carte, et les toilettes (montrées seulement quand un chauffeur choisit « Toilettes »).'), el('div', { class: 'barre' }, onglets, recherche), zone];
}

// --- Chauffeurs --------------------------------------------------------------------------------

async function pageChauffeurs() {
  const tous = await lire('chauffeurs', { select: 'id,pseudo,identifiant,type,role,statut,score_confiance,en_ligne,cree_le,plateformes', order: 'cree_le.desc', limit: '1000' });
  const recherche = chercher('Chercher un pseudo');
  const zone = el('div');
  const statut = async (c, s, question, aide, action, fin) => {
    if (!(await demander(question, aide, action))) return;
    await faire('bo_chauffeur_statut', { p_id: c.id, p_statut: s });
    dire(fin);
    await ouvrir('chauffeurs');
  };
  const dessiner = () => {
    const q = simple(recherche.value);
    zone.replaceChildren(tableau(['Chauffeur', 'Confiance', 'État', ''], tous.filter((c) => simple(`${c.pseudo} ${c.identifiant}`).includes(q)).map((c) => [
      nomme(c.pseudo, `@${c.identifiant}, ${c.type === 'vtc' ? 'VTC' : 'taxi'}${c.role === 'admin' ? ', administrateur' : ''}`, `Inscrit le ${jour(c.cree_le.slice(0, 10))}`),
      // Plus de colonne « Parrainage » : inscription libre depuis le 18/12/2026.
      `${c.score_confiance}/100`,
      c.statut !== 'actif' ? etiquette(c.statut === 'banni' ? 'Banni' : 'Suspendu', 'erreur') : c.en_ligne ? etiquette('En ligne', 'ok') : etiquette('Hors ligne'),
      c.role === 'admin' ? '' : actions(
        c.statut === 'actif'
          ? bouton('Suspendre', () => statut(c, 'suspendu', `Suspendre ${c.pseudo} ?`, 'L’app lui sera fermée jusqu’à ce que tu le réactives.', 'Suspendre', `${c.pseudo} est suspendu.`))
          : bouton('Réactiver', () => statut(c, 'actif', `Réactiver ${c.pseudo} ?`, 'L’app lui sera de nouveau ouverte.', 'Réactiver', `${c.pseudo} est réactivé.`)),
        c.statut !== 'banni' ? bouton('Bannir', () => statut(c, 'banni', `Bannir ${c.pseudo} ?`, 'Son compte sera fermé et ses signaux retirés.', 'Bannir', `${c.pseudo} est banni.`), 'danger') : null),
    ]), 'Aucun chauffeur ne correspond.'));
  };
  recherche.addEventListener('input', dessiner);
  dessiner();
  // Base et secteurs (décision C1, 29/12/2026) : seulement des nombres, jamais la ville d'un chauffeur.
  // Tant que la migration n'est pas en ligne, la fonction n'existe pas : la section ne s'affiche pas.
  let erreurSecteurs = null;
  const secteurs = await faire('bo_secteurs').catch((e) => { if (!/bo_secteurs|PGRST202|schema cache/i.test(e.message)) erreurSecteurs = e.message; return null; });
  const NOMS_SECTEURS = [['paris-nord', 'Paris nord'], ['paris-est', 'Paris est'], ['paris-sud', 'Paris sud'], ['paris-ouest', 'Paris ouest'], ['92-nord', '92 nord'], ['92-sud', '92 sud'], ['93', '93'], ['94', '94'], ['77', '77'], ['78', '78'], ['91', '91'], ['95', '95']];
  const blocSecteurs = secteurs ? [
    section('Base et secteurs', `Ville de base indiquée par ${nombre(secteurs.avec_base, 'chauffeur')} sur ${secteurs.avec_base + secteurs.sans_base}. Un chauffeur compte dans chacun de ses secteurs (trois au plus). Pour tout cacher : réglage « Base et secteurs des chauffeurs ».`),
    tableau(['Secteur', 'Chauffeurs'], NOMS_SECTEURS.map(([id, nom]) => [nom, String(secteurs.par_secteur?.[id] ?? 0)]), 'Aucun secteur.'),
  ] : erreurSecteurs ? [section('Base et secteurs', null), el('p', { class: 'alerte' }, `Lecture impossible : ${erreurSecteurs}`)] : [];
  // Courses passées entre collègues (décision C2) : des nombres sur 30 jours, aucun nom, aucun trajet.
  const passees = await faire('bo_courses_passees').catch(() => null);
  const blocPassees = passees ? [
    section('Courses passées entre collègues', 'Sur 30 jours. ZoniGo ne donne jamais une course : le chauffeur choisit. Pour tout cacher : réglage « Passer une course à ses collègues ».'),
    tableau(['', 'Nombre'], [['En attente d’un collègue', String(passees.publiees)], ['Données à un collègue', String(passees.donnees)], ['Retirées', String(passees.retirees)], ['Chauffeurs qui en ont passé', String(passees.chauffeurs)], ['Commissions dites payées, pas encore confirmées', String(passees.commissions_dites_payees ?? 0)], ['Commissions en désaccord (payée pour l’un, pas reçue pour l’autre)', String(passees.commissions_en_desaccord ?? 0)], ['Commissions confirmées reçues', String(passees.commissions_confirmees ?? 0)], ['Publiées aussi dans un groupe', String(passees.publiees_groupe ?? 0)], ['Données à un chauffeur venu d’un groupe', String(passees.donnees_groupe ?? 0)], ['Clients confiés à un collègue (règle d’antériorité, un an)', String(passees.clients_confies ?? 0)], ['Demandes passées d’abord par le chauffeur d’origine', String(passees.renvois ?? 0)], ['dont reprises par le chauffeur d’origine', String(passees.renvois_repris ?? 0)], ['dont restées sans réponse', String(passees.renvois_sans_reponse ?? 0)]], 'Aucune course.'),
  ] : [];
  // Groupes de chauffeurs (décision C5) : leur nom, leur taille, qui les a créés. Aucun membre nommé.
  const groupes = await faire('bo_groupes').catch(() => null);
  const supprimerGroupe = (g) => async () => {
    if (!await demander(`Supprimer « ${g.nom} » ?`, `Ses ${g.membres} membres n’en font plus partie et ne sont pas prévenus. À faire pour un nom abusif ou trompeur. C’est inscrit au journal.`, 'Supprimer')) return;
    await faire('bo_supprimer_groupe', { p_id: g.id });
    dire('Groupe supprimé.');
    await ouvrir('chauffeurs');
  };
  const blocGroupes = groupes ? [
    section(`Groupes de chauffeurs (${groupes.length})`, 'Créés par les chauffeurs, on y entre avec un code. ZoniGo ne vérifie pas leurs membres. Pour tout cacher : réglage « Groupes de chauffeurs ».'),
    tableau(['Groupe', 'Créé par', 'Membres', 'Courses sur 30 jours', 'Créé le', ''], groupes.map((g) => [g.nom, g.createur ?? 'compte supprimé', String(g.membres), String(g.courses_30j), quand(g.cree_le), bouton('Supprimer', supprimerGroupe(g), 'discret')]), 'Aucun groupe.'),
  ] : [];
  return [el('div', { class: 'barre' }, recherche), zone, ...blocSecteurs, ...blocPassees, ...blocGroupes];
}

// --- Pages des clients (décision K1, 25/12/2026) -----------------------------------------------------

const CATEGORIES_PAGE = { berline: 'Berline', van: 'Van', suv: 'SUV', break: 'Break' };
const ENERGIES_PAGE = { electrique: 'électrique', hybride: 'hybride', thermique: '' };

/**
 * Les fiches que les chauffeurs montrent à leurs clients (zonigo.fr/c). On y voit le nombre d'avis
 * reçus, jamais leur contenu : les avis d'un client ne sont lus que par son chauffeur.
 * Une page peut être cachée (bo_page_client, inscrit au journal). Tout couper : réglage `page_client_active`.
 */
async function pagePagesClients() {
  const pages = await faire('bo_pages_clients');
  const basculer = async (p) => {
    const cacher = !p.masquee;
    if (cacher && !(await demander(`Cacher la page de ${p.pseudo} ?`, 'Son QR code ne mènera plus à sa page. Sa fiche et ses avis sont gardés.', 'Cacher'))) return;
    await faire('bo_page_client', { p_chauffeur: p.chauffeur_id, p_masquee: cacher });
    dire(cacher ? `La page de ${p.pseudo} est cachée.` : `La page de ${p.pseudo} est de nouveau visible.`);
    await ouvrir('pages');
  };
  // Photo et mot d'accueil (K8) : c'est public sur la page du chauffeur, donc relisible ici, et retirable
  // si le contenu est déplacé (bo_accueil_client, inscrit au journal). Tout couper : réglage `accueil_page_client_actif`.
  const voirPhoto = async (p, ici) => {
    const image = await faire('bo_photo_client', { p_chauffeur: p.chauffeur_id });
    if (typeof image !== 'string' || !image.startsWith('/9j/') || !/^[A-Za-z0-9+/=]+$/.test(image)) { dire('Cette photo n’a pas pu être lue.'); return; }
    // L'image prend la place du bouton, dans la ligne du chauffeur.
    ici.replaceWith(el('img', { src: `data:image/jpeg;base64,${image}`, alt: `Photo de la page de ${p.pseudo}`, width: '96', height: '96' }));
  };
  // Le lien au nom du chauffeur (L1) : public, donc relisible ici, et remplaçable s'il est abusif ou
  // trompeur (bo_lien_page, inscrit au journal). Tout couper : réglage `lien_nom_page_actif`.
  const remplacerLien = async (p) => {
    if (!(await demander(`Remplacer le lien de ${p.pseudo} ?`, `Son lien ${p.lien}.zonigo.fr ne marchera plus. Il recevra un lien neutre et pourra en choisir un autre, une fois. Son QR code continue de marcher.`, 'Remplacer'))) return;
    const nouveau = await faire('bo_lien_page', { p_chauffeur: p.chauffeur_id, p_lien: null });
    dire(`Le lien de ${p.pseudo} est maintenant ${nouveau}.zonigo.fr.`);
    await ouvrir('pages');
  };
  const retirerAccueil = async (p) => {
    if (!(await demander(`Retirer la photo et le mot d’accueil de ${p.pseudo} ?`, 'Sa page reste en ligne, avec la première lettre de son nom. Il pourra en remettre.', 'Retirer'))) return;
    await faire('bo_accueil_client', { p_chauffeur: p.chauffeur_id });
    dire(`La photo et le mot d’accueil de ${p.pseudo} sont retirés.`);
    await ouvrir('pages');
  };
  // K18 : un client demande à être effacé des listes « ajouté à mes chauffeurs » (droit à l'effacement).
  // On ne voit jamais ces adresses ici : on efface celle que le client nous a écrite.
  const champClient = chercher('Adresse e-mail du client à effacer');
  const effacerClient = async () => {
    const adresse = champClient.value.trim().toLowerCase();
    if (!adresse) return;
    if (!(await demander('Effacer ce client ?', `${adresse} sera retiré des clients qui ont ajouté un chauffeur, chez tous les chauffeurs. C’est définitif.`, 'Effacer'))) return;
    const nombre = await faire('bo_effacer_client_ajoute', { p_email: adresse });
    dire(nombre > 0 ? 'Le client est effacé.' : 'Aucun client avec cette adresse.');
    await ouvrir('pages');
  };
  // Pilote automatique (décision P1) : des nombres seulement, ni prénom ni adresse.
  const pilote = await faire('bo_pilote').catch(() => null);
  const blocPilote = pilote ? [
    section('Pilote automatique', 'Les messages envoyés aux clients au nom de leur chauffeur (merci après la course, bienvenue). Sur 30 jours. Deux par mois au plus par client. Pour tout couper : réglage « Pilote automatique ».'),
    tableau(['', 'Nombre'], [['Chauffeurs qui l’ont allumé', String(pilote.chauffeurs_allumes)], ['Mercis envoyés', String(pilote.mercis)], ['Bienvenues envoyées', String(pilote.bienvenues)], ['Envois ratés', String(pilote.echecs)], ['En attente d’envoi', String(pilote.en_attente)], ['Envoyés sur 24 heures', String(pilote.envoyes_24h)], ['Clients qui ont confirmé vouloir les messages', `${pilote.clients_confirmes} sur ${pilote.clients_ajoutes}`], ['Clients qui ont dit stop', String(pilote.refus)]], 'Rien.'),
  ] : [];
  return [
    ...blocPilote,
    el('p', { class: 'doux' }, 'Les fiches que les chauffeurs montrent à leurs clients. Tu vois le nombre d’avis, de réservations et de clients qui ont ajouté le chauffeur, et si le chauffeur a réglé son propre tarif, pas leur contenu : seul le chauffeur les lit.'),
    tableau(['Chauffeur', 'Lien', 'Véhicule', 'Photo et mot d’accueil', 'Avis', 'Réservations', 'Ajouts', 'État', ''], pages.map((p) => [
      nomme(p.pseudo, `@${p.identifiant}, affiché « ${p.nom} »`, `Créée le ${jour(p.cree_le.slice(0, 10))}`),
      p.lien ? nomme(`${p.lien}.zonigo.fr`, p.lien_change ? 'Choisi par le chauffeur' : 'Proposé par ZoniGo') : 'Pas encore',
      nomme(p.vehicule, [CATEGORIES_PAGE[p.categorie] ?? p.categorie, ENERGIES_PAGE[p.energie] ?? ''].filter(Boolean).join(' ')),
      p.accueil || p.photo
        ? nomme(p.accueil ? `« ${p.accueil} »` : 'Pas de mot', p.photo ? 'Avec une photo' : 'Sans photo')
        : 'Aucun',
      `${p.avis} reçu${p.avis > 1 ? 's' : ''}`,
      nomme(`${p.demandes ?? 0} reçue${p.demandes > 1 ? 's' : ''}`, p.tarif_regle ? 'Tarif réglé par le chauffeur' : 'Tarif : préréglage'),
      `${p.ajoutes ?? 0} client${p.ajoutes > 1 ? 's' : ''}`,
      p.masquee ? etiquette('Cachée', 'erreur') : p.publiee ? etiquette('En ligne', 'ok') : etiquette('Retirée par le chauffeur'),
      actions(
        p.photo ? bouton('Voir la photo', (b) => voirPhoto(p, b)) : null,
        p.accueil || p.photo ? bouton('Retirer photo et mot', () => retirerAccueil(p).catch((e) => dire(e.message)), 'danger') : null,
        p.lien ? bouton('Remplacer le lien', () => remplacerLien(p).catch((e) => dire(e.message)), 'danger') : null,
        bouton(p.masquee ? 'Remontrer' : 'Cacher', () => basculer(p).catch((e) => dire(e.message)), p.masquee ? '' : 'danger')),
    ]), 'Aucun chauffeur n’a encore créé sa page.'),
    section('Un client demande à être effacé', 'Écris l’adresse e-mail que le client t’a donnée. Elle est retirée des clients qui ont ajouté un chauffeur. L’action est inscrite au journal, sans l’adresse.'),
    champClient,
    actions(bouton('Effacer ce client', () => effacerClient().catch((e) => dire(e.message)), 'danger')),
  ];
}

// --- E-mails de la sortie (décision W4, 27/12/2026) --------------------------------------------------

/** Les adresses laissées sur la page d'attente. Le tableau en montre 100 ; « Copier » les prend toutes. */
async function pageEmails() {
  const r = await faire('bo_emails_sortie');
  const recherche = chercher('Chercher une adresse');
  const zone = el('div');
  const effacer = async (e) => {
    if (!(await demander('Effacer cette adresse ?', `${e.email} ne sera pas prévenue de la sortie${e.avance ? ' et perdra son accès en avance' : ''}. C’est définitif.`, 'Effacer'))) return;
    await faire('bo_effacer_email_sortie', { p_email: e.email });
    dire('L’adresse est effacée.');
    await ouvrir('emails');
  };
  const dessiner = () => {
    const trouves = r.liste.filter((e) => e.email.includes(recherche.value.trim().toLowerCase()));
    zone.replaceChildren(
      tableau(['Adresse', 'Accès en avance', 'Vient de', 'Laissée le', ''], trouves.slice(0, 100).map((e) => [
        nomme(e.email), e.avance ? 'Oui' : '', SOURCES_SITE[e.source] ?? e.source, quand(e.cree_le),
        actions(bouton('Effacer', () => effacer(e), 'danger')),
      ]), r.total ? 'Aucune adresse ne correspond.' : 'Aucune adresse pour l’instant.'),
      ...(trouves.length > 100 ? [el('p', { class: 'petit doux' }, `Les 100 plus récentes sur ${trouves.length}. Cherche une adresse pour voir les autres.`)] : []));
  };
  recherche.addEventListener('input', dessiner);
  dessiner();
  const bloc = (valeur, legende) => el('div', {}, el('b', {}, String(valeur)), el('span', { class: 'petit doux' }, legende));
  const depuis = (s) => r.liste.filter((e) => e.source === s).length;
  const copier = (mot, liste) => bouton(mot, async () => {
    await navigator.clipboard.writeText(liste.map((e) => e.email).join('\n'));
    dire(`${nombre(liste.length, 'adresse copiée', 'adresses copiées')}. Si tu écris à tous, mets-les en copie cachée (Cci).`);
  });
  return [
    el('p', { class: 'doux' }, 'Les adresses laissées sur zonigo.fr pour être prévenu de la sortie. Elles ne servent qu’à ça : c’est ce que la page promet. Ceux qui ont gardé leur clé (mini-jeux) doivent recevoir l’accès quelques jours avant tout le monde.'),
    r.active ? null : el('p', { class: 'alerte' }, 'Le formulaire est arrêté dans Réglages : plus aucune adresse n’arrive.'),
    r.derniere_heure >= r.max_heure * 0.8 ? el('p', { class: 'alerte' }, `${nombre(r.derniere_heure, 'adresse')} en une heure : la limite (${nombre(r.max_heure, 'adresse')}) est proche. Si ce sont de vraies personnes, augmente-la dans Réglages.`) : null,
    el('div', { class: 'chiffres' }, bloc(r.total, r.total > 1 ? 'adresses' : 'adresse'), bloc(r.en_avance ?? 0, 'accès en avance'), bloc(r.aujourdhui, 'aujourd’hui'), bloc(depuis('tiktok'), 'depuis TikTok'), bloc(depuis('instagram'), 'depuis Instagram')),
    el('div', { class: 'barre' }, recherche, r.total ? copier('Copier toutes les adresses', r.liste) : null, r.en_avance ? copier('Copier les accès en avance', r.liste.filter((e) => e.avance)) : null),
    zone,
  ];
}

// --- Feedbacks et signaux --------------------------------------------------------------------------

const NIVEAUX = { 3: 'Il y a de la demande', 2: 'Un peu de demande', 1: 'C’est mort' };
const TYPES_AVIS = { probleme: 'Un problème', idee: 'Une idée', plait: 'J’aime bien' };

async function pageAvis() {
  const [avis, signaux, chauffeurs] = await Promise.all([
    faire('lire_avis'),
    lire('signaux_demande', { select: 'id,auteur_id,niveau,cree_le,expire_le,retire', order: 'cree_le.desc', limit: '30' }),
    lire('chauffeurs', { select: 'id,pseudo', limit: '1000' }),
  ]);
  const noms = Object.fromEntries(chauffeurs.map((c) => [c.id, c.pseudo]));
  return [
    section('Feedbacks'),
    tableau(['Message', 'Envoyé par', 'Type', ''], avis.map((a) => [
      // Le numéro sert à parler d'un feedback précis : le même dans l'app.
      [el('p', { class: 'fort' }, `N° ${a.id}`), el('p', {}, a.texte), a.nb_captures ? el('p', { class: 'petit doux' }, `${nombre(a.nb_captures, 'capture')}, à regarder dans l’app (Feedbacks reçus)`) : null],
      nomme(a.pseudo ?? 'Compte supprimé', quand(a.cree_le), a.version),
      etiquette(TYPES_AVIS[a.type] ?? a.type, a.type === 'probleme' && !a.traite_le ? 'alerte' : undefined),
      actions(a.traite_le ? etiquette('Traité', 'ok') : null,
        bouton(a.traite_le ? 'Remettre à traiter' : 'Marquer comme traité', async () => { await faire('traiter_avis', { p_id: a.id, p_traite: !a.traite_le }); await ouvrir('avis'); }, a.traite_le ? 'discret' : '')),
    ]), 'Aucun feedback pour l’instant.'),
    section('Derniers signaux de demande'),
    tableau(['Signal', 'Chauffeur', 'État', ''], signaux.map((s) => {
      const actif = !s.retire && Date.parse(s.expire_le) > Date.now();
      return [
        nomme(NIVEAUX[s.niveau], quand(s.cree_le)),
        noms[s.auteur_id] ?? '?',
        actif ? etiquette(`Visible jusqu’à ${heure(s.expire_le)}`, 'ok') : etiquette('Terminé'),
        actif ? actions(bouton('Retirer', async () => { await faire('bo_retirer_signal', { p_id: s.id }); dire('Signal retiré de la carte.'); await ouvrir('avis'); }, 'danger')) : '',
      ];
    }), 'Aucun signal pour l’instant.'),
  ];
}

// --- Utilisation de l'app -----------------------------------------------------------------------

const PERIODES = [['1', 'Aujourd’hui'], ['7', '7 jours'], ['30', '30 jours']];
/** Noms envoyés par l'app (src/services/utilisation.ts) → noms lisibles. */
const PAGES_APP = {
  carte: 'Carte', liste: 'Liste en pleine page', zonigo_ia: 'ZoniGo IA', signal: 'Panneau « Il y a de la demande ici ? »',
  lieu: 'Fiche d’un lieu', parametres: 'Profil et paramètres', profil: 'Mon profil', collegues: 'Mes collègues', collegue: 'Profil d’un collègue',
  inviter: 'Inviter sur ZoniGo (anciennes versions)', partage: 'Partager ZoniGo (menu du téléphone)', ajouter: 'Ajouter par QR code', icone: 'Choix de l’icône', feedback: 'Envoyer un feedback', filtre: 'Filtre de la carte', avis: 'Feedbacks reçus', suppression: 'Supprimer mon compte',
};
const duree = (secondes) => {
  const min = Math.round(secondes / 60);
  if (secondes > 0 && min < 1) return 'moins d’1 min';
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
};
let periodeChoisie = '7';
let minuteurUtilisation;

async function pageUtilisation() {
  const onglets = el('div', { class: 'defile' });
  const zone = el('div', { class: 'formulaire' });
  let passage = 0;
  const charger = async () => {
    const numero = ++passage;
    // Positions : envoyées aussi app fermée quand le chauffeur a permis les alertes en arrière-plan.
    const [u, positions, visites] = await Promise.all([
      faire('bo_utilisation', { p_jours: Number(periodeChoisie) }),
      lire('positions_chauffeurs', { select: 'chauffeur_id,maj_le' }),
      // la page reste utilisable si le compteur du site n'est pas encore en place dans la base
      faire('bo_visites_site', { p_jours: Number(periodeChoisie) }).catch(() => null),
    ]);
    if (numero === passage) zone.replaceChildren(...contenuUtilisation(u, new Map(positions.map((p) => [p.chauffeur_id, p.maj_le]))), ...contenuVisites(visites));
  };
  const dessinerOnglets = () => onglets.replaceChildren(filtres(PERIODES, periodeChoisie, (id) => {
    periodeChoisie = id;
    dessinerOnglets();
    charger().catch((e) => dire(e.message));
  }));
  dessinerOnglets();
  await charger();
  // Se remet à jour toute seule tant qu'on la regarde.
  clearInterval(minuteurUtilisation);
  minuteurUtilisation = setInterval(() => {
    if (!zone.isConnected) clearInterval(minuteurUtilisation);
    else if (!document.hidden) charger().catch(() => {});
  }, 30_000);
  return [onglets, zone];
}

function contenuUtilisation(u, positions = new Map()) {
  const bloc = (valeur, legende) => el('div', {}, el('b', {}, String(valeur)), el('span', { class: 'petit doux' }, legende));
  const plusVue = Math.max(1, ...u.pages.map((p) => p.vues));
  const barre = (vues) => {
    const remplie = el('i');
    remplie.style.width = `${(vues / plusVue) * 100}%`;
    return el('div', { class: 'jauge', 'aria-hidden': 'true' }, remplie);
  };
  const VIDE = 'Rien pour l’instant. Les chiffres arrivent quand un chauffeur ouvre une version de l’app qui les envoie.';
  return [
    u.active ? null : el('p', { class: 'alerte' }, 'Les statistiques sont arrêtées dans Réglages : rien de nouveau n’arrive.'),
    el('div', { class: 'chiffres' },
      bloc(u.maintenant, 'dans l’app maintenant'),
      bloc(u.actifs, u.actifs > 1 ? 'chauffeurs ont ouvert l’app' : 'chauffeur a ouvert l’app'),
      bloc(u.ouvertures, u.ouvertures > 1 ? 'ouvertures' : 'ouverture'),
      bloc(duree(u.secondes), 'passées dans l’app'),
      bloc(u.ouvertures ? duree(u.secondes / u.ouvertures) : '0 min', 'par ouverture, en moyenne')),
    el('p', { class: 'petit doux' }, 'Sans compter les administrateurs. Revenir dans l’app après moins de 5 minutes compte comme la même ouverture.'),
    section('Par chauffeur'),
    el('p', { class: 'petit doux' }, '« Dernière ouverture » : l’app à l’écran. « Position reçue » : le téléphone envoie aussi sa position app fermée, si le chauffeur a activé les alertes « Même quand l’app est fermée » (jusqu’à 6 h après sa dernière ouverture).'),
    tableau(['Chauffeur', 'Dernière ouverture', 'Position reçue', 'Ouvertures', 'Durée', 'Version'], u.chauffeurs.map((c) => [
      nomme(c.pseudo, `@${c.identifiant}${c.admin ? ', administrateur' : ''}`),
      c.maintenant ? etiquette('Dans l’app', 'ok') : c.derniere ? quand(c.derniere) : el('span', { class: 'doux' }, 'Aucune visite connue'),
      positions.has(c.id) ? el('span', { class: 'petit' }, quand(positions.get(c.id))) : el('span', { class: 'petit doux' }, 'Aucune depuis 24 h'),
      c.ouvertures ? [el('p', {}, nombre(c.ouvertures, 'ouverture')), el('p', { class: 'petit doux' }, `sur ${nombre(c.jours, 'jour')}`)] : '',
      c.ouvertures ? duree(c.secondes) : '',
      el('span', { class: 'petit doux' }, c.version ?? ''),
    ]), 'Aucun chauffeur.'),
    section('Pages vues'),
    tableau(['Page', 'Vues', 'Chauffeurs'], u.pages.map((p) => [
      [el('p', { class: 'fort' }, PAGES_APP[p.page] ?? p.page), barre(p.vues)], nombre(p.vues, 'vue'), nombre(p.chauffeurs, 'chauffeur'),
    ]), VIDE),
    section('Jour par jour'),
    tableau(['Jour', 'Chauffeurs', 'Ouvertures', 'Durée'], u.jours.map((j) => [
      jour(j.jour), nombre(j.chauffeurs, 'chauffeur'), nombre(j.ouvertures, 'ouverture'), duree(j.secondes),
    ]), VIDE),
  ].filter(Boolean);
}

// Visites du site zonigo.fr (compteur sans cookies) : d'où viennent les visiteurs, surtout TikTok et Instagram.
const SOURCES_SITE = { tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', google: 'Google', 'autre-site': 'Un autre site', direct: 'Adresse tapée ou inconnue', autre: 'Autre' };
const PAGES_SITE = { accueil: 'Accueil', rejoindre: 'Rejoindre', confidentialite: 'Confidentialité', 'mentions-legales': 'Mentions légales', invitation: 'Invitation', autre: 'Autre' };
function contenuVisites(v) {
  const VIDE = 'Aucune visite comptée sur cette période.';
  if (!v) return [section('Visites du site zonigo.fr'), el('p', { class: 'vide' }, 'Le compteur du site n’est pas encore en place dans la base.')];
  return [
    section('Visites du site zonigo.fr', 'Totaux par jour, sans cookies ni adresse IP. Les visites venues de l’app TikTok ou Instagram sont reconnues même quand le lien a été tapé à la main.'),
    v.active ? null : el('p', { class: 'alerte' }, 'Le compteur du site est arrêté dans Réglages : rien de nouveau n’arrive.'),
    el('div', { class: 'chiffres' },
      el('div', {}, el('b', {}, String(v.total)), el('span', { class: 'petit doux' }, v.total > 1 ? 'visites' : 'visite')),
      ...['tiktok', 'instagram'].map((k) => {
        const n = v.sources.find((s) => s.source === k)?.visites ?? 0;
        return el('div', {}, el('b', {}, String(n)), el('span', { class: 'petit doux' }, `depuis ${SOURCES_SITE[k]}`));
      })),
    tableau(['Provenance', 'Visites'], v.sources.map((s) => [SOURCES_SITE[s.source] ?? s.source, nombre(s.visites, 'visite')]), VIDE),
    tableau(['Page', 'Visites'], v.pages.map((p) => [PAGES_SITE[p.page] ?? p.page, nombre(p.visites, 'visite')]), VIDE),
    tableau(['Jour', 'Visites', 'TikTok', 'Instagram'], v.jours.map((j) => [jour(j.jour), nombre(j.visites, 'visite'), String(j.tiktok ?? 0), String(j.instagram ?? 0)]), VIDE),
  ].filter(Boolean);
}

// --- Fonctionnalités à venir ---------------------------------------------------------------------

const ETATS_IDEE = [['en_cours', 'En cours'], ['prevue', 'Prévue'], ['idee', 'Idée'], ['en_ligne', 'En ligne'], ['ecartee', 'Écartée']];
const TITRES_IDEE = { en_cours: 'En cours', prevue: 'Prévues', idee: 'Idées', en_ligne: 'En ligne', ecartee: 'Écartées' };
const PRIORITES = [['1', 'Haute'], ['2', 'Moyenne'], ['3', 'Basse']];

async function pageFonctionnalites() {
  const idees = await lire('fonctionnalites', { select: '*', order: 'priorite,id' });
  const enregistrer = async (f, message) => {
    await faire('bo_fonctionnalite', { p_id: f.id ?? null, p_titre: f.titre, p_description: f.description, p_etat: f.etat, p_priorite: Number(f.priorite), p_avant: f.avant || null });
    dire(message);
    await ouvrir('fonctionnalites');
  };
  const modifier = (f) => {
    const titre = champTexte({ value: f.titre, minlength: 3, maxlength: 80, required: true });
    const description = el('textarea', { class: 'textarea', rows: 4, maxlength: 1000 });
    description.value = f.description;
    const avant = champTexte({ value: f.avant ?? '', maxlength: 300 });
    const etat = choixDans(ETATS_IDEE, f.etat);
    const priorite = choixDans(PRIORITES, String(f.priorite));
    fenetre(f.id ? 'Modifier la fonctionnalité' : 'Ajouter une idée', null, (fermer) => {
      const formulaire = el('form', { class: 'formulaire' },
        champ('Titre', titre), champ('À quoi ça sert ?', description), champ('À régler avant (facultatif)', avant), champ('État', etat), champ('Priorité', priorite),
        envoyer(f.id ? 'Enregistrer' : 'Ajouter l’idée'), bouton('Annuler', fermer, 'discret'));
      formulaire.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await enregistrer({ id: f.id, titre: titre.value, description: description.value, avant: avant.value, etat: etat.value, priorite: priorite.value }, f.id ? 'Fonctionnalité enregistrée.' : 'Idée ajoutée.');
          fermer();
        } catch (erreur) {
          dire(erreur.message);
        }
      });
      return formulaire;
    });
  };
  $('outils').replaceChildren(bouton('Ajouter une idée', () => modifier({ titre: '', description: '', etat: 'idee', priorite: 2 }), 'principal'));
  return [
    el('p', { class: 'doux' }, 'Tes idées gardées pour plus tard. Rien n’est codé sans ta demande.'),
    ...ETATS_IDEE.flatMap(([id]) => {
      const groupe = idees.filter((f) => f.etat === id);
      if (!groupe.length) return [];
      return [section(`${TITRES_IDEE[id]} (${groupe.length})`), tableau(['Fonctionnalité', 'À régler avant', 'Priorité', 'État', ''], groupe.map((f) => {
        const etat = choixDans(ETATS_IDEE, f.etat, { 'aria-label': `État de ${f.titre}` });
        etat.addEventListener('change', () => enregistrer({ ...f, etat: etat.value }, `« ${f.titre} » : ${etat.selectedOptions[0].text.toLowerCase()}.`).catch((e) => { etat.value = f.etat; dire(e.message); }));
        return [nomme(f.titre, f.description), el('span', { class: 'petit doux avant' }, f.avant ?? ''),
          etiquette(PRIORITES[f.priorite - 1][1], f.priorite === 1 ? 'principal' : undefined), etat, actions(bouton('Modifier', () => modifier(f)))];
      }))];
    }),
  ];
}

// --- Coûts et offres -----------------------------------------------------------------------------------

const euros = (n) => `${Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const DEVISES = { EUR: euros, USD: dollars };
const moisEnLettres = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** Une semaine de mesures au moins avant de prévoir la fin du mois. */
const JOURS_AVANT_PREVISION = 7;

/** Mois (« 2026-12 ») où une offre a été payée, du premier paiement à aujourd'hui. */
function moisPayes(o) {
  if (!o.prix || !o.depuis || o.periode === 'usage') return [];
  const [annee, mois, j] = o.depuis.split('-').map(Number);
  const fin = aujourdhui();
  const payes = [];
  for (let n = 0; n < 600; n += o.periode === 'an' ? 12 : 1) {
    const m = new Date(Date.UTC(annee, mois - 1 + n, 1)).toISOString().slice(0, 7);
    if (`${m}-${String(j).padStart(2, '0')}` > fin) break;
    payes.push(m);
  }
  return payes;
}

const minuscule = (t) => t.charAt(0).toLowerCase() + t.slice(1);

function etatJauge(j, seuil) {
  if (!j.limite || !j.alerter) return null;
  return j.utilise >= j.limite ? 'erreur' : j.utilise >= (j.limite * seuil) / 100 ? 'alerte' : null;
}

function dessinerJauge(j, seuil, refus) {
  const ecrire = (n) => (j.unite === '$' ? dollars(n) : Number(n).toLocaleString('fr-FR'));
  const unite = j.unite === '$' ? '' : ` ${j.unite}`;
  const quandRepart = { minute: ', au plus, aujourd’hui', jour: ' aujourd’hui', mois: j.renouvele_le > 1 ? ` depuis le ${j.renouvele_le}` : ' ce mois-ci', total: '' }[j.fenetre];
  const rejets = refus ? el('p', { class: 'petit alerte' }, `${nombre(refus, 'demande refusée', 'demandes refusées')} en 7 jours`) : null;
  if (j.utilise === null) return el('div', {}, el('div', { class: 'ligne' }, el('span', {}, j.nom), el('span', { class: 'doux' }, 'Pas encore mesuré')), rejets);
  if (!j.limite) return el('div', {}, el('div', { class: 'ligne' }, el('span', {}, j.nom), el('span', { class: 'doux' }, `${ecrire(j.utilise)}${unite}${quandRepart}`)), rejets);
  const part = (j.utilise / j.limite) * 100;
  const etat = etatJauge(j, seuil);
  const texte = `${ecrire(j.utilise)} sur ${ecrire(j.limite)}${unite}${quandRepart}`;
  const pourcent = j.utilise > 0 && part < 1 ? 'moins de 1 %' : `${Math.floor(part)} %`;
  const remplie = el('i', { hidden: j.utilise <= 0 });
  remplie.style.width = `${Math.min(100, part)}%`;
  return el('div', {},
    el('div', { class: 'ligne' }, el('span', {}, j.nom), el('span', { class: etat ?? 'doux' }, etat === 'erreur' ? `Limite atteinte, ${pourcent}` : etat === 'alerte' ? `Bientôt épuisé, ${pourcent}` : pourcent)),
    el('div', { class: 'jauge', role: 'img', 'aria-label': `${j.nom} : ${texte}, ${pourcent}`, 'data-etat': etat }, remplie),
    el('p', { class: 'petit doux' }, texte, j.limite_sure ? '' : ' (limite à confirmer)', j.alerter ? '' : ' (limite voulue, la recherche s’arrête seule)'),
    rejets);
}

/** Fenêtre « Modifier » : prix, premier paiement, limites et nombre noté à la main. */
function modifierOffre(o, jauges) {
  fenetre(o.nom, o.periode === 'usage' ? 'Le prix est calculé tout seul d’après l’utilisation.' : 'Recopie les chiffres de ta facture.', (fermer) => {
    const prix = champTexte({ type: 'number', min: 0, step: '0.01', value: o.prix ?? '', placeholder: 'À compléter' });
    const devise = choixDans([['EUR', 'Euros'], ['USD', 'Dollars']], o.devise);
    const periode = choixDans([['mois', 'Par mois'], ['an', 'Par an']], o.periode);
    const depuis = champTexte({ type: 'date', value: o.depuis ?? '' });
    const limites = jauges.filter((j) => j.modifiable).map((j) => [j, champTexte({ type: 'number', min: 0, step: 'any', value: j.limite ?? '' })]);
    const saisies = jauges.filter((j) => j.manuel).map((j) => [j, champTexte({ type: 'number', min: 0, step: 1, value: j.utilise ?? 0 })]);
    const lireNombre = (c) => (c.value.trim() === '' ? null : c.valueAsNumber);
    const aUsage = o.periode === 'usage';
    return el('form', { class: 'formulaire', onsubmit: async (e) => {
      e.preventDefault();
      const changees = (liste, avant) => Object.fromEntries(liste.map(([j, c]) => [j, lireNombre(c)]).filter(([j, v]) => v !== avant(j)).map(([j, v]) => [j.id, v || null]));
      try {
        if (!aUsage && lireNombre(prix) > 0 && !depuis.value) throw new Error('Indique la date du premier paiement.');
        await faire('bo_offre', {
          p_id: o.id, p_prix: aUsage ? null : lireNombre(prix), p_devise: aUsage ? o.devise : devise.value, p_periode: aUsage ? 'usage' : periode.value,
          p_depuis: depuis.value || null, p_limites: changees(limites, (j) => j.limite), p_saisies: changees(saisies, (j) => j.utilise),
        });
        fermer();
        dire('Offre enregistrée.');
        await ouvrir('couts');
      } catch (erreur) { dire(erreur.message); }
    } },
      aUsage ? null : el('div', { class: 'deux' }, champ('Prix (0 = gratuit)', prix), champ('Monnaie', devise)),
      aUsage ? null : el('div', { class: 'deux' }, champ('Paiement', periode), champ('Premier paiement', depuis)),
      saisies.map(([j, c]) => champ(`${j.nom} ce mois-ci`, c)),
      limites.map(([j, c]) => champ(`Limite : ${minuscule(j.nom)}${j.unite && j.unite !== minuscule(j.nom) ? ` (${j.unite})` : ''}`, c)),
      limites.length ? el('p', { class: 'petit doux' }, 'Laisse une limite vide s’il n’y en a pas.') : null,
      actions(envoyer('Enregistrer'), bouton('Annuler', fermer)));
  });
}

/** Dépenses d'IA des 30 derniers jours : une colonne par jour, le détail au survol ou au toucher. */
function graphiqueIA(jours) {
  const parJour = new Map();
  for (const d of jours) parJour.set(d.jour, { ...parJour.get(d.jour), [d.fonction]: Number(d.cout) });
  const fin = new Date(`${aujourdhui()}T12:00:00Z`).getTime();
  const liste = Array.from({ length: 30 }, (_, i) => {
    const id = new Date(fin - (29 - i) * 86_400_000).toISOString().slice(0, 10);
    const { veille = 0, copilote = 0, assistant = 0 } = parJour.get(id) ?? {};
    return { id, veille, copilote, assistant, total: veille + copilote + assistant };
  });
  const plusHaut = Math.max(0.01, ...liste.map((j) => j.total));
  const centimes = (n) => (n > 0 && n < 0.01 ? 'moins de 0,01 $' : dollars(n));
  const enMots = (j) => `${jour(j.id)} : ${centimes(j.total)}, dont ${centimes(j.veille)} pour les événements, ${centimes(j.copilote)} pour ZoniGo IA et ${centimes(j.assistant)} pour Claude`;
  const detail = el('p', { class: 'petit', 'aria-live': 'polite' }, enMots(liste.at(-1)));
  const colonnes = liste.map((j, i) => {
    const barre = el('i');
    barre.style.height = `${j.total > 0 ? Math.max(1.5, (j.total / plusHaut) * 100) : 0}%`;
    const montrer = () => {
      detail.textContent = enMots(j);
      colonnes.forEach((c, n) => c.setAttribute('aria-pressed', String(n === i)));
    };
    return el('button', { type: 'button', 'aria-label': enMots(j), 'aria-pressed': String(i === 29), onmouseenter: montrer, onfocus: montrer, onclick: montrer }, barre);
  });
  return el('div', { class: 'bloc' },
    el('div', { class: 'barre petit doux' }, el('span', {}, `Jour le plus cher : ${dollars(Math.max(...liste.map((j) => j.total)))}`)),
    el('div', { class: 'colonnes' }, colonnes),
    el('div', { class: 'barre petit doux' }, el('span', {}, jour(liste[0].id)), el('span', {}, 'Aujourd’hui')),
    detail);
}

async function pageCouts() {
  const r = await faire('bo_couts');
  const enEuros = (n, devise) => Number(n) * (devise === 'USD' ? r.taux : 1);
  const jaugesDe = (o) => r.jauges.filter((j) => j.offre === o.id);
  const aUsage = (o) => o.periode === 'usage';
  const aCompleter = r.offres.filter((o) => !aUsage(o) && o.prix === null);
  const parMois = (o) => (aUsage(o) || !o.prix ? 0 : enEuros(o.prix, o.devise) / (o.periode === 'an' ? 12 : 1));
  const somme = (liste) => liste.reduce((t, n) => t + n, 0);
  const app = r.offres.filter((o) => o.groupe === 'app');
  const construction = r.offres.filter((o) => o.groupe === 'construction');

  // IA : déjà dépensé ce mois-ci, puis prévision au même rythme.
  const ia = { veille: Number(r.ia.veille?.cout ?? 0), copilote: Number(r.ia.copilote?.cout ?? 0), assistant: Number(r.ia.assistant?.cout ?? 0) };
  const iaMois = enEuros(ia.veille + ia.copilote + ia.assistant, 'USD');
  const maintenant = new Date();
  const debutMois = Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), 1);
  const finMois = Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() + 1, 1);
  const depuisIA = r.ia_depuis ? Date.parse(r.ia_depuis) : Date.now();
  const mesures = (Date.now() - Math.max(debutMois, depuisIA)) / 86_400_000;
  const restants = (finMois - Date.now()) / 86_400_000;
  const prevoir = (c, plafond = Infinity) => Math.min(plafond, c + (c / mesures) * restants);
  const plafondIA = (f) => r.jauges.find((j) => j.id === `ia_${f}`)?.limite ?? Infinity;
  const fixe = somme(app.map(parMois));
  const prevu = (Date.now() - depuisIA) / 86_400_000 < JOURS_AVANT_PREVISION || mesures < 2 ? null : fixe + enEuros(prevoir(ia.veille, plafondIA('veille')) + prevoir(ia.copilote) + prevoir(ia.assistant, plafondIA('assistant')), 'USD');

  // Mois par mois : ce qui a vraiment été payé.
  const parMoisPaye = new Map();
  const ajouter = (m, quoi, n) => {
    const l = parMoisPaye.get(m) ?? { app: 0, ia: 0, construction: 0 };
    l[quoi] += n;
    parMoisPaye.set(m, l);
  };
  for (const o of r.offres) for (const m of moisPayes(o)) ajouter(m, o.groupe, enEuros(o.prix, o.devise));
  for (const [m, c] of Object.entries(r.ia_mois)) ajouter(m, 'ia', enEuros(c, 'USD'));
  const historique = [...parMoisPaye].sort(([a], [b]) => b.localeCompare(a));
  const depuisLeDebut = somme(historique.map(([, l]) => l.app + l.ia + l.construction));

  const bloc = (valeur, legende) => el('div', {}, el('b', {}, valeur), el('span', { class: 'petit doux' }, legende));
  const claudeManque = construction.some((o) => o.prix === null);
  const ceMois = fixe + iaMois;

  const prixDe = (o) => {
    if (aUsage(o)) return nomme(dollars(ia.veille + ia.copilote + ia.assistant), 'ce mois-ci, à l’usage');
    if (o.prix === null) return etiquette('Prix à compléter', 'alerte');
    if (Number(o.prix) === 0) return el('span', { class: 'ok' }, 'Gratuit');
    const prochain = o.depuis && o.periode === 'an' ? moisPayes(o).length : 0;
    return nomme(`${DEVISES[o.devise](o.prix)} par ${o.periode}`,
      o.periode === 'an' ? `soit ${euros(parMois(o))} par mois` : o.devise === 'USD' ? `environ ${euros(parMois(o))}` : null,
      prochain ? `Prochain paiement en ${moisEnLettres(`${Number(o.depuis.slice(0, 4)) + prochain}-${o.depuis.slice(5, 7)}`)}` : null);
  };
  const tableOffres = (offres) => {
    const t = tableau(['Offre', 'Utilisation', 'Prix', ''], offres.map((o) => {
      const jauges = jaugesDe(o);
      return [
        nomme(o.nom, o.role, o.lien ? el('p', { class: 'petit' }, el('a', { class: 'lien', href: o.lien, target: '_blank', rel: 'noopener noreferrer' }, 'Ouvrir le site')) : null),
        [jauges.length ? el('div', { class: 'jauges' }, jauges.map((j) => dessinerJauge(j, r.seuil, r.refus[j.service]))) : null,
          o.note ? el('p', { class: `petit doux${jauges.length ? ' note' : ''}` }, o.note) : null],
        prixDe(o),
        actions(bouton(o.prix === null && !aUsage(o) ? 'Compléter' : 'Modifier', () => modifierOffre(o, jauges), o.prix === null && !aUsage(o) ? 'principal' : '')),
      ];
    }), 'Aucune offre.');
    t.classList.add('offres');
    return t;
  };
  const payante = (o) => aUsage(o) || o.prix === null || Number(o.prix) > 0;
  const tendues = r.jauges.filter((j) => etatJauge(j, r.seuil));

  return [
    aCompleter.length ? el('p', { class: 'alerte' }, `Total incomplet : il manque ${nombre(aCompleter.length, 'prix', 'prix')} (${aCompleter.map((o) => o.nom).join(', ')}).`) : null,
    el('div', { class: 'chiffres' },
      bloc(euros(ceMois), 'ce mois-ci pour faire tourner ZoniGo'),
      bloc(prevu === null ? 'Bientôt' : euros(prevu), prevu === null ? 'prévision de fin de mois, après une semaine de mesures' : 'prévus à la fin du mois, au rythme actuel'),
      bloc(r.chauffeurs ? euros(ceMois / r.chauffeurs) : 'Aucun', r.chauffeurs ? `par chauffeur actif ce mois-ci (${r.chauffeurs})` : 'chauffeur actif ce mois-ci'),
      bloc(claudeManque ? 'À saisir' : euros(somme(construction.map(parMois))), 'par mois pour construire l’app'),
      bloc(euros(depuisLeDebut), 'dépensés depuis le début, tout compris')),
    el('p', { class: 'petit doux' }, `Un paiement à l’année est réparti sur 12 mois. Un dollar compte pour ${Number(r.taux).toLocaleString('fr-FR')} € (modifiable dans Réglages).`),
    tendues.length ? section('À surveiller') : null,
    tendues.length ? el('div', { class: 'bloc jauges' }, tendues.map((j) => dessinerJauge({ ...j, nom: `${r.offres.find((o) => o.id === j.offre)?.nom}, ${minuscule(j.nom)}` }, r.seuil))) : null,
    section('Offres payantes'),
    tableOffres(app.filter(payante)),
    section('Offres gratuites', 'Demandes comptées depuis le 15 décembre 2026. Sans jauge : aucune limite connue.'),
    tableOffres(app.filter((o) => !payante(o))),
    section('Pour construire l’app'),
    tableOffres(construction),
    section('Dépenses d’IA, 30 derniers jours'),
    graphiqueIA(r.ia_jours),
    tableau(['Fonction', 'Ce mois-ci', 'Utilisation', 'En moyenne'], [
      ['veille', 'Mise à jour des événements', (f) => `${nombre(f.appels, 'page lue', 'pages lues')}, ${nombre(f.recherches, 'recherche')}`, 'par page'],
      ['copilote', 'Conseils de ZoniGo IA', (f) => nombre(f.appels, 'conseil'), 'par conseil'],
      ['assistant', 'Claude dans le back-office', (f) => nombre(f.appels, 'réponse'), 'par réponse'],
    ].map(([id, nom, utilise, unite]) => {
      const f = r.ia[id] ?? { cout: 0, appels: 0, recherches: 0 };
      return [el('span', { class: 'fort' }, nom), dollars(f.cout), utilise(f), f.appels ? `${((f.cout / f.appels) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} centime ${unite}` : ''];
    }), ''),
    section('Mois par mois', 'Ce qui a été payé. Les essais d’IA d’avant le 14 décembre 2026 n’ont pas été comptés.'),
    tableau(['Mois', 'Abonnements de l’app', 'IA', 'Construire l’app', 'Total'], historique.map(([m, l]) => [
      el('span', { class: 'fort' }, moisEnLettres(m)), euros(l.app), euros(l.ia), euros(l.construction), el('b', { class: 'fort' }, euros(l.app + l.ia + l.construction)),
    ]), 'Aucune dépense.'),
  ];
}

// --- Sources ----------------------------------------------------------------------------------

/** Services appelés par les fonctions serveur (`usages_services.service`) → nom lisible et rôle. */
const SERVICES = {
  sncf: ['Trains (SNCF)', 'Arrivées dans les grandes gares et à Melun'],
  prim: ['Incidents de transport (PRIM)', 'RER, Transilien et métro'],
  idfm: ['Gares et tracés des lignes (IDFM)', 'Position des gares, tronçons en panne'],
  meteofrance: ['Pluie (Météo-France)', 'Pluie en cours et dans l’heure'],
  apple_maps: ['Temps de trajet (Apple)', 'Minutes « avec le trafic »'],
  google_routes: ['Durée d’une course (Google)', 'Trafic pour l’analyse d’une course'],
  geopf: ['Adresses (IGN)', 'Placer les événements et les manifestations sur la carte'],
};

/** Rythme de lecture d'une page surveillée, d'après `frequence_h`. */
const rythme = (h) => (h <= 24 ? 'Chaque nuit' : h <= 168 ? `Tous les ${Math.round(h / 24)} jours` : `Toutes les ${Math.round(h / 168)} semaines`);

async function pageSources() {
  const depuis = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const [r, sources, usages] = await Promise.all([
    faire('bo_resume'),
    lire('sources_veille', { select: '*', order: 'nom' }),
    lire('usages_services', { select: 'service,jour,nombre,refus,minute', jour: `gte.${depuis}`, order: 'jour.desc' }),
  ]);
  const enPanne = (s) => s.actif && s.echecs > 0;
  // Un total par service sur 7 jours, avec le dernier appel et celui d'aujourd'hui.
  const parService = new Map(Object.keys(SERVICES).map((id) => [id, { id, aujourdhui: 0, refus: 0, dernier: null }]));
  for (const u of usages) {
    // Appels au serveur : jauge de Supabase. Matchs et agenda : dans le tableau suivant.
    if (['fonctions', 'football', 'openagenda'].includes(u.service)) continue;
    const s = parService.get(u.service) ?? { id: u.service, aujourdhui: 0, refus: 0, dernier: null };
    if (u.jour === aujourdhui()) s.aujourdhui += u.nombre;
    s.refus += u.refus;
    if (u.minute && (!s.dernier || u.minute > s.dernier)) s.dernier = u.minute;
    parService.set(u.service, s);
  }
  const etatService = (s) => {
    if (!s.dernier) return etiquette('Aucune demande en 7 jours', 'alerte');
    if (s.refus > 0) return [etiquette('Des refus', 'alerte'), el('p', { class: 'petit doux' }, `${nombre(s.refus, 'demande refusée', 'demandes refusées')} en 7 jours`)];
    return etiquette('Marche', 'ok');
  };
  $('outils').replaceChildren(bouton('Lancer un passage', async () => { await faire('bo_lancer_veille'); dire('C’est parti : reviens voir dans 2 minutes.'); }, 'principal'));
  return [
    section('Données en direct', 'Demandées par le serveur quand un chauffeur ouvre l’app. Comptées depuis le 15 décembre 2026.'),
    tableau(['Source', 'Dernière demande', 'État'], [...parService.values()].map((s) => [
      nomme(SERVICES[s.id]?.[0] ?? s.id, SERVICES[s.id]?.[1]),
      [el('p', { class: 'petit' }, quand(s.dernier)), el('p', { class: 'petit doux' }, `${nombre(s.aujourdhui, 'demande')} aujourd’hui`)],
      etatService(s),
    ]), 'Aucune source.'),
    section('Vols, matchs et agenda', 'Téléchargés de temps en temps et gardés pour tous les chauffeurs.'),
    tableau(['Source', 'Mise à jour', 'État'], [
      ...(r.autres_sources ?? []).map((s) => ({ nom: s.source === 'football-data' ? 'Matchs de foot' : 'Agenda public', le: s.le, erreur: s.erreur })),
      ...(r.vols ?? []).map((v) => ({ nom: v.icao === 'LFPG' ? 'Vols de CDG' : 'Vols d’Orly', le: v.le, erreur: v.erreur, plus: v.reste === null ? null : `${nombre(v.reste, 'unité')} en réserve ce mois-ci` })),
    ].map((s) => [nomme(s.nom, s.plus), quand(s.le), s.erreur ? [etiquette('En panne', 'erreur'), el('p', { class: 'petit doux' }, s.erreur)] : etiquette('Marche', 'ok')]), 'Aucune source.'),
    section(`Pages surveillées (${sources.length})`, `Lues la nuit, toutes seules. Dernier passage : ${quand(r.veille_lue_le)}.`),
    tableau(['Page', 'Lue', 'État', ''], sources.sort((a, b) => enPanne(b) - enPanne(a)).map((s) => [
      nomme(s.nom, s.adresse ? el('p', { class: 'petit' }, el('a', { class: 'lien', href: s.adresse, target: '_blank', rel: 'noopener noreferrer' }, 'Voir la page')) : null, s.derniere_erreur ? el('p', { class: 'petit erreur' }, s.derniere_erreur) : null),
      [el('p', { class: 'petit' }, quand(s.lu_le)), el('p', { class: 'petit doux' }, rythme(s.frequence_h)), s.nb_evenements === null ? null : el('p', { class: 'petit doux' }, nombre(s.nb_evenements, 'événement'))],
      !s.actif ? etiquette('En pause', 'alerte') : s.echecs >= 10 ? etiquette('Abandonnée', 'erreur') : s.echecs > 0 ? etiquette('En panne', 'erreur') : etiquette('Marche', 'ok'),
      actions(
        bouton('Relire', async () => { await faire('bo_source', { p_id: s.id, p_action: 'relire' }); dire('Lecture lancée : reviens voir dans 2 minutes.'); }),
        bouton(s.actif ? 'Mettre en pause' : 'Reprendre', async () => { await faire('bo_source', { p_id: s.id, p_action: s.actif ? 'pause' : 'reprendre' }); await ouvrir('sources'); }, 'discret')),
    ]), 'Aucune page.'),
  ];
}

// --- Réglages ---------------------------------------------------------------------------------------------

const FAMILLES = [['veille_', 'Mise à jour des événements'], ['evenement_', 'Événements sur la carte'], ['salle_', 'Événements sur la carte'], ['trafic_', 'Temps de trajet'], ['aeroport_', 'Aéroports'], ['pluie_', 'Pluie'], ['signal_', 'Signaux de demande'], ['rappel_', 'Rappels et alertes'], ['alerte_', 'Rappels et alertes'], ['notif_', 'Notifications'], ['suivi_', 'Notifications'], ['avis_', 'Feedbacks'], ['captures_', 'Feedbacks'], ['mesure_', 'Statistiques'], ['offre_', 'Coûts et offres'], ['taux_', 'Coûts et offres'], ['toilettes_', 'Toilettes'], ['activite_', 'Écran verrouillé'], ['analyse_', 'Analyse d’une course'], ['question_', 'Questions entre collègues'], ['emails_', 'E-mails de la sortie'], ['chiffres_', 'Résumé du matin'], ['pilotage_', 'Pilotage'], ['publications_', 'Pilotage'], ['assistant_', 'Claude dans le back-office']];
const INTERRUPTEURS = ['veille_active', 'notif_actives', 'avis_bouton_carte', 'mesure_utilisation', 'activite_en_direct', 'analyse_course', 'analyse_encadre_serveur', 'question_collegue_active', 'emails_sortie_actif', 'base_secteurs_actif', 'passage_course_actif', 'passage_annulation_client', 'commission_suivi_actif', 'groupes_actif', 'anteriorite_active', 'pilote_actif', 'chiffres_pilotage_actif', 'pilotage_claude_actif', 'assistant_actif', 'attention_jeux_actif'];
const protege = (r) => /^(conservation_|point_de_vigilance)/.test(r.cle) || typeof r.valeur !== 'number';

/**
 * Le code qui permet au résumé du matin de lire les totaux (chiffres_pilotage). Il part directement dans le
 * presse-papiers, sans s'afficher : la base n'en garde que l'empreinte, on ne peut donc pas le relire ensuite.
 */
function codeResume(acces) {
  const creer = async () => {
    if (acces.cree_le && !await demander('Remplacer le code ?', 'L’ancien s’arrête tout de suite. Tant que le nouveau n’est pas collé, le résumé du matin n’aura plus de chiffres et Claude ne pourra plus ranger le pilotage. Colle-le dans les réglages du projet Claude.', 'Remplacer')) return;
    const code = await faire('bo_creer_code_pilotage');
    const zone = $('code-resume');
    const copier = async () => { await navigator.clipboard.writeText(code); dire('Code copié. Colle-le dans les réglages du projet Claude, jamais dans la conversation.'); };
    zone.replaceChildren(el('p', {}, 'Code créé. Copie-le maintenant : il ne pourra plus être relu ensuite.'), actions(bouton('Copier le code', copier)));
  };
  const supprimer = async () => {
    if (!await demander('Supprimer le code ?', 'Le résumé du matin ne pourra plus lire les chiffres, et Claude ne pourra plus ranger tes tâches, tes objectifs et tes campagnes.', 'Supprimer')) return;
    await faire('bo_supprimer_code_pilotage');
    dire('Code supprimé.');
    await ouvrir('reglages');
  };
  return [
    section('Code du résumé du matin', 'Il laisse Claude lire des totaux, et ranger les tâches, objectifs et campagnes de la nouvelle page. Jamais un nom, une adresse ni le message d’un chauffeur.'),
    el('div', { id: 'code-resume', role: 'status' },
      el('p', {}, acces.cree_le ? `Code créé ${quand(acces.cree_le)}.` : 'Aucun code : les chiffres ne sont lisibles par personne.'),
      actions(bouton(acces.cree_le ? 'Remplacer le code' : 'Créer le code', creer), acces.cree_le ? bouton('Supprimer', supprimer, 'danger') : null)),
  ];
}

async function pageReglages() {
  const [tous, acces] = await Promise.all([
    lire('reglages', { select: 'cle,valeur,description', order: 'cle' }),
    // la page reste utilisable si la fonction n'est pas encore dans la base
    faire('bo_acces_pilotage').catch(() => null),
  ]);
  const groupes = new Map();
  for (const r of tous) {
    const nom = protege(r) ? 'Protégés' : FAMILLES.find(([p]) => r.cle.startsWith(p))?.[1] ?? 'Communauté';
    groupes.set(nom, [...(groupes.get(nom) ?? []), r]);
  }
  const protegesALaFin = [...groupes].sort(([a], [b]) => (a === 'Protégés') - (b === 'Protégés'));
  return [
    el('p', { class: 'doux' }, 'Un changement s’applique à tous les chauffeurs, sans nouvelle version de l’app.'),
    ...(acces ? codeResume(acces) : []),
    ...protegesALaFin.flatMap(([nom, reglages]) => [
      section(nom, nom === 'Protégés' ? 'Durées annoncées dans la politique de confidentialité, et fonction en attente d’un avis juridique : à changer avec Claude.' : null),
      tableau(['Réglage', 'Valeur'], reglages.map((r) => {
        if (protege(r)) return [r.description, el('div', { class: 'reglage' }, el('b', { class: 'fort' }, r.valeur === false ? 'Éteint' : String(r.valeur)))];
        const enregistrer = async (v) => { await faire('bo_reglage', { p_cle: r.cle, p_valeur: v }); dire('Réglage enregistré.'); await ouvrir('reglages'); };
        if (INTERRUPTEURS.includes(r.cle)) {
          return [r.description, el('div', { class: 'reglage' }, r.valeur ? etiquette('En marche', 'ok') : etiquette('Arrêté', 'alerte'),
            bouton(r.valeur ? 'Arrêter' : 'Mettre en marche', async () => { if (!r.valeur || await demander('Arrêter cette fonction ?', `${r.description} L’arrêt vaut pour tous les chauffeurs.`, 'Arrêter')) await enregistrer(r.valeur ? 0 : 1); }))];
        }
        const valeur = champTexte({ type: 'number', min: 0, step: 'any', value: r.valeur, 'aria-label': r.description });
        return [r.description, el('div', { class: 'reglage' }, valeur, bouton('Enregistrer', async () => {
          const v = valeur.valueAsNumber;
          if (!Number.isFinite(v)) throw new Error('Écris un nombre.');
          if (v === r.valeur) return dire('Rien n’a changé.');
          return enregistrer(v);
        }))];
      }), ''),
    ]),
  ];
}

// --- Journal ------------------------------------------------------------------------------------------------

const ACTIONS = {
  evenement_publier: 'Événement publié', evenement_masquer: 'Événement caché', evenement_relancer: 'Recherche relancée',
  ligne_masquee: 'Sortie cachée', ligne_remontree: 'Sortie remontrée', lieu_cache: 'Lieu caché', lieu_montre: 'Lieu remontré',
  chauffeur_suspendu: 'Chauffeur suspendu', chauffeur_banni: 'Chauffeur banni', chauffeur_actif: 'Chauffeur réactivé',
  invitations_donnees: 'Invitation donnée', signal_retire: 'Signal retiré', source_relire: 'Page relue', source_pause: 'Page en pause',
  source_reprendre: 'Page reprise', veille_lancee: 'Passage lancé', reglage: 'Réglage changé', avis_traite: 'Feedback traité',
  offre_modifiee: 'Offre modifiée', page_client_cachee: 'Page d’un chauffeur cachée', page_client_montree: 'Page d’un chauffeur remontrée', page_client_lien: 'Lien d’un chauffeur remplacé', groupe_supprime: 'Groupe de chauffeurs supprimé',
  manifestation_publie: 'Manifestation publiée', manifestation_masque: 'Manifestation cachée', manifestation_a_verifier: 'Manifestation remise à vérifier',
  pilotage_ajoute: 'Fiche ajoutée', pilotage_modifie: 'Fiche modifiée', pilotage_efface: 'Fiche effacée', pilotage_claude: 'Fiche rangée par Claude', pilotage_assistant: 'Tâche rangée par Claude, à ta demande', cap_change: 'Cap changé',
  email_sortie_efface: 'E-mail de la sortie effacé', code_pilotage_cree: 'Code du résumé du matin créé', code_pilotage_supprime: 'Code du résumé du matin supprimé',
  fonctionnalite_ajoutee: 'Idée ajoutée', fonctionnalite_modifiee: 'Fonctionnalité modifiée',
  avis_a_traiter: 'Feedback remis à traiter', compte_supprime_par_chauffeur: 'Compte supprimé par le chauffeur',
};

async function pageJournal() {
  const [actionsFaites, changements, chauffeurs] = await Promise.all([
    lire('journal_admin', { select: 'id,action,cible,details,le,admin_id', order: 'le.desc', limit: '100' }),
    lire('dossiers_evenements', { select: 'titre,etat,maj_le,horaires,raison,verrouille', order: 'maj_le.desc', limit: '40' }),
    lire('chauffeurs', { select: 'id,pseudo', limit: '1000' }),
  ]);
  const noms = Object.fromEntries(chauffeurs.map((c) => [c.id, c.pseudo]));
  const etats = { publie: 'En ligne', a_verifier: 'À vérifier', a_completer: 'Horaire recherché', masque: 'Caché', annule: 'Annulé' };
  return [
    section('Ce que l’IA a fait dernièrement'),
    tableau(['Événement', 'Résultat', 'Quand'], changements.filter((d) => !d.verrouille).map((d) => [
      nomme(d.titre, d.raison), etiquette(etats[d.etat] ?? d.etat, d.etat === 'publie' ? 'ok' : d.etat === 'a_verifier' ? 'alerte' : undefined), el('span', { class: 'petit doux' }, quand(d.maj_le)),
    ]), 'Rien pour l’instant.'),
    section('Actions d’administration'),
    tableau(['Action', 'Par', 'Quand'], actionsFaites.map((a) => [
      nomme(ACTIONS[a.action] ?? a.action, [noms[a.cible] ?? (['avis_traite', 'avis_a_traiter'].includes(a.action) ? `N° ${a.cible}` : a.cible), a.action === 'reglage' ? `${a.details.avant} devient ${a.details.apres}` : null].filter(Boolean).join(' : ')),
      noms[a.admin_id] ?? '', el('span', { class: 'petit doux' }, quand(a.le)),
    ]), 'Aucune action.'),
  ];
}

// --- Départ --------------------------------------------------------------------------------------------------

$('ouvrir-menu').append(icone('menu'));
$('ouvrir-menu').addEventListener('click', () => $('menu').toggle());
$('sortir').addEventListener('click', async () => {
  const j = session?.jeton;
  garder(null);
  ecranConnexion();
  // Ferme aussi cette connexion côté serveur (sans toucher à celle de l'app).
  if (j) fetch(`${BASE}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: CLE, Authorization: `Bearer ${j}` } }).catch(() => {});
});
window.addEventListener('hashchange', () => { if (session && !$('entete').hidden) ouvrir(location.hash.slice(1)); });
demarrer();
