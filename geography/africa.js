// Координаты карты и объектов заданы в одной проекции.
// x = (долгота + 27) × 10, y = (40 − широта) × 10.
// Идентификатор объекта совпадает с его индексом и хранится в прогрессе.
async function load(path, json = false) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error('Не удалось загрузить ' + path);
  return json ? response.json() : response.text();
}

export async function initAfrica(mount) {
  const [markup, atlas, map, css] = await Promise.all([
    load('./africa-view.html'),
    load('../data/geography/africa.json', true),
    load('../data/geography/africa-map.json', true),
    load('./africa.css'),
  ]);
  // Изолируем оформление игры от общих стилей карточек и кнопок тренажёра.
  const root = mount.attachShadow({ mode: 'open' });
  root.innerHTML = markup;
  const style = document.createElement('style');
  style.textContent = css;
  root.prepend(style);
  const syncTheme = () => {
    mount.dataset.theme = document.documentElement.dataset.theme;
  };
  syncTheme();
  document.addEventListener('themechange', syncTheme);
  initGame(root, atlas, map);
}

function initGame(root, { categories, objects }, geo) {
  const shuffle = (a) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  function seg(p, a, b) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function dist(p, o) {
    if (o.type == 'point') return Math.hypot(p[0] - o.points[0][0], p[1] - o.points[0][1]);
    const g = o.points;
    let d = 1e9,
      inside = false;
    for (let i = 0, j = g.length - 1; i < g.length; j = i++) {
      if (o.type == 'area' || i > 0) d = Math.min(d, seg(p, g[i], g[o.type == 'area' ? j : i - 1]));
      if (
        o.type == 'area' &&
        g[i][1] > p[1] != g[j][1] > p[1] &&
        p[0] < ((g[j][0] - g[i][0]) * (p[1] - g[i][1])) / (g[j][1] - g[i][1]) + g[i][0]
      )
        inside = !inside;
    }
    return inside ? 0 : d;
  }
  const $ = (id) => root.getElementById(id),
    svg = $('map'),
    cap = (s) => s[0].toUpperCase() + s.slice(1);
  const glyph = {
    quiz: 'M4 4h16v13H9l-5 4z M9.5 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1-1.5 1.7 M12 15h.01',
    pin: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
    filter: 'M3 5h18M6 12h12M9 19h6',
    fire: 'M13 2c1 6-4 6-2 11-2-1-3-3-3-5-9 10 0 16 6 13 6-2 7-10-1-19Z',
    on: 'M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 5q6 7 0 14',
    off: 'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5',
    outline: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2z M9 3v16 M15 5v16',
    layers: 'm12 3 10 5-10 5L2 8z M2 12l10 5 10-5M2 16l10 5 10-5',
    plus: 'M5 12h14M12 5v14',
    minus: 'M5 12h14',
    fit: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
    info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 11v5m0-9h.01',
    x: 'm6 6 12 12M18 6 6 18',
    check: 'm4 12 5 5L20 6',
    right: 'M4 12h15m-6-6 6 6-6 6',
    left: 'M20 12H5m6-6-6 6 6 6',
    bulb: 'M9 17c0-4-4-4-4-8a7 7 0 1 1 14 0c0 4-4 4-4 8z M10 21h4',
    eye: 'M2 12q10-15 20 0-10 15-20 0Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    repeat: 'M4 10a8 8 0 1 1 1 7 M4 4v6h6',
  };
  const icon = (k) =>
    '<svg class="ico ' +
    k +
    '" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
    glyph[k] +
    '"/></svg>';
  root.querySelectorAll('[data-i]').forEach((e) => (e.innerHTML = icon(e.dataset.i)));
  const pts = (g) => g.map((p) => p.map((v) => +v.toFixed(2)).join(',')).join(' '),
    poly = (o, a) => '<polygon points="' + pts(o.points) + '" ' + a + '/>',
    line = (o, a) =>
      '<polyline points="' +
      pts(o.points) +
      '" fill="none" stroke-linecap="round" stroke-linejoin="round" ' +
      a +
      '/>';
  const at = (p, s, k = 1) =>
    '<g transform="translate(' + p.join(' ') + ') scale(' + k + ')">' + s + '</g>';
  const colors = ['#f8d6a5', '#cedfa6', '#f1bfad', '#dbcef0', '#f6e7a5', '#a7ddca', '#f5d2cd'];
  let seed = 32;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Подложка и условные знаки рисуются один раз.
  function baseMap() {
    $('map-defs').innerHTML = `
 <linearGradient id="sea" x2=".9" y2="1"><stop stop-color="#c0ebee"/><stop offset="1" stop-color="#8fcede"/></linearGradient>
 <linearGradient id="sand" x2=".4" y2="1"><stop stop-color="#f9dea0"/><stop offset="1" stop-color="#f3bd6b"/></linearGradient>
 <linearGradient id="land" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="750"><stop stop-color="#adce92"/><stop offset=".12" stop-color="#f5da99"/><stop offset=".28" stop-color="#f5ce80"/><stop offset=".37" stop-color="#d7d889"/><stop offset=".49" stop-color="#80bf89"/><stop offset=".61" stop-color="#9ac981"/><stop offset=".78" stop-color="#e4cf86"/><stop offset=".91" stop-color="#e4bc76"/><stop offset="1" stop-color="#b8c783"/></linearGradient>
 <pattern id="grid" x="70" y="0" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M0 100V0H100" stroke="#518fa6" opacity=".36" stroke-width="1.5" fill="none"/></pattern>
 <pattern id="dunes" width="77" height="53" patternUnits="userSpaceOnUse"><path d="M5 18q9-10 20 0m-13-4 4 4m29 20q6-7 14 0" stroke="#b77332" stroke-width="1.9" fill="none" opacity=".48"/><path d="M34 28h2m5-19h3M9 44h2m56-26h2" stroke="#bc7d43" stroke-width="2.6" opacity=".45"/></pattern>
 <pattern id="woods" width="34" height="31" patternUnits="userSpaceOnUse"><path d="m4 12 4-7 4 7m6 12 4-7 4 7" fill="none" stroke="#398465" stroke-width="2" opacity=".6"/></pattern>
 <clipPath id="clip"><path d="${geo.af}" fill-rule="evenodd"/></clipPath>
 <g id="mount"><path d="m-14 9 13-22 15 22Z" fill="#ab6943" stroke="#805034" stroke-width="1.4"/><path d="m-1-12 1 20h12Z" fill="#844b32"/><path d="m-7-2 6-10 7 10-5-2-2 3-2-3Z" fill="#fff1ce"/></g>
 `;
    let s = `<rect x="-1700" y="-850" width="4250" height="2500" fill="url(#sea)"/><rect x="-1700" y="-850" width="4250" height="2500" fill="url(#grid)"/>
 <path d="${geo.rest}" fill="#d6dfbf" stroke="#86a99b" stroke-width="1.5"/>
 <path d="${geo.af}" fill="#daf4e7" stroke="#75c4d3" stroke-width="18" stroke-linejoin="round" opacity=".64"/><path d="${geo.af}" fill="url(#land)" stroke="#e1f6d9" stroke-width="7" stroke-linejoin="round"/>
 <g clip-path="url(#clip)">`;
    for (let i = 0; i < 255; i++) {
      let x = rand() * 760 + 60,
        y = rand() * 735 + 15,
        r = rand() * 48 + 10;
      s +=
        '<ellipse cx="' +
        x +
        '" cy="' +
        y +
        '" rx="' +
        r +
        '" ry="' +
        r * 0.74 +
        '" fill="' +
        (i % 2 ? '#fff9bd' : '#668347') +
        '" opacity=".095"/>';
    }
    for (const o of objects) {
      if (o.category === 'des') s += poly(o, 'fill="url(#sand)"') + poly(o, 'fill="url(#dunes)"');
      if (o.category === 'bas') s += poly(o, 'fill="#61ae78"') + poly(o, 'fill="url(#woods)"');
      if (o.category === 'hl')
        s +=
          poly(o, 'fill="#d89a5e" opacity=".78" stroke="#ba7e49" stroke-width="1.5"') +
          at(
            o.anchor,
            '<path d="M-15 5l6-10H9l6 10Z" fill="#bd7945" stroke="#985933" stroke-width="1.5"/><path d="M-9-5H9" stroke="#ffe2a7" stroke-width="3"/>',
          );
    }
    s += '</g><path d="' + geo.af + '" fill="none" stroke="#557e69" stroke-width="1.8"/>';
    s += `<path d="M-600 400H1550" stroke="#416f80" stroke-width="1.5" stroke-dasharray="8 8" opacity=".7"/><text x="40" y="390" font-size="17" fill="#396978">Экватор</text>
 <g class="ocean"><text x="156" y="515">Атлантический<tspan x="156" dy="31">океан</tspan></text><text x="736" y="669">Индийский<tspan x="736" dy="31">океан</tspan></text></g>
 <g transform="translate(145 642)" fill="#245772" text-anchor="middle"><circle r="36" fill="#d8f1ef" fill-opacity=".5" stroke="#397489"/><circle r="30" fill="none" stroke="#538da1" stroke-dasharray="1 7"/><path d="M0-43 8-7 34 0 8 7 0 43-8 7-34 0-8-7Z" fill="#fff8dc" stroke="#245772" stroke-width="2"/><path d="M0-43V0l-8-7ZM34 0H0l8-7ZM0 43V0l8 7ZM-34 0H0l-8 7Z"/><path d="M0-43V0l-8-7Z" fill="#ed684a"/><g font-size="18" font-weight="700"><text y="-51">С</text><text y="65">Ю</text><text x="-50" y="6">З</text><text x="50" y="6">В</text></g></g>`;
    $('base').innerHTML = s;
    $('politics').innerHTML = geo.borders
      .map(
        ([n, d], i) =>
          '<path d="' +
          d +
          '" fill="' +
          colors[i % colors.length] +
          '" stroke="#676956" stroke-width="1.4" fill-rule="evenodd"/>',
      )
      .join('');
  }
  function outlineMap() {
    const coastline = 'stroke="#54869c" stroke-width="1.5" fill-rule="evenodd"';
    $('outline-base').innerHTML = `<rect x="-1700" y="-850" width="4250" height="2500" fill="#e0f1f7"/>
      <path d="${geo.rest}" fill="#f6f9fa" ${coastline}/>
      <path d="${geo.af}" fill="#fff" ${coastline}/>
      <rect x="-1700" y="-850" width="4250" height="2500" fill="url(#grid)" opacity=".5"/>
      <path d="M-600 400H1550" fill="none" stroke="#87a8b8" stroke-width="1.3" stroke-dasharray="7 7"/>
      <text x="40" y="390" font-size="17" fill="#52768a">Экватор</text>`;
    $('outline-borders').innerHTML = geo.borders
      .map(([, path]) => `<path d="${path}" fill="none" stroke="#a4b8c4" stroke-width="1"/>`)
      .join('');
    $('outline-water').innerHTML = objects
      .map((object) => {
        if (object.category === 'river' || object.category === 'canal') {
          return line(object, 'stroke="#73b2d0" stroke-width="1.5"');
        }
        if (object.category === 'lake') {
          return poly(object, 'fill="#e0f1f7" stroke="#73b2d0" stroke-width="1"');
        }
        return '';
      })
      .join('');
  }
  function feature(o) {
    const [x, y] = o.anchor;
    if (o.category === 'river' || o.category === 'canal')
      return (
        line(o, 'stroke="#e8f6d3" stroke-width="6"') + line(o, 'stroke="#167bba" stroke-width="3.6"')
      );
    if (o.category === 'lake') return poly(o, 'fill="#1488ca" stroke="#d6f5ef" stroke-width="1.7"');
    if (o.category === 'gulf' || (o.category === 'strait' && o.type === 'area') || o.category === 'pen')
      return poly(
        o,
        'fill="#eefbff" fill-opacity=".09" stroke="#427386" stroke-dasharray="5 5" stroke-width="1.6"',
      );
    if (o.category === 'cur') {
      let c = o.cold ? '#206cb8' : '#d9533d',
        b = o.points.at(-1),
        a = o.points.at(-2),
        ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
      return (
        line(o, 'stroke="' + c + '" stroke-width="4.5" stroke-dasharray="12 8"') +
        at(b, '<path transform="rotate(' + ang + ')" d="M12 0-9-9-5 0-9 9Z" fill="' + c + '"/>')
      );
    }
    if (o.category === 'mt') {
      let s = '';
      for (let i = 1; i < o.points.length; i++) {
        let [a, b] = o.points[i - 1],
          [x, y] = o.points[i],
          n = Math.max(1, Math.round(Math.hypot(x - a, y - b) / 17));
        for (let j = 0; j < n; j++)
          s += at(
            [a + ((x - a) * j) / n, b + ((y - b) * j) / n],
            '<use href="#mount"/>',
            0.82 + (j % 2) * 0.22,
          );
      }
      return s + at(o.points.at(-1), '<use href="#mount"/>', 0.8);
    }
    if (o.type !== 'point') return '';
    return at(
      [x, y],
      o.category === 'volc'
        ? '<path d="M-12 8-4-9H4L12 8Z" fill="#a64c32" stroke="#693325" stroke-width="1.6"/><path d="M-4-9H4L6-3 0-5-6-2Z" fill="#ffb248"/>'
        : o.category === 'fall'
          ? '<rect x="-7" y="-7" width="14" height="14" rx="3" fill="#007dc1" stroke="white" stroke-width="2"/><path d="M-3-3v6m3-6v7m3-7v6" stroke="white" stroke-width="1.6"/>'
          : o.category === 'dep'
            ? '<path d="M-8-6H8L0 8Z" fill="#634256" stroke="white" stroke-width="1.8"/>'
            : '<circle r="6.2" fill="#26334b" stroke="white" stroke-width="2.6"/>',
    );
  }
  baseMap();
  outlineMap();
  $('features').innerHTML = objects.map(feature).join('');
  // Состояние раундов и повторение ошибок.
  const key = 'school-trainer:geography:africa:v1',
    defaults = {
      mode: 'name',
      cat: 'all',
      len: 10,
      sound: false,
      pol: false,
      outline: false,
      weak: [],
      seen: [],
      best: 0,
      games: {},
      study: 0,
    };
  let st = defaults;
  try {
    st = { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') };
  } catch {}
  let saved = true;
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(st));
    } catch {
      saved = false;
    }
  }
  const pool = () => objects.filter((o) => st.cat === 'all' || o.category === st.cat),
    game = () => st.games[st.mode],
    learn = () => st.mode === 'learn',
    done = () => !learn() && game().i >= game().ids.length,
    cur = () => (learn() ? objects[st.study] : done() ? null : objects[game().ids[game().i]]),
    answered = () => !learn() && !done() && game().results.length > game().i;
  const weak = () => pool().filter((o) => st.weak.includes(o.id)),
    mark = (a, id, yes) => (yes ? [...new Set([...a, id])] : a.filter((v) => v !== id));
  const family = (c) =>
    ['river', 'lake', 'fall', 'canal'].includes(c)
      ? 1
      : ['gulf', 'strait', 'cur', 'isl', 'pen', 'cape'].includes(c)
        ? 2
        : 3;
  function options(o) {
    let other = shuffle(objects.filter((x) => x !== o)),
      rank = (x) => (x.category === o.category ? 0 : family(x.category) === family(o.category) ? 1 : 2);
    return shuffle([o, ...other.sort((a, b) => rank(a) - rank(b)).slice(0, 3)]).map((x) => x.id);
  }
  function start(ids) {
    const list = shuffle(pool())
      .sort((a, b) => Number(st.seen.includes(a.id)) - Number(st.seen.includes(b.id)))
      .slice(0, st.len);

    let order = ids ? shuffle(ids) : list.map((o) => o.id);
    st.games[st.mode] = {
      ids: order,
      i: 0,
      results: [],
      choices: order.map((i) => options(objects[i])),
      hint: false,
      review: !!ids,
    };
  }
  function ensure() {
    if (!pool().some((o) => o.id === st.study)) st.study = pool()[0].id;
    if (!learn() && !game()) start();
  }
  function streak() {
    let n = 0;
    for (const r of (game()?.results || []).slice().reverse()) {
      if (r.kind !== 'ok') break;
      n++;
    }
    return n;
  }
  function missed() {
    return game()
      .results.filter((r) => r.kind !== 'ok')
      .map((r) => r.id);
  }
  let audio;
  function beep(ok) {
    if (!st.sound) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume();
      (ok ? [523, 659, 784] : [330, 262]).forEach((f, i) => {
        const o = audio.createOscillator(),
          g = audio.createGain(),
          t = audio.currentTime + i * 0.077;
        o.frequency.value = f;
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.08, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        o.connect(g);
        g.connect(audio.destination);
        o.start(t);
        o.stop(t + 0.2);
      });
    } catch {}
  }
  function spark() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let r = $('content').getBoundingClientRect();
    for (let i = 0; i < 22; i++) {
      let b = document.createElement('i');
      b.className = 'spark';
      b.style.cssText =
        'left:' +
        r.x +
        'px;top:' +
        r.y +
        'px;background:' +
        ['#ffc441', '#6044dd', '#1db680', '#f57187'][i % 4] +
        ';--dx:' +
        (Math.random() * 245 - 35) +
        'px;--dy:' +
        (Math.random() * 230 - 125) +
        'px';
      root.append(b);
      setTimeout(() => b.remove(), 910);
    }
  }
  function answer(correct, choice = null, point = null, skip = false) {
    if (learn() || done() || answered()) return;
    const g = game(),
      o = cur(),
      kind = correct ? (g.hint ? 'help' : 'ok') : 'bad';
    g.results.push({ id: o.id, kind, choice, point, skip });
    st.seen = mark(st.seen, o.id, true);
    st.weak = mark(st.weak, o.id, kind !== 'ok');
    st.best = Math.max(st.best, streak());

    beep(correct);
    resetView();
    render();
    if (kind === 'ok' && (streak() % 3 === 0 || g.i === g.ids.length - 1)) spark();
  }
  function next() {
    let g = game();
    if (!answered()) return;
    g.i++;
    g.hint = false;
    resetView();
    render();
    if (done() && !missed().length) spark();
  }
  function changeStudy(id) {
    st.study = id;
    resetView();
    render();
  }
  function moveStudy(d) {
    let a = pool();
    changeStudy(a[(a.indexOf(cur()) + d + a.length) % a.length].id);
  }
  const btn = (id, t, cls = '') => '<button id="' + id + '" class="' + cls + '">' + t + '</button>';
  const fact = (o) =>
    '<div class="note"><p><b>Как запомнить</b></p><p>' +
    o.tip +
    '</p><p class="mut">' +
    cap(o.where) +
    '.</p></div>';
  // Карточки задания, ответа, атласа и итогов.
  function card() {
    const g = game(),
      o = cur(),
      c = $('content'),
      a = pool();
    let html = '';
    $('streak').textContent = learn() ? st.best : streak();
    root.querySelector('.stat .long').textContent = learn() ? 'рекорд' : 'подряд';
    $('track').hidden = learn();
    $('restart').textContent = learn() ? 'Начать игру' : 'Новый раунд';
    if (learn()) {
      $('counter').textContent = 'Атлас · ' + (a.indexOf(o) + 1) + ' из ' + a.length;
      $('score').textContent = categories[o.category];
      html =
        '<h2 class="spaced">' +
        o.name +
        '</h2><p class="desc">Нажми на объект на карте или выбери его в списке.</p>' +
        fact(o) +
        '<select id="study" class="wide" aria-label="Выбрать объект">' +
        a
          .map(
            (x) =>
              '<option value="' + x.id + '" ' + (x === o ? 'selected' : '') + '>' + x.name + '</option>',
          )
          .join('') +
        '</select><div class="tools">' +
        btn('prev', icon('left') + 'Назад') +
        btn('forward', 'Дальше' + icon('right'), 'soft') +
        '</div>';
      c.innerHTML = html;
      $('study').onchange = (e) => changeStudy(+e.target.value);
      $('prev').onclick = () => moveStudy(-1);
      $('forward').onclick = () => moveStudy(1);
      return;
    }
    const count = g.results.filter((r) => r.kind === 'ok').length,
      total = g.ids.length;
    $('counter').textContent = done()
      ? 'Итоги раунда'
      : (g.review ? 'Повтор' : 'Вопрос') + ' ' + (g.i + 1) + ' из ' + total;
    $('score').innerHTML = icon('check') + ' ' + count + ' / ' + total;
    $('score').title = 'Верно без подсказки';
    $('track').innerHTML = g.ids
      .map((_, i) => '<i class="' + (g.results[i]?.kind || (i === g.i ? 'now' : '')) + '"></i>')
      .join('');
    if (done()) {
      let m = missed(),
        help = g.results.filter((r) => r.kind === 'help').length;
      html =
        '<h2>' +
        (m.length ? 'Раунд пройден!' : 'Всё верно!') +
        '</h2><div class="big">' +
        count +
        ' из ' +
        total +
        '</div><p>Верно без подсказки</p><p class="desc">С подсказкой — ' +
        help +
        '. Ошибок и пропусков — ' +
        (m.length - help) +
        '.</p>' +
        (m.length
          ? '<div class="note"><b>Стоит повторить</b><p>' +
            m.map((i) => objects[i].name).join(', ') +
            '</p></div>'
          : '<p class="desc">Попробуй те же места в обратном задании.</p>') +
        '<div class="stack spaced">' +
        (m.length
          ? btn('again', icon('repeat') + 'Повторить (' + m.length + ')', 'primary')
          : btn(
              'reverse',
              st.mode === 'name' ? 'Найти эти места на карте' : 'Угадать их названия',
              'primary',
            )) +
        btn('fresh', 'Новый раунд') +
        '</div>';
      c.innerHTML = html;
      if (m.length) $('again').onclick = () => begin(m);
      else
        $('reverse').onclick = () => {
          st.mode = st.mode === 'name' ? 'find' : 'name';
          begin(g.ids);
        };
      $('fresh').onclick = () => begin();
      return;
    }
    if (answered()) {
      let r = g.results[g.i],
        ok = r.kind !== 'bad',
        title = r.skip
          ? 'Запомни место'
          : ok
            ? r.kind === 'help'
              ? 'Верно, с подсказкой!'
              : streak() === 3
                ? 'Три подряд!'
                : 'Верно!'
            : 'Запомни правильное место';
      html =
        '<div class="result ' +
        (ok ? 'good' : r.skip ? 'mut' : 'badText') +
        '">' +
        icon(ok ? 'check' : r.skip ? 'eye' : 'x') +
        title +
        '</div><h2>' +
        o.name +
        '</h2>' +
        (!ok && r.choice !== null
          ? '<p class="desc">Твой ответ — ' + objects[r.choice].name + '.</p>'
          : '') +
        (!ok && r.point
          ? '<p class="desc">Красный крестик — твой ответ. Зелёная метка показывает нужное место.</p>'
          : '') +
        fact(o) +
        btn(
          'next',
          (g.i === g.ids.length - 1 ? 'К итогам' : 'Дальше') + icon('right'),
          'primary wide next',
        );
      c.innerHTML = html;
      $('next').onclick = next;
      return;
    }
    let naming = st.mode === 'name';
    html = naming
      ? '<h2>Что отмечено на карте?</h2><p class="desc optional long">Выбери название выделенного объекта.</p>'
      : '<h2>' +
        o.name +
        '</h2><p class="desc">Нажми на это место на карте. Для реки или течения подойдёт любая точка на линии.</p>';
    if (g.hint) html += '<div class="note">' + icon('bulb') + ' ' + o.tip + '</div>';
    if (naming)
      html +=
        '<div class="choices">' +
        g.choices[g.i]
          .map(
            (id, i) =>
              '<button class="choice" data-id="' +
              id +
              '"><span class="key">' +
              (i + 1) +
              '</span>' +
              objects[id].name +
              '</button>',
          )
          .join('') +
        '</div>';
    html +=
      '<div class="tools">' +
      (g.hint ? '' : btn('hint', icon('bulb') + 'Подсказка', 'soft')) +
      btn('show', icon('eye') + 'Показать', 'plain') +
      '</div>';
    c.innerHTML = html;
    c.querySelectorAll('.choice').forEach(
      (b) => (b.onclick = () => answer(+b.dataset.id === o.id, +b.dataset.id)),
    );
    if ($('hint'))
      $('hint').onclick = () => {
        g.hint = true;
        render();
      };
    $('show').onclick = () => answer(false, null, null, true);
  }
  function begin(ids) {
    if (learn()) st.mode = 'name';
    start(ids);
    resetView();
    render();
  }
  function mode(m) {
    if (m === st.mode) return;
    st.mode = m;
    ensure();
    resetView();
    render();
  }
  function soundUI() {
    $('sound').innerHTML = icon(st.sound ? 'on' : 'off');
    $('sound').setAttribute('aria-pressed', st.sound);
    $('sound').title = st.sound ? 'Выключить звук' : 'Включить звук';
  }
  function render() {
    save();
    soundUI();
    $('cat').value = st.cat;
    root.querySelector('.category').classList.toggle('active', st.cat !== 'all');
    root
      .querySelectorAll('[data-mode]')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === st.mode));
    $('caption').textContent =
      (categories[st.cat] || 'Все темы') +
      ' · ' +
      pool().length +
      ' ' +
      plural(pool().length) +
      ' · ' +
      (saved ? 'Схематичная карта' : 'Прогресс только до закрытия страницы');
    card();
    draw();
  }
  function plural(n) {
    return n % 10 === 1 && n % 100 !== 11
      ? 'объект'
      : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
        ? 'объекта'
        : 'объектов';
  }
  $('cat').innerHTML =
    '<option value="all">Все темы · ' +
    objects.length +
    '</option>' +
    Object.entries(categories)
      .map(
        ([k, v]) =>
          '<option value="' +
          k +
          '">' +
          v +
          ' · ' +
          objects.filter((o) => o.category === k).length +
          '</option>',
      )
      .join('');
  $('cat').onchange = (e) => {
    st.cat = e.target.value;
    st.games = {};
    st.study = pool()[0].id;
    ensure();
    resetView();
    render();
  };
  root.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => mode(b.dataset.mode)));
  $('sound').onclick = () => {
    st.sound = !st.sound;
    soundUI();
    save();
    if (st.sound) beep(true);
  };
  $('layers').onclick = () => {
    st.pol = !st.pol;
    save();
    draw();
  };
  $('outline').onclick = () => {
    st.outline = !st.outline;
    save();
    draw();
  };
  function modal(title, html) {
    $('mt').textContent = title;
    $('body').innerHTML = html;
    $('modal').showModal();
  }
  const closeDialog = () => $('modal').close();
  $('close').onclick = closeDialog;
  $('modal').onclick = (e) => {
    if (e.target === $('modal')) {
      let r = e.target.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        closeDialog();
    }
  };
  $('guide').onclick = () =>
    modal(
      'Как играть',
      '<p><b>Угадай</b> название места под фиолетовой меткой. На компьютере можно нажать цифру от 1 до 4.</p><p><b>Найди</b> место и нажми на него. Карту можно двигать и увеличивать двумя пальцами.</p><p><b>Изучай</b> карту без счёта. «Контурная карта» убирает рельеф и условные знаки. Кнопка «Страны» добавляет границы. На контурной карте они показаны без названий. Приблизь карту для мелких подписей. Тему можно выбрать кнопкой фильтра рядом с режимами игры.</p><p>В конце раунда повтори ошибки, пропуски и ответы с подсказкой. Они также доступны в настройках.</p><div class="legend"><span class="sw" style="color:#bb783c">▲</span>Горы и вулканы<span class="sw" style="color:#da9c40">▰</span>Пустыни с узором из дюн<span class="sw" style="color:#167bba">≈</span>Реки и озёра<span class="sw" style="color:#167bba">▣</span>Водопады<span class="sw" style="color:#d9533d">➜</span>Тёплые течения<span class="sw" style="color:#206cb8">➜</span>Холодные течения<span class="sw">●</span>Мысы и узкий пролив</div><p class="small">Карта схематичная. Положение объектов и границы приблизительны. Для точной проверки используй атлас. Береговая линия и границы взяты из Natural Earth, масштаб 1:50 млн.</p>',
    );
  function settings() {
    let m = weak(),
      a = pool(),
      n = st.seen.filter((i) => a.some((o) => o.id === i)).length;
    modal(
      'Новый раунд',
      '<p>' +
        (categories[st.cat] || 'Все темы') +
        ' · ' +
        a.length +
        ' ' +
        plural(a.length) +
        '</p><label class="sub" for="length">Сколько вопросов?</label><select class="wide" id="length">' +
        [5, 10, 20, objects.length]
          .map(
            (v) =>
              '<option value="' +
              v +
              '" ' +
              (st.len === v ? 'selected' : '') +
              '>' +
              (v === objects.length ? 'Все объекты темы' : v + ' за раунд') +
              '</option>',
          )
          .join('') +
        '</select><p class="small">В короткой теме вопросы идут по одному разу. В новых раундах сначала встречаются ещё не пройденные места.</p><div class="note">Пройдено в этой теме — ' +
        n +
        ' из ' +
        a.length +
        '.<br>Лучшая серия — ' +
        st.best +
        '.<br>Осталось повторить — ' +
        m.length +
        '.</div><div class="stack">' +
        btn('go', 'Начать заново', 'primary') +
        (m.length ? btn('redo', icon('repeat') + 'Повторить сложные (' + m.length + ')', 'soft') : '') +
        btn('cancel', 'Отмена', 'plain') +
        '</div><p class="small">Новый раунд заменит текущий в выбранном режиме. ' +
        (saved ? 'Прогресс хранится в этом браузере.' : 'Браузер не разрешил сохранять прогресс.') +
        '</p>',
    );
    $('go').onclick = () => {
      st.len = +$('length').value;
      closeDialog();
      begin();
    };
    if (m.length)
      $('redo').onclick = () => {
        closeDialog();
        begin(m.map((o) => o.id));
      };
    $('cancel').onclick = closeDialog;
  }
  $('settings').onclick = settings;
  $('restart').onclick = settings;
  // Масштаб, положение карты и выбор объекта.
  let z = 1,
    cx = 435,
    cy = 395,
    k = 1,
    vx = 0,
    vy = 0,
    vw = 870,
    vh = 790,
    cursor = null;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function resetView() {
    z = 1;
    cx = 435;
    cy = 395;
    cursor = null;
  }
  function layout() {
    let w = svg.clientWidth || 400,
      h = svg.clientHeight || 360;
    k = Math.max(875 / w, 836 / h) / z;
    vw = w * k;
    vh = h * k;
    let dx = (vw * (z - 1)) / 2,
      dy = (vh * (z - 1)) / 2;
    cx = clamp(cx, 435 - dx, 435 + dx);
    cy = clamp(cy, 395 - dy, 395 + dy);
    vx = cx - vw / 2;
    vy = cy - vh / 2;
    svg.setAttribute('viewBox', [vx, vy, vw, vh].join(' '));
  }
  function highlight(o, col) {
    let wid = Math.max(2.7, 3.7 * k),
      s = '';
    if (o.type === 'point')
      return at(
        o.anchor,
        '<circle r="10" fill="' +
          col +
          '" stroke="white" stroke-width="2.5"/><circle r="3" fill="white"/>',
        k,
      );
    if (o.type === 'area') s += poly(o, 'fill="' + col + '" fill-opacity=".22"');
    for (const [color, width] of [
      ['#fff', wid + 3 * k],
      [col, wid],
    ]) {
      let a = 'stroke="' + color + '" stroke-width="' + width + '" stroke-linejoin="round"';
      s += o.type === 'line' ? line(o, a) : poly(o, 'fill="none" ' + a);
    }
    return s;
  }
  function pin(o, col, symbol) {
    let up = (o.anchor[1] - vy) / k > 62,
      dir = up ? -1 : 1;
    let glyph =
      symbol === '?'
        ? '<text y="7" fill="white" font-size="22" font-weight="800" text-anchor="middle">?</text>'
        : '<path d="m-7 0 5 5 10-11" stroke="white" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
    return at(
      o.anchor,
      '<circle class="ping" r="18" fill="none" stroke="' +
        col +
        '" stroke-width="3"/><g class="pin"><path transform="scale(1 ' +
        -dir +
        ')" d="M0-2C-3-8-20-20-20-33a20 20 0 1 1 40 0C20-20 3-8 0-2Z" fill="' +
        col +
        '" stroke="white" stroke-width="2.6"/><g transform="translate(0 ' +
        dir * 33 +
        ')">' +
        glyph +
        '</g></g>',
      k * (svg.clientWidth < 500 ? 0.8 : 1),
    );
  }
  function labelAt(p, name, color, above = false) {
    let width = Math.min(svg.clientWidth - 18, name.length * 7.9 + 25),
      x = clamp(p[0], vx + k * (width / 2 + 6), vx + vw - k * (width / 2 + 6)),
      y = p[1] + (above ? -29 : 29) * k;
    if (p[0] < vx || p[0] > vx + vw || p[1] < vy || p[1] > vy + vh) return '';
    return at(
      [x, y],
      '<rect x="' +
        -width / 2 +
        '" y="-15" width="' +
        width +
        '" height="30" rx="9" fill="' +
        color +
        '" stroke="white" stroke-width="1.6"/><text text-anchor="middle" y="5" font-size="14" font-weight="700" fill="white">' +
        name +
        '</text>',
      k,
    );
  }
  function countryLabels() {
    if (!st.pol || st.outline) return '';
    let rects = [],
      s = '',
      fs = svg.clientWidth < 500 ? 11 : 13;
    for (const [n, d, x, y, size] of [...geo.borders].sort((a, b) => b[4] - a[4])) {
      if (x < vx || x > vx + vw || y < vy || y > vy + vh || size < 6 * k * k) continue;
      let w = (n.length * 0.32 * fs + 3) * k,
        h = fs * 0.65 * k;
      if (rects.some(([a, b, r]) => Math.abs(x - a) < w + r && Math.abs(y - b) < 2 * h)) continue;
      rects.push([x, y, w]);
      s += at(
        [x, y],
        '<text font-size="' +
          fs +
          '" font-weight="650" text-anchor="middle" fill="#30394d" stroke="#fffcf1" stroke-width="3" paint-order="stroke" stroke-linejoin="round">' +
          n +
          '</text>',
        k,
      );
    }
    return s;
  }
  function draw() {
    layout();
    $('plus').disabled = z >= 6;
    $('minus').disabled = z <= 1;
    $('layers').setAttribute('aria-pressed', st.pol);
    $('outline').setAttribute('aria-pressed', st.outline);
    const countryControl = st.outline ? 'Границы стран' : 'Границы и названия стран';
    $('layers').setAttribute('aria-label', countryControl);
    $('layers').title = countryControl;
    $('base').toggleAttribute('hidden', st.outline);
    $('outline-base').toggleAttribute('hidden', !st.outline);
    $('outline-borders').toggleAttribute('hidden', !st.outline || !st.pol);
    $('outline-water').toggleAttribute('hidden', !st.outline);
    $('politics').style.display = st.pol && !st.outline ? '' : 'none';
    $('features').style.display = st.outline ? 'none' : '';
    $('labels').innerHTML = countryLabels();
    let o = cur(),
      s = '',
      ask = st.mode === 'find' && !done() && !answered();
    svg.classList.toggle('aim', ask || learn());
    if (learn() && !st.outline) {
      for (let x of pool())
        if (x !== o)
          s += at(x.anchor, '<circle r="5" fill="#5941bf" stroke="white" stroke-width="1.8"/>', k);
    }
    if (o && !ask) {
      let known = learn() || answered(),
        col = learn() ? '#5034c4' : known ? '#00835a' : '#6540e5';
      s += highlight(o, col);
      if (known) {
        s +=
          at(o.anchor, '<circle r="7" fill="' + col + '" stroke="white" stroke-width="2.5"/>', k) +
          labelAt(o.anchor, o.name, col, (o.anchor[1] - vy) / k > 54);
      } else s += pin(o, col, '?');
      if (answered()) {
        let r = game().results[game().i],
          wrong = r.point || (r.choice !== null && r.choice !== o.id ? objects[r.choice].anchor : null);
        if (wrong)
          s += at(
            wrong,
            '<circle r="12" fill="#c83850" stroke="white" stroke-width="2"/><path d="m-4-4 8 8m0-8-8 8" stroke="white" stroke-width="2.8" stroke-linecap="round"/>',
            k,
          );
      }
    }
    if (cursor)
      s += at(
        cursor,
        '<circle r="12" fill="none" stroke="white" stroke-width="4"/><path d="M-17 0H17M0-17V17" stroke="#172641" stroke-width="2"/><circle r="12" fill="none" stroke="#172641" stroke-width="1.5"/>',
        k,
      );
    $('overlay').innerHTML = s;
  }
  function tap(p) {
    if (learn()) {
      let ranked = pool()
        .map((o) => ({
          o,
          d: Math.min(
            Math.hypot(p[0] - o.anchor[0], p[1] - o.anchor[1]) / k,
            dist(p, o) / k + (o.type === 'area' ? 9 : o.type === 'line' ? 4 : 0),
          ),
        }))
        .sort((a, b) => a.d - b.d);
      if (ranked[0].d < 24) {
        st.study = ranked[0].o.id;
        render();
      }
      return;
    }
    if (st.mode !== 'find' || done() || answered()) return;
    let o = cur(),
      t = Math.max(4, (o.type === 'area' ? 12 : 17) * k),
      ok = dist(p, o) <= t;
    answer(ok, null, ok ? null : p);
  }
  function zoom(f, x = svg.clientWidth / 2, y = svg.clientHeight / 2) {
    let old = z;
    z = clamp(z * f, 1, 6);
    cx += (x - svg.clientWidth / 2) * k * (1 - old / z);
    cy += (y - svg.clientHeight / 2) * k * (1 - old / z);
    draw();
  }
  $('plus').onclick = () => zoom(1.48);
  $('minus').onclick = () => zoom(1 / 1.48);
  $('home').onclick = () => {
    resetView();
    draw();
  };
  const local = (e) => {
      let r = svg.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    },
    toMap = (p) => [vx + p[0] * k, vy + p[1] * k];
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.0015), ...local(e));
    },
    { passive: false },
  );
  let pointers = new Map(),
    moved = false,
    origin,
    gesture;
  function pinch() {
    let [a, b] = [...pointers.values()];
    return {
      x: (a[0] + b[0]) / 2,
      y: (a[1] + b[1]) / 2,
      d: Math.max(2, Math.hypot(a[0] - b[0], a[1] - b[1])),
    };
  }
  svg.onpointerdown = (e) => {
    if (e.button !== 0) return;
    cursor = null;
    svg.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 1) {
      origin = local(e);
      moved = false;
    } else {
      moved = true;
      gesture = pinch();
    }
  };
  svg.onpointermove = (e) => {
    let old = pointers.get(e.pointerId);
    if (!old) return;
    let p = local(e);
    pointers.set(e.pointerId, p);
    if (pointers.size > 1) {
      let n = pinch();
      cx -= (n.x - gesture.x) * k;
      cy -= (n.y - gesture.y) * k;
      zoom(n.d / gesture.d, n.x, n.y);
      gesture = n;
      return;
    }
    if (Math.hypot(p[0] - origin[0], p[1] - origin[1]) > 7) moved = true;
    if (moved) {
      cx -= (p[0] - old[0]) * k;
      cy -= (p[1] - old[1]) * k;
      draw();
    }
  };
  svg.onpointerup = (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (!moved && !pointers.size) tap(toMap(local(e)));
    if (pointers.size > 1) gesture = pinch();
  };
  svg.onpointercancel = svg.onlostpointercapture = (e) => {
    pointers.delete(e.pointerId);
    moved = true;
  };
  svg.onkeydown = (e) => {
    let d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault();
      cursor ??= [cx, cy];
      let step = (e.shiftKey ? 3 : 13) * k;
      cursor = [
        clamp(cursor[0] + d[0] * step, vx, vx + vw),
        clamp(cursor[1] + d[1] * step, vy, vy + vh),
      ];
      draw();
    }
    if (e.key === 'Enter' && cursor && (!answered() || learn())) {
      e.preventDefault();
      tap(cursor);
    }
    if (e.key === '+' || e.key === '=') zoom(1.4);
    if (e.key === '-') zoom(1 / 1.4);
  };
  document.addEventListener('keydown', (e) => {
    const target = e.composedPath()[0];
    if (
      $('modal').open ||
      target.tagName === 'SELECT' ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.repeat ||
      e.defaultPrevented
    )
      return;
    if (/^[1-4]$/.test(e.key)) root.querySelectorAll('.choice')[+e.key - 1]?.click();
    if ((e.key === 'Enter' || e.key === ' ') && answered() && target.tagName !== 'BUTTON') {
      e.preventDefault();
      next();
    }
  });
  ensure();
  render();
  new ResizeObserver(draw).observe(svg);
}
