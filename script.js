/* ============================================================
   Lívia Sampaio — interações
   ============================================================ */
(function () {
  'use strict';

  const $  = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

  /* ---------- Age gate 18+ ---------- */
  const gate = $('#gate');
  const body = document.body;
  const GATE_KEY = 'ls_adult_verified_v1';

  function openGate() {
    if (!gate) return;
    gate.classList.remove('is-hidden');
    body.classList.add('locked');
    const btn = $('#gate-yes');
    if (btn) btn.focus();
  }
  function closeGate() {
    if (!gate) return;
    gate.classList.add('is-hidden');
    body.classList.remove('locked');
    try { sessionStorage.setItem(GATE_KEY, '1'); } catch (e) {}
    setTimeout(() => { gate.hidden = true; }, 650);
  }

  let verified = false;
  try { verified = sessionStorage.getItem(GATE_KEY) === '1'; } catch (e) {}
  if (verified) {
    gate.hidden = true;
    gate.classList.add('is-hidden');
    body.classList.remove('locked');
  } else {
    openGate();
    const yes = $('#gate-yes');
    if (yes) yes.addEventListener('click', closeGate);
  }

  /* ---------- Nav ---------- */
  const nav = $('#nav');
  const onScroll = () => {
    if (nav) nav.classList.toggle('is-stuck', window.scrollY > 40);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const burger = $('#burger');
  const links = $('.nav__links');
  function closeMenu() {
    if (!links) return;
    links.classList.remove('is-open');
    if (burger) {
      burger.classList.remove('is-open');
      burger.setAttribute('aria-expanded', 'false');
    }
  }
  if (burger && links) {
    burger.addEventListener('click', () => {
      const open = links.classList.toggle('is-open');
      burger.classList.toggle('is-open', open);
      burger.setAttribute('aria-expanded', String(open));
    });
    $$('a', links).forEach((a) => a.addEventListener('click', closeMenu));
  }

  /* ---------- Reveal on scroll ---------- */
  const revealEls = $$('.wrap-reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add('is-in');
            io.unobserve(en.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-in'));
  }

  /* ---------- Lightbox ---------- */
  const lb = $('#lightbox');
  const lbImg = $('#lb-img');
  const lbCap = $('#lb-cap');
  const tiles = $$('.tile');
  let index = 0;

  function render(i) {
    if (!tiles.length) return;
    index = (i + tiles.length) % tiles.length;
    const t = tiles[index];
    const img = $('img', t);
    lbImg.src = t.dataset.full || img.src;
    lbImg.alt = img.alt || '';
    lbCap.textContent = t.dataset.cap || '';
  }
  function openLB(i) {
    if (!lb) return;
    render(i);
    lb.hidden = false;
    body.classList.add('locked');
    const close = $('#lb-close');
    if (close) close.focus();
  }
  function closeLB() {
    if (!lb) return;
    lb.hidden = true;
    body.classList.remove('locked');
  }
  tiles.forEach((t, i) => {
    t.addEventListener('click', () => openLB(i));
    t.setAttribute('tabindex', '0');
    t.setAttribute('role', 'button');
    t.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openLB(i);
      }
    });
  });
  if (lb) {
    $('#lb-close').addEventListener('click', closeLB);
    $('#lb-prev').addEventListener('click', () => render(index - 1));
    $('#lb-next').addEventListener('click', () => render(index + 1));
    lb.addEventListener('click', (e) => {
      if (e.target === lb) closeLB();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (lb && !lb.hidden) {
      if (e.key === 'Escape') closeLB();
      if (e.key === 'ArrowLeft') render(index - 1);
      if (e.key === 'ArrowRight') render(index + 1);
      return;
    }
    if (e.key === 'Escape') closeMenu();
  });

  /* ---------- Form ---------- */
  const form = $('#form');
  const status = $('#form-status');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = new FormData(form);
      const nome = (data.get('nome') || '').toString().trim();
      const email = (data.get('email') || '').toString().trim();
      const msg = (data.get('msg') || '').toString().trim();
      const maior = data.get('maior');

      if (!nome || !msg || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        status.textContent = 'Confira nome, e-mail e mensagem antes de enviar.';
        return;
      }
      if (!maior) {
        status.textContent = 'É preciso confirmar que você tem 18 anos ou mais.';
        return;
      }

      const btn = $('button[type="submit"]', form);
      btn.disabled = true;
      btn.textContent = 'Enviando…';
      status.textContent = '';

      // Demonstração: aqui entraria o POST para o backend / serviço de e-mail.
      setTimeout(() => {
        status.textContent =
          'Tudo certo, ' + nome.split(' ')[0] + '! Sua mensagem foi registrada — respondo em até 48h.';
        form.reset();
        btn.disabled = false;
        btn.textContent = 'Enviar mensagem';
      }, 900);
    });
  }

  /* ---------- Year ---------- */
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
