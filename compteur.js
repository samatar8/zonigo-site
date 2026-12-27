'use strict';
/**
 * Compteur de visites de zonigo.fr, sans cookies (décision du 19/12/2026).
 *
 * À chaque page ouverte, le site ajoute 1 au total du jour, rangé par page et par
 * provenance (TikTok, Instagram…). Rien n'est gardé dans le navigateur (ni cookie, ni
 * stockage) et la base ne garde aucune adresse IP : seulement des totaux.
 * Si le visiteur a demandé « ne pas me suivre » dans son navigateur, rien n'est envoyé.
 */
(() => {
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return;

  // Page : le nom du fichier, « accueil » pour la racine.
  const nom = location.pathname.replace(/^\/+|\.html$|\/+$/g, '') || 'accueil';
  const page = nom === 'index' ? 'accueil' : nom;

  // Provenance, dans l'ordre de fiabilité :
  // 1. le lien porte ?utm_source=tiktok (liens que nous écrivons nous-mêmes) ;
  // 2. le navigateur intégré de l'app (TikTok et Instagram n'envoient souvent pas d'adresse d'origine) ;
  // 3. l'adresse du site d'où vient le visiteur.
  const utm = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase();
  const ua = navigator.userAgent;
  let hote = '';
  try { hote = document.referrer ? new URL(document.referrer).hostname : ''; } catch { hote = ''; }
  let source = 'direct';
  if (/tiktok/.test(utm) || /BytedanceWebview|musical_ly|TikTok/i.test(ua) || /tiktok\.com$/.test(hote)) source = 'tiktok';
  else if (/instagram/.test(utm) || /Instagram/.test(ua) || /instagram\.com$/.test(hote)) source = 'instagram';
  else if (/facebook/.test(utm) || /FBAN|FBAV/.test(ua) || /facebook\.com$|fb\.me$/.test(hote)) source = 'facebook';
  else if (/whatsapp/.test(utm) || /WhatsApp/i.test(ua) || /whatsapp\.com$|wa\.me$/.test(hote)) source = 'whatsapp';
  else if (/google\./.test(hote)) source = 'google';
  else if (hote === location.hostname) source = 'direct';
  else if (hote) source = 'autre-site';

  // Lue par le formulaire de la page d'attente : d'où viennent les inscrits (liste fermée, rien de personnel).
  window.__provenance = source;

  // Clé publique (la même que dans l'app et le back office) : elle ne permet que d'appeler compter_visite.
  fetch('https://fmbbmvmkrtfrdrekoggk.supabase.co/rest/v1/rpc/compter_visite', {
    method: 'POST',
    keepalive: true,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json', apikey: 'sb_publishable_27v3RvO4sKhNFzQNH4iCvg_hbH0XQIg' },
    body: JSON.stringify({ p_page: page, p_source: source }),
  }).catch(() => {});
})();
