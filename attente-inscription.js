'use strict';
/**
 * Page d'attente de zonigo.fr : l'e-mail pour être prévenu de la sortie, et les trois mini-jeux (décision W4).
 *
 * - Un seul envoi : l'adresse et la provenance de la visite (TikTok, Instagram…), vers la base de ZoniGo.
 *   La réponse est la même si l'adresse y est déjà, pour ne jamais dire qui est inscrit.
 * - Les jeux viennent de jeux-client.js. Rien n'est envoyé : seul le record reste sur le téléphone.
 */
(() => {
  const $ = (id) => document.getElementById(id);

  // ---------- L'e-mail ----------

  const formulaire = $('inscription'), champ = $('email'), envoyer = $('envoyer'), erreur = $('erreur');
  let inscrit = false;
  const FORME = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const PANNE = 'Ton e-mail n’est pas parti. Vérifie ta connexion et réessaie.';
  // Les refus de la base (inscrire_email_sortie) et ce qu'on en dit.
  const REFUS = {
    EMAIL_INVALIDE: 'Cette adresse a l’air incomplète. Vérifie-la et réessaie.',
    TROP_DE_MONDE: 'Beaucoup de monde s’inscrit en ce moment. Réessaie dans quelques minutes.',
    INSCRIPTIONS_FERMEES: 'Les inscriptions sont en pause. Suis-nous sur TikTok ou Instagram.',
  };
  function refuser(mot, adresse) {
    erreur.textContent = mot;
    formulaire.classList.toggle('invalide', adresse);
    if (adresse) { champ.setAttribute('aria-invalid', 'true'); champ.focus(); }
  }
  champ.addEventListener('input', () => { erreur.textContent = ''; formulaire.classList.remove('invalide'); champ.removeAttribute('aria-invalid'); });

  function remercier() {
    inscrit = true;
    champ.blur();
    formulaire.hidden = true;
    $('merci').hidden = false;
    // Écrit après l'affichage : c'est ce changement que les lecteurs d'écran annoncent.
    $('merci').textContent = 'C’est noté. On t’écrit le jour de la sortie.';
    $('merci').focus({ preventScroll: true });
    window.__attente?.feter();
  }

  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (envoyer.disabled) return;
    const email = champ.value.trim();
    if (!FORME.test(email)) { refuser(email ? REFUS.EMAIL_INVALIDE : 'Écris ton e-mail pour être prévenu.', true); return; }
    if (formulaire.elements.site.value) { remercier(); return; }   // un robot : rien ne part
    envoyer.disabled = true; envoyer.textContent = 'Envoi…'; erreur.textContent = '';
    const arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), 12000);
    try {
      // Clé publique (la même que dans l'app) : ici, elle ne permet que d'appeler inscrire_email_sortie.
      const r = await fetch('https://fmbbmvmkrtfrdrekoggk.supabase.co/rest/v1/rpc/inscrire_email_sortie', {
        method: 'POST', signal: arret.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json', apikey: 'sb_publishable_27v3RvO4sKhNFzQNH4iCvg_hbH0XQIg' },
        body: JSON.stringify({ p_email: email, p_source: window.__provenance ?? null }),
      });
      if (r.ok) { remercier(); return; }
      const code = (await r.json().catch(() => null))?.message;
      refuser(REFUS[code] ?? PANNE, code === 'EMAIL_INVALIDE');
    } catch {
      refuser(PANNE, false);
    } finally {
      clearTimeout(minuteur);
      envoyer.disabled = false; envoyer.textContent = 'Préviens-moi';
    }
  });

  envoyer.disabled = false;   // tout est branché : on peut envoyer

  // ---------- Les jeux ----------

  const JEUX = {
    express: { nom: 'Chauffeur express', regle: 'Glisse pour changer de voie. Prends les clients, évite les travaux.', mot: 'Clients', milieu: 'Temps', bilan: (n) => `${n} ${n > 1 ? 'clients pris' : 'client pris'} en charge` },
    dernier: { nom: 'Dernier client', regle: 'Touche un client avant qu’il parte : la voiture y fonce.', mot: 'Clients', milieu: 'Temps', bilan: (n) => `${n} ${n > 1 ? 'clients pris' : 'client pris'} en charge` },
    creneau: { nom: 'Créneau parfait', regle: 'Touche quand le curseur est dans le vert. Trois ratés, et c’est fini.', mot: 'Garés', milieu: 'Essais', bilan: (n) => `${n} ${n > 1 ? 'créneaux réussis' : 'créneau réussi'}` },
  };
  // Mêmes clés que la page du client : un seul record par jeu et par téléphone.
  const cleRecord = (cle) => `zonigo.jeu.record.${cle}`;
  const lireRecord = (cle) => { try { const n = Number(localStorage.getItem(cleRecord(cle))); return Number.isInteger(n) && n > 0 && n < 1000 ? n : 0; } catch { return 0; } };

  const choix = $('choix'), partie = $('partie'), bouton = $('jouer'), toile = $('jeux'), bilan = $('bilan');
  let moteur = null, jeu = '';

  /** Une seule fenêtre à la fois : le choix du jeu, ou la partie. */
  function ouvrir(fenetre) {
    for (const f of [choix, partie]) if (f !== fenetre && f.open) f.close();
    fenetre.showModal();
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
    bilan.hidden = true;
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
      $('bilanTitre').textContent = JEUX[cle].bilan(score);
      $('bilanMot').textContent = nouveau ? 'Nouveau record !' : '';
      $('prevenir').hidden = inscrit;
      bilan.hidden = false;
      $('bilanTitre').focus({ preventScroll: true });
    }, 700);
  }

  // Navigateur trop ancien pour la fenêtre de jeu : on garde l'e-mail et la voiture, sans les jeux.
  if (typeof partie.showModal !== 'function') bouton.hidden = true;
  dejaJoue();
  bouton.addEventListener('click', () => ouvrir(choix));
  $('fermer').addEventListener('click', () => choix.close());
  // Toucher la ville, autour de la feuille, la ferme aussi.
  choix.addEventListener('click', (e) => { if (e.target !== choix) return; const r = choix.getBoundingClientRect(); if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom) choix.close(); });
  document.querySelectorAll('[data-jeu]').forEach((b) => b.addEventListener('click', () => jouer(b.dataset.jeu)));
  $('rejouer').addEventListener('click', () => jouer(jeu));
  $('quitter').addEventListener('click', () => partie.close());
  $('autreJeu').addEventListener('click', () => ouvrir(choix));
  $('prevenir').addEventListener('click', () => { partie.close(); champ.focus(); });
  addEventListener('popstate', () => { for (const f of [choix, partie]) if (f.open) f.close(); });
  // Bouton « Quitter », touche Échap ou retour du téléphone : tout passe par ici.
  partie.addEventListener('close', () => {
    moteur?.arreter(); moteur = null; window.__attente?.pause(false); dejaJoue();
  });
  // Plus aucune fenêtre ouverte : on retire l'étape ajoutée à l'ouverture (déjà faite si c'est le geste « retour »).
  for (const f of [choix, partie]) f.addEventListener('close', () => { if (!choix.open && !partie.open && history.state?.jeux) history.back(); });
})();
