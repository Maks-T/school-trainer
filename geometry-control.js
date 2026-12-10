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

export async function initGeometryControl(topic) {
  try {
    G_STORAGE_KEY = gStorageKey(topic.p);
    gCompleted = loadCompleted();
    document.documentElement.style.setProperty('--primary', '#7c3aed');
    document.documentElement.style.setProperty('--primary-hover', '#6d28d9');
    document.documentElement.style.setProperty('--subject-soft', '#ede9fe');
    const [tasksRes, knowledgeRes] = await Promise.all([fetch('data/geometry/' + encodeURIComponent(topic.p) + '.json'), fetch(G_KNOWLEDGE_URL)]);
    if (!tasksRes.ok || !knowledgeRes.ok) throw new Error('Не удалось загрузить данные геометрии');
    [gData, gKnowledge] = await Promise.all([tasksRes.json(), knowledgeRes.json()]);
    fillHeader();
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

function fillHeader() {
  const text = (id, value) => { if (value && $g(id)) $g(id).textContent = value; };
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
      <strong>Вариант ${v.id}</strong><small>${v.tasks.length} ${tasksWord(v.tasks.length)} · полный разбор</small><span class="g-variant-count">${count} / ${v.tasks.length} решено</span></button>`;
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
  $g('g-nav-variant').textContent = `Вариант ${gVariant}`;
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
  $g('g-problem-meta').textContent = `Вариант ${gVariant} · Задание ${gTask.id}`;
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
  $g('g-step-choices').innerHTML = choiceOrder[gStepIndex].map((optionIndex, i) => `<button type="button" class="g-choice" data-choice="${optionIndex}"><span class="g-choice-letter">${String.fromCharCode(1040 + i)}.</span><span>${escapeHtml(step.options[optionIndex])}</span></button>`).join('');
  $g('g-step-choices').querySelectorAll('[data-choice]').forEach(button => button.addEventListener('click', () => selectChoice(Number(button.dataset.choice))));
  $g('g-step-feedback').textContent = '';
  $g('g-step-feedback').className = 'g-step-feedback';
  $g('g-hint').hidden = true; $g('g-hint').textContent = '';
  $g('g-check-btn').hidden = false; $g('g-check-btn').disabled = true;
  $g('g-next-btn').hidden = true;
  $g('g-back-btn').hidden = gStepIndex === 0;
  $g('g-draw-step').textContent = gStepIndex === 0 ? 'Исходный рисунок' : `После шага ${gStepIndex}`;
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
  $g('g-check-btn').hidden = true;
  $g('g-next-btn').hidden = false;
  $g('g-next-btn').textContent = gStepIndex === gTask.steps.length - 1 ? 'Завершить задачу ✓' : 'Следующий шаг →';
  showDiagram(gTask, step.drawStep || gStepIndex + 1);
  $g('g-draw-step').textContent = `Вывод шага ${gStepIndex + 1}`;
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
