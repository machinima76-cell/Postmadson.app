/* Ícones lineares e marca vetorial do Prumo. */
window.Art = (() => {
  const paths = {
    repeat:
      '<path d="m16 2 4 4-4 4M4 11V9a3 3 0 0 1 3-3h13M8 22l-4-4 4-4m12-1v2a3 3 0 0 1-3 3H4"/>',
    qr: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><path d="M14 14h3v4h4m-8 3h3m5-9v2M3 12h3m6-9v2m-1 6h3"/>',
    camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/>',
    overview:
      '<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/>',
    swap: '<path d="M5 7h14m-4-4 4 4-4 4M19 17H5m4 4-4-4 4-4"/>',
    flag: '<path d="M5 21V4m0 1c5-5 9 4 15-1v11c-6 5-10-4-15 1"/>',
    tune: '<path d="M3 6h9m5 0h4M3 17h3m5 0h10"/><circle cx="14.5" cy="6" r="2.6"/><circle cx="8.5" cy="17" r="2.6"/>',
    wallet:
      '<path d="M20 7H5a2 2 0 0 1-.4-4L17 2v5M3 5v14a2 2 0 0 0 2 2h15V7m0 4h-5v6h5"/><path d="M17 14h.1"/>',
    incoming: '<path d="M18 6 6 18M6 8v10h10"/>',
    outgoing: '<path d="M6 18 18 6M8 6h10v10"/>',
    income: '<path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/>',
    expense: '<path d="M12 16V3m-5 5 5-5 5 5M4 18v3h16v-3"/>',
    trend: '<path d="m3 16 6-6 4 4 8-9m-6 0h6v6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18"/>',
    chevron: '<path d="m7 10 5 5 5-5"/>',
    right: '<path d="m9 5 7 7-7 7"/>',
    left: '<path d="m15 5-7 7 7 7"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/>',
    eyeoff:
      '<path d="m3 3 18 18M10 5.2 12 5c6.5 0 10 7 10 7l-3 4M6.2 6.3C3.4 8.5 2 12 2 12s3.5 7 10 7l3.8-.6"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2.7"/><path d="M10 5h4m-3 14h2"/>',
    download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
    upload: '<path d="M12 16V3m-4 4 4-4 4 4M4 16v5h16v-5"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    shield:
      '<path d="m12 2 8 3v6c0 5-4.5 9.3-8 11-3.5-1.7-8-6-8-11V5l8-3Z"/><path d="m8.5 11.7 2.4 2.5 4.6-5"/>',
    plane: '<path d="m3 12 7-2 7-7c2-2 5 1 3 3l-7 7-2 8-2-1v-6l-6-1Z"/>',
    home: '<path d="m2.5 11 9.5-8 9.5 8M5 10v11h5v-6h4v6h5V10"/>',
    basket: '<path d="m7 9 5-6 5 6M3 9h18l-2.2 11H5.2L3 9Zm6 4 .6 4m4.8-4-.6 4"/>',
    car: '<path d="m4 10 2-5h12l2 5m0 0 1 7H3l1-7h16ZM5 17v3m14-3v3M6 13h2m8 0h2"/>',
    heart:
      '<path d="M20 5c-2.7-2.5-6-.8-8 1.5C10 4.2 6.7 2.5 4 5c-3.8 3.8-.5 8 8 15 8.5-7 11.8-11.2 8-15Z"/>',
    ticket: '<path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 1v2m0 3v1m0 3v1"/>',
    briefcase:
      '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V4h8v3M2 12c5 3 15 3 20 0m-10 0v3"/>',
    book: '<path d="M12 6c-3-3-7-3-10-2v15c3-1 7-1 10 2m0-15c3-3 7-3 10-2v15c-3-1-7-1-10 2V6Z"/>',
    spark: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z"/>',
    shapes:
      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><circle cx="16.5" cy="6.5" r="3.5"/><path d="m7 13 4 8H3l4-8Zm7 1h7v7h-7z"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M12 17v4m-5 0h10"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    edit: '<path d="m4 16 12-12c1.6-1.6 5 1.8 3.4 3.4l-12 12L3 21l1-5Zm10-10 4 4"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
    layers: '<path d="m12 3 10 5-10 5L2 8l10-5Zm-9 9.5 9 4.5 9-4.5M3 17l9 4.5 9-4.5"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14v3"/>',
    target:
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    receipt:
      '<path d="M5 3l2 2 2.5-2L12 5l2.5-2L17 5l2-2v18l-2-2-2.5 2-2.5-2-2.5 2L7 19l-2 2V3Zm4 5h6m-6 4h6m-6 4h3"/>',
    chart: '<path d="M3 3v18h18M7 16v-4m5 4V7m5 9v-7"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  };
  function icon(name, size = 20) {
    return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
  }
  const mark =
    '<svg class="brand-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#cee99b"/><path d="m8.5 27.5 8.2-15h5.2l-8.2 15zm9.1 0 8.2-15h5.7l-8.2 15z" fill="#203e30"/><path d="m13.7 27.5 5.5-10 1.5 5.7-2.4 4.3z" fill="#7fa751"/></svg>';
  // Curvas de nível: uma gravura vetorial para o cartão de saldo.
  function relief() {
    let lines = '';
    for (let i = 0; i < 37; i++) {
      const dx = i * 3.8,
        dy = i * 2.1;
      lines += `<path d="M${-16 + dx} ${233 + dy} C${12 + dx} ${155 + dy} ${104 + dx} ${188 - dy} ${110 + dx} ${119 - dy} S${145 + dx} ${50 - dy} ${240 + dx} ${8 - dy}"/>`;
    }
    return `<svg class="relief" viewBox="0 0 300 210" preserveAspectRatio="xMaxYMid slice" fill="none" stroke="#b6dc8b" stroke-width=".85" aria-hidden="true">${lines}</svg>`;
  }
  return { icon, mark, relief };
})();
