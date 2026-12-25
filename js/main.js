/* ==========================================================
   San Daniele Comboni · scroll timeline (GSAP + ScrollTrigger)
   ========================================================== */

(() => {
  gsap.registerPlugin(ScrollTrigger);

  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Con "riduci movimento" mostriamo tutto subito, con la linea già piena.
  if (reduceMotion) {
    gsap.set('.line__fill', { height: '100%' });
    $('.hud').classList.add('is-on');
    $$('.event__dot, .journey__dot').forEach(d => d.classList.add('is-passed'));
    return;
  }

  /* ---------------------------------------------------------
     Percorsi sulle mappe: curva morbida + linea che si disegna
  --------------------------------------------------------- */

  // da "x,y x,y x,y" a una curva Catmull-Rom
  function smoothPath(pts, k = 1 / 6) {
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ` C${p1[0] + (p2[0] - p0[0]) * k} ${p1[1] + (p2[1] - p0[1]) * k},` +
           `${p2[0] - (p3[0] - p1[0]) * k} ${p2[1] - (p3[1] - p1[1]) * k},${p2[0]} ${p2[1]}`;
    }
    return d;
  }

  // restituisce una timeline: la linea si disegna e ogni numero compare quando la linea lo raggiunge
  function buildRoute(map, duration = 3.5) {
    const svg  = $('.route-layer', map);
    const path = svg && $('.route', svg);
    if (!path) return null;

    const pts = path.dataset.points.trim().split(/\s+/).map(s => s.split(',').map(Number));
    path.setAttribute('d', smoothPath(pts));
    const len = path.getTotalLength();
    gsap.set(path, { strokeDasharray: len, strokeDashoffset: len, opacity: 0 });

    const pins = $$('.pin', svg).map(g => {
      const x = +g.dataset.x, y = +g.dataset.y;
      g.setAttribute('transform', `translate(${x} ${y})`);
      const inner = $('.pin__inner', g);
      gsap.set(inner, { scale: 0, transformOrigin: '50% 50%' });

      // punto del percorso più vicino al numero (0 = partenza, 1 = arrivo); si può forzare con data-at
      let at = 0, best = Infinity;
      for (let i = 0; i <= 400; i++) {
        const p = path.getPointAtLength(len * i / 400);
        const dist = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (dist < best) { best = dist; at = i / 400; }
      }
      if (g.dataset.at !== undefined) at = +g.dataset.at;
      return { inner, at };
    });

    const tl = gsap.timeline();
    tl.set(path, { opacity: 1 }, 0)
      .to(path, { strokeDashoffset: 0, duration, ease: 'power1.inOut' }, 0);
    pins.forEach(p => tl.to(p.inner, { scale: 1, duration: 0.45, ease: 'back.out(3)' },
                            Math.max(0, p.at * duration - 0.15)));
    return tl;
  }

  /* ---------------------------------------------------------
     1. Intro (al caricamento)
  --------------------------------------------------------- */
  const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
  intro
    .from('.hero__title span', { yPercent: 40, opacity: 0, duration: 1.1, stagger: 0.18 })
    .from('.hero__sub',  { x: -50, opacity: 0, duration: 1.1 }, '-=0.5')
    .from('.hero__hint', { opacity: 0, duration: 0.8 }, '-=0.3');

  gsap.to('.hero__inner', {
    yPercent: -18,
    opacity: 0,
    ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom 20%', scrub: true }
  });

  /* ---------------------------------------------------------
     2. La linea arancione che si riempie con lo scroll
  --------------------------------------------------------- */
  gsap.to('.line__fill', {
    height: '100%',
    ease: 'none',
    scrollTrigger: {
      trigger: '#timeline',
      start: 'top 55%',
      end: 'bottom 55%',
      scrub: 0.4
    }
  });

  /* ---------------------------------------------------------
     3. HUD: l'anno si aggiorna mentre si scorre
  --------------------------------------------------------- */
  const hudYear = $('#hudYear');
  let currentYear = null;
  let hudTl = null;

  function setYear(year) {
    if (year === currentYear) return;
    const dir = currentYear === null || year > currentYear ? 1 : -1;
    currentYear = year;
    if (hudTl) hudTl.kill();
    hudTl = gsap.timeline()
      .to(hudYear, { yPercent: -70 * dir, opacity: 0, duration: 0.15, ease: 'power2.in' })
      .add(() => { hudYear.textContent = year; })
      .fromTo(hudYear,
        { yPercent: 70 * dir, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.3, ease: 'power2.out' });
  }

  ScrollTrigger.create({
    trigger: '#timeline',
    start: 'top 80%',
    onToggle: self => $('.hud').classList.toggle('is-on', self.isActive)
  });

  $$('[data-year]').forEach(el => {
    ScrollTrigger.create({
      trigger: el,
      start: 'top 55%',
      end: 'bottom 55%',
      onToggle: self => { if (self.isActive) setYear(+el.dataset.year); }
    });
  });

  /* ---------------------------------------------------------
     4. Punti sulla linea: diventano arancioni quando "passati"
  --------------------------------------------------------- */
  $$('.event, .journey').forEach(el => {
    const dot = $('.event__dot, .journey__dot', el);
    ScrollTrigger.create({
      trigger: el,
      start: 'top 55%',
      onEnter:     () => dot.classList.add('is-passed'),
      onLeaveBack: () => dot.classList.remove('is-passed')
    });
  });

  /* ---------------------------------------------------------
     5. Animazioni degli elementi (desktop / mobile)
  --------------------------------------------------------- */
  const mm = gsap.matchMedia();

  mm.add({ desktop: '(min-width: 860px)', mobile: '(max-width: 859px)' }, ctx => {
    const { desktop } = ctx.conditions;

    /* --- Eventi --- */
    $$('.event').forEach(ev => {
      const left  = ev.classList.contains('event--left');
      const dx    = desktop ? (left ? -70 : 70) : 40;
      const dot   = $('.event__dot', ev);
      const date  = $('.date', ev);
      const texts = $$('.lead, .more', ev);
      const figs  = $$('.fig', ev);

      const tl = gsap.timeline({
        scrollTrigger: { trigger: ev, start: 'top 78%', toggleActions: 'play none none reverse' }
      });

      tl.from(dot,  { scale: 0, duration: 0.55, ease: 'back.out(2.6)' })
        .from(date, { x: dx, opacity: 0, duration: 0.8, ease: 'power3.out' }, '-=0.25')
        .from(texts, { y: 24, opacity: 0, duration: 0.7, stagger: 0.14, ease: 'power2.out' }, '-=0.5');

      figs.forEach((fig, i) => {
        const img = $('img', fig);
        const circle = fig.classList.contains('fig--circle');
        tl.fromTo(fig,
            { clipPath: circle ? 'circle(0% at 50% 50%)' : 'inset(0 0 100% 0)' },
            { clipPath: circle ? 'circle(75% at 50% 50%)' : 'inset(0 0 0% 0)', duration: 1, ease: 'power3.inOut' },
            0.35 + i * 0.2)
          .from(img, { scale: 1.35, duration: 1.4, ease: 'power2.out' }, '<');
      });
    });

    /* --- Viaggi --- */
    $$('.journey').forEach(j => {
      const dot   = $('.journey__dot', j);
      const card  = $('.journey__card', j);
      const head  = $$('.journey__head > *', j);
      const map   = $('.journey__map', j);
      const img   = map && $('img', map);
      const note  = $('.note', j);
      const stops = $$('.stops li', j);
      const nums  = $$('.stops b', j);
      const wide  = $('.fig--wide', j);

      // lo zoom lento della mappa segue lo scroll: serve un involucro dedicato
      // (zoom = scroll, inner = entrata; dentro ci sono immagine e svg dei percorsi)
      let zoom = null, inner = null;
      if (map) {
        zoom = $('.zoom', map);
        if (!zoom) {
          zoom  = document.createElement('div'); zoom.className  = 'zoom';
          inner = document.createElement('div'); inner.className = 'zoom__inner';
          inner.append(...map.childNodes);
          zoom.appendChild(inner);
          map.appendChild(zoom);
        }
        inner = $('.zoom__inner', map);
      }

      const tl = gsap.timeline({
        scrollTrigger: { trigger: j, start: 'top 75%', toggleActions: 'play none none reverse' }
      });

      tl.from(dot,  { scale: 0, duration: 0.5, ease: 'back.out(2.6)' })
        .from(card, { y: 70, opacity: 0, duration: 0.9, ease: 'power3.out' }, '-=0.2')
        .from(head, { y: 22, opacity: 0, duration: 0.7, stagger: 0.12, ease: 'power2.out' }, '-=0.55');

      if (map) {
        tl.fromTo(map,
            { clipPath: 'inset(0 100% 0 0)' },
            { clipPath: 'inset(0 0% 0 0)', duration: 1.3, ease: 'power3.inOut' }, '-=0.4')
          .from(inner, { scale: 1.4, duration: 1.8, ease: 'power2.out' }, '<')
          .addLabel('mapDone', '-=0.7');

        gsap.to(zoom, {
          scale: 1.1,
          ease: 'none',
          scrollTrigger: { trigger: j, start: 'top bottom', end: 'bottom top', scrub: true }
        });
      }

      if (note) tl.from(note, { x: desktop ? 50 : 0, y: desktop ? 0 : 24, opacity: 0, duration: 0.8, ease: 'power3.out' }, map ? '-=1.1' : '-=0.3');

      if (stops.length) {
        tl.from(stops, { x: -30, opacity: 0, duration: 0.55, stagger: 0.2, ease: 'power2.out' }, '-=0.4')
          .from(nums,  { scale: 0, duration: 0.45, stagger: 0.2, ease: 'back.out(3)' }, '<');
      }

      if (wide) {
        tl.from(wide, { y: 40, opacity: 0, duration: 0.9, ease: 'power3.out' }, '-=0.3');
      }

      // il percorso parte appena la mappa è visibile
      const route = map && buildRoute(map);
      if (route) tl.add(route, 'mapDone');
    });

    /* --- Capitoli --- */
    $$('.chapter').forEach(ch => {
      const title = $('h2', ch);
      const fig   = $('.fig', ch);

      gsap.from(title, {
        y: 60, opacity: 0, scale: 0.94, duration: 1.1, ease: 'power3.out',
        scrollTrigger: { trigger: ch, start: 'top 75%', toggleActions: 'play none none reverse' }
      });

      if (fig) {
        gsap.fromTo(fig,
          { clipPath: 'inset(100% 0 0 0)' },
          {
            clipPath: 'inset(0% 0 0 0)', duration: 1.3, ease: 'power3.inOut',
            scrollTrigger: { trigger: fig, start: 'top 85%', toggleActions: 'play none none reverse' }
          });
        gsap.from($('img', fig), {
          scale: 1.3, duration: 1.8, ease: 'power2.out',
          scrollTrigger: { trigger: fig, start: 'top 85%', toggleActions: 'play none none reverse' }
        });
      }
    });

    /* --- Immagini illustrative --- */
    $$('.interlude .fig').forEach(fig => {
      const trigger = { trigger: fig, start: 'top 82%', toggleActions: 'play none none reverse' };
      gsap.fromTo(fig,
        { clipPath: 'inset(50% 0 50% 0)' },
        { clipPath: 'inset(0% 0 0% 0)', duration: 1.2, ease: 'power3.inOut', scrollTrigger: trigger });
      gsap.from($('img', fig), { scale: 1.3, duration: 1.8, ease: 'power2.out', scrollTrigger: trigger });
    });

    /* --- Finale --- */
    const finaleFig = $('.finale .fig');
    if (finaleFig) {
      gsap.from(finaleFig, {
        scale: 0.6, opacity: 0, duration: 1.4, ease: 'power3.out',
        scrollTrigger: { trigger: '.finale', start: 'top 70%', toggleActions: 'play none none reverse' }
      });
    }
  });

  /* ---------------------------------------------------------
     6. Citazioni: le parole salgono una dopo l'altra
  --------------------------------------------------------- */
  $$('.quote p').forEach(p => {
    const words = p.textContent.trim().split(/\s+/);
    p.setAttribute('aria-label', p.textContent.trim());
    p.innerHTML = words.map(w => `<span class="w" aria-hidden="true"><span>${w}</span></span>`).join(' ');

    gsap.from($$('.w > span', p), {
      yPercent: 115,
      opacity: 0,
      duration: 1,
      stagger: 0.09,
      ease: 'power4.out',
      scrollTrigger: { trigger: p, start: 'top 80%', toggleActions: 'play none none reverse' }
    });
  });

  /* ---------------------------------------------------------
     7. Ricalcola le posizioni quando le immagini sono caricate
  --------------------------------------------------------- */
  window.addEventListener('load', () => ScrollTrigger.refresh());

  /* ---------------------------------------------------------
     8. Aiuto per posizionare i numeri: apri index.html#coords,
        ricarica, clicca sulla mappa e leggi x,y nella console
  --------------------------------------------------------- */
  if (location.hash === '#coords') {
    $$('.journey__map').forEach(map => {
      const svg = $('.route-layer', map);
      if (!svg) return;
      map.style.cursor = 'crosshair';
      map.addEventListener('click', e => {
        const pt = svg.createSVGPoint();
        pt.x = e.clientX; pt.y = e.clientY;
        const p = pt.matrixTransform(svg.getScreenCTM().inverse());
        console.log(`${Math.round(p.x)},${Math.round(p.y)}`);
      });
    });
  }
})();
