const diff = (a, b) => [a[0] - b[0], a[1] - b[1]];
const move = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
const unit = (d) => d.map((x) => x / Math.hypot(...d));
const normal = ([x, y]) => [-y, x];
const between = (a, b, k = 0.5) => move(a, diff(b, a), k);
const distance = (a, b) => Math.hypot(...diff(a, b));
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
function intersection(a, b, c, d) {
  const ab = diff(b, a),
    cd = diff(d, c);
  return move(a, ab, cross(diff(c, a), cd) / cross(ab, cd));
}

// Координаты в плоскости рисунка, ось Y направлена вниз.
class Scene {
  constructor(points) {
    this.points = points;
    this.objects = [];
  }
  add(kind, id, layer, args, style = {}) {
    this.objects.push({ kind, id, layer, args, style });
  }
  side(name, layer = 'Base', style = {}) {
    this.add(
      'line',
      'side-' + name,
      layer,
      [...name].map((k) => this.points[k]),
      style,
    );
  }
  sides(names) {
    for (const name of names.split(' ')) this.side(name);
  }
  label(id, pos, text, layer = 'Labels', style = {}) {
    this.add('text', id, layer, [pos, text], style);
  }
  vertices(offsets) {
    for (const [name, p] of Object.entries(this.points)) {
      this.add('circle', 'point-' + name, 'Base', [p, 2.5], { fill: 'solid' });
      this.label('label-' + name, move(p, offsets[name] || [0, -15], 1), name);
    }
  }
  area(names, second = false) {
    this.add('polygon', 'triangle-' + names, 'Proof', [[...names].map((k) => this.points[k])], {
      fill: second ? '#dbeafe' : '#ccfbf1',
      lineWeight: 0.1,
    });
  }
  ticks(name, count = 1, t = 0.5) {
    const [a, b] = [...name].map((k) => this.points[k]);
    const d = unit(diff(b, a)),
      n = normal(d);
    for (let i = 0; i < count; i++) {
      const p = move(between(a, b, t), d, (i - (count - 1) / 2) * 5);
      this.add('line', 'tick-' + name + '-' + i, 'Equalities', [move(p, n, -6), move(p, n, 6)]);
    }
  }
  angle(name, count = 1, radius = 23, number = '') {
    const [a, v, b] = [...name].map((k) => this.points[k]);
    const u = unit(diff(a, v)),
      w = unit(diff(b, v));
    const degrees = (d) => (Math.atan2(d[1], d[0]) * 180) / Math.PI;
    for (let i = 0; i < count; i++) {
      this.add('arc', 'angle-' + name + '-' + i, 'Angles', [v, radius + 5 * i, degrees(u), degrees(w)], {
        counterclockwise: cross(u, w) > 0,
      });
    }
    if (number)
      this.label('number-' + name, move(v, unit(move(u, w, 1)), radius + count * 5 + 8), number, 'Angles');
  }
  right(name) {
    const [a, v, b] = [...name].map((k) => this.points[k]);
    const u = unit(diff(a, v)),
      w = unit(diff(b, v)),
      p = move(v, u, 12),
      q = move(v, w, 12);
    this.add('polyline', 'right-' + name, 'Angles', [[p, move(p, w, 12), q]]);
  }
}

function crossing(draw, step) {
  const first = draw === 'cross-v1';
  const points = first
    ? { A: [65, 245], B: [355, 65], C: [170, 65], D: [250, 245], O: [210, 155] }
    : { A: [115, 180], B: [335, 180], O: [190, 180] };
  if (!first) {
    // AO = OD = 75, OB = OC = 145. Обе пары лежат на пересекающихся прямых.
    points.D = move(points.O, [0.4, Math.sqrt(0.84)], 75);
    points.C = move(points.O, [0.4, Math.sqrt(0.84)], -145);
  }
  const s = new Scene(points);
  if (step >= 2) {
    s.area(first ? 'AOD' : 'AOC');
    s.area(first ? 'BOC' : 'DOB', true);
  }
  s.sides(first ? 'AB CD AD BC' : 'AB CD AC DB');
  s.ticks('AO');
  s.ticks(first ? 'OB' : 'OD');
  if (first) {
    s.ticks('CO', 2);
    s.ticks('OD', 2);
  } else {
    s.angle('OAC');
    s.angle('ODB');
  }
  if (step >= 1) {
    s.angle(first ? 'AOD' : 'AOC', first ? 1 : 2);
    s.angle(first ? 'BOC' : 'DOB', first ? 1 : 2);
  }
  s.vertices({ A: [-12, 11], B: [12, 0], C: [-9, -11], D: [8, 12], O: [16, -5] });
  return s;
}

function quadrilateral(draw, step) {
  const bd = draw === 'quad-bd';
  const s = new Scene(
    bd
      ? { A: [65, 250], B: [150, 70], C: [385, 70], D: [300, 250] }
      : { A: [145, 250], B: [55, 70], C: [290, 70], D: [380, 250] },
  );
  if (step >= 2) {
    s.area(bd ? 'ABD' : 'ABC');
    s.area(bd ? 'CDB' : 'CDA', true);
  }
  s.sides('AB BC CD DA');
  const diagonal = bd ? 'BD' : 'AC';
  s.side(diagonal, step ? 'Proof' : 'Base');
  if (step) s.ticks(diagonal, 3);
  if (bd) {
    s.ticks('AD');
    s.ticks('BC');
    s.angle('DBC', 1, 27, '1');
    s.angle('BDA', 1, 27, '2');
  } else {
    s.angle('CAD', 1, 29, '1');
    s.angle('BCA', 1, 29, '2');
    s.angle('BAC', 2, 25, '3');
    s.angle('ACD', 2, 25, '4');
  }
  s.vertices({ A: [-9, 13], B: [-9, -11], C: [8, -11], D: [10, 12] });
  return s;
}

function cevian(task, step) {
  const bisector = task.draw === 'iso-bisector-a';
  const [a, l, r, f] = bisector ? 'ABCK' : task.draw === 'iso-altitude-b' ? 'BACM' : 'CABK';
  // Отношение половины основания к высоте из условий каждой задачи.
  const ratio = bisector ? (task.givens.labels[0].AB ? 12 / 16 : 8 / 15) : 5 / 12;
  const half = 200 * ratio;
  const s = new Scene({ [a]: [210, 50], [l]: [210 - half, 250], [r]: [210 + half, 250], [f]: [210, 250] });
  if (step >= 3 || (step === 2 && a === 'C'))
    s.area(a === 'C' && step === 3 ? a + l + r : a + f + (bisector ? l : r));
  s.sides([a + l, a + r, l + r].join(' '));
  s.side(a + f, 'Construction');
  s.ticks(a + l);
  s.ticks(a + r);
  if (bisector) {
    s.angle(l + a + f, 1, 37);
    s.angle(f + a + r, 1, 37);
  } else s.right(a + f + r);
  if (step) {
    s.ticks(l + f, 2);
    s.ticks(f + r, 2);
  }
  s.vertices({ [l]: [-9, 13], [r]: [9, 13], [f]: [0, 15] });
  return s;
}

function equalAngles(task, step) {
  const base = { 'equal-angles': 'MN', 'equal-angles-nk': 'NK', 'equal-angles-mk': 'MK' }[task.draw];
  const [l, r] = base,
    a = [...'MNK'].find((k) => !base.includes(k));
  const values = Object.assign({}, ...Object.values(task.givens.labels));
  const length = (i, j) => parseFloat(values[i + j] || values[j + i]);
  const half = length(l, r) / 2,
    leg = length(a, l);
  const height = (130 * Math.sqrt(leg ** 2 - half ** 2)) / half;
  const s = new Scene({ [l]: [80, 245], [r]: [340, 245], [a]: [210, 245 - height] });
  s.sides('MN NK MK');
  s.angle(a + l + r);
  s.angle(l + r + a);
  if (step) {
    s.ticks(l + a);
    s.ticks(r + a);
  }
  s.vertices({ [l]: [-12, 10], [r]: [12, 10] });
  return s;
}

function sideRelations(task, step) {
  // Построение по трём длинам, масштаб единый. Самую длинную сторону кладём горизонтально.
  const values = task.givens.labels[3];
  const sorted = Object.keys(values).sort((a, b) => parseFloat(values[b]) - parseFloat(values[a]));
  const [l, r] = sorted[0],
    a = [...'ABC'].find((k) => k !== l && k !== r);
  const length = (i, j) => parseFloat(values[i + j] || values[j + i]);
  const base = length(l, r),
    left = length(l, a),
    right = length(r, a);
  const x = (left ** 2 + base ** 2 - right ** 2) / (2 * base),
    scale = 310 / base;
  const s = new Scene({
    [l]: [55, 245],
    [r]: [365, 245],
    [a]: [55 + x * scale, 245 - Math.sqrt(left ** 2 - x ** 2) * scale],
  });
  if (step >= 2) s.area('ABC');
  s.sides('AB BC AC');
  s.vertices({ [l]: [-13, 8], [r]: [13, 8] });
  return s;
}

function proof(draw, step) {
  const A = [65, 255],
    B = [210, 45],
    C = [355, 255];
  const medians = draw.startsWith('proof-medians');
  const intersect = draw === 'proof-medians-3' || draw === 'proof-bisectors-intersect';
  const [k, m] = draw === 'proof-bisectors-intersect' ? 'ED' : 'KM';
  const t = medians ? 0.5 : distance(A, B) / (distance(A, B) + distance(A, C));
  const K = between(B, C, t),
    M = between(B, A, t);
  const points = { A, B, C, [k]: K, [m]: M };
  if (intersect) points.O = intersection(A, K, C, M);
  const s = new Scene(points);
  if (step && medians) {
    s.area('AMC');
    s.area('CKA', true);
  }
  if (step && !intersect && !medians) {
    s.area('ABK');
    s.area('CBM', true);
  }
  if (step >= 3 && !medians && intersect) s.area('AOC');
  s.sides('AB BC AC');
  s.ticks('AB', 1, 0.84);
  s.ticks('BC', 1, 0.16);
  s.side('A' + k, 'Construction');
  s.side('C' + m, 'Construction');
  if (medians && step >= 2) {
    for (const name of ['AM', 'MB', 'BK', 'KC']) s.ticks(name, 2);
    s.angle('MAC', 1, 45);
    s.angle('KCA', 1, 45);
  }
  if (medians && step >= 3) {
    s.angle(intersect ? 'KAC' : 'AMC', 2, 18);
    s.angle(intersect ? 'MCA' : 'CKA', 2, 18);
  }
  if (!medians && !intersect && step >= 2) {
    s.angle('BAK');
    s.angle('BCM');
    s.angle('ABC', 2);
    if (step >= 3) {
      s.ticks('BK', 3);
      s.ticks('BM', 3);
    }
  }
  if (!medians && intersect && step) {
    s.angle('BAC', 2, 43);
    s.angle('BCA', 2, 43);
    if (step >= 2) {
      s.angle('OAC');
      s.angle('ACO');
    }
    if (step >= 3) {
      s.ticks('AO', 3);
      s.ticks('OC', 3);
    }
  }
  s.vertices({ A: [-9, 12], C: [9, 12], [m]: [-15, 0], [k]: [15, 0], O: [0, 15] });
  return s;
}

// Универсальная модель: точки, прямые, дуги углов и подписи задаются в task.figure.
// base рисуется всегда, steps[i] добавляется начиная с состояния i + 1.
function figure(task, step) {
  const f = task.figure;
  const s = new Scene(f.points);
  const parts = [f.base || {}, ...(f.steps || []).slice(0, step)];
  for (const part of parts)
    for (const [name, second] of part.areas || []) s.area(name, second);
  for (const part of parts) {
    for (const [center, radius] of part.circles || [])
      s.add('circle', 'circle-' + center, 'Base', [s.points[center], radius]);
    for (const [name, layer] of part.lines || []) s.side(name, layer || 'Base');
    for (const [name, count, t] of part.ticks || []) s.ticks(name, count, t);
    for (const [name, count, radius, number] of part.angles || []) s.angle(name, count, radius, number);
    for (const t of part.texts || []) s.label('text-' + t.id, t.at, t.text, t.layer || 'Labels', { height: 12 });
  }
  for (const [name, offset] of Object.entries(f.vertices || {})) {
    const p = s.points[name];
    s.add('circle', 'point-' + name, 'Base', [p, 2.5], { fill: 'solid' });
    s.label('label-' + name, move(p, offset, 1), name);
  }
  return s;
}

function measurements(scene, task, step) {
  const { points } = scene;
  const center = Object.values(points).reduce((p, q) => move(p, q, 1 / Object.keys(points).length), [0, 0]);
  const all = Object.entries(task.givens.labels || {}).filter(([n]) => Number(n) <= step);
  for (const [name, value] of Object.entries(Object.assign({}, ...all.map(([, v]) => v)))) {
    const [a, b] = [...name].map((k) => points[k]);
    if (a[0] === b[0]) {
      const at = move(between(a, b, 0.72), [1, 0], 5);
      scene.label('length-' + name, at, value, 'Measurements', { height: 10, anchor: 'middle-left' });
      continue;
    }
    const d = unit(diff(b, a)),
      p = between(a, b);
    let n = normal(d);
    if (n[0] * (p[0] - center[0]) + n[1] * (p[1] - center[1]) < 0) n = n.map((x) => -x);
    const fullBase = a[1] === b[1] && Object.values(points).some((q) => distance(q, p) < 0.001);
    const at = move(p, n, fullBase ? 35 : 17);
    const anchor = n[0] > 0.3 ? 'middle-left' : n[0] < -0.3 ? 'middle-right' : 'middle-center';
    scene.label('length-' + name, at, value, 'Measurements', { height: 10, anchor });
  }
}

function construct(task, step) {
  const draw = task.draw;
  let s;
  if (draw === 'figure') s = figure(task, step);
  else if (draw.startsWith('cross-')) s = crossing(draw, step);
  else if (draw.startsWith('quad-')) s = quadrilateral(draw, step);
  else if (draw.startsWith('iso-')) s = cevian(task, step);
  else if (draw.startsWith('equal-angles')) s = equalAngles(task, step);
  else if (draw.startsWith('side-relations-')) s = sideRelations(task, step);
  else if (draw.startsWith('proof-')) s = proof(draw, step);
  else throw new Error('Неизвестная модель чертежа: ' + draw);
  measurements(s, task, step);
  const ys = Object.values(s.points).map((p) => p[1]);
  const top = Math.min(...ys) - 40,
    bottom = Math.max(...ys) + 64;
  (task.givens.lines || []).forEach((value, i) =>
    s.label('given-' + i, [55, top + i * 17 - (task.givens.lines.length - 1) * 17], value, 'Given', {
      height: 11,
      anchor: 'middle-left',
    }),
  );
  const caption = task.givens.captions?.[step];
  if (caption) s.label('conclusion', [210, bottom], caption, 'Proof', { height: 11 });
  return s;
}

export function buildScene(task, step = 0) {
  const scene = construct(task, step);
  const initial = step === 0 ? scene : construct(task, 0);
  const givens = new Map(initial.objects.map((o) => [o.id, o]));
  for (const obj of scene.objects) {
    const original = givens.get(obj.id);
    obj.given = Boolean(original && (obj.kind !== 'text' || obj.args[1] === original.args[1]));
  }
  return scene;
}
