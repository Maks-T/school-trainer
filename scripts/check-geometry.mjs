// Проверка интерактивных геометрических контрольных: node scripts/check-geometry.mjs
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import * as cad from 'cad-blueprint';
import { CadViewer } from 'cad-blueprint/viewer';
import { chromium } from 'playwright-core';
import { checkGeography } from './check-geography.mjs';
import { GeometryRendererCadBlueprint } from '../geometry/cad-renderer.mjs';
import { buildScene } from '../geometry/core.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const tasks = read('data/geometry/control-02.json');
const knowledge = read('data/geometry/knowledge.json');
const registry = read('data/subjects.json');
const subject = registry.subjects.find((s) => s.id === 'geometry');
const errors = [];
if (!subject || subject.status !== 'ready') errors.push('Геометрия не зарегистрирована как готовый предмет');
const controlTopic = subject?.sections
  ?.flatMap((s) => s.topics || [])
  .find((t) => t.module === 'geometry-control');
if (!controlTopic || !existsSync(join(root, 'geometry/control-view.html')))
  errors.push('Нет модуля geometry-control в каталоге геометрии');
if (tasks.variants.length !== 4) errors.push(`Ожидалось 4 варианта, найдено ${tasks.variants.length}`);
let total = 0;
const knownDraws = new Set([
  'cross-v1',
  'cross-v2',
  'quad-bd',
  'quad-ac',
  'iso-bisector-a',
  'iso-altitude-b',
  'iso-altitude-c',
  'equal-angles',
  'equal-angles-nk',
  'equal-angles-mk',
  'side-relations-v1',
  'side-relations-v2',
  'side-relations-v3',
  'side-relations-v4',
  'proof-medians-1',
  'proof-medians-3',
  'proof-bisectors-side',
  'proof-bisectors-intersect',
]);
for (const variant of tasks.variants) {
  if (variant.tasks.length !== 5) errors.push(`Вариант ${variant.id}: должно быть 5 задач`);
  for (const task of variant.tasks) {
    total++;
    if (!task.statement || !task.answer || !task.steps?.length)
      errors.push(`Вариант ${variant.id}, задача ${task.id}: неполные данные`);
    if (!knownDraws.has(task.draw)) errors.push(`Неизвестный чертёж ${task.draw}`);
    for (const id of task.knowledge || [])
      if (!knowledge[id]) errors.push(`Не найдена тема ${id} для ${variant.id}.${task.id}`);
    for (const [i, step] of task.steps.entries()) {
      if (!step.prompt || !step.explain || !step.hint || !step.options?.length)
        errors.push(`Шаг ${variant.id}.${task.id}.${i + 1}: неполный`);
      if (!Number.isInteger(step.correct) || step.correct < 0 || step.correct >= step.options.length)
        errors.push(`Шаг ${variant.id}.${task.id}.${i + 1}: неверный correct`);
      if (step.drawStep && step.drawStep < 1)
        errors.push(`Шаг ${variant.id}.${task.id}.${i + 1}: drawStep должен быть ≥ 1`);
    }
  }
}
// Структура givens и устойчивость отрисовки: каждый чертёж на каждом шаге без NaN/undefined.
const html = readFileSync(join(root, 'geometry/control-view.html'), 'utf8');
for (const id of [
  'g-step-card',
  'g-back-btn',
  'g-next-btn',
  'g-check-btn',
  'g-hint-btn',
  'g-diagram',
  'g-task-list',
  'g-prereq-links',
  'g-workspace',
]) {
  if (!html.includes(`id="${id}"`))
    errors.push(`В шаблоне геометрии нет элемента #${id}, который нужен geometry-control.js`);
}
assert.deepEqual(errors, []);
assert.equal(total, 20);
const adapter = new GeometryRendererCadBlueprint({ ...cad, CadViewer });
const requiredSides = [
  ['AB CD AD BC', 'AB AC BC AK', 'MN NK MK', 'AB BC AC', 'AB BC AC AK CM'],
  ['AB CD AC DB', 'BA BC AC BM', 'MN NK MK', 'AB BC AC', 'AB BC AC AK CM'],
  ['AB BC CD DA BD', 'AB AC BC AK', 'MN NK MK', 'AB BC AC', 'AB BC AC AK CM'],
  ['AB BC CD DA AC', 'CA CB AB CK', 'MN NK MK', 'AB BC AC', 'AB BC AC AE CD'],
];
function validateGeometry(task, points) {
  const vector = (a, b) => points[a].map((x, i) => x - points[b][i]);
  const length = (a, b) => Math.hypot(...vector(a, b));
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, task.draw + ' ' + a + ' ≠ ' + b);
  const cosine = ([a, v, b]) =>
    vector(a, v).reduce((sum, x, i) => sum + x * vector(b, v)[i], 0) / (length(a, v) * length(b, v));
  if (task.draw.startsWith('cross')) {
    near(length('A', 'B'), length('A', 'O') + length('O', 'B'));
    near(length('C', 'D'), length('C', 'O') + length('O', 'D'));
    if (task.draw === 'cross-v1') {
      near(length('A', 'O'), length('O', 'B'));
      near(length('C', 'O'), length('O', 'D'));
    } else {
      near(length('A', 'O'), length('O', 'D'));
      near(cosine('CAO'), cosine('ODB'));
    }
  }
  if (task.draw === 'quad-ac') {
    near(cosine('CAD'), cosine('BCA'));
    near(cosine('BAC'), cosine('ACD'));
  }
  if (task.draw.startsWith('equal-angles')) {
    const [l, r] = task.draw.endsWith('-nk') ? 'NK' : task.draw.endsWith('-mk') ? 'MK' : 'MN';
    const a = [...'MNK'].find((k) => k !== l && k !== r);
    near(length(l, a), length(r, a));
    near(cosine(a + l + r), cosine(a + r + l));
  }
  if (task.draw.startsWith('iso-')) {
    const [a, l, r, f] =
      task.draw === 'iso-altitude-c' ? 'CABK' : task.draw === 'iso-altitude-b' ? 'BACM' : 'ABCK';
    near(length(l, f), length(f, r));
    near(length(a, l), length(a, r));
    near(cosine(a + f + r), 0);
    near(cosine(l + a + f), cosine(f + a + r));
  }
  if (task.draw.startsWith('proof')) {
    const [k, m] = points.E ? 'ED' : 'KM';
    near(length('A', 'B'), length('B', 'C'));
    if (task.draw.includes('medians')) {
      near(length('A', m), length(m, 'B'));
      near(length('B', k), length(k, 'C'));
    } else {
      near(cosine('BA' + k), cosine(k + 'AC'));
      near(cosine('BC' + m), cosine(m + 'CA'));
    }
    if (points.O) {
      near(length('A', k), length('A', 'O') + length('O', k));
      near(length('C', m), length('C', 'O') + length('O', m));
    }
  }
}
let states = 0;
for (const variant of tasks.variants)
  for (const task of variant.tasks) {
    let last;
    for (let step = 0; step <= task.steps.length; step++) {
      const scene = buildScene(task, step);
      validateGeometry(task, scene.points);
      const doc = adapter.documentFor(scene),
        entities = doc.requireSheet().entities;
      const ids = new Set(entities.map((e) => e.id));
      const expectedLabels = Object.assign(
        {},
        ...Object.entries(task.givens.labels || {})
          .filter(([level]) => Number(level) <= step)
          .map(([, labels]) => labels),
      );
      for (const [name, value] of Object.entries(expectedLabels)) {
        assert.equal(entities.find((e) => e.id === 'length-' + name)?.value, value);
      }
      assert.equal(
        entities.filter((e) => e.id.startsWith('length-')).length,
        Object.keys(expectedLabels).length,
      );
      assert.equal(ids.size, entities.length);
      for (const name of requiredSides[variant.id - 1][task.id - 1].split(' '))
        assert.ok(ids.has('side-' + name), task.draw + ' ' + name);
      const svg = cad.renderSvg(doc);
      assert.ok(svg.includes('data-layer="Base"') && !/NaN|Infinity|undefined/.test(svg));
      assert.notEqual(svg, last);
      last = svg;
      states++;
    }
  }

// Самостоятельные работы на универсальной модели чертежа draw: "figure".
const figureTopics = subject.sections.flatMap((s) => s.topics || [])
  .filter((t) => t.module === 'geometry-control' && t.p !== 'control-02');
assert.ok(figureTopics.some((t) => t.p === 'sr-05'), 'СР № 5 не зарегистрирована в каталоге');
const figureSets = figureTopics.map((t) => [t, read('data/geometry/' + t.p + '.json')]);
for (const [topic, data] of figureSets) {
  for (const field of ['heading', 'subheading', 'sourceLabel', 'variantCaption'])
    assert.ok(data[field], topic.p + ': нет поля ' + field);
  for (const variant of data.variants)
    for (const task of variant.tasks) {
      const where = topic.p + ' ' + variant.id + '.' + task.id;
      assert.equal(task.draw, 'figure', where);
      assert.ok(task.statement && task.answer && task.steps?.length, where + ': неполные данные');
      for (const id of task.knowledge || []) assert.ok(knowledge[id], where + ': нет темы ' + id);
      assert.ok(task.figure.steps.length >= task.steps.length, where + ': мало шагов чертежа');
      for (const [i, step] of task.steps.entries()) {
        assert.ok(step.prompt && step.explain && step.hint && step.options?.length === 3, where + ' шаг ' + (i + 1));
        assert.ok(Number.isInteger(step.correct) && step.correct >= 0 && step.correct < 3, where + ' correct');
        assert.equal(step.drawStep, i + 1, where + ' drawStep');
      }
      const P = task.figure.points;
      const vec = (a, b) => [P[a][0] - P[b][0], P[a][1] - P[b][1]];
      for (const [name, value] of Object.entries(task.figure.checks?.angles || {})) {
        const [a, v, b] = [...name], u = vec(a, v), w = vec(b, v);
        const deg = Math.acos((u[0] * w[0] + u[1] * w[1]) / Math.hypot(...u) / Math.hypot(...w)) * 180 / Math.PI;
        assert.ok(Math.abs(deg - value) < 0.05, where + ' ∠' + name + ' = ' + deg.toFixed(2) + ', ожидалось ' + value);
      }
      for (const [l1, l2] of task.figure.checks?.parallel || []) {
        const a = vec(l1[1], l1[0]), b = vec(l2[1], l2[0]);
        const sin = (a[0] * b[1] - a[1] * b[0]) / Math.hypot(...a) / Math.hypot(...b);
        assert.ok(Math.abs(sin) < 2e-4, where + ': ' + l1 + ' не параллельна ' + l2);
      }
      let last;
      for (let step = 0; step <= task.steps.length; step++) {
        const doc = adapter.documentFor(buildScene(task, step));
        const entities = doc.requireSheet().entities;
        assert.equal(new Set(entities.map((e) => e.id)).size, entities.length, where + ': повтор id');
        const svg = cad.renderSvg(doc);
        assert.ok(svg.includes('data-layer="Base"') && !/NaN|Infinity|undefined/.test(svg), where + ' шаг ' + step);
        assert.notEqual(svg, last, where + ': шаг ' + step + ' не меняет чертёж');
        last = svg;
        states++;
      }
    }
}

const mime = {
  html: 'text/html',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  json: 'application/json',
  jpg: 'image/jpeg',
  png: 'image/png',
};
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (path === '/favicon.ico') {
    res.writeHead(204).end();
    return;
  }
  try {
    const file = readFileSync(join(root, path));
    res
      .writeHead(200, { 'Content-Type': mime[path.split('.').pop()] || 'application/octet-stream' })
      .end(file);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  const system = process.env.CHROMIUM_PATH;
  browser = await chromium.launch({ executablePath: system });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const issues = [];
  // В исходном архиве trainer.html запрашивает необязательные датасеты учителя.
  // Исключение действует только для URL отсутствующего файла открытого параграфа.
  let optionalTeacherUrl;

  page.on('pageerror', (e) => issues.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !(m.location().url === optionalTeacherUrl && m.text().includes('404')))
      issues.push(m.text());
  });
  // Chromium может завершить HEAD с ERR_ABORTED после получения заголовков.
  // Учитываем только уже проверенный ответ на запрос наличия датасета.
  const checkedProbes = new WeakSet();
  page.on('requestfailed', (req) => {
    if (checkedProbes.has(req) && req.failure()?.errorText === 'net::ERR_ABORTED') return;
    issues.push(req.url());
  });
  page.on('response', (r) => {
    if (r.request().method() === 'HEAD' && r.url().endsWith('.teacher.json') &&
        (r.status() === 200 || (r.url() === optionalTeacherUrl && r.status() === 404))) {
      checkedProbes.add(r.request());
    }
    if (r.status() >= 400 && !(r.status() === 404 && r.url() === optionalTeacherUrl))
      issues.push(r.status() + ' ' + r.url());
  });
  const url = 'http://127.0.0.1:' + server.address().port;
  await page.goto(url + '/index.html');
  await page.locator('a[href*=subject]').first().waitFor();
  await page.goto(url + '/subject.html?s=geometry');
  const controlLink = page.locator('a[href="trainer.html?s=geometry&p=control-02"]');
  await controlLink.click();
  await page.waitForURL('**/trainer.html?s=geometry&p=control-02');
  assert.equal(await page.locator('#theme-switch').evaluate(el => getComputedStyle(el).position), 'static');
  assert.ok(await page.locator('#theme-switch button[data-mode="dark"]').isVisible());
  // Native DOM clicks run every registered handler without waiting for scroll animations.
  const click = async (selector) => {
    const el = page.locator(selector).first();
    assert.ok(await el.isVisible(), selector);
    assert.ok(await el.isEnabled(), selector);
    await el.evaluate((button) => button.click());
  };
  const diagram = page.locator('#g-diagram svg');
  await diagram.waitFor();
  const snapshot = () =>
    diagram
      .locator('[data-id]')
      .evaluateAll((nodes) => nodes.map((n) => [n.getAttribute('data-id'), n.outerHTML]));
  await page.setViewportSize({ width: 1440, height: 900 });
  const fixedRandom = await page.evaluateHandle(() => {
    const original = Math.random;
    Math.random = () => 0;
    return original;
  });
  await click('[data-task-index="0"]');
  const firstChoice = page.locator('#g-step-choices [data-choice]').first();
  assert.equal(await firstChoice.getAttribute('data-choice'), '1');
  assert.equal(await firstChoice.locator('.g-choice-letter').textContent(), 'А.');
  await page.evaluate(original => { Math.random = original; }, fixedRandom);
  await fixedRandom.dispose();
  const normalDrawing = await page.locator('.g-diagram-card').boundingBox();
  const normalStep = await page.locator('#g-step-card').boundingBox();
  assert.ok(normalStep.x >= normalDrawing.x + normalDrawing.width);
  assert.equal(normalStep.y, normalDrawing.y);
  await page.locator('#g-workspace').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  const drawingBottom = await page.locator('.g-diagram-card').boundingBox();
  const checkButton = await page.locator('#g-check-btn').boundingBox();
  assert.ok(Math.max(drawingBottom.y + drawingBottom.height, checkButton.y + checkButton.height) <= 900);
  const fullscreen = page.locator('#g-fullscreen');
  const initialDiagram = await snapshot();
  const initialHeight = (await diagram.boundingBox()).height;
  await fullscreen.click();
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
  await page.waitForFunction(
    height => document.querySelector('#g-diagram').clientHeight > height,
    initialHeight
  );
  assert.equal(await fullscreen.getAttribute('aria-pressed'), 'true');
  const drawingCard = await page.locator('.g-diagram-card').boundingBox();
  const stepCard = await page.locator('#g-step-card').boundingBox();
  assert.ok(stepCard.x >= drawingCard.x + drawingCard.width && stepCard.y === drawingCard.y);
  assert.deepEqual(await snapshot(), initialDiagram);
  await page.locator('[data-knowledge]').first().click();
  assert.ok(await page.locator('#g-knowledge-modal').isVisible());
  await page.locator('.g-knowledge-close').click();
  await fullscreen.click();
  await page.waitForFunction(() => !document.documentElement.classList.contains('g-expanded'));
  assert.deepEqual(await snapshot(), initialDiagram);

  await page.evaluate(() => {
    document.documentElement.requestFullscreen = async () => { throw new Error('blocked'); };
  });
  await fullscreen.click();
  await page.waitForFunction(() => document.documentElement.classList.contains('g-expanded'));
  assert.equal(await page.evaluate(() => document.fullscreenElement), null);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.documentElement.classList.contains('g-expanded'));
  assert.deepEqual(await snapshot(), initialDiagram);
  console.log('Полноэкранный режим и расширение в пределах вкладки проверены.');
  await click('[data-view="in"]');
  const zoomed = await diagram.getAttribute('viewBox');
  await click('[data-view="fit"]');
  assert.notEqual(await diagram.getAttribute('viewBox'), zoomed);
  const side = diagram.locator('[data-id="side-AB"]');
  await side.scrollIntoViewIfNeeded();
  const hit = await side.evaluate((el) => {
    const p = el.getPointAtLength(el.getTotalLength() * 0.2).matrixTransform(el.getScreenCTM());
    return { x: p.x, y: p.y };
  });
  await page.mouse.click(hit.x, hit.y);
  assert.ok(await side.evaluate((el) => el.classList.contains('g-selected')));
  const beforePan = await diagram.getAttribute('viewBox');
  await page.mouse.move(hit.x, hit.y);
  await page.mouse.down();
  await page.mouse.move(hit.x + 24, hit.y + 12, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await diagram.getAttribute('viewBox'), beforePan);
  await click('[data-view="fit"]');
  await click('#g-layers summary');
  const toggle = '#g-layers input[value="Base"]';
  await click(toggle);
  assert.equal(await diagram.locator('[data-id="side-AB"]').isVisible(), false);
  await click(toggle);
  for (const variant of tasks.variants) {
    await click('[data-variant="' + variant.id + '"]');
    let checked = 0;
    for (const [index, task] of variant.tasks.entries()) {
      await click('[data-task-index="' + index + '"]');
      assert.equal(await page.locator('#g-problem-text').textContent(), task.statement);
      for (const id of task.knowledge) {
        await click('[data-knowledge="' + id + '"]');
        assert.equal(await page.locator('#g-knowledge-title').textContent(), knowledge[id].title);
        await click('.g-knowledge-close');
      }
      const history = [];
      for (const [i, step] of task.steps.entries()) {
        const initial = await snapshot();
        if (i) {
          assert.deepEqual(initial, history[i - 1]);
          await click('#g-back-btn');
          assert.deepEqual(await snapshot(), history[i - 1]);
          await click('#g-next-btn');
        }
        await click('[data-choice="' + step.correct + '"]');
        await click('#g-check-btn');
        const after = await snapshot();
        assert.notDeepEqual(after, initial);
        const ids = after.map((row) => row[0]);
        assert.deepEqual(
          ids,
          buildScene(task, i + 1).objects.map((o) => o.id),
        );
        if (i) {
          await click('#g-back-btn');
          assert.deepEqual(await snapshot(), history[i - 1]);
          await click('#g-next-btn');
          await click('[data-choice="' + step.correct + '"]');
          await click('#g-check-btn');
          assert.deepEqual(await snapshot(), after);
        }
        history.push(after);
        await click('#g-next-btn');
      }
      assert.equal(await page.locator('#g-final-answer').textContent(), task.answer);
      checked++;
    }
    console.log('Chromium · вариант ' + variant.id + ' · ' + checked + '/5');
  }
  await page.reload();
  await diagram.waitFor();
  assert.equal(await page.locator('#g-progress').textContent(), '20 / 20 задач');
  await page.evaluate(() => localStorage.setItem('school-trainer-theme', 'light'));
  page.once('dialog', dialog => dialog.dismiss());
  await page.locator('#g-reset-progress').click();
  assert.equal(await page.locator('#g-progress').textContent(), '20 / 20 задач');
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#g-reset-progress').click();
  assert.equal(await page.locator('#g-progress').textContent(), '0 / 20 задач');
  assert.equal(await page.locator('.g-task-link.done').count(), 0);
  assert.equal(await page.locator('.g-variant-count').allTextContents().then(items => items.every(item => item === '0 / 5 решено')), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('school-trainer-theme')), 'light');
  await page.reload();
  await diagram.waitFor();
  assert.equal(await page.locator('#g-progress').textContent(), '0 / 20 задач');
  assert.ok(await page.locator('#g-reset-progress').isDisabled());

  for (const [topic, data] of figureSets) {
    const total = data.variants.reduce((n, v) => n + v.tasks.length, 0);
    await page.goto(url + '/subject.html?s=geometry');
    await page.locator('a[href="trainer.html?s=geometry&p=' + topic.p + '"]').click();
    await diagram.waitFor();
    assert.equal(await page.locator('#g-heading').textContent(), data.heading);
    assert.equal(await page.locator('#g-source').textContent(), data.sourceLabel);
    assert.equal(await page.locator('#g-progress').textContent(), '0 / ' + total + ' задач');
    for (const variant of data.variants) {
      await click('[data-variant="' + variant.id + '"]');
      for (const [index, task] of variant.tasks.entries()) {
        await click('[data-task-index="' + index + '"]');
        assert.equal(await page.locator('#g-problem-text').textContent(), task.statement);
        for (const [i, step] of task.steps.entries()) {
          await click('[data-choice="' + step.correct + '"]');
          await click('#g-check-btn');
          assert.deepEqual((await snapshot()).map((row) => row[0]), buildScene(task, i + 1).objects.map((o) => o.id));
          await click('#g-next-btn');
        }
        assert.equal(await page.locator('#g-final-answer').textContent(), task.answer);
      }
      console.log('Chromium · ' + topic.num + ' · вариант ' + variant.id + ' · ' + variant.tasks.length + '/' + variant.tasks.length);
    }
    await page.reload();
    await diagram.waitFor();
    assert.equal(await page.locator('#g-progress').textContent(), total + ' / ' + total + ' задач');
  }
  await page.goto(url + '/trainer.html?s=geometry&p=control-02');
  await diagram.waitFor();
  assert.equal(await page.locator('#g-progress').textContent(), '0 / 20 задач');

  assert.deepEqual(issues, []);
  // Алгебра: решебник СР 2.6 в режиме цепочки, последний шаг вводится с клавиатуры.
  const algebra = read('data/algebra/sr-2-6.json');
  await page.goto(url + '/subject.html?s=algebra');
  await page.locator('a[href="trainer.html?s=algebra&p=sr-2-6"]').click();
  await page.locator('#g-diagram .g-chain-line').first().waitFor();
  assert.equal(await page.locator('script[src*="cad-blueprint"]').count(), 0);
  for (const variant of algebra.variants) {
    await click('[data-variant="' + variant.id + '"]');
    for (const [index, task] of variant.tasks.entries()) {
      await click('[data-task-index="' + index + '"]');
      assert.equal(await page.locator('#g-problem-text').textContent(), task.statement);
      for (const [i, step] of task.steps.entries()) {
        if (task.input && i === task.steps.length - 1) {
          await page.fill('#g-answer-input', task.steps.at(-1).options[1]);
          await click('#g-check-btn');
          assert.ok(await page.locator('#g-step-feedback.bad').isVisible(), 'неверный ввод принят ' + variant.id + '.' + task.id);
          await page.fill('#g-answer-input', task.input.display);
        } else await click('[data-choice="' + step.correct + '"]');
        await click('#g-check-btn');
        assert.equal(await page.locator('#g-diagram .g-chain-line').count(), i + 2);
        await click('#g-next-btn');
      }
      assert.equal(await page.locator('#g-final-answer').textContent(), task.answer);
    }
    console.log('Chromium · алгебра СР 2.6 · вариант ' + variant.label + ' · ' + variant.tasks.length + '/' + variant.tasks.length);
  }
  await page.reload();
  await page.locator('#g-progress').waitFor();
  assert.equal(await page.locator('#g-progress').textContent(), '60 / 60 задач');
  assert.deepEqual(issues, []);

  for (const subject of registry.subjects.filter((s) => s.status === 'ready' && s.id !== 'geometry' &&
      !s.sections.flatMap((x) => x.topics)[0]?.module?.endsWith('-control'))) {
    await page.goto(url + '/subject.html?s=' + subject.id);
    const link = page.locator('a[href*="trainer.html"]').first();
    await link.waitFor();
    const lesson = new URL(await link.getAttribute('href'), url);
    const teacherPath = 'data/' + subject.id + '/p' + lesson.searchParams.get('p') + '.teacher.json';
    optionalTeacherUrl = existsSync(join(root, teacherPath)) ? undefined : url + '/' + teacherPath;
    await page.goto(lesson.href);
    await page.waitForLoadState('networkidle');
    assert.equal(await page.locator('script[src*="cad-blueprint"]').count(), 0);
    assert.equal(await page.locator('link[href^="geometry-control.css"]').count(), 0);
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
      .some(entry => /geometry-control|control-view|cad-blueprint/.test(entry.name))), false);
    if (subject.id === 'geography') {
      assert.ok(await page.locator('#map').isVisible());
      assert.ok(await page.locator('#trainer-lesson').isHidden());
      continue;
    }
    await click('[data-tab="quiz"]');
    assert.ok((await page.locator('#q-options button').count()) > 0);
  }
  assert.deepEqual(issues, []);
  await checkGeography(browser, url, read('data/geography/africa.json').objects);
  const legacyCatalog = structuredClone(registry);
  const legacyTopic = legacyCatalog.subjects.find(s => s.id === 'geometry')
    .sections.flatMap(s => s.topics).find(t => t.p === 'control-02');
  delete legacyTopic.module;
  legacyTopic.href = 'geometry-control.html';
  const catalogRoute = '**/data/subjects.json';
  await page.route(catalogRoute, route => route.fulfill({ json: legacyCatalog }));
  await page.goto(url + '/geometry-control.html');
  await page.locator('a[href="trainer.html?s=geometry&p=control-02"]').click();
  await page.waitForURL('**/trainer.html?s=geometry&p=control-02');
  await diagram.waitFor();
  await page.goto(url + '/subject.html?s=geometry');
  await controlLink.click();
  await diagram.waitFor();
  assert.deepEqual(issues, []);
  await page.unroute(catalogRoute);
  await page.route('**/vendor/cad-blueprint/*.js', (route) => route.abort());
  await page.goto(url + '/trainer.html?s=geometry&p=control-02');
  await page.getByText(/Не удалось показать чертёж/).waitFor();
  await click('[data-knowledge]');
  console.log(
    'Проверено состояний: ' + states + '; прогресс, справочник, другие предметы и ошибка загрузки проверены.',
  );
} finally {
  await browser?.close();
  server.close();
}
