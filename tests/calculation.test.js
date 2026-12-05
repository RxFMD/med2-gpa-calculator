import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh, calculateGrades, calculateForecast, summarizePillars, assessments, GRADES, validateImport} from '../model.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const exam = (module, name, pillar = 'knowledge') => assessments.find(a => a.pillar === pillar && a.module === module && a.name === name);
const pt2 = exam('Core', 'Progress Test 2');
const cap1 = exam('Core', 'CAP 1');

test('all supplied grade values are exact, including E and F', () => {
  assert.deepEqual(Object.values(GRADES), [4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, .5, .25, 0]);
});

test('pillar GPA uses actual grade weights and excludes blank grades', () => {
  const anatomy = exam('CNS', 'Anatomy Knowledge Check');
  const result = calculateGrades({[anatomy.id]: 'A', [pt2.id]: 'F', [cap1.id]: ''}, 'knowledge');
  close(result.gpa, 4 * 2.42 / (2.42 + 2.84));
  assert.equal(result.graded, 2);
  assert.equal(calculateGrades({}, 'knowledge').gpa, null);
});

test('PT2 and CAP1 work from the semester baseline without requiring achieved grades', () => {
  const plan = fresh().plans.knowledge;
  assert.deepEqual(plan.upcoming, [pt2.id, cap1.id]);
  plan.gpa = '3.20';
  plan.grades = {[pt2.id]: 'B', [cap1.id]: 'C'};
  const result = calculateForecast(plan);
  close(result.completedWeight, 12.34);
  close(result.steps[0].gpa, (3.2 * 12.34 + 3 * 2.84) / 15.18);
  close(result.projected, (3.2 * 12.34 + 3 * 2.84 + 2 * 4.74) / 19.92);
});

test('forecast counts only selected future grades and rejects overlap with the baseline', () => {
  const plan = fresh().plans.knowledge;
  plan.gpa = '3.20';
  plan.completed.push(pt2.id);
  plan.grades = {[pt2.id]: 'F', [cap1.id]: 'B'};
  const result = calculateForecast(plan);
  assert.equal(result.steps.length, 1);
  close(result.projected, (3.2 * 15.18 + 3 * 4.74) / 19.92);
});

test('forecast requires a valid starting GPA and completed weight, and accepts a zero GPA', () => {
  const plan = fresh().plans.knowledge;
  plan.grades[pt2.id] = 'B';
  assert.equal(calculateForecast(plan).projected, null);
  plan.gpa = '0';
  close(calculateForecast(plan).projected, 3 * 2.84 / 15.18);
  plan.completed = [];
  assert.equal(calculateForecast(plan).projected, null);
});

test('overall GPA is the simple average of all three pillars with a separate pass check', () => {
  const result = summarizePillars({knowledge: 4, ppid: 1.5, clinical: 3});
  close(result.overall, 8.5 / 3);
  assert.deepEqual(result.below, ['ppid']);
  assert.equal(result.meetsMinimum, false);
  assert.equal(summarizePillars({knowledge: 2, ppid: 2, clinical: 2}).meetsMinimum, true);
  assert.equal(summarizePillars({knowledge: 4, ppid: null, clinical: 3}).overall, null);
});

test('assessment weights still match the Year 2 handbook', () => {
  const totals = Object.fromEntries(['knowledge', 'ppid', 'clinical'].map(pillar => [pillar,
    assessments.filter(a => a.pillar === pillar).reduce((sum, a) => sum + a.weight, 0)]));
  close(totals.knowledge, 40.26);
  close(totals.ppid, 10.38);
  close(totals.clinical, 9.34);
});

test('older backups preserve grades, baselines, forecasts and attendance', () => {
  const pt1 = exam('Core', 'Progress Test 1');
  const anatomy = exam('CNS', 'Anatomy Knowledge Check');
  const migrated = validateImport({version: 1, baselines: {knowledge: {enabled: true, gpa: '3.2'}}, attendance: {0: 'absent'}, records: {
    [pt1.id]: {status: 'baseline'}, [anatomy.id]: {status: 'achieved', grade: 'B+'}, [pt2.id]: {status: 'forecast', grade: 'C'}
  }});
  assert.equal(migrated.grades[anatomy.id], 'B+');
  assert.equal(migrated.plans.knowledge.gpa, '3.2');
  assert.deepEqual(migrated.plans.knowledge.completed, [pt1.id]);
  assert.equal(migrated.plans.knowledge.grades[pt2.id], 'C');
  assert.equal(migrated.attendance[0], 'absent');
  assert.deepEqual(validateImport(migrated), migrated);
});
