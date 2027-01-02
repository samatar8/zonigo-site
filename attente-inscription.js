'use strict';
/**
 * Page d'attente de zonigo.fr : l'e-mail pour être prévenu de la sortie, et les trois mini-jeux (décision W4).
 *
 * - Un seul envoi : l'adresse et la provenance de la visite (TikTok, Instagram…), vers la base de ZoniGo.
 *   La réponse est la même si l'adresse y est déjà, pour ne jamais dire qui est inscrit.
 * - Les jeux viennent de jeux-client.js. Une partie fait gagner (décision W5) la clé de l'app : y entrer quelques
 *   jours avant la sortie. Le record reste sur le téléphone ; la clé n'est envoyée que si le chauffeur la garde.
 */
(() => {
  const $ = (id) => document.getElementById(id);

  // ---------- L'e-mail ----------

  const FORME = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PANNE = 'Ton e-mail n’est pas parti. Vérifie ta connexion et réessaie.';
  // Les refus de la base (inscrire_email_sortie, garder_acces) et ce qu'on en dit.
  const REFUS = {
    EMAIL_INVALIDE: 'Cette adresse a l’air incomplète. Vérifie-la et réessaie.',
    TROP_DE_MONDE: 'Beaucoup de monde s’inscrit en ce moment. Réessaie dans quelques minutes.',
    INSCRIPTIONS_FERMEES: 'Les inscriptions sont en pause. Suis-nous sur TikTok ou Instagram.',
  };

  /** Appelle une fonction de la base. Renvoie sa réponse, ou lève une erreur dont le message est le refus. */
  async function appeler(nom, corps) {
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 12000);
    try {
      // Clé publique (la même que dans l'app) : ici, elle ne permet que d'appeler les fonctions ouvertes à tous.
      const r = await fetch(`https://fmbbmvmkrtfrdrekoggk.supabase.co/rest/v1/rpc/${nom}`, {
        method: 'POST', signal: arret.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json', apikey: 'sb_publishable_27v3RvO4sKhNFzQNH4iCvg_hbH0XQIg' },
        body: JSON.stringify(corps),
      });
      const reponse = await r.json().catch(() => null);
      if (!r.ok) throw new Error(reponse?.message ?? '');
      return reponse;
    } finally { clearTimeout(minuteur); }
  }

  /** Branche un formulaire d'e-mail : contrôle, piège à robots, envoi, messages d'erreur. */
  function brancher(formulaire, champ, bouton, erreur, vide, envoi, reussir) {
    const mot = bouton.textContent;
    const refuser = (texte, adresse) => {
      erreur.textContent = texte;
      formulaire.classList.toggle('invalide', adresse);
      if (adresse) { champ.setAttribute('aria-invalid', 'true'); champ.focus(); }
    };
    champ.addEventListener('input', () => { erreur.textContent = ''; formulaire.classList.remove('invalide'); champ.removeAttribute('aria-invalid'); });
    formulaire.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (bouton.disabled) return;
      const email = champ.value.trim();
      if (!FORME.test(email)) { refuser(email ? REFUS.EMAIL_INVALIDE : vide, true); return; }
      if (formulaire.elements.site.value) { formulaire.hidden = true; return; }   // un robot : rien ne part
      bouton.disabled = true; bouton.textContent = 'Envoi…'; erreur.textContent = '';
      try {
        const reponse = await envoi(email);
        champ.blur();
        reussir(reponse, email);
      } catch (souci) {
        bouton.disabled = false;
        refuser(REFUS[souci.message] ?? PANNE, souci.message === 'EMAIL_INVALIDE');
        if (souci.message !== 'EMAIL_INVALIDE') bouton.focus();   // un bouton désactivé perd sa place au clavier
      } finally {
        bouton.disabled = false; bouton.textContent = mot;
      }
    });
    bouton.disabled = false;   // tout est branché : on peut envoyer
  }

  const champ = $('email');
  /** Le formulaire de l'accueil laisse la place à un mot de remerciement. */
  function noter(mot) {
    $('inscription').hidden = true;
    $('merci').hidden = false;
    // Écrit après l'affichage : c'est ce changement que les lecteurs d'écran annoncent.
    $('merci').textContent = mot;
  }
  brancher($('inscription'), champ, $('envoyer'), $('erreur'), 'Écris ton e-mail pour être prévenu.',
    (email) => appeler('inscrire_email_sortie', { p_email: email, p_source: window.__provenance ?? null }),
    (_, email) => {
      noter('C’est noté. On t’écrit le jour de la sortie.');
      $('emailCle').value = email;   // s'il gagne sa clé ensuite, il n'a pas à le réécrire
      $('merci').focus({ preventScroll: true });
      window.__attente?.feter();
    });

  // ---------- Les jeux ----------

  const JEUX = {
    express: { nom: 'Chauffeur express', regle: 'Glisse pour changer de voie. Prends les clients, évite les travaux.', mot: 'Clients', milieu: 'Temps', bilan: (n) => `${n} ${n > 1 ? 'clients pris' : 'client pris'} en charge` },
    dernier: { nom: 'Dernier client', regle: 'Touche un client avant qu’il parte : la voiture y fonce.', mot: 'Clients', milieu: 'Temps', bilan: (n) => `${n} ${n > 1 ? 'clients pris' : 'client pris'} en charge` },
    creneau: { nom: 'Créneau parfait', regle: 'Touche quand le curseur est dans le vert. Trois ratés, et c’est fini.', mot: 'Garés', milieu: 'Essais', bilan: (n) => `${n} ${n > 1 ? 'créneaux réussis' : 'créneau réussi'}` },
  };
  // Mêmes clés que la page du client : un seul record par jeu et par téléphone.
  const cleRecord = (cle) => `zonigo.jeu.record.${cle}`;
  const lireRecord = (cle) => { try { const n = Number(localStorage.getItem(cleRecord(cle))); return Number.isInteger(n) && n > 0 && n < 1000 ? n : 0; } catch { return 0; } };

  // La clé de l'app est-elle déjà gardée sur ce téléphone ?
  const CLE_GARDEE = 'zonigo.cle';
  let gardee = false;
  try { gardee = localStorage.getItem(CLE_GARDEE) === '1'; } catch { /* navigation privée */ }

  const choix = $('choix'), partie = $('partie'), gain = $('gain'), bouton = $('jouer'), toile = $('jeux');
  const FENETRES = [choix, partie, gain];
  let moteur = null, jeu = '';

  /** Une seule fenêtre à la fois : le choix du jeu, la partie, ou ce qu'elle fait gagner. */
  function ouvrir(fenetre) {
    for (const f of FENETRES) if (f !== fenetre && f.open) f.close();
    if (!fenetre.open) fenetre.showModal();
    // Le geste « retour » du téléphone ferme la fenêtre au lieu de quitter le site (une seule étape pour les deux).
    if (!history.state?.jeux) history.pushState({ jeux: true }, '');
  }
  const dejaJoue = () => bouton.classList.toggle('calme', Object.keys(JEUX).some((cle) => lireRecord(cle) > 0));

  function jouer(cle) {
    if (!window.__jeux) return;   // le fichier des jeux n'est pas encore arrivé
    moteur?.arreter();
    jeu = cle;
    const j = JEUX[cle], record = lireRecord(cle);
    $('jeuNom').textContent = j.nom; $('jeuRegle').textContent = j.regle;
    $('jeuMot').textContent = j.mot; $('jeuMilieuMot').textContent = j.milieu;
    $('jeuScore').textContent = '0'; $('jeuMilieu').textContent = ''; $('jeuRecord').textContent = record || '—';
    if (!partie.open) { ouvrir(partie); window.__attente?.pause(true); }
    toile.focus({ preventScroll: true });   // les touches du clavier vont au jeu, pas à « Quitter »
    moteur = window.__jeux.lancer(cle, toile, {
      tu: true,
      suivre: ({ score, milieu }) => {
        $('jeuScore').textContent = score;
        $('jeuMilieu').textContent = cle === 'creneau' ? milieu : `0:${String(Math.max(0, Math.ceil(milieu))).padStart(2, '0')}`;
      },
      finir: (score) => finir(cle, score),
    });
  }

  function finir(cle, score) {
    moteur = null;
    const nouveau = score > lireRecord(cle);
    if (nouveau) { try { localStorage.setItem(cleRecord(cle), String(score)); } catch { /* navigation privée */ } $('jeuRecord').textContent = score; }
    // Un temps d'arrêt : le doigt qui jouait encore ne touche pas un bouton par erreur.
    setTimeout(() => {
      if (!partie.open || moteur || jeu !== cle) return;
      gagner(cle, `${JEUX[cle].bilan(score)}.${nouveau ? ' Nouveau record !' : ''}`);
    }, 700);
  }

  /** La partie est finie : le coffre s'ouvre sur la clé de l'app. */
  function gagner(cle, bilan) {
    montrerGain(cle, bilan);
    ouvrir(gain);
    $('gainTitre').focus({ preventScroll: true });
  }

  /** `formulaire` : montrer l'e-mail à écrire. Sinon la clé est déjà gardée (`email` : à l'instant, avec cette adresse). */
  function montrerGain(cle, bilan, formulaire = !gardee, email = '') {
    $('garder').hidden = !formulaire; $('changer').hidden = !email; $('rejouer').hidden = !cle;
    $('gainHaut').textContent = formulaire || !email ? cle ? 'Bien joué.' : 'Voilà.' : 'C’est noté.';
    $('gainBas').textContent = formulaire ? 'C’est pour toi.' : 'Ta clé est gardée.';
    $('gainNom').textContent = formulaire ? 'La clé de l’app, avant les autres' : 'Tu entres avant les autres';
    $('gainMot').textContent = (bilan ? bilan + ' ' : '') + (formulaire
      ? 'Tu entres dans ZoniGo quelques jours avant la sortie, sur iPhone.'
      : `On t’écrit${email ? ` à ${email}` : ''} quelques jours avant la sortie, avec ton lien pour iPhone.`);
  }

  /** L'accueil d'un chauffeur qui a déjà sa clé. */
  function accueilGardee() {
    if (!gardee) return;
    $('jouerMot').textContent = 'bats ton record';
    noter('Ta clé est gardée. On t’écrit avant la sortie.');
  }

  /** Une adresse mal écrite se corrige : le formulaire revient. La clé reste gardée tant que la nouvelle n'est pas partie. */
  function changerAdresse() {
    montrerGain(null, '', true);
    $('erreurCle').textContent = ''; $('garder').classList.remove('invalide'); $('emailCle').removeAttribute('aria-invalid');
    $('gainHaut').textContent = 'Change'; $('gainBas').textContent = 'ton e-mail.';
    $('gainMot').textContent = 'Écris la bonne adresse : c’est là qu’on t’enverra ton lien.';
    ouvrir(gain); $('emailCle').focus();
  }

  brancher($('garder'), $('emailCle'), $('garderBouton'), $('erreurCle'), 'Écris ton e-mail pour garder ta clé.',
    (email) => appeler('garder_acces', { p_email: email, p_source: window.__provenance ?? null }),
    (_, email) => {
      gardee = true;
      try { localStorage.setItem(CLE_GARDEE, '1'); } catch { /* navigation privée */ }
      accueilGardee();
      if (!gain.open) return;   // il est déjà reparti jouer
      montrerGain(null, '', false, email);
      $('gainTitre').focus({ preventScroll: true });
      window.__attente?.feter();
    });

  // Navigateur trop ancien pour la fenêtre de jeu : on garde l'e-mail et la voiture, sans les jeux.
  if (typeof partie.showModal !== 'function') bouton.hidden = true;
  dejaJoue(); accueilGardee();
  bouton.addEventListener('click', () => {
    if (gardee) {
      $('choixTitre').textContent = 'Rejoue, bats ton record';
      $('choixMot').textContent = 'Ta clé est déjà gardée.';
      // Une adresse mal écrite se corrige ici, même des jours plus tard.
      $('sansJouer').textContent = 'Changer mon e-mail';
    }
    ouvrir(choix);
  });
  $('fermer').addEventListener('click', () => choix.close());
  // Toucher la ville, autour de la feuille, la ferme aussi.
  choix.addEventListener('click', (e) => { if (e.target !== choix) return; const r = choix.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom) choix.close(); });
  document.querySelectorAll('[data-jeu]').forEach((b) => b.addEventListener('click', () => jouer(b.dataset.jeu)));
  $('rejouer').addEventListener('click', () => jouer(jeu));
  $('quitter').addEventListener('click', () => partie.close());
  $('sansJouer').addEventListener('click', () => (gardee ? changerAdresse() : gagner(null, '')));
  $('changer').addEventListener('click', changerAdresse);
  $('accueil').addEventListener('click', () => gain.close());
  addEventListener('popstate', () => { for (const f of FENETRES) if (f.open) f.close(); });
  // Bouton « Quitter », touche Échap ou retour du téléphone : tout passe par ici.
  partie.addEventListener('close', () => {
    moteur?.arreter(); moteur = null; window.__attente?.pause(false); dejaJoue();
  });
  // Plus aucune fenêtre ouverte : on retire l'étape ajoutée à l'ouverture (déjà faite si c'est le geste « retour »).
  for (const f of FENETRES) f.addEventListener('close', () => { if (!FENETRES.some((g) => g.open) && history.state?.jeux) history.back(); });
})();
