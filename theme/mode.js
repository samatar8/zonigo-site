'use strict';
// Clair ou sombre : comme l'appareil. Lu avant l'affichage pour éviter un éclair blanc.
{
  const sombre = matchMedia('(prefers-color-scheme: dark)');
  const appliquer = () => document.documentElement.classList.toggle('dark', sombre.matches);
  sombre.addEventListener('change', appliquer);
  appliquer();
}
