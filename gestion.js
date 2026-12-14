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
const bouton = (texte, action, classe = '') => {
  const b = el('button', { type: 'button', class: classe }, texte);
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

let minuteurMessage;
function dire(texte) {
  clearTimeout(minuteurMessage);
  $('message').replaceChildren(el('p', {}, texte));
  minuteurMessage = setTimeout(() => $('message').replaceChildren(), 6000);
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
  $('entete').hidden = true;
  const email = el('input', { type: 'email', autocomplete: 'email', required: true });
  const etape1 = el('form', { class: 'connexion' },
    el('h2', {}, 'Gestion de ZoniGo'),
    el('p', { class: 'doux' }, 'Réservé à l’administrateur. Un code à 6 chiffres arrive sur ton adresse.'),
    el('label', {}, 'Ton adresse e-mail', email),
    el('button', { class: 'principal' }, 'Recevoir le code'));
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
  const code = el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxlength: 6, required: true });
  const etape2 = el('form', { class: 'connexion' },
    el('h2', {}, 'Entre le code'),
    el('p', { class: 'doux' }, `Envoyé à ${email}. Regarde aussi dans les spams.`),
    el('label', {}, 'Code à 6 chiffres', code),
    el('button', { class: 'principal' }, 'Me connecter'),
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
  ['aujourdhui', 'Aujourd’hui', pageAujourdhui],
  ['evenements', 'Événements', pageEvenements],
  ['lieux', 'Lieux', pageLieux],
  ['chauffeurs', 'Chauffeurs', pageChauffeurs],
  ['avis', 'Feedbacks et signaux', pageAvis],
  ['sources', 'Sources et coûts', pageSources],
  ['reglages', 'Réglages', pageReglages],
  ['journal', 'Journal', pageJournal],
];

let demande = 0;
async function ouvrir(id) {
  const rubrique = RUBRIQUES.find(([r]) => r === id) ?? RUBRIQUES[0];
  if (location.hash !== `#${rubrique[0]}`) history.replaceState(null, '', `#${rubrique[0]}`);
  for (const b of $('onglets').children) {
    if (b.dataset.id === rubrique[0]) { b.setAttribute('aria-current', 'page'); b.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    else b.removeAttribute('aria-current');
  }
  const numero = ++demande;
  $('page').replaceChildren(el('p', { class: 'doux' }, 'Chargement…'));
  try {
    const contenu = await rubrique[2]();
    if (numero !== demande) return; // une autre rubrique a été ouverte entre-temps
    $('page').replaceChildren(el('h2', {}, rubrique[1]), ...contenu);
    scrollTo(0, 0);
  } catch (e) {
    if (numero !== demande || !session) return;
    $('page').replaceChildren(el('p', { class: 'erreur' }, e.message), bouton('Réessayer', () => ouvrir(rubrique[0])));
  }
}

async function demarrer() {
  if (!session) return ecranConnexion();
  try {
    await faire('bo_resume');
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
  $('entete').hidden = false;
  $('onglets').replaceChildren(...RUBRIQUES.map(([id, nom]) => el('button', { type: 'button', 'data-id': id, onclick: () => ouvrir(id) }, nom)));
  return ouvrir(location.hash.slice(1));
}

const tuile = (valeur, legende, vers) => el('button', { type: 'button', class: 'tuile', onclick: () => ouvrir(vers) }, el('b', {}, String(valeur)), el('span', {}, legende));
const liste = (elements, vide) => (elements.length ? el('ul', { class: 'liste' }, elements) : el('p', { class: 'doux' }, vide));

/** Boutons « filtre » : une seule valeur choisie, la liste se redessine. */
function filtres(choix, actif, changer) {
  return el('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer' },
    choix.map(([id, nom]) => el('button', { type: 'button', 'aria-pressed': String(id === actif), onclick: () => changer(id) }, nom)));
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

  return [
    aFaire.length
      ? el('div', {}, el('p', { class: 'alerte' }, 'À regarder'), el('div', { class: 'actions' }, aFaire.map(([t, vers]) => bouton(t, () => ouvrir(vers)))))
      : el('p', { class: 'ok' }, 'Tout va bien, rien à faire.'),
    el('div', { class: 'tuiles' },
      tuile(r.chauffeurs, `chauffeurs actifs, dont ${r.vus_24h} vus depuis 24 h`, 'chauffeurs'),
      tuile(r.signaux_24h, 'signaux de demande en 24 h', 'avis'),
      tuile(r.publies, 'événements à venir, en ligne', 'evenements'),
      tuile(r.sans_horaire, 'événements sans horaire, en recherche', 'evenements'),
      tuile(dollars(depense), 'd’IA ce mois-ci', 'sources')),
    el('h3', {}, 'Sorties des prochaines 48 heures'),
    liste(lignes.map((e) => el('li', { class: 'carte ligne' },
      el('div', {},
        el('h4', {}, e.titre),
        el('p', { class: 'petit doux' }, `${quand(e.sortie_estimee)}${e.horaire_estime || e.moment === 'sortie' ? ' (estimé)' : ''} · ${e.lieu} · ${CATEGORIES[e.categorie] ?? e.categorie} · ${SOURCES_LIGNE[e.source] ?? e.source}`),
        e.masque ? el('p', { class: 'petit alerte' }, 'Caché dans l’app') : null),
      bouton(e.masque ? 'Remontrer' : 'Cacher', async () => {
        if (e.dossier) {
          if (!confirm(`Cacher « ${e.titre} » à toutes ses dates ?`)) return;
          await faire('bo_evenement', { p_id: e.dossier, p_action: 'masquer' });
        } else await faire('bo_masquer_ligne', { p_id: e.id, p_masque: !e.masque });
        await ouvrir('aujourdhui');
      }))), 'Aucune sortie connue.'),
  ];
}

// --- Événements ------------------------------------------------------------------------

const ETATS = [['a_verifier', 'À vérifier'], ['publie', 'En ligne'], ['a_completer', 'Sans horaire'], ['caches', 'Cachés et annulés']];
const AIDE_ETATS = {
  a_verifier: 'L’horaire a été trouvé, mais pas sur une page officielle. Rien n’est affiché aux chauffeurs sans ton accord.',
  publie: 'Visibles dans l’app au bon moment.',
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
  const recherche = el('input', { type: 'search', placeholder: 'Chercher un titre ou un lieu', 'aria-label': 'Chercher un titre ou un lieu' });
  const zone = el('div');
  const dessiner = () => {
    const q = simple(recherche.value);
    const choisis = dans(etatChoisi).filter((d) => simple(`${d.titre} ${noms[d.salle] ?? d.lieu}`).includes(q));
    zone.replaceChildren(
      filtres(ETATS.map(([id, nom]) => [id, `${nom} · ${dans(id).length}`]), etatChoisi, (id) => { etatChoisi = id; dessiner(); }),
      el('p', { class: 'doux' }, AIDE_ETATS[etatChoisi]),
      liste(choisis.map((d) => carteEvenement(d, noms[d.salle] ?? d.lieu)), q ? 'Aucun résultat.' : 'Rien ici.'));
  };
  recherche.addEventListener('input', dessiner);
  dessiner();
  return [el('div', { class: 'filtres' }, recherche), zone];
}
const simple = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function resumeSeances(d) {
  if (!d.seances.length) return 'Aucun horaire';
  const horaires = new Set(d.seances.map((s) => `${s.debut.slice(11)}${s.fin ? ` à ${s.fin.slice(11)}` : ' (fin estimée)'}`));
  if (horaires.size === 1) return `${d.seances.length > 1 ? 'Tous les jours, ' : ''}${[...horaires][0]}`;
  return d.seances.slice(0, 8).map((s) => `${jour(s.debut.slice(0, 10))} ${s.debut.slice(11)}${s.fin ? ` à ${s.fin.slice(11)}` : ''}`).join(' · ') + (d.seances.length > 8 ? ' …' : '');
}

function carteEvenement(d, lieu) {
  const fini = async (texte) => { dire(texte); await ouvrir('evenements'); };
  const carte = el('li', { class: 'carte' });
  const normal = () => carte.replaceChildren(
    el('h4', {}, d.titre),
    el('p', { class: 'petit doux' }, `${lieu} · ${CATEGORIES[d.categorie]} · ${d.du === d.au ? jour(d.du) : `${jour(d.du)} au ${jour(d.au)}`}`),
    el('p', {}, resumeSeances(d), d.horaires === 'estime' ? el('span', { class: 'doux' }, ' (estimé)') : null),
    el('p', { class: 'petit doux' }, [PUBLICS[d.public] ?? 'Public pas encore connu', d.visiteurs ? nombre(d.visiteurs, 'visiteur') : null, d.contexte].filter(Boolean).join(' · ')),
    ...(d.raison ? [el('p', { class: 'petit alerte' }, d.raison)] : []),
    ...(d.verrouille ? [el('p', { class: 'petit doux' }, 'Corrigé par toi : l’IA n’y touche plus.')] : []),
    ...(/^https:\/\//.test(d.page ?? '') ? [el('p', { class: 'petit' }, el('a', { href: d.page, target: '_blank', rel: 'noopener noreferrer' }, 'Voir la page qui donne l’horaire'))] : []),
    el('div', { class: 'actions' },
      d.etat !== 'publie' && d.seances.length
        ? bouton('Publier', async () => { await faire('bo_evenement', { p_id: d.id, p_action: 'publier' }); await fini(`« ${d.titre} » est en ligne.`); }, 'principal') : null,
      bouton(d.seances.length ? 'Corriger' : 'Donner l’horaire', corriger),
      ['a_verifier', 'annule', 'masque'].includes(d.etat)
        ? bouton('Chercher encore', async () => { await faire('bo_evenement', { p_id: d.id, p_action: 'relancer' }); await fini('La recherche reprendra au prochain passage.'); }) : null,
      ['masque', 'annule'].includes(d.etat) ? null
        : bouton('Cacher', async () => {
          if (!confirm(`Cacher « ${d.titre} » dans l’app ?`)) return;
          await faire('bo_evenement', { p_id: d.id, p_action: 'masquer' });
          await fini(`« ${d.titre} » est caché.`);
        }, 'danger')));

  function corriger() {
    const titre = el('input', { value: d.titre, maxlength: 90, required: true });
    const publicVise = el('select', {}, Object.entries(PUBLICS).map(([id, nom]) => el('option', { value: id }, nom)));
    publicVise.value = d.public ?? 'grand_public';
    const jours = el('div');
    const ajouter = (j, debut, fin) => {
      const ligne = el('fieldset', { class: 'seance' },
        el('label', {}, 'Jour', el('input', { type: 'date', value: j, required: true })),
        el('label', {}, 'Début', el('input', { type: 'time', value: debut, required: true })),
        el('label', {}, 'Fin', el('input', { type: 'time', value: fin })),
        bouton('Retirer', () => ligne.remove(), 'discret'));
      jours.append(ligne);
    };
    if (d.seances.length) d.seances.forEach((s) => ajouter(s.debut.slice(0, 10), s.debut.slice(11), s.fin?.slice(11) ?? ''));
    else ajouter(d.du, '', '');
    const formulaire = el('form', {},
      el('label', {}, 'Titre', titre),
      el('label', {}, 'Qui vient ?', publicVise),
      el('p', { class: 'petit doux' }, 'Le public change l’intérêt affiché aux chauffeurs. Sans heure de fin, la durée habituelle est utilisée.'),
      jours,
      el('div', { class: 'actions' },
        bouton('Ajouter un jour', () => {
          const dernier = jours.lastElementChild?.querySelectorAll('input');
          const suivant = dernier?.[0].value ? new Date(Date.parse(`${dernier[0].value}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : d.du;
          ajouter(suivant, dernier?.[1].value ?? '', dernier?.[2].value ?? '');
        })),
      el('div', { class: 'actions' }, el('button', { class: 'principal' }, 'Enregistrer et publier'), bouton('Annuler', normal, 'discret')));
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
        await fini(`« ${titre.value} » est corrigé et en ligne.`);
      } catch (erreur) {
        dire(erreur.message);
      }
    });
    carte.replaceChildren(formulaire);
    titre.focus();
  }
  normal();
  return carte;
}

// --- Lieux ---------------------------------------------------------------------------------

const GENRES = [['site', 'Sites visités'], ['quartier', 'Quartiers'], ['salle', 'Salles et parcs d’expo']];
let genreChoisi = 'site';

async function pageLieux() {
  const [site, quartier, salle] = await Promise.all([
    lire('sites_visites', { select: 'id,nom,type,ouvre,ferme,actif,contexte', order: 'nom', limit: '1000' }),
    lire('zones_habituelles', { select: 'id,nom,moments,actif,contexte', order: 'nom', limit: '1000' }),
    lire('salles_evenements', { select: 'id,nom,places,actif,transports', order: 'nom', limit: '1000' }),
  ]);
  const tous = { site, quartier, salle };
  const detail = {
    site: (l) => [l.ouvre ? `${l.ouvre.slice(0, 5)} à ${l.ferme?.slice(0, 5)}` : null, l.contexte],
    quartier: (l) => [l.contexte],
    salle: (l) => [l.places ? nombre(l.places, 'place') : null, l.transports ? `Transports : ${l.transports}` : null],
  };
  const recherche = el('input', { type: 'search', placeholder: 'Chercher un lieu', 'aria-label': 'Chercher un lieu' });
  const zone = el('div');
  const dessiner = () => {
    const q = simple(recherche.value);
    zone.replaceChildren(
      filtres(GENRES.map(([id, nom]) => [id, `${nom} · ${tous[id].length}`]), genreChoisi, (id) => { genreChoisi = id; dessiner(); }),
      liste(tous[genreChoisi].filter((l) => simple(l.nom).includes(q)).map((l) => el('li', { class: 'carte ligne' },
        el('div', {}, el('h4', {}, l.nom), el('p', { class: 'petit doux' }, detail[genreChoisi](l).filter(Boolean).join(' · ')), l.actif ? null : el('p', { class: 'petit alerte' }, 'Caché dans l’app')),
        bouton(l.actif ? 'Cacher' : 'Remontrer', async () => {
          await faire('bo_lieu', { p_genre: genreChoisi, p_id: l.id, p_actif: !l.actif });
          l.actif = !l.actif;
          dire(l.actif ? `${l.nom} est de nouveau visible.` : `${l.nom} est caché.`);
          dessiner();
        }))), 'Aucun lieu.'));
  };
  recherche.addEventListener('input', dessiner);
  dessiner();
  return [el('p', { class: 'doux' }, 'Les lieux « d’habitude » de la carte. Cacher un lieu le retire pour tous les chauffeurs, en quelques minutes.'), el('div', { class: 'filtres' }, recherche), zone];
}

// --- Chauffeurs --------------------------------------------------------------------------------

async function pageChauffeurs() {
  const tous = await lire('chauffeurs', { select: 'id,pseudo,identifiant,type,role,statut,parrain_id,score_confiance,invitations_restantes,en_ligne,cree_le,plateformes', order: 'cree_le.desc', limit: '1000' });
  const noms = Object.fromEntries(tous.map((c) => [c.id, c.pseudo]));
  const recherche = el('input', { type: 'search', placeholder: 'Chercher un pseudo', 'aria-label': 'Chercher un pseudo' });
  const zone = el('div');
  const statut = async (c, s, question, fin) => {
    if (!confirm(question)) return;
    await faire('bo_chauffeur_statut', { p_id: c.id, p_statut: s });
    dire(fin);
    await ouvrir('chauffeurs');
  };
  const dessiner = () => {
    const q = simple(recherche.value);
    zone.replaceChildren(liste(tous.filter((c) => simple(`${c.pseudo} ${c.identifiant}`).includes(q)).map((c) => el('li', { class: 'carte' },
      el('h4', {}, c.pseudo, ' ', el('span', { class: 'doux petit' }, `@${c.identifiant}`)),
      el('p', { class: 'petit doux' }, [c.type === 'vtc' ? 'VTC' : 'Taxi', c.role === 'admin' ? 'administrateur' : null, `inscrit le ${jour(c.cree_le.slice(0, 10))}`, c.en_ligne ? 'en ligne' : 'hors ligne'].filter(Boolean).join(' · ')),
      el('p', { class: 'petit doux' }, [c.parrain_id ? `invité par ${noms[c.parrain_id] ?? '?'}` : 'sans parrain', `${nombre(tous.filter((f) => f.parrain_id === c.id).length, 'filleul')}`, `confiance ${c.score_confiance}/100`, c.invitations_restantes === null ? 'invitations illimitées' : `${nombre(c.invitations_restantes, 'invitation')} en réserve`].join(' · ')),
      c.statut !== 'actif' ? el('p', { class: 'erreur petit' }, c.statut === 'banni' ? 'Banni' : 'Suspendu') : null,
      c.role === 'admin' ? null : el('div', { class: 'actions' },
        c.statut === 'actif' ? bouton('Donner 1 invitation', async () => { await faire('bo_donner_invitations', { p_id: c.id, p_nombre: 1 }); dire(`1 invitation de plus pour ${c.pseudo}.`); await ouvrir('chauffeurs'); }) : null,
        c.statut === 'actif'
          ? bouton('Suspendre', () => statut(c, 'suspendu', `Suspendre ${c.pseudo} ? L’app lui sera fermée jusqu’à ce que tu le réactives.`, `${c.pseudo} est suspendu.`), 'danger')
          : bouton('Réactiver', () => statut(c, 'actif', `Réactiver ${c.pseudo} ?`, `${c.pseudo} est réactivé.`)),
        c.statut !== 'banni' ? bouton('Bannir', () => statut(c, 'banni', `Bannir ${c.pseudo} ? Son compte sera fermé et ses signaux retirés.`, `${c.pseudo} est banni.`), 'danger') : null))), 'Aucun chauffeur.'));
  };
  recherche.addEventListener('input', dessiner);
  dessiner();
  return [el('div', { class: 'filtres' }, recherche), zone];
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
    el('h3', {}, 'Feedbacks'),
    liste(avis.map((a) => el('li', { class: 'carte' },
      el('h4', {}, TYPES_AVIS[a.type] ?? a.type),
      el('p', {}, a.texte),
      el('p', { class: 'petit doux' }, [a.pseudo, quand(a.cree_le), a.version, a.nb_captures ? nombre(a.nb_captures, 'capture') : null].filter(Boolean).join(' · ')),
      el('div', { class: 'actions' },
        bouton(a.traite_le ? 'Remettre à traiter' : 'Marquer comme traité', async () => { await faire('traiter_avis', { p_id: a.id, p_traite: !a.traite_le }); await ouvrir('avis'); }, a.traite_le ? 'discret' : '')),
      a.nb_captures ? el('p', { class: 'petit doux' }, 'Les captures se regardent dans l’app, page « Feedbacks reçus ».') : null)), 'Aucun feedback.'),
    el('h3', {}, 'Derniers signaux de demande'),
    liste(signaux.map((s) => {
      const actif = !s.retire && Date.parse(s.expire_le) > Date.now();
      return el('li', { class: 'carte ligne' },
        el('div', {}, el('h4', {}, NIVEAUX[s.niveau]), el('p', { class: 'petit doux' }, `${noms[s.auteur_id] ?? '?'} · ${quand(s.cree_le)} · ${actif ? `visible jusqu’à ${heure(s.expire_le)}` : 'terminé'}`)),
        actif ? bouton('Retirer', async () => { await faire('bo_retirer_signal', { p_id: s.id }); dire('Signal retiré de la carte.'); await ouvrir('avis'); }, 'danger') : null);
    }), 'Aucun signal.'),
  ];
}

// --- Sources et coûts ----------------------------------------------------------------------------------

async function pageSources() {
  const [r, sources] = await Promise.all([faire('bo_resume'), lire('sources_veille', { select: '*', order: 'nom' })]);
  const veille = r.depenses.veille ?? { cout: 0, appels: 0, recherches: 0 };
  const ia = r.depenses.copilote ?? { cout: 0, appels: 0 };
  const part = Math.min(100, (veille.cout / (r.plafond || 1)) * 100);
  const enPanne = (s) => s.actif && s.echecs > 0;
  return [
    el('h3', {}, 'Dépenses d’IA ce mois-ci'),
    el('div', { class: 'carte' },
      el('p', {}, el('b', {}, dollars(veille.cout)), ` sur ${dollars(r.plafond)} pour la mise à jour des événements`),
      el('div', { class: 'jauge', role: 'img', 'aria-label': `${Math.round(part)} % du budget utilisé` }, (() => { const i = el('i'); i.style.width = `${part}%`; return i; })()),
      el('p', { class: 'petit doux' }, `${nombre(veille.appels, 'page lue', 'pages lues')}, ${nombre(veille.recherches, 'recherche')}. Au plafond, tout s’arrête jusqu’au mois suivant.`),
      el('p', {}, el('b', {}, dollars(ia.cout)), ` pour ${nombre(ia.appels, 'conseil')} de ZoniGo IA`),
      el('p', { class: 'petit doux' }, 'Calculé d’après les tarifs. La facture exacte est sur le site d’Anthropic.')),
    el('h3', {}, 'Mise à jour des événements'),
    el('p', { class: 'doux' }, `Chaque nuit, toute seule. Dernier passage : ${quand(r.veille_lue_le)}.`),
    el('div', { class: 'actions' }, bouton('Lancer un passage maintenant', async () => { await faire('bo_lancer_veille'); dire('C’est parti : reviens voir dans 2 minutes.'); }, 'principal')),
    el('h3', {}, 'Autres sources'),
    liste([
      ...(r.autres_sources ?? []).map((s) => ({ nom: s.source === 'football-data' ? 'Matchs de foot' : 'Agenda public', le: s.le, erreur: s.erreur })),
      ...(r.vols ?? []).map((v) => ({ nom: v.icao === 'LFPG' ? 'Vols de CDG' : 'Vols d’Orly', le: v.le, erreur: v.erreur, plus: v.reste === null ? null : `${nombre(v.reste, 'unité')} de vols en réserve ce mois-ci` })),
    ].map((s) => el('li', { class: 'carte' }, el('h4', {}, s.nom), el('p', { class: 'petit doux' }, [`Mis à jour : ${quand(s.le)}`, s.plus].filter(Boolean).join(' · ')), s.erreur ? el('p', { class: 'petit erreur' }, s.erreur) : null)), 'Aucune.'),
    el('h3', {}, `Pages surveillées · ${sources.length}`),
    liste(sources.sort((a, b) => enPanne(b) - enPanne(a)).map((s) => el('li', { class: 'carte' },
      el('h4', {}, s.nom),
      el('p', { class: 'petit doux' }, [`Lue : ${quand(s.lu_le)}`, s.nb_evenements === null ? null : nombre(s.nb_evenements, 'événement'), s.change_le ? `dernier changement : ${quand(s.change_le)}` : null].filter(Boolean).join(' · ')),
      s.derniere_erreur ? el('p', { class: 'petit erreur' }, s.derniere_erreur) : null,
      s.actif ? null : el('p', { class: 'petit alerte' }, 'En pause'),
      s.actif && s.echecs >= 10 ? el('p', { class: 'petit alerte' }, 'Abandonnée après 10 échecs. « Relire » pour réessayer.') : null,
      el('div', { class: 'actions' },
        s.adresse ? el('a', { href: s.adresse, target: '_blank', rel: 'noopener noreferrer', class: 'petit' }, 'Voir la page') : null,
        bouton('Relire maintenant', async () => { await faire('bo_source', { p_id: s.id, p_action: 'relire' }); dire('Lecture lancée : reviens voir dans 2 minutes.'); }),
        bouton(s.actif ? 'Mettre en pause' : 'Reprendre', async () => { await faire('bo_source', { p_id: s.id, p_action: s.actif ? 'pause' : 'reprendre' }); await ouvrir('sources'); }, 'discret')))), 'Aucune.'),
  ];
}

// --- Réglages ---------------------------------------------------------------------------------------------

const FAMILLES = [['veille_', 'Mise à jour des événements'], ['evenement_', 'Événements sur la carte'], ['aeroport_', 'Aéroports'], ['pluie_', 'Pluie'], ['signal_', 'Signaux de demande'], ['rappel_', 'Rappels et alertes'], ['alerte_', 'Rappels et alertes'], ['notif_', 'Notifications'], ['suivi_', 'Notifications'], ['avis_', 'Feedbacks'], ['captures_', 'Feedbacks']];
const INTERRUPTEURS = ['veille_active', 'notif_actives', 'avis_bouton_carte'];
const protege = (r) => /^(conservation_|point_de_vigilance)/.test(r.cle) || typeof r.valeur !== 'number';

async function pageReglages() {
  const tous = await lire('reglages', { select: 'cle,valeur,description', order: 'cle' });
  const groupes = new Map();
  for (const r of tous) {
    const nom = protege(r) ? 'Protégés' : FAMILLES.find(([p]) => r.cle.startsWith(p))?.[1] ?? 'Communauté';
    groupes.set(nom, [...(groupes.get(nom) ?? []), r]);
  }
  const protegesALaFin = [...groupes].sort(([a], [b]) => (a === 'Protégés') - (b === 'Protégés'));
  return [
    el('p', { class: 'doux' }, 'Un changement s’applique à tous les chauffeurs, sans nouvelle version de l’app.'),
    ...protegesALaFin.flatMap(([nom, reglages]) => [
      el('h3', {}, nom),
      nom === 'Protégés' ? el('p', { class: 'petit doux' }, 'Durées annoncées dans la politique de confidentialité, et fonction en attente d’un avis juridique : à changer avec Claude.') : null,
      liste(reglages.map((r) => {
        if (protege(r)) return el('li', { class: 'carte ligne' }, el('div', {}, r.description), el('b', {}, r.valeur === false ? 'Éteint' : String(r.valeur)));
        const enregistrer = async (v) => { await faire('bo_reglage', { p_cle: r.cle, p_valeur: v }); dire('Réglage enregistré.'); await ouvrir('reglages'); };
        if (INTERRUPTEURS.includes(r.cle)) {
          return el('li', { class: 'carte ligne' }, el('div', {}, r.description, el('p', { class: r.valeur ? 'ok' : 'alerte' }, r.valeur ? 'En marche' : 'Arrêté')),
            bouton(r.valeur ? 'Arrêter' : 'Mettre en marche', async () => { if (!r.valeur || confirm('Arrêter pour tous les chauffeurs ?')) await enregistrer(r.valeur ? 0 : 1); }));
        }
        const champ = el('input', { type: 'number', min: 0, step: 'any', value: r.valeur, 'aria-label': r.description });
        champ.style.width = '7rem';
        return el('li', { class: 'carte ligne' }, el('div', {}, r.description), el('div', { class: 'ligne' }, champ, bouton('Enregistrer', async () => {
          const v = champ.valueAsNumber;
          if (!Number.isFinite(v)) throw new Error('Écris un nombre.');
          if (v === r.valeur) return dire('Rien n’a changé.');
          return enregistrer(v);
        })));
      }), '')].filter(Boolean)),
  ];
}

// --- Journal ------------------------------------------------------------------------------------------------

const ACTIONS = {
  evenement_publier: 'Événement publié', evenement_masquer: 'Événement caché', evenement_relancer: 'Recherche relancée',
  ligne_masquee: 'Sortie cachée', ligne_remontree: 'Sortie remontrée', lieu_cache: 'Lieu caché', lieu_montre: 'Lieu remontré',
  chauffeur_suspendu: 'Chauffeur suspendu', chauffeur_banni: 'Chauffeur banni', chauffeur_actif: 'Chauffeur réactivé',
  invitations_donnees: 'Invitation donnée', signal_retire: 'Signal retiré', source_relire: 'Page relue', source_pause: 'Page en pause',
  source_reprendre: 'Page reprise', veille_lancee: 'Passage lancé', reglage: 'Réglage changé', avis_traite: 'Feedback traité',
  avis_a_traiter: 'Feedback remis à traiter', compte_supprime_par_chauffeur: 'Compte supprimé par le chauffeur',
};

async function pageJournal() {
  const [actions, changements, chauffeurs] = await Promise.all([
    lire('journal_admin', { select: 'id,action,cible,details,le,admin_id', order: 'le.desc', limit: '100' }),
    lire('dossiers_evenements', { select: 'titre,etat,maj_le,horaires,raison,verrouille', order: 'maj_le.desc', limit: '40' }),
    lire('chauffeurs', { select: 'id,pseudo', limit: '1000' }),
  ]);
  const noms = Object.fromEntries(chauffeurs.map((c) => [c.id, c.pseudo]));
  const etats = { publie: 'En ligne', a_verifier: 'À vérifier', a_completer: 'Horaire recherché', masque: 'Caché', annule: 'Annulé' };
  return [
    el('h3', {}, 'Ce que l’IA a fait dernièrement'),
    liste(changements.filter((d) => !d.verrouille).map((d) => el('li', { class: 'carte' }, el('h4', {}, d.titre), el('p', { class: 'petit doux' }, [quand(d.maj_le), d.raison ?? etats[d.etat]].filter(Boolean).join(' · ')))), 'Rien pour l’instant.'),
    el('h3', {}, 'Actions d’administration'),
    liste(actions.map((a) => el('li', { class: 'carte' }, el('h4', {}, ACTIONS[a.action] ?? a.action),
      el('p', { class: 'petit doux' }, [quand(a.le), noms[a.admin_id], noms[a.cible] ?? a.cible, a.action === 'reglage' ? `${a.details.avant} → ${a.details.apres}` : null].filter(Boolean).join(' · ')))), 'Aucune action.'),
  ];
}

// --- Départ --------------------------------------------------------------------------------------------------

$('sortir').addEventListener('click', async () => {
  const j = session?.jeton;
  garder(null);
  ecranConnexion();
  // Ferme aussi cette connexion côté serveur (sans toucher à celle de l'app).
  if (j) fetch(`${BASE}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: CLE, Authorization: `Bearer ${j}` } }).catch(() => {});
});
window.addEventListener('hashchange', () => { if (session && !$('entete').hidden) ouvrir(location.hash.slice(1)); });
demarrer();
