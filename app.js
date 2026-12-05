import {GRADES, PILLARS, PASS_GPA, assessments, attendance, fresh, validGpa, calculateGrades, calculateForecast, summarizePillars, validateImport} from './model.js';

const STORAGE_KEY = 'med2-gpa-studio-v1';
const $ = selector => document.querySelector(selector);
const byId = new Map(assessments.map(a => [a.id, a]));
const modes = {grades: {name: 'Enter grades', icon: 'list'}, predict: {name: 'Predict GPA', icon: 'trend'}};
const format = value => value === null ? '—' : value.toFixed(2);
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const icons = {
  book: '<path d="M12 5C8 3 5 3 3 4v14c3-1 6-1 9 2 3-3 6-3 9-2V4c-2-1-5-1-9 1Zm0 0v15"/>',
  people: '<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/>',
  clinical: '<path d="M7 3v2m10-2v2M5 4v5a7 7 0 0 0 14 0V4m-7 12v2a4 4 0 0 0 8 0v-3"/><circle cx="20" cy="13" r="2"/>',
  trend: '<path d="m3 17 6-6 4 4 8-10m-6 0h6v6"/>',
  list: '<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 9h8m-8 3h8m-8 3h5"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;

let state = fresh();
let storageOK = true;
let toastTimer;
let pendingImport;
let mode, pillar;
let completedExpanded = false;
const openedGroups = new Map();
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) state = validateImport(JSON.parse(saved));
} catch {
  storageOK = false;
}

function readRoute() {
  const [nextMode, nextPillar] = location.hash.slice(1).split('/');
  return [Object.hasOwn(modes, nextMode) ? nextMode : 'predict', Object.hasOwn(PILLARS, nextPillar) ? nextPillar : 'knowledge'];
}
[mode, pillar] = readRoute();

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    storageOK = true;
  } catch {
    storageOK = false;
  }
  renderSaveStatus();
}

function renderSaveStatus() {
  $('#save-status').textContent = storageOK ? 'Entries are saved in this browser.' : 'Browser storage is unavailable. Export a backup to keep your entries.';
}

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.hidden = true; }, 2500);
}

function groupedAssessments() {
  const groups = new Map();
  for (const a of assessments.filter(a => a.pillar === pillar)) {
    if (!groups.has(a.module)) groups.set(a.module, []);
    groups.get(a.module).push(a);
  }
  return groups;
}

function dashboardValues() {
  const actual = {}, projected = {};
  for (const key of Object.keys(PILLARS)) {
    const entered = calculateGrades(state.grades, key).gpa;
    const forecast = calculateForecast(state.plans[key]);
    actual[key] = mode === 'grades' ? entered : forecast.current ?? entered;
    projected[key] = forecast.projected ?? actual[key];
  }
  return {actual, projected};
}

function pillarStatus(value) {
  if (value === null) return {text: 'Awaiting GPA', style: ''};
  if (value < PASS_GPA - 1e-10) return {text: 'Below 2.00', style: 'bad'};
  return {text: 'Meets 2.00 minimum', style: 'good'};
}

function renderDashboard() {
  const {actual} = dashboardValues();
  const summary = summarizePillars(actual);
  const overallStatus = summary.below.length ? {text: 'At least one pillar below 2.00', style: 'bad'} :
    summary.meetsMinimum ? {text: 'All pillars at or above 2.00', style: 'good'} : {text: 'Needs all three pillar GPAs', style: ''};
  const metric = (label, value, status) => `<div class="metric"><div class="metric-label">${label}</div><strong>${format(value)}</strong><small class="${status.style}">${status.text}</small></div>`;
  $('#dashboard').innerHTML = metric('Overall GPA', summary.overall, overallStatus) +
    Object.entries(PILLARS).map(([key, p]) => metric(p.name, actual[key], pillarStatus(actual[key]))).join('');
}

function renderNavigation() {
  $('#modes').innerHTML = Object.entries(modes).map(([key, item]) =>
    `<a class="mode-tab ${key === mode ? 'active' : ''}" href="#${key}/${pillar}" ${key === mode ? 'aria-current="page"' : ''}>${icon(item.icon)}${item.name}</a>`).join('');
  $('#pillar-nav').innerHTML = Object.entries(PILLARS).map(([key, p]) =>
    `<a class="pillar-button ${key === pillar ? 'active' : ''}" href="#${mode}/${key}" ${key === pillar ? 'aria-current="location"' : ''}>${icon(p.icon)}${p.name}</a>`).join('');
}

function assessmentLabel(a) {
  return a.module === 'Core' ? a.name : `${a.module} · ${a.name}`;
}

function gradeSelect(attribute, a, grade, placeholder) {
  return `<select ${attribute}="${a.id}" aria-label="${attribute === 'data-forecast-grade' ? 'Predicted grade' : 'Grade'} for ${escape(assessmentLabel(a))}">
    <option value="">${placeholder}</option>
    ${Object.keys(GRADES).map(g => `<option ${g === grade ? 'selected' : ''}>${g}</option>`).join('')}
  </select>`;
}

function renderPrediction() {
  const plan = state.plans[pillar];
  const available = assessments.filter(a => a.pillar === pillar && !plan.completed.includes(a.id) && !plan.upcoming.includes(a.id));
  const completedList = assessments.filter(a => a.pillar === pillar).map(a =>
    `<label><input type="checkbox" data-completed="${a.id}" ${plan.completed.includes(a.id) ? 'checked' : ''}><span>${escape(a.name)}<small>${a.module} · ${format(a.weight)} weight</small></span></label>`).join('');
  const rows = plan.upcoming.map(id => {
    const a = byId.get(id);
    return `<div class="exam-row">
      <div class="exam-name">${escape(a.name)}<small>${a.module} assessment · ${format(a.weight)} weight</small></div>
      ${gradeSelect('data-forecast-grade', a, plan.grades[id], 'Select grade')}
      <button type="button" class="icon-button" data-remove="${id}" aria-label="Remove ${escape(assessmentLabel(a))}">×</button>
    </div>`;
  }).join('');
  $('#work').innerHTML = `<div class="work-grid">
    <div class="panel">
      <section class="panel-section" aria-labelledby="baseline-label">
        <h2 id="baseline-label">Current ${PILLARS[pillar].name} GPA</h2>
        <p class="section-description">Enter the GPA you already have for this pillar.</p>
        <div class="baseline-form">
          <label class="gpa-field"><input id="current-gpa" type="number" min="0" max="4.5" step="any" inputmode="decimal" placeholder="3.20" aria-labelledby="baseline-label" aria-describedby="baseline-note" value="${escape(plan.gpa)}"><span>/ 4.5</span></label>
          ${calculateGrades(state.grades, pillar).gpa !== null ? '<button type="button" class="text-button" data-action="use-grades">Use my entered grades</button>' : ''}
        </div>
        <p class="baseline-note" id="baseline-note"></p>
        <details class="details" id="completed-details" ${completedExpanded ? 'open' : ''}>
          <summary>Edit assessments included in this GPA</summary>
          <div class="details-panel"><p class="help">Select only the assessments that your current GPA already includes.</p><div class="completed-list">${completedList}</div></div>
        </details>
      </section>
      <section class="panel-section" aria-labelledby="exams-label">
        <h2 id="exams-label">Upcoming assessments</h2>
        <p class="section-description">Choose a grade for each exam you want to include.</p>
        <div class="forecast-list">${rows || '<p class="help">Add an assessment below to start a forecast.</p>'}</div>
        <select class="add-exam" id="add-exam" aria-label="Add an upcoming assessment" ${available.length ? '' : 'disabled'}>
          <option value="">${available.length ? '+ Add an assessment' : 'All assessments are selected'}</option>
          ${available.map(a => `<option value="${a.id}">${escape(assessmentLabel(a))} · ${format(a.weight)}</option>`).join('')}
        </select>
      </section>
    </div>
    <aside class="result-card" id="result" aria-label="GPA prediction" aria-live="polite"></aside>
  </div>`;
  $('#completed-details').addEventListener('toggle', event => { completedExpanded = event.target.open; });
  refreshForecast();
}

function renderGrades() {
  const groups = groupedAssessments();
  if (!openedGroups.has(pillar)) openedGroups.set(pillar, new Set(pillar === 'knowledge' ? ['Core', 'CNS'] : [groups.keys().next().value]));
  const open = openedGroups.get(pillar);
  $('#work').innerHTML = `<div class="work-grid">
    <div class="panel">
      <div class="panel-section"><h2>${PILLARS[pillar].name} grades</h2><p class="section-description">Enter the grades you’ve received. Blank assessments are excluded.</p></div>
      ${[...groups.entries()].map(([key, list]) => `<details class="grade-group" data-group="${key}" ${open.has(key) ? 'open' : ''}>
        <summary>${key === 'Core' ? 'Core assessments' : key}<small data-count="${key}"></small></summary>
        <div class="grade-rows">${list.map(a => `<div class="grade-row"><div class="exam-name">${escape(a.name)}<small>${format(a.weight)} weight</small></div>${gradeSelect('data-actual-grade', a, state.grades[a.id], '—')}</div>`).join('')}</div>
      </details>`).join('')}
    </div>
    <aside class="result-card" id="result" aria-label="Current GPA from entered grades" aria-live="polite"></aside>
  </div>`;
  document.querySelectorAll('.grade-group').forEach(element => element.addEventListener('toggle', () => {
    if (element.open) open.add(element.dataset.group);
    else open.delete(element.dataset.group);
  }));
  refreshGrades();
}

function resultLine(label, value, className = '') {
  return `<div class="result-line ${className}"><span>${label}</span><strong>${value}</strong></div>`;
}

function threshold(value) {
  const status = pillarStatus(value);
  return value === null ? '' : `<div class="threshold ${status.style}">${status.text} for this pillar</div>`;
}

function refreshForecast() {
  const plan = state.plans[pillar];
  const forecast = calculateForecast(plan);
  const {current, projected, completedWeight, steps} = forecast;
  const input = $('#current-gpa');
  const invalid = input.validity.badInput || (input.value !== '' && !validGpa(input.value));
  input.setAttribute('aria-invalid', String(invalid));
  const preset = fresh().plans.knowledge.completed;
  const usesPreset = pillar === 'knowledge' && plan.completed.length === preset.length && preset.every(id => plan.completed.includes(id));
  $('#baseline-note').textContent = invalid ? 'Enter a GPA between 0 and 4.5.' : usesPreset
    ? `Assumes your GPA covers PT1 and GIHEP + CNS Knowledge assessments (${format(completedWeight)} weight).`
    : completedWeight ? `Your current GPA covers ${plan.completed.length} assessments (${format(completedWeight)} weight).`
    : 'Select the assessments already counted in your GPA to calculate a forecast.';

  const delta = projected === null ? null : projected - current;
  const breakdown = steps.map(({assessment, grade, gpa}) => resultLine(`After ${escape(assessment.name)} (${grade})`, format(gpa))).join('');
  const {projected: pillarValues} = dashboardValues();
  const overall = summarizePillars(pillarValues);
  let instruction = 'Enter your current GPA and choose an exam grade.';
  if (current !== null && !completedWeight) instruction = 'Select the assessments your current GPA already includes.';
  else if (current !== null) instruction = 'Select a grade to see your predicted GPA.';
  if (invalid) instruction = 'Enter a valid current GPA to see a prediction.';
  const change = delta === null ? instruction : `<strong class="${delta < -.0001 ? 'down' : ''}">${delta >= 0 ? '+' : ''}${delta.toFixed(2)}</strong> from your current GPA`;
  $('#result').innerHTML = `<h2 class="result-label">Predicted ${PILLARS[pillar].name} GPA</h2>
    <div class="result-number">${format(projected)}<span>/ 4.5</span></div>
    <p class="result-detail">${change}</p>
    <div class="result-breakdown">${resultLine('Current pillar GPA', format(current))}${breakdown}
      ${projected !== null && overall.overall !== null ? resultLine('Predicted overall GPA', format(overall.overall), 'total') : ''}
    </div>${threshold(projected)}${projected !== null && overall.overall !== null && overall.below.length ? `<div class="threshold bad">Below 2.00 in this scenario: ${overall.below.map(key => PILLARS[key].name).join(', ')}</div>` : ''}${attendanceNote()}`;
  renderDashboard();
}

function refreshGrades() {
  const result = calculateGrades(state.grades, pillar);
  for (const [module, list] of groupedAssessments()) {
    $(`[data-count="${module}"]`).textContent = `${list.filter(a => Object.hasOwn(GRADES, state.grades[a.id])).length} of ${list.length} entered`;
  }
  $('#result').innerHTML = `<h2 class="result-label">Current ${PILLARS[pillar].name} GPA</h2>
    <div class="result-number">${format(result.gpa)}<span>/ 4.5</span></div>
    <p class="result-detail">${result.graded ? `Based on ${result.graded} of ${result.total} assessment grades.` : 'Enter a grade to see your current GPA.'}</p>
    <div class="result-breakdown">${resultLine('Assessment weight entered', format(result.weight))}</div>${threshold(result.gpa)}${attendanceNote()}`;
  renderDashboard();
}

function attendanceNote() {
  return pillar === 'ppid' && Object.values(state.attendance).includes('absent')
    ? '<p class="threshold bad">An absence is recorded. Apply the official PPID adjustment separately.</p>' : '';
}

function render() {
  renderNavigation();
  renderSaveStatus();
  if (mode === 'predict') renderPrediction();
  else renderGrades();
}

function showDialog(title, body) {
  $('#modal-title').textContent = title;
  $('#modal-content').innerHTML = `<div class="dialog-body">${body}</div>`;
  $('#modal').showModal();
}

function showMethod() {
  showDialog('How GPA is calculated', `<p><strong>Pillar GPA.</strong> Multiply each assessed grade value by its handbook weight, then divide the sum by the weight of the grades entered.</p>
    <p><strong>Predict GPA.</strong> Your current GPA is multiplied by the weight of the assessments it covers. Each upcoming grade adds its weighted points and its weight.</p>
    <p><strong>Overall GPA.</strong> The three pillar GPAs are added together and divided by three. Knowledge, PPID and Clinical Skills each need at least <strong>2.00</strong>.</p>
    <p>Assessment weights are from the Medicine 2026–27 Marks &amp; Standards, Year 2 tables 4.1–4.7. Official absence and reassessment adjustments are outside this calculator.</p>
    <div class="scale-table" aria-label="Grade values">${Object.entries(GRADES).map(([grade, value]) => `<span><strong>${grade}</strong> ${value}</span>`).join('')}</div>`);
}

function showAttendance() {
  showDialog('PPID attendance', `<p>Attending leaves GPA unchanged. Recorded absences require an official PPID adjustment.</p>
    ${attendance.map(([module, name], i) => `<div class="attendance-row"><div>${name}<small>${module}</small></div><select data-attendance="${i}" aria-label="${module} ${name} attendance">
      ${[['unknown', 'Not recorded'], ['attended', 'Attended'], ['absent', 'Absent']].map(([value, label]) => `<option value="${value}" ${state.attendance[i] === value ? 'selected' : ''}>${label}</option>`).join('')}
    </select></div>`).join('')}`);
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'med2-gpa-backup.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function useEnteredGrades() {
  const result = calculateGrades(state.grades, pillar);
  if (result.gpa === null) return;
  const plan = state.plans[pillar];
  plan.gpa = String(result.gpa);
  plan.completed = assessments.filter(a => a.pillar === pillar && Object.hasOwn(GRADES, state.grades[a.id])).map(a => a.id);
  plan.upcoming = plan.upcoming.filter(id => !plan.completed.includes(id));
  for (const id of plan.completed) delete plan.grades[id];
  save();
  renderPrediction();
}

function dialogButtons(action, label) {
  return `<div class="dialog-actions"><button class="primary" type="button" data-action="${action}">${label}</button><button class="text-button" type="button" data-action="close">Cancel</button></div>`;
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const plan = state.plans[pillar];
  if (button.dataset.remove) {
    plan.upcoming = plan.upcoming.filter(id => id !== button.dataset.remove);
    delete plan.grades[button.dataset.remove];
    save();
    renderPrediction();
    $('#add-exam').focus();
  }
  switch (button.dataset.action) {
    case 'method': showMethod(); break;
    case 'attendance': showAttendance(); break;
    case 'export': exportBackup(); break;
    case 'import': $('#import-file').click(); break;
    case 'close': $('#modal').close(); break;
    case 'use-grades': useEnteredGrades(); break;
    case 'reset': showDialog('Reset the calculator?', `<p>This clears your grades, predictions and attendance on this device.</p>${dialogButtons('confirm-reset', 'Reset entries')}`); break;
    case 'confirm-reset':
      state = fresh();
      save();
      $('#modal').close();
      render();
      break;
    case 'confirm-import':
      state = pendingImport;
      pendingImport = undefined;
      save();
      $('#modal').close();
      render();
      toast('Backup restored.');
      break;
  }
});

document.addEventListener('input', ({target}) => {
  if (target.id !== 'current-gpa') return;
  const valid = validGpa(target.value);
  state.plans[pillar].gpa = valid ? target.value : '';
  if (valid || (target.value === '' && !target.validity.badInput)) save();
  refreshForecast();
});

document.addEventListener('change', async ({target}) => {
  const plan = state.plans[pillar];
  const {actualGrade, forecastGrade, completed, attendance: attendanceId} = target.dataset;
  if (actualGrade) {
    if (target.value) state.grades[actualGrade] = target.value;
    else delete state.grades[actualGrade];
    save();
    refreshGrades();
  }
  if (forecastGrade) {
    if (target.value) plan.grades[forecastGrade] = target.value;
    else delete plan.grades[forecastGrade];
    save();
    refreshForecast();
  }
  if (completed) {
    if (target.checked) {
      plan.completed.push(completed);
      plan.upcoming = plan.upcoming.filter(id => id !== completed);
      delete plan.grades[completed];
    } else plan.completed = plan.completed.filter(id => id !== completed);
    save();
    renderPrediction();
    $(`[data-completed="${completed}"]`)?.focus();
  }
  if (target.id === 'add-exam' && target.value) {
    const id = target.value;
    plan.upcoming.push(id);
    save();
    renderPrediction();
    $(`[data-forecast-grade="${id}"]`)?.focus();
  }
  if (attendanceId !== undefined) {
    state.attendance[attendanceId] = target.value;
    save();
    if (pillar === 'ppid') {
      if (mode === 'predict') refreshForecast();
      else refreshGrades();
    }
  }
  if (target.id === 'import-file' && target.files[0]) {
    try {
      pendingImport = validateImport(JSON.parse(await target.files[0].text()));
      showDialog('Restore this backup?', `<p>This will replace the grades, predictions and attendance currently on this device.</p>${dialogButtons('confirm-import', 'Restore backup')}`);
    } catch (error) {
      toast(error.message || 'Could not read the backup.');
    }
    target.value = '';
  }
});

window.addEventListener('hashchange', () => {
  [mode, pillar] = readRoute();
  completedExpanded = false;
  render();
});
render();
