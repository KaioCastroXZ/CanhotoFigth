(() => {
  'use strict';

  const WA_BASE = 'https://wa.me/5562991273271?text=';
  const WA_DEFAULT = WA_BASE + 'Ol%C3%A1!%20Vim%20pelo%20site%20e%20quero%20agendar%20minha%20aula%20experimental%20gr%C3%A1tis.';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const mq = (q) => window.matchMedia(q);

  /* ---------- WhatsApp links ---------- */
  $$('[data-wa]').forEach((a) => {
    a.href = WA_DEFAULT;
    a.target = '_blank';
    a.rel = 'noopener';
  });

  /* ---------- Menu ---------- */
  const menu = $('#menu');
  const menuBtn = $('.menu-btn');
  const setMenu = (open) => {
    menu.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  };
  menuBtn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  $$('a', menu).forEach((a) => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
  });

  /* ---------- Topbar e botão flutuante ---------- */
  const topbar = $('.topbar');
  const waFloat = $('.wa-float');
  const hero = $('.hero');
  const onScrollUi = () => {
    const y = window.scrollY;
    topbar.classList.toggle('solid', y > 40);
    const heroEnd = hero.offsetTop + hero.offsetHeight - window.innerHeight * 0.5;
    waFloat.classList.toggle('show', y > heroEnd);
  };
  window.addEventListener('scroll', onScrollUi, { passive: true });
  window.addEventListener('resize', onScrollUi);
  onScrollUi();

  /* ---------- Hero ---------- */
  const video = $('.hero-video');
  const caps = $$('.cap', hero);
  const bar = $('.hero-progress span');
  const reduced = mq('(prefers-reduced-motion: reduce)').matches;
  const portrait = mq('(orientation: portrait) and (max-width: 1024px)').matches;
  const SRC = portrait ? 'assets/tour-vert.mp4' : 'assets/tour-1080.mp4';
  const SRC_LEVE = portrait ? 'assets/tour-vert-media.mp4' : 'assets/tour-media.mp4';
  const chapters = $$('.hero-chapters li');

  const setCap = (cap, on) => {
    cap.classList.toggle('on', on);
    cap.setAttribute('aria-hidden', String(!on));
    $$('a, button', cap).forEach((el) => {
      if (on) el.removeAttribute('tabindex'); else el.setAttribute('tabindex', '-1');
    });
  };

  if (reduced) {
    hero.classList.add('static');
    caps.forEach((c) => setCap(c, c.classList.contains('cap-1')));
  } else {
    initScrub();
  }

  function initScrub() {
    const K = portrait ? 0.2 : 0.14;
    let duration = 0;
    let target = 0;
    let shown = 0;
    let last = performance.now();
    const capState = new Map();

    caps.forEach((c) => { const on = c.hasAttribute('data-first'); setCap(c, on); capState.set(c, on); });
    hero.classList.add('loading');

    // Duas camadas do mesmo voo: a leve (720p, já nítida) responde ao scroll quase de
    // imediato, baixando só o trecho em uso, e a versão em alta entra por cima, no mesmo
    // ponto, quando termina de baixar.
    const leveEl = document.createElement('video');
    leveEl.className = 'hero-video hero-video-leve';
    leveEl.muted = true;
    leveEl.playsInline = true;
    leveEl.setAttribute('playsinline', '');
    leveEl.setAttribute('aria-hidden', 'true');
    video.before(leveEl);

    let leve = createLayer(leveEl);
    const alta = createLayer(video);

    function createLayer(el) {
      let busy = false;
      let pending = null;
      const layer = {
        el,
        ok: false,
        seek(t) {
          if (!layer.ok) return;
          const clamped = Math.min(Math.max(t, 0), Math.max((el.duration || 42) - 0.05, 0));
          if (busy) { pending = clamped; return; }
          if (Math.abs(el.currentTime - clamped) < 0.01) return;
          busy = true;
          el.currentTime = clamped;
        },
      };
      el.addEventListener('seeked', () => {
        busy = false;
        if (pending !== null) { const t = pending; pending = null; layer.seek(t); }
      });
      return layer;
    }

    const activate = (layer) => {
      layer.ok = true;
      hero.classList.remove('loading');
      if (!duration) {
        duration = layer.el.duration || 42;
        readScroll();
        shown = target;
      }
      layer.seek(shown);
    };

    /* Versão leve: toca direto do servidor, sem esperar o arquivo inteiro */
    let altaStarted = false;
    const startAlta = () => {
      if (altaStarted) return;
      altaStarted = true;
      clearTimeout(altaTimer);
      loadAlta();
    };
    const altaTimer = setTimeout(startAlta, 5000);

    leveEl.addEventListener('loadeddata', () => { if (leve && !alta.ok) activate(leve); }, { once: true });
    leveEl.addEventListener('progress', () => {
      let total = 0;
      for (let i = 0; i < leveEl.buffered.length; i++) total += leveEl.buffered.end(i) - leveEl.buffered.start(i);
      if (leveEl.duration && total >= leveEl.duration - 0.5) startAlta();
    });
    leveEl.addEventListener('error', startAlta);
    // quem já baixou a alta nesta visita recarrega a página com ela vindo do cache
    try { if (sessionStorage.getItem('tour-alta') === SRC) startAlta(); } catch (e) { /* sem armazenamento */ }
    leveEl.preload = 'auto';
    leveEl.src = SRC_LEVE;
    leveEl.load();
    // iPhone só carrega os quadros depois de um play; sem som, ele é permitido
    const wake = () => {
      if (!leve || leve.ok) return;
      const p = leveEl.play();
      if (p) p.then(() => leveEl.pause()).catch(() => {});
    };
    wake();
    window.addEventListener('touchstart', wake, { once: true, passive: true });
    window.addEventListener('touchend', wake, { once: true, passive: true });

    /* Versão em alta */
    function loadAlta() {
      const useSrc = () => {
        if (alta.ok) return;
        video.preload = 'auto';
        // se nem assim carregar, fica a foto, sem a bolinha girando para sempre
        video.addEventListener('error', () => hero.classList.remove('loading'), { once: true });
        video.src = SRC;
        video.load();
      };
      const watchdog = setTimeout(() => { if (!leve || !leve.ok) useSrc(); }, 20000);

      video.addEventListener('loadeddata', () => {
        clearTimeout(watchdog);
        if (alta.ok) return;
        const reveal = () => {
          video.classList.add('ready');
          setTimeout(dropLeve, 900);
        };
        activate(alta);
        if (video.seeking) video.addEventListener('seeked', reveal, { once: true }); else reveal();
      });

      fetch(SRC)
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then((b) => {
          try { sessionStorage.setItem('tour-alta', SRC); } catch (e) { /* sem armazenamento */ }
          if (!alta.ok) { video.src = URL.createObjectURL(b); video.load(); }
        })
        .catch(() => { clearTimeout(watchdog); useSrc(); });
    }

    function dropLeve() {
      if (!leve) return;
      leve = null;
      leveEl.remove();
      leveEl.removeAttribute('src');
      leveEl.load();
    }

    function progress() {
      const total = hero.offsetHeight - window.innerHeight;
      const y = window.scrollY - hero.offsetTop;
      return Math.min(Math.max(total > 0 ? y / total : 0, 0), 1);
    }

    function readScroll() {
      const p = progress();
      const end = Math.max((duration || 42) - 0.08, 0);
      target = Math.min(p / 0.92, 1) * end;
      bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      hero.style.setProperty('--p', p.toFixed(4));
    }

    function updateCaps(t) {
      let right = false;
      let chapter = 0;
      caps.forEach((c, i) => {
        if (t >= parseFloat(c.dataset.from) - 2) chapter = i;
        const from = parseFloat(c.dataset.from);
        const to = parseFloat(c.dataset.to);
        const on = c.hasAttribute('data-first') ? t <= to : t >= from && t <= to;
        if (capState.get(c) !== on) { setCap(c, on); capState.set(c, on); }
        if (on && c.classList.contains('cap-right')) right = true;
      });
      if (right) hero.dataset.side = 'right'; else delete hero.dataset.side;
      chapters.forEach((li, i) => li.classList.toggle('on', i === chapter));
    }

    function tick(now) {
      const dt = Math.min(now - last, 100);
      last = now;
      readScroll();
      shown += (target - shown) * (1 - Math.pow(1 - K, dt / 16.667));
      if (Math.abs(target - shown) < 0.002) shown = target;
      updateCaps(shown);
      if (leve) {
        leve.seek(shown);
        // parado no topo, a foto nítida continua na frente
        if (leve.ok && shown > 0.04) leveEl.classList.add('ready');
      }
      alta.seek(shown);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ---------- Reveal ---------- */
  const revealIo = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); revealIo.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 })
    : null;
  $$('.reveal').forEach((el) => (revealIo ? revealIo.observe(el) : el.classList.add('in')));

  /* ---------- Vídeo da estrutura ---------- */
  const estr = $('.estrutura-video');
  if (estr && 'IntersectionObserver' in window) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting && !reduce) { estr.preload = 'auto'; estr.play().catch(() => {}); }
        else estr.pause();
      });
    }, { threshold: 0.25 }).observe(estr);
  }

  /* ---------- Última luta ---------- */
  const luta = $('.luta-video');
  const lutaBtn = $('.luta-play');
  if (luta && lutaBtn) {
    const lutaMedia = luta.closest('.luta-media');
    const reduceLuta = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            if (!reduceLuta && luta.muted) { luta.preload = 'auto'; luta.play().catch(() => {}); }
          } else luta.pause();
        });
      }, { threshold: 0.35 }).observe(luta);
    }
    lutaBtn.addEventListener('click', () => {
      luta.preload = 'auto';
      luta.currentTime = 0;
      luta.muted = false;
      luta.loop = false;
      luta.controls = true;
      lutaMedia.classList.add('playing');
      luta.play().catch(() => {});
    });
  }

  /* ---------- Vídeo do campeão ---------- */
  const champ = $('.champ-video');
  const soundBtn = $('.sound-btn');
  if (champ) {
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { champ.preload = 'auto'; champ.play().catch(() => {}); }
          else champ.pause();
        });
      }, { threshold: 0.35 }).observe(champ);
    }
    soundBtn.addEventListener('click', () => {
      champ.muted = !champ.muted;
      const on = !champ.muted;
      soundBtn.setAttribute('aria-pressed', String(on));
      soundBtn.textContent = on ? 'Desativar som' : 'Ativar som';
      if (on) champ.play().catch(() => {});
    });
  }

  /* ---------- Horários ---------- */
  const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const DAY_FULL = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const SCHED = {
    boxe: {
      name: 'Boxe',
      1: ['06h', '09h30', '17h', '18h', '19h'],
      2: ['18h', '19h', '20h'],
      3: ['06h', '09h30', '17h', '18h', '19h', '20h'],
      4: ['18h', '19h', '20h'],
      5: ['06h', '09h30', '17h', '18h', '19h'],
      6: ['09h']
    },
    muay: {
      name: 'Muay Thai',
      1: ['18h', '20h'],
      3: ['18h', '20h'],
      5: ['18h']
    }
  };
  const toMin = (h) => { const [a, b] = h.split('h'); return parseInt(a, 10) * 60 + (parseInt(b, 10) || 0); };

  const panel = $('#panel-sched');
  const tabs = $$('[role="tab"]');
  const next = $('p.next');
  const nextText = $('.next-text');
  const schedWa = $('#sched-wa');
  let mod = 'boxe';

  const waFor = (m, d, h) => WA_BASE + encodeURIComponent(
    `Olá! Vim pelo site e quero agendar minha aula experimental grátis de ${SCHED[m].name} na ${DAY_FULL[d]} às ${h}.`
  );

  function render() {
    const today = new Date().getDay();
    const data = SCHED[mod];
    panel.innerHTML = '';
    for (let d = 1; d <= 6; d++) {
      const slots = data[d] || [];
      const day = document.createElement('div');
      day.className = 'day' + (d === today ? ' today' : '') + (slots.length ? '' : ' empty');
      const h3 = document.createElement('h3');
      h3.textContent = DAYS[d];
      if (d === today) { const s = document.createElement('small'); s.textContent = 'HOJE'; h3.append(' ', s); }
      day.append(h3);
      if (slots.length) {
        const wrap = document.createElement('div');
        wrap.className = 'slots';
        slots.forEach((h) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'slot';
          b.textContent = h;
          b.setAttribute('aria-pressed', 'false');
          b.setAttribute('aria-label', `${data.name}, ${DAY_FULL[d]} às ${h}`);
          b.addEventListener('click', () => {
            $$('.slot', panel).forEach((s) => s.setAttribute('aria-pressed', 'false'));
            b.setAttribute('aria-pressed', 'true');
            schedWa.href = waFor(mod, d, h);
            schedWa.textContent = `Agendar ${DAYS[d]} às ${h}`;
          });
          wrap.append(b);
        });
        day.append(wrap);
      } else {
        const p = document.createElement('p');
        p.className = 'none';
        p.textContent = 'Sem aula';
        day.append(p);
      }
      panel.append(day);
    }
    schedWa.href = WA_DEFAULT;
    schedWa.textContent = 'Agendar aula grátis';
    showNext(data);
  }

  function showNext(data) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    for (let i = 0; i < 7; i++) {
      const d = (now.getDay() + i) % 7;
      const slots = (data[d] || []).filter((h) => i > 0 || toMin(h) > nowMin);
      if (slots.length) {
        const when = i === 0 ? 'hoje' : i === 1 ? 'amanhã' : DAY_FULL[d];
        nextText.textContent = `Próxima aula de ${data.name}: ${when} às ${slots[0]}`;
        next.hidden = false;
        return;
      }
    }
    next.hidden = true;
  }

  function selectTab(m, focus) {
    mod = m;
    tabs.forEach((t) => {
      const on = t.dataset.mod === m;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on) { panel.setAttribute('aria-labelledby', t.id); if (focus) t.focus(); }
    });
    render();
  }

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t.dataset.mod));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      selectTab(n.dataset.mod, true);
    });
  });
  $$('.mod-link').forEach((a) => a.addEventListener('click', () => selectTab(a.dataset.tab)));
  if (panel) render();

  /* ---------- YouTube ---------- */
  const modal = $('.yt-modal');
  const frame = $('.yt-frame');
  let lastFocus = null;
  const closeYt = () => {
    modal.hidden = true;
    frame.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  };
  $$('.yt-card').forEach((c) => c.addEventListener('click', () => {
    lastFocus = c;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(c.dataset.yt)}?autoplay=1`;
    f.title = 'Vídeo do YouTube';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    frame.append(f);
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    $('.yt-close').focus();
  }));
  $('.yt-close').addEventListener('click', closeYt);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeYt(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeYt(); });
})();
