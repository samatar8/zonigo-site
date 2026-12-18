// Animations de la page d'accueil zonigo.fr (version du 18/12/2026).
// Bibliothèque : GSAP (gsap.com), avec ScrollTrigger (animation pilotée par le défilement),
// SplitText (découpe un texte en lettres ou en mots) et DrawSVG (trace un trait petit à petit).
// Les fichiers sont copiés dans /theme/gsap : rien n'est chargé depuis un autre site.
// Si le téléphone demande « réduire les animations », rien ne bouge et la page reste une page normale.
(function () {
  if (!window.gsap || !window.ScrollTrigger) return; // bibliothèque absente : page normale
  gsap.registerPlugin(ScrollTrigger, SplitText, DrawSVGPlugin);
  // Sur iPhone, la barre d'adresse de Safari qui apparaît et disparaît ne doit pas tout recalculer.
  ScrollTrigger.config({ ignoreMobileResize: true });

  var mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', function () {
    document.documentElement.classList.add('anime');

    haut();
    visite();
    reseau();
    surveille();
    questions();
    flou();
    arrivee();
    reflets();

    // Quand on enlève les animations (réglage changé), on retire aussi la mise en page animée.
    return function () { document.documentElement.classList.remove('anime'); };
  });

  // ---------- Haut de page : le plan de Paris se dessine, le titre monte mot par mot ----------
  function haut() {
    var titre = SplitText.create('#titre', { type: 'words', mask: 'words' }); // mot par mot : découper en lettres casse l'espacement des virgules et des points
    var tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('.plan .rue', { drawSVG: '0%', duration: 1.6, ease: 'power2.inOut' }, 0)
      .from('.plan .seine', { drawSVG: '0%', duration: 1.8, ease: 'power2.inOut' }, 0.2)
      .from('.entete', { y: -20, autoAlpha: 0, duration: 0.6 }, 0.1)
      .from(titre.words, { yPercent: 110, duration: 0.8, stagger: 0.09 }, 0.2)
      .from('#installer .bouton', { scale: 0.6, autoAlpha: 0, duration: 0.8, ease: 'back.out(2.2)' }, 0.8)
      .from('.haut .test', { y: 14, autoAlpha: 0, duration: 0.6 }, 1.05)
      .from('.telephone .ecran', { autoAlpha: 0, scale: 0.9, duration: 1, ease: 'power3.out' }, 0.5)
      .from('.decouvrir', { autoAlpha: 0, duration: 0.6 }, 1.4);

    // Les deux zones « respirent » sur le plan, comme sur la carte de l'app
    gsap.to('.plan .halo', { scale: 2.4, opacity: 0, transformOrigin: '50% 50%', duration: 2.4, ease: 'sine.out', repeat: -1, stagger: 1.2 });
    // La flèche « Découvre l'app » fait signe de descendre
    gsap.to('.decouvrir svg', { y: 7, duration: 0.8, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    // Le plan s'éloigne doucement quand on descend
    gsap.to('.plan', { yPercent: 18, scale: 1.08, ease: 'none', scrollTrigger: { trigger: '#haut', start: 'top top', end: 'bottom top', scrub: true } });
  }

  // ---------- Visite : téléphone fixé, captures qui se remplacent après un « appui » ----------
  function visite() {
    var scene = document.querySelector('.scene');
    var ecrans = gsap.utils.toArray('.ecran img');
    var textes = gsap.utils.toArray('.etapes li');
    var appui = document.querySelector('.appui');
    var n = ecrans.length;

    // Les arrêts de la route, un par fonction, posés à intervalles réguliers
    var route = document.querySelector('.route');
    var arrets = [];
    for (var i = 0; i < n; i++) {
      var a = document.createElement('span');
      a.className = 'arret-route';
      a.setAttribute('aria-hidden', 'true');
      scene.appendChild(a);
      arrets.push(a);
    }
    function placerArrets() {
      var r = route.getBoundingClientRect();
      var h = r.height;
      var haut0 = r.top - scene.getBoundingClientRect().top; // un SVG n'a pas d'offsetTop
      arrets.forEach(function (a, i) { a.style.top = (haut0 + h * (i + 0.5) / n) + 'px'; });
    }
    placerArrets();
    ScrollTrigger.addEventListener('refreshInit', placerArrets);

    // Où le doigt « appuie » sur chaque écran pour passer au suivant (en % de l'écran)
    var appuis = [
      { x: 38, y: 76 },  // carte → bouton ZoniGo IA
      { x: 45, y: 67 },  // conseil → Accor Arena
      { x: 14, y: 3.6 }, // fiche → « Carte » (retour)
      { x: 73, y: 88 }   // carte avec alerte → onglet Collègues
    ];
    // Façon dont chaque nouvel écran arrive, comme dans l'app (t = moment dans le déroulé)
    var transitions = [
      null,
      function (t) { // ZoniGo IA : le panneau se dévoile depuis le bas
        tl.fromTo(ecrans[1], { autoAlpha: 1, clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5 }, t);
      },
      function (t) { // la fiche pousse depuis la droite
        tl.fromTo(ecrans[2], { autoAlpha: 1, xPercent: 100 }, { xPercent: 0, duration: 0.5 }, t)
          .to(ecrans[1], { xPercent: -25, duration: 0.5 }, t);
      },
      function (t) { // retour : la fiche repart à droite et découvre la carte (avec l'alerte)
        tl.set(ecrans[3], { autoAlpha: 1, zIndex: 0 }, t)
          .set(ecrans[2], { zIndex: 1 }, t)
          .to(ecrans[2], { xPercent: 100, duration: 0.5 }, t);
      },
      function (t) { // changement d'onglet : simple fondu
        tl.fromTo(ecrans[4], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, t);
      }
    ];

    gsap.set(ecrans.slice(1), { autoAlpha: 0 });
    gsap.set(textes.slice(1), { autoAlpha: 0, y: 40 });
    gsap.set('.route-faite', { drawSVG: '0% 0%' });

    // Voyage du téléphone : au chargement il est posé (de travers) à la place du petit téléphone du haut,
    // puis il glisse, grandit et se redresse jusqu'à sa place dans la visite, au rythme du doigt.
    var tel = document.querySelector('.telephone');
    var place = document.querySelector('.tel-place');
    var depart = document.querySelector('.hero-tel');
    function centre(el) { var r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 + window.scrollY }; }
    gsap.fromTo(tel, {
      x: function () { return centre(depart).x - centre(place).x; },
      y: function () { return centre(depart).y - centre(place).y; },
      scale: function () { return depart.offsetHeight / tel.offsetHeight; },
      rotation: -4
    }, {
      x: 0, y: 0, scale: 1, rotation: 0, ease: 'power1.inOut', immediateRender: true,
      scrollTrigger: { trigger: '#haut', start: 'top top', endTrigger: '.scene', end: 'top top', scrub: true, invalidateOnRefresh: true }
    });

    var tl = gsap.timeline({
      defaults: { ease: 'power2.inOut' },
      scrollTrigger: { trigger: '.scene', start: 'top top', end: '+=' + (n * 110 + 240) + '%', pin: true, scrub: 0.7, anticipatePin: 1 },
      onUpdate: majArrets
    });
    // Prologue : « Tu vas où ? » s'allume mot par mot sur le téléphone assombri,
    // puis la réponse, puis « Ce que tu as dans l'app », et le téléphone se rallume.
    var phrase = SplitText.create('#phrase', { type: 'words' });
    gsap.set(['.prologue .reponse', '.prologue .titre-visite'], { autoAlpha: 0, y: 30 });
    gsap.set('#phrase', { autoAlpha: 0 }); // caché pendant que le téléphone arrive du haut
    gsap.set(textes[0], { autoAlpha: 0, y: 40 });
    gsap.set('.route, .arret-route', { autoAlpha: 0 });
    tl.to('.ecran', { opacity: 0.22, duration: 0.3 }, 0)
      .to('#phrase', { autoAlpha: 1, duration: 0.2 }, 0)
      .fromTo(phrase.words, { opacity: 0.14 }, { opacity: 1, stagger: 0.12, duration: 0.3, ease: 'none' }, 0.1)
      .to('#phrase', { autoAlpha: 0, y: -40, duration: 0.35 }, '+=0.4')
      .to('.prologue .reponse', { autoAlpha: 1, y: 0, duration: 0.35 }, '<0.15')
      .to('.prologue .reponse', { autoAlpha: 0, y: -40, duration: 0.35 }, '+=0.5')
      .to('.prologue .titre-visite', { autoAlpha: 1, y: 0, duration: 0.35 }, '<0.15')
      .to('.prologue .titre-visite', { autoAlpha: 0, y: -40, duration: 0.35 }, '+=0.5')
      .to('.ecran', { opacity: 1, duration: 0.4 }, '<')
      .to('.route, .arret-route', { autoAlpha: 1, duration: 0.3 }, '<')
      .to(textes[0], { autoAlpha: 1, y: 0, duration: 0.35 }, '<0.1');
    var P = tl.duration(); // fin du prologue
    var moments = [P + 0.38]; // moment où chaque arrêt s'allume dans le déroulé
    tl.to('.route-faite', { drawSVG: '0% ' + (50 / n) + '%', duration: 0.4 }, P);
    tl.to({}, { duration: 0.05 }, P + 1.35);

    for (var k = 1; k < n; k++) {
      var p = appuis[k - 1];
      var t = tl.duration();
      // 1. le doigt appuie
      tl.set(appui, { left: p.x + '%', top: p.y + '%' }, t)
        .fromTo(appui, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.18, ease: 'power1.out' }, t)
        .to(appui, { scale: 1.7, opacity: 0, duration: 0.3, ease: 'power1.out' }, t + 0.18);
      // 2. l'écran suivant arrive, l'ancien s'efface
      transitions[k](t + 0.3);
      // 3. le texte change, la route avance jusqu'à l'arrêt suivant
      tl.to(textes[k - 1], { autoAlpha: 0, y: -40, duration: 0.35 }, t + 0.3)
        .to(textes[k], { autoAlpha: 1, y: 0, duration: 0.4 }, t + 0.55)
        .to('.route-faite', { drawSVG: '0% ' + ((k + 0.5) * 100 / n) + '%', duration: 0.6 }, t + 0.3);
      moments.push(t + 0.88);
      tl.to({}, { duration: 0.05 }, t + 2.25); // temps de lecture avant l'appui suivant
    }
    tl.to('.route-faite', { drawSVG: '0% 100%', duration: 0.4 });

    // Allume les arrêts déjà atteints (et les éteint quand on remonte)
    function majArrets() {
      var maintenant = tl.time();
      arrets.forEach(function (a, i) { a.classList.toggle('allume', maintenant >= moments[i]); });
    }
  }

  // ---------- Effet de réseau : les chauffeurs apparaissent, un signal pulse, les votes arrivent ----------
  function reseau() {
    var tl = gsap.timeline({ scrollTrigger: { trigger: '.reseau', start: 'top 75%', end: 'center 40%', scrub: true } });
    tl.from('.reseau .chauffeurs circle', { scale: 0, transformOrigin: '50% 50%', stagger: 0.08, ease: 'back.out(3)' }, 0)
      .from('.reseau .signal', { scale: 0, transformOrigin: '190px 120px', ease: 'back.out(2)' }, 0.5)
      .from('.reseau .votes path', { drawSVG: '0%', stagger: 0.15 }, 0.8);
    gsap.fromTo('.reseau .onde', { scale: 0.3, opacity: 0.9 }, { scale: 2, opacity: 0, transformOrigin: '50% 50%', duration: 1.8, ease: 'sine.out', repeat: -1 });
    gsap.from('.reseau h2, .reseau p', { y: 30, autoAlpha: 0, stagger: 0.12, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: '.reseau', start: 'top 75%' } });
  }

  // ---------- Questions : elles arrivent une à une, et la réponse se déplie quand on l'ouvre ----------
  function questions() {
    gsap.from('.faq h2, .faq details', { y: 30, autoAlpha: 0, stagger: 0.07, duration: 0.6, ease: 'power3.out', scrollTrigger: { trigger: '.faq', start: 'top 80%' } });
    document.querySelectorAll('.faq details').forEach(function (d) {
      d.addEventListener('toggle', function () {
        if (d.open) gsap.from(d.querySelector('p'), { height: 0, autoAlpha: 0, y: -8, duration: 0.35, ease: 'power2.out', clearProps: 'height' });
      });
    });
  }

  // ---------- Les pastilles de ce que l'app surveille arrivent une à une ----------
  function surveille() {
    gsap.from('.pastilles li', {
      y: 50, scale: 0.92, autoAlpha: 0, duration: 0.7, ease: 'back.out(1.6)', stagger: 0.09,
      scrollTrigger: { trigger: '.pastilles', start: 'top 85%' }
    });
    gsap.from('.pastilles svg > *', {
      drawSVG: '0%', duration: 1, ease: 'power2.out', stagger: 0.05,
      scrollTrigger: { trigger: '.pastilles', start: 'top 80%' }
    });
  }

  // ---------- Position floue, en trois temps : toi (au mètre), tes collègues (~1 km), hors ligne ----------
  function flou() {
    var temps = gsap.utils.toArray('.flou-temps li');
    gsap.set(temps.slice(1), { autoAlpha: 0, y: 30 });
    gsap.set('.flou .zone', { autoAlpha: 0, scale: 0.3, transformOrigin: '166px 150px' });
    gsap.set('.flou .regle', { autoAlpha: 0 });
    // Ton icône « respire » comme sur la carte de l'app
    gsap.fromTo('.flou .moi-onde', { scale: 1, opacity: 0.8 }, { scale: 2.2, opacity: 0, transformOrigin: '148px 168px', duration: 1.6, repeat: -1, ease: 'sine.out' });

    var tl = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: '.flou', start: 'top top', end: 'bottom bottom', scrub: 0.6 } });
    tl.from('.flou-dessin', { y: 40, autoAlpha: 0, duration: 0.4 }, 0)
      .to({}, { duration: 0.5 })
      // 2. ce que voient tes collègues : l'icône se fond dans une grande zone floue
      .to('.flou .moi', { autoAlpha: 0, scale: 0.4, transformOrigin: '148px 168px', duration: 0.5 }, 0.9)
      .to('.flou .zone', { autoAlpha: 1, scale: 1, duration: 0.6 }, 0.9)
      .from('.flou .zone-bord', { rotation: -120, transformOrigin: '166px 150px', duration: 0.6 }, 0.9) // pas de DrawSVG ici : il effacerait les pointillés
      .to('.flou .regle', { autoAlpha: 1, duration: 0.3 }, 1.4)
      .from('.flou .regle path', { drawSVG: '50% 50%', duration: 0.4 }, 1.4)
      .to(temps[0], { autoAlpha: 0, y: -30, duration: 0.3 }, 0.9)
      .to(temps[1], { autoAlpha: 1, y: 0, duration: 0.3 }, 1.1)
      .to({}, { duration: 0.6 })
      // 3. hors ligne : l'interrupteur se coupe, la zone disparaît
      .to('.flou .rond', { left: '0.2rem', duration: 0.25 }, 2.4)
      .to('.flou .bascule', { backgroundColor: '#3A4366', duration: 0.25 }, 2.4)
      .to('.flou .etat-on', { autoAlpha: 0, duration: 0.15 }, 2.4)
      .fromTo('.flou .etat-off', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.15 }, 2.5)
      .to('.flou .zone', { autoAlpha: 0, scale: 0.6, duration: 0.5 }, 2.6)
      .to(temps[1], { autoAlpha: 0, y: -30, duration: 0.3 }, 2.5)
      .to(temps[2], { autoAlpha: 1, y: 0, duration: 0.3 }, 2.7)
      .to({}, { duration: 0.5 });
  }

  // ---------- Fin du trajet : la route descend jusqu'au bouton ----------
  function arrivee() {
    gsap.from('.route-fin path', { drawSVG: '0%', ease: 'none', scrollTrigger: { trigger: '.arrivee', start: 'top 85%', end: 'top 40%', scrub: true } });
    var tl = gsap.timeline({ scrollTrigger: { trigger: '.arrivee h2', start: 'top 80%' } });
    tl.from('.arrivee h2', { y: 30, autoAlpha: 0, duration: 0.7, ease: 'power3.out' })
      .from('.arrivee .bouton', { scale: 0.5, autoAlpha: 0, duration: 0.9, ease: 'elastic.out(1, 0.5)' }, '-=0.3')
      .from('.arrivee .test', { autoAlpha: 0, duration: 0.5 }, '-=0.5');
    // Les étapes d'installation, une à une
    gsap.from('#deroule h2, #deroule li', { x: -24, autoAlpha: 0, duration: 0.6, stagger: 0.12, ease: 'power3.out', scrollTrigger: { trigger: '#deroule', start: 'top 80%' } });
  }

  // ---------- Un reflet passe sur les boutons jaunes de temps en temps ----------
  function reflets() {
    document.querySelectorAll('.bouton.lien-test').forEach(function (b, i) {
      var r = document.createElement('span');
      r.className = 'reflet';
      r.setAttribute('aria-hidden', 'true');
      b.appendChild(r);
      gsap.to(r, { xPercent: 240, duration: 1.1, ease: 'power2.inOut', repeat: -1, repeatDelay: 3.2, delay: 2 + i });
    });
  }
})();
