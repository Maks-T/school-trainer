import {buildScene} from './geometry/core.mjs?v=sr05-1';
import {GeometryRendererCadBlueprint} from './geometry/cad-renderer.mjs';

const G_KNOWLEDGE_URL = 'data/geometry/knowledge.json';
// Ключ control-02 сохранён прежним, чтобы не потерять уже решённые задачи.
const gStorageKey = p => p === 'control-02' ? 'school-trainer.geometry.control02.completed.v1' : `school-trainer.geometry.${p}.completed.v1`;
let G_STORAGE_KEY = gStorageKey('control-02');
let gData = null, gKnowledge = null, gVariant = 1, gTask = null, gTaskIndex = 0, gStepIndex = 0;
let gSelected = null, gPassedCurrent = false, gCompleted = {};

function loadCompleted() {
  try { return JSON.parse(localStorage.getItem(G_STORAGE_KEY) || '{}'); }
  catch (_) { return {}; }
}
function saveCompleted() {
  try { localStorage.setItem(G_STORAGE_KEY, JSON.stringify(gCompleted)); } catch (_) { /* storage may be unavailable */ }
}
const $g = id => document.getElementById(id);

export async function initGeometryControl(topic, subject = { id: 'geometry' }) {
  try {
    const subjectId = subject.id || 'geometry';
    G_STORAGE_KEY = subjectId === 'geometry' ? gStorageKey(topic.p) : `school-trainer.${subjectId}.${topic.p}.completed.v1`;
    gCompleted = loadCompleted();
    const geometry = subjectId === 'geometry';
    document.documentElement.style.setProperty('--primary', geometry ? '#7c3aed' : subject.color);
    document.documentElement.style.setProperty('--primary-hover', geometry ? '#6d28d9' : subject.color);
    document.documentElement.style.setProperty('--subject-soft', geometry ? '#ede9fe' : subject.colorSoft);
    const knowledgeUrl = geometry ? G_KNOWLEDGE_URL : `data/${subjectId}/knowledge.json`;
    const [tasksRes, knowledgeRes] = await Promise.all([fetch(`data/${subjectId}/` + encodeURIComponent(topic.p) + '.json'), fetch(knowledgeUrl)]);
    if (!tasksRes.ok || !knowledgeRes.ok) throw new Error('Не удалось загрузить данные геометрии');
    [gData, gKnowledge] = await Promise.all([tasksRes.json(), knowledgeRes.json()]);
    fillHeader(subject);
    renderVariantCards();
    updateProgress();
    bindGeometryEvents();
    selectVariant(1, { initial: true });
  } catch (error) {
    console.error(error);
    $g('g-variants').innerHTML = '<p class="g-load-error">Не удалось загрузить задания. Проверь, что сайт запущен через локальный сервер.</p>';
    $g('g-problem-title').textContent = 'Не удалось загрузить задачу';
  }
}

function bindFullscreen() {
  const button = $g('g-fullscreen');
  const root = document.documentElement;
  let expanded = false;

  function updateLayout() {
    const active = expanded || document.fullscreenElement === root;
    root.classList.toggle('g-expanded', active);
    button.setAttribute('aria-pressed', String(active));
    button.textContent = active ? 'Выйти из полноэкранного режима' : 'На весь экран';
    // Пересчитать масштаб после того, как браузер применит размеры новой раскладки.
    requestAnimationFrame(() => requestAnimationFrame(() => renderer?.viewer?.fitToView()));
  }

  button.addEventListener('click', async () => {
    if (document.fullscreenElement === root) {
      await document.exitFullscreen();
    } else if (expanded) {
      expanded = false;
      updateLayout();
    } else {
      try {
        await root.requestFullscreen();
      } catch {
        expanded = true;
        updateLayout();
      }
    }
  });

  document.addEventListener('fullscreenchange', updateLayout);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expanded && $g('g-knowledge-modal').hidden) {
      expanded = false;
      updateLayout();
    }
  });
}

function bindGeometryEvents() {
  bindFullscreen();
  $g('g-controls').addEventListener('click',event=>{
    const action=event.target.dataset.view;
    if (action==='fit') renderer.viewer.fitToView();
    if (action==='in') renderer.viewer.zoomIn();
    if (action==='out') renderer.viewer.zoomOut();
  });
  $g('g-layers').addEventListener('change',event=>{
    renderer.viewer.setLayerVisible(event.target.value,event.target.checked);
  });
  $g('g-hint-btn').addEventListener('click', () => {
    const step = currentStep();
    $g('g-hint').textContent = step.hint;
    $g('g-hint').hidden = false;
  });
  $g('g-check-btn').addEventListener('click', checkCurrentStep);
  $g('g-next-btn').addEventListener('click', advanceStep);
  $g('g-back-btn').addEventListener('click', previousStep);
  $g('g-restart-btn').addEventListener('click', restartTask);
  $g('g-reset-progress').addEventListener('click', () => {
    if (!window.confirm('Сбросить прогресс всех вариантов этой работы?')) return;
    gCompleted = {};
    saveCompleted();
    updateProgress();
    renderTaskNavigation();
    restartTask();
  });
  $g('g-knowledge-modal').addEventListener('click', event => {
    if (event.target.matches('[data-close-knowledge]')) closeKnowledge();
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeKnowledge(); });
}

function fillHeader(subject) {
  const text = (id, value) => { if (value && $g(id)) $g(id).textContent = value; };
  if (gData.mode === 'chain') {
    text('g-icon', subject.icon);
    text('g-intro', 'Выбери вариант и задачу. Решение открывается постепенно: на каждом шаге выбери верное преобразование, а последний шаг запиши сам. Запись решения дополняется после каждого шага.');
    text('g-diagram-title', 'Запись решения');
    text('g-diagram-caption', 'Новая строка появляется после каждого верного шага');
    $g('g-legend').hidden = true;
  }
  text('g-source', gData.sourceLabel);
  text('g-heading', gData.heading);
  text('g-subheading', gData.subheading);
  text('g-variant-caption', gData.variantCaption);
}
function totalTasks() { return gData ? gData.variants.reduce((n, v) => n + v.tasks.length, 0) : 0; }
function solvedCount() {
  if (!gData) return 0;
  return gData.variants.reduce((n, v) => n + v.tasks.filter(t => gCompleted[taskKey(v.id, t.id)]).length, 0);
}
function tasksWord(n) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'задание';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'задания';
  return 'заданий';
}
function renderVariantCards() {
  const completedCount = solvedCount();
  $g('g-variants').innerHTML = gData.variants.map(v => {
    const count = v.tasks.filter(t => gCompleted[taskKey(v.id, t.id)]).length;
    return `<button class="g-variant ${v.id === gVariant ? 'active' : ''}" type="button" data-variant="${v.id}">
      <strong>Вариант ${v.label || v.id}</strong><small>${v.tasks.length} ${tasksWord(v.tasks.length)} · полный разбор</small><span class="g-variant-count">${count} / ${v.tasks.length} решено</span></button>`;
  }).join('');
  $g('g-variants').querySelectorAll('[data-variant]').forEach(button => button.addEventListener('click', () => selectVariant(Number(button.dataset.variant))));
  $g('g-progress').textContent = `${completedCount} / ${totalTasks()} задач`;
  $g('g-reset-progress').disabled = completedCount === 0;
}
function taskKey(variant, task) { return `${variant}-${task}`; }
function updateProgress() {
  $g('g-progress').textContent = `${solvedCount()} / ${totalTasks()} задач`;
  if (gData) renderVariantCards();
}
function selectVariant(id, options = {}) {
  gVariant = id;
  gTaskIndex = 0;
  const variant = gData.variants.find(v => v.id === id);
  // При первом открытии страницы всегда показываем задание 1; при ручном выборе варианта — первое нерешённое.
  const firstNotDone = variant.tasks.findIndex(t => !gCompleted[taskKey(id, t.id)]);
  if (!options.initial && firstNotDone >= 0) gTaskIndex = firstNotDone;
  $g('g-workspace').hidden = false;
  $g('g-start-note').hidden = true;
  renderVariantCards();
  renderTaskNavigation();
  selectTask(gTaskIndex);
  if (!options.initial) $g('g-workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function activeVariant() { return gData.variants.find(v => v.id === gVariant); }
function renderTaskNavigation() {
  $g('g-nav-variant').textContent = `Вариант ${activeVariant().label || gVariant}`;
  $g('g-task-list').innerHTML = activeVariant().tasks.map((task, i) => {
    const done = !!gCompleted[taskKey(gVariant, task.id)];
    return `<button type="button" class="g-task-link ${i === gTaskIndex ? 'active' : ''} ${done ? 'done' : ''}" data-task-index="${i}">
      <span class="g-task-number">${done ? '✓' : task.id}</span><span class="g-task-link-text">${escapeHtml(task.title)}</span></button>`;
  }).join('');
  $g('g-task-list').querySelectorAll('[data-task-index]').forEach(button => button.addEventListener('click', () => {
    gTaskIndex = Number(button.dataset.taskIndex);
    renderTaskNavigation(); selectTask(gTaskIndex);
  }));
}
function selectTask(index) {
  gTaskIndex = index;
  gTask = activeVariant().tasks[index];
  choiceOrder = shuffleTaskChoices(gTask);
  gStepIndex = 0; gSelected = null; gPassedCurrent = false;
  $g('g-final').hidden = true;
  $g('g-step-card').hidden = false;
  renderTaskNavigation();
  $g('g-problem-meta').textContent = `Вариант ${activeVariant().label || gVariant} · Задание ${gTask.id}`;
  $g('g-problem-title').textContent = gTask.title;
  $g('g-problem-type').textContent = gTask.type;
  $g('g-problem-text').textContent = gTask.statement;
  $g('g-prereq-links').innerHTML = gTask.knowledge.filter(id => gKnowledge[id]).map(id => {
    const item = gKnowledge[id];
    return `<button class="g-knowledge-link" type="button" data-knowledge="${id}" title="Открыть тему: ${escapeAttr(item.title)}">${escapeHtml(item.title)}</button>`;
  }).join('');
  $g('g-prereq-summary').textContent = gTask.summary;
  $g('g-prereq-links').querySelectorAll('[data-knowledge]').forEach(button => button.addEventListener('click', () => openKnowledge(button.dataset.knowledge)));
  renderCurrentStep();
}
let choiceOrder = [];

function shuffleTaskChoices(task) {
  return task.steps.map(step => {
    const indices = step.options.map((_, index) => index);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    return indices;
  });
}

function currentStep() { return gTask.steps[gStepIndex]; }
function renderCurrentStep(solved = false) {
  const step = currentStep();
  gSelected = null; gPassedCurrent = false;
  $g('g-step-title').textContent = step.title;
  $g('g-step-counter').textContent = `${gStepIndex + 1} / ${gTask.steps.length}`;
  $g('g-step-prompt').textContent = step.prompt;
  $g('g-step-track').innerHTML = gTask.steps.map((_, i) => `<span class="${i <= gStepIndex ? 'done' : ''}"></span>`).join('');
  gChoiceFallback = solved ? gChoiceFallback : false;
  gInputFails = 0;
  if (isInputStep()) renderInputStep(solved);
  else $g('g-step-choices').innerHTML = choiceOrder[gStepIndex].map((optionIndex, i) => `<button type="button" class="g-choice" data-choice="${optionIndex}"><span class="g-choice-letter">${String.fromCharCode(1040 + i)}.</span><span>${escapeHtml(step.options[optionIndex])}</span></button>`).join('');
  $g('g-step-choices').querySelectorAll('[data-choice]').forEach(button => button.addEventListener('click', () => selectChoice(Number(button.dataset.choice))));
  $g('g-step-feedback').textContent = '';
  $g('g-step-feedback').className = 'g-step-feedback';
  $g('g-hint').hidden = true; $g('g-hint').textContent = '';
  $g('g-check-btn').hidden = false; $g('g-check-btn').disabled = true;
  $g('g-next-btn').hidden = true;
  $g('g-back-btn').hidden = gStepIndex === 0;
  $g('g-draw-step').textContent = gStepIndex === 0 ? (chainMode() ? 'Условие' : 'Исходный рисунок') : `После шага ${gStepIndex}`;
  if (!solved) showDiagram(gTask, Math.max(0, (step.drawStep || gStepIndex + 1) - 1));
  if (solved) showStepSolved(step);
}
function showStepSolved(step) {
  gSelected = step.correct; gPassedCurrent = true;
  const feedback = $g('g-step-feedback');
  feedback.className = 'g-step-feedback good';
  feedback.textContent = 'Верно! ' + step.explain;
  $g('g-step-choices').querySelectorAll('[data-choice]').forEach(button => {
    button.disabled = true;
    button.classList.toggle('correct', Number(button.dataset.choice) === step.correct);
  });
  const answerInput = $g('g-answer-input');
  if (answerInput) {
    if (!answerInput.value.trim()) answerInput.value = gTask.input.display;
    answerInput.disabled = true;
    answerInput.classList.add('correct');
    $g('g-step-choices').querySelectorAll('button').forEach(button => { button.disabled = true; });
  }
  $g('g-check-btn').hidden = true;
  $g('g-next-btn').hidden = false;
  $g('g-next-btn').textContent = gStepIndex === gTask.steps.length - 1 ? 'Завершить задачу ✓' : 'Следующий шаг →';
  showDiagram(gTask, step.drawStep || gStepIndex + 1);
  $g('g-draw-step').textContent = chainMode() ? `После шага ${gStepIndex + 1}` : `Вывод шага ${gStepIndex + 1}`;
}
function previousStep() {
  if (gStepIndex === 0) return;
  gStepIndex--;
  renderCurrentStep(true);
}
function selectChoice(index) {
  if (gPassedCurrent) return;
  gSelected = index;
  $g('g-step-choices').querySelectorAll('[data-choice]').forEach(button => button.classList.toggle('selected', Number(button.dataset.choice) === index));
  $g('g-check-btn').disabled = false;
}
function checkCurrentStep() {
  if (isInputStep() && !gPassedCurrent) return checkInputStep();
  if (gSelected === null || gPassedCurrent) return;
  const step = currentStep();
  const correct = gSelected === step.correct;
  const feedback = $g('g-step-feedback');
  if (!correct) {
    feedback.className = 'g-step-feedback bad';
    feedback.textContent = 'Пока неверно. ' + (step.hint || 'Попробуй ещё раз, опираясь на условие и определения.');
    $g('g-step-choices').querySelectorAll('[data-choice]').forEach(button => {
      button.classList.toggle('wrong', Number(button.dataset.choice) === gSelected);
    });
    return;
  }
  showStepSolved(step);
}
function advanceStep() {
  if (!gPassedCurrent) return;
  if (gStepIndex < gTask.steps.length - 1) {
    gStepIndex++;
    renderCurrentStep();
  } else {
    gCompleted[taskKey(gVariant, gTask.id)] = true;
    saveCompleted();
    $g('g-step-card').hidden = true;
    $g('g-final-answer').textContent = gTask.answer;
    $g('g-final').hidden = false;
    renderTaskNavigation(); updateProgress();
  }
}
function restartTask() {
  choiceOrder = shuffleTaskChoices(gTask);
  gStepIndex = 0; gSelected = null; gPassedCurrent = false;
  $g('g-final').hidden = true; $g('g-step-card').hidden = false;
  renderCurrentStep();
}
function openKnowledge(id) {
  const item = gKnowledge[id]; if (!item) return;
  $g('g-knowledge-title').textContent = item.title;
  $g('g-knowledge-body').innerHTML = `<p>${escapeHtml(item.definition)}</p><h3>Что важно запомнить</h3><ul>${item.rules.map(rule => `<li>${escapeHtml(rule)}</li>`).join('')}</ul><h3>Как применить в задаче</h3><p>${escapeHtml(item.apply)}</p>`;
  $g('g-knowledge-related').textContent = item.related || '';
  $g('g-knowledge-modal').hidden = false;
}
function closeKnowledge() { $g('g-knowledge-modal').hidden = true; }
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttr(value) { return escapeHtml(value); }


let renderer;
function showDiagram(task,step) {
  const host = $g('g-diagram');
  if (task.draw === 'chain') return showChain(host, task, step);
  try {
    renderer ??= new GeometryRendererCadBlueprint(window.CadBlueprint,host);
    renderer.show(buildScene(task,step),task);
    for (const input of document.querySelectorAll('#g-layers input')) {
      if (!input.checked) renderer.viewer.setLayerVisible(input.value,false);
    }
    $g('g-controls').hidden=false;
  } catch (error) {
    renderer?.viewer?.destroy();
    renderer=undefined;
    host.textContent='Не удалось показать чертёж. Проверьте наличие локальной библиотеки cad-blueprint и обновите страницу.';
    $g('g-controls').hidden=true;
    console.error(error);
  }
}


// ---------- Режим «цепочка преобразований» (алгебра) ----------
let gChoiceFallback = false, gInputFails = 0;
function chainMode() { return gData?.mode === 'chain'; }
function isInputStep() {
  return !!(gTask?.input && gStepIndex === gTask.steps.length - 1 && !gChoiceFallback);
}
function showChain(host, task, step) {
  host.classList.add('g-chain');
  const lines = task.chain.slice(0, step + 1);
  host.innerHTML = lines.map((line, i) => {
    const fresh = i === lines.length - 1 && i > 0 ? ' new' : '';
    const prefix = line.kind === 'm' ? '<span class="g-chain-eq">=</span>' : '';
    return `<div class="g-chain-line g-chain-${line.kind}${fresh}" data-id="chain-${i}">${prefix}<span>${escapeHtml(line.text)}</span></div>`;
  }).join('');
}
const G_INPUT_PROMPTS = {
  polynomial: 'Запиши результат сам: многочлен стандартного вида.',
  product: 'Запиши результат сам: произведение двучленов.',
  number: 'Запиши ответ сам: одно число.',
};
const G_INPUT_EXAMPLES = { polynomial: 'Например: 3k^2 - 5', product: 'Например: (k - 7)(k + 7)', number: 'Например: 125' };
const G_INPUT_KEYS = [['²', 'x²'], ['³', 'x³'], ['⁴', 'x⁴'], ['^', 'xⁿ'], ['/', 'a/b'], ['(', '('], [')', ')'], ['−', '−']];
function renderInputStep(solved) {
  const step = currentStep();
  $g('g-step-prompt').textContent = step.prompt + ' ' + G_INPUT_PROMPTS[gTask.input.form];
  $g('g-step-choices').innerHTML = `<div class="g-answer">
    <input id="g-answer-input" class="g-answer-input" type="text" inputmode="text" autocomplete="off" spellcheck="false" aria-label="Ответ" placeholder="${G_INPUT_EXAMPLES[gTask.input.form]}">
    <div class="g-answer-keys">${G_INPUT_KEYS.map(([key, label]) => `<button type="button" class="g-answer-key" data-key="${key}" aria-label="Вставить ${label}">${label}</button>`).join('')}</div>
    <p class="g-answer-help">Степень: x^2 или кнопка ². Дробь: 1/5m^2. Десятичная запятая: 0,09.</p></div>`;
  const input = $g('g-answer-input');
  input.addEventListener('input', () => { $g('g-check-btn').disabled = !input.value.trim(); });
  input.addEventListener('keydown', event => { if (event.key === 'Enter' && input.value.trim()) checkCurrentStep(); });
  $g('g-step-choices').querySelectorAll('[data-key]').forEach(button => button.addEventListener('click', () => {
    const at = input.selectionStart ?? input.value.length;
    input.value = input.value.slice(0, at) + button.dataset.key + input.value.slice(input.selectionEnd ?? at);
    input.focus();
    input.setSelectionRange(at + button.dataset.key.length, at + button.dataset.key.length);
    $g('g-check-btn').disabled = false;
  }));
  if (!solved) setTimeout(() => input.focus({ preventScroll: true }), 0);
}
function checkInputStep() {
  const step = currentStep();
  const verdict = checkAnswer($g('g-answer-input').value, gTask.input);
  const feedback = $g('g-step-feedback');
  if (verdict.ok) return showStepSolved(step);
  gInputFails++;
  feedback.className = 'g-step-feedback bad';
  feedback.textContent = verdict.message + (gInputFails >= 2 ? '' : ' ' + (step.hint || ''));
  if (gInputFails >= 2 && !$g('g-choice-fallback')) {
    const button = document.createElement('button');
    button.type = 'button'; button.id = 'g-choice-fallback'; button.className = 'btn btn-outline g-choice-fallback';
    button.textContent = 'Выбрать из вариантов';
    button.addEventListener('click', () => { renderCurrentStep(); gChoiceFallback = true; renderChoicesOnly(); });
    feedback.append(' ', button);
  }
}
function renderChoicesOnly() {
  const step = currentStep();
  $g('g-step-prompt').textContent = step.prompt;
  $g('g-step-choices').innerHTML = choiceOrder[gStepIndex].map((optionIndex, i) => `<button type="button" class="g-choice" data-choice="${optionIndex}"><span class="g-choice-letter">${String.fromCharCode(1040 + i)}.</span><span>${escapeHtml(step.options[optionIndex])}</span></button>`).join('');
  $g('g-step-choices').querySelectorAll('[data-choice]').forEach(button => button.addEventListener('click', () => selectChoice(Number(button.dataset.choice))));
}

// Проверка ответа: значения сравниваются в нескольких точках, форма записи — отдельно.
export function checkAnswer(text, spec) {
  let user, ref;
  try { user = parseExpression(text); } catch (error) { return { ok: false, message: 'Не получается прочитать запись: ' + error.message + '.' }; }
  ref = parseExpression(spec.answer);
  const vars = [...new Set([...user.vars, ...ref.vars])].sort();
  if (spec.form === 'number' && user.vars.size) return { ok: false, message: 'В ответе должно быть число, без букв.' };
  const values = [[1.37, -0.83, 2.11, 0.59, -1.21, 1.73], [-0.71, 1.19, -1.43, 0.97, 1.61, -0.49], [0.53, 1.91, 0.77, -1.07, 0.41, 1.29]];
  for (const set of values) {
    const env = Object.fromEntries(vars.map((v, i) => [v, set[i % set.length] + i * 0.013]));
    const a = user.evaluate(env), b = ref.evaluate(env);
    if (!Number.isFinite(a) || Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(b))) {
      return { ok: false, message: spec.form === 'number' ? 'Число неверное. Проверь вычисления.' : 'Ответ не равен исходному выражению. Проверь знаки и степени.' };
    }
  }
  if (spec.form === 'polynomial') {
    if (user.hasParens) return { ok: false, message: 'Значение верное, но нужно раскрыть все скобки.' };
    if (user.terms !== ref.terms) return { ok: false, message: 'Значение верное, но приведи подобные слагаемые: в многочлене стандартного вида их нет.' };
  }
  if (spec.form === 'product' && (!user.hasParens || user.terms !== 1)) return { ok: false, message: 'Значение верное, но запиши ответ в виде произведения скобок.' };
  return { ok: true };
}

const G_SUPERSCRIPTS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };
const G_SUBSCRIPTS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };
const G_FRACTIONS = { '½': 1 / 2, '¼': 1 / 4, '⅕': 1 / 5, '⅐': 1 / 7 };
export function parseExpression(source) {
  // Дроби-символы (½, ²⁄₂₅) становятся готовыми числами, чтобы не считаться скобками.
  const fractions = [];
  const keep = value => { fractions.push(value); return '§' + (fractions.length - 1) + '§'; };
  let text = String(source).replace(/[½¼⅕⅐]/g, c => keep(G_FRACTIONS[c]))
    .replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)⁄([₀₁₂₃₄₅₆₇₈₉]+)/g, (_, a, b) => keep(Number([...a].map(c => G_SUPERSCRIPTS[c]).join('')) / Number([...b].map(c => G_SUBSCRIPTS[c]).join(''))))
    .replace(/[−–—]/g, '-').replace(/[·×∙]/g, '*').replace(/\s+/g, '').replace(/(\d),(\d)/g, '$1.$2');
  if (!text) throw new Error('ответ пустой');
  const tokens = [];
  for (let i = 0; i < text.length;) {
    const c = text[i];
    if (c === '§') { const j = text.indexOf('§', i + 1); tokens.push({ t: 'num', v: fractions[Number(text.slice(i + 1, j))] }); i = j + 1; continue; }
    if (/[0-9.]/.test(c)) { let j = i; while (j < text.length && /[0-9.]/.test(text[j])) j++; tokens.push({ t: 'num', v: Number(text.slice(i, j)) }); i = j; continue; }
    if (G_SUPERSCRIPTS[c]) { let j = i, d = ''; while (G_SUPERSCRIPTS[text[j]]) d += G_SUPERSCRIPTS[text[j++]]; tokens.push({ t: '^' }, { t: 'num', v: Number(d) }); i = j; continue; }
    if (/[a-zA-Zа-яА-Я]/.test(c)) { tokens.push({ t: 'var', v: c.toLowerCase() }); i++; continue; }
    if ('+-*/^()'.includes(c)) { tokens.push({ t: c }); i++; continue; }
    throw new Error(`непонятный знак «${c}»`);
  }
  let pos = 0, depth = 0, terms = 1, hasParens = false;
  const vars = new Set();
  const peek = () => tokens[pos]?.t;
  const expect = t => { if (peek() !== t) throw new Error(t === ')' ? 'не хватает закрывающей скобки' : 'запись оборвалась'); pos++; };
  function expr() {
    let node = term();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[pos++].t, right = term(), left = node;
      if (depth === 0) terms++;
      node = op === '+' ? e => left(e) + right(e) : e => left(e) - right(e);
    }
    return node;
  }
  function term() {
    let node = unary();
    for (;;) {
      const t = peek();
      if (t === '*' || t === '/') {
        pos++; const right = unary(), left = node;
        node = t === '*' ? e => left(e) * right(e) : e => left(e) / right(e);
      } else if (t === 'num' || t === 'var' || t === '(') {
        const right = power(), left = node; node = e => left(e) * right(e);
      } else return node;
    }
  }
  function unary() {
    if (peek() === '-') { pos++; const inner = unary(); return e => -inner(e); }
    if (peek() === '+') { pos++; return unary(); }
    return power();
  }
  function power() {
    const base = primary();
    if (peek() !== '^') return base;
    pos++;
    let sign = 1;
    if (peek() === '-') { pos++; sign = -1; }
    if (peek() !== 'num') throw new Error('после ^ нужно число');
    const k = sign * tokens[pos++].v;
    return e => base(e) ** k;
  }
  function primary() {
    const token = tokens[pos];
    if (!token) throw new Error('запись оборвалась');
    pos++;
    if (token.t === 'num') return () => token.v;
    if (token.t === 'var') { vars.add(token.v); return e => e[token.v]; }
    if (token.t === '(') { hasParens = true; depth++; const inner = expr(); depth--; expect(')'); return inner; }
    throw new Error(`лишний знак «${token.t}»`);
  }
  const root = expr();
  if (pos < tokens.length) throw new Error(tokens[pos].t === ')' ? 'лишняя закрывающая скобка' : 'лишние знаки в конце');
  return { evaluate: root, vars, terms, hasParens };
}
