export const GRADES = {'A+':4.5,A:4,'B+':3.5,B:3,'C+':2.5,C:2,'D+':1.5,D:1,'E+':0.5,E:0.25,F:0};
export const PILLARS = {
 knowledge: {name: 'Knowledge', icon: 'book'},
 ppid: {name: 'PPID', icon: 'people'},
 clinical: {name: 'Clinical Skills', icon: 'clinical'}
};
export const assessments=[];
function add(pillar,module,name,weight){assessments.push({id:`${pillar}-${assessments.length}`,pillar,module,name,weight});}
for(let i=1;i<=4;i++)add('knowledge','Core',`Progress Test ${i}`,2.84);
for(let i=1;i<=2;i++)add('knowledge','Core',`CAP ${i}`,4.74);
add('clinical','Core','OSCE',4.74);
for(const [module,anatomy,kc,cs,pi] of [['GIHEP',2.02,1.15,.58,.29],['CNS',2.42,1.38,.69,.35],['ENDOB',0,1.32,.66,.33],['RGU',1.88,1.08,.54,.27]]){
 if(anatomy)add('knowledge',module,'Anatomy Knowledge Check',anatomy);
 for(let i=1;i<=2;i++)add('knowledge',module,`Knowledge Check ${i}`,kc);
 for(let i=1;i<=(module==='ENDOB'?3:1);i++){
  add('clinical',module,`Clinical Skills Evaluation${module==='ENDOB'?' '+i:''}`,cs);
  add('ppid',module,`Clinical Skills Evaluation${module==='ENDOB'?' '+i:''} · PPId`,pi);
 }
}
for(const [m,n,w] of [
 ['GIHEP','Facilitator Evaluation · Case 1',.58],['GIHEP','Peer Evaluation · Case 2',.43],['GIHEP','Reflection',.58],
 ['CNS','Peer Evaluation · Case 1',.52],['CNS','Peer Evaluation · Case 2',.52],['CNS','Reflection',.69],
 ['ENDOB','Facilitator Evaluation · Case 1',.66],['ENDOB','Peer Evaluation · Case 2',.5],['ENDOB','IPL Facilitator Evaluation',.66],
 ['RGU','Peer Evaluation · Case 1',.4],['RGU','Peer Evaluation · Case 2',.4],['PCP','Reflection',.81],['PCP','Clinical Skills Evaluation · PPId',.41],
 ['Student Choice','Reflection / Presentation · Semester 1',.66],['Student Choice','Reflection / Presentation · Semester 2',.66]])add('ppid',m,n,w);
add('knowledge','PCP','Team Project Presentation',1.62);add('knowledge','PCP','Team Project Poster Submission',1.62);add('clinical','PCP','Clinical Skills Evaluation',.81);
export const attendance=[['GIHEP','CBL · Case 2'],['GIHEP','PPId workshop 1'],['CNS','CBL · Case 1'],['CNS','CBL · Case 2'],['CNS','PPId workshop 1'],['CNS','PPId workshop 2'],['ENDOB','CBL · Case 2'],['ENDOB','PPId workshop 1'],['RGU','CBL · Case 1'],['RGU','CBL · Case 2'],['RGU','PPId workshop 1'],['PCP','PPId workshop 1'],['PCP','PPId workshop 2'],['PCP','PPId workshop 3']];

export const PASS_GPA = 2;
const pillarKeys = Object.keys(PILLARS);
const firstSemester = assessments.filter(a => a.pillar === 'knowledge' &&
  (['GIHEP', 'CNS'].includes(a.module) || a.name === 'Progress Test 1')).map(a => a.id);
const nextExams = assessments.filter(a => a.pillar === 'knowledge' &&
  ['Progress Test 2', 'CAP 1'].includes(a.name)).map(a => a.id);
const assessmentById = new Map(assessments.map(a => [a.id, a]));

export function fresh() {
  return {
    version: 2,
    grades: {},
    plans: {
      knowledge: {gpa: '', completed: [...firstSemester], upcoming: [...nextExams], grades: {}},
      ppid: {gpa: '', completed: [], upcoming: [], grades: {}},
      clinical: {gpa: '', completed: [], upcoming: [], grades: {}}
    },
    attendance: {}
  };
}

export function validGpa(value) {
  return (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
    Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 4.5;
}

export function calculateGrades(grades, pillar) {
  let points = 0;
  let weight = 0;
  let graded = 0;
  let total = 0;
  for (const assessment of assessments) {
    if (assessment.pillar !== pillar) continue;
    total++;
    const grade = grades[assessment.id];
    if (!Object.hasOwn(GRADES, grade)) continue;
    graded++;
    weight += assessment.weight;
    points += GRADES[grade] * assessment.weight;
  }
  return {gpa: weight ? points / weight : null, weight, graded, total};
}

export function calculateForecast(plan) {
  const current = validGpa(plan.gpa) ? Number(plan.gpa) : null;
  const completed = new Set(plan.completed);
  const completedWeight = [...completed].reduce((sum, id) => sum + (assessmentById.get(id)?.weight ?? 0), 0);
  let points = (current ?? 0) * completedWeight;
  let totalWeight = completedWeight;
  let projected = null;
  const steps = [];
  if (current !== null && completedWeight > 0) {
    for (const id of new Set(plan.upcoming)) {
      const assessment = assessmentById.get(id);
      const grade = plan.grades[id];
      if (!assessment || completed.has(id) || !Object.hasOwn(GRADES, grade)) continue;
      points += assessment.weight * GRADES[grade];
      totalWeight += assessment.weight;
      projected = points / totalWeight;
      steps.push({assessment, grade, gpa: projected});
    }
  }
  return {current, projected, completedWeight, steps};
}

export function summarizePillars(values) {
  const missing = pillarKeys.filter(key => values[key] === null);
  const below = pillarKeys.filter(key => values[key] !== null && values[key] < PASS_GPA - 1e-10);
  const overall = missing.length ? null : pillarKeys.reduce((sum, key) => sum + values[key], 0) / pillarKeys.length;
  return {overall, missing, below, meetsMinimum: !missing.length && !below.length};
}

function sanitizeIds(ids, pillar) {
  if (!Array.isArray(ids)) throw new Error('Invalid assessment list in backup.');
  return [...new Set(ids)].filter(id => assessmentById.get(id)?.pillar === pillar);
}

function migrateLegacy(source, result) {
  if (!source.records || !source.baselines) throw new Error('Invalid GPA Studio backup.');
  for (const pillar of pillarKeys) {
    const plan = result.plans[pillar];
    const prior = source.baselines[pillar];
    if (validGpa(prior?.gpa)) plan.gpa = String(prior.gpa);
    const completed = assessments.filter(a => a.pillar === pillar && source.records[a.id]?.status === 'baseline');
    if (completed.length) plan.completed = completed.map(a => a.id);
    else plan.completed = plan.completed.filter(id => source.records[id]?.status !== 'forecast');
    plan.upcoming = plan.upcoming.filter(id => !plan.completed.includes(id));
    for (const a of assessments.filter(a => a.pillar === pillar)) {
      const record = source.records[a.id];
      if (!record || !Object.hasOwn(GRADES, record.grade)) continue;
      if (record.status === 'achieved') result.grades[a.id] = record.grade;
      if (record.status === 'forecast' && !plan.completed.includes(a.id)) {
        if (!plan.upcoming.includes(a.id)) plan.upcoming.push(a.id);
        plan.grades[a.id] = record.grade;
      }
    }
  }
}

export function validateImport(source) {
  if (!source || ![1, 2].includes(source.version)) throw new Error('Choose a valid GPA Studio backup.');
  const result = fresh();
  if (source.version === 1) {
    migrateLegacy(source, result);
  } else {
    if (!source.grades || !source.plans) throw new Error('Invalid GPA Studio backup.');
    for (const a of assessments) {
      const grade = source.grades[a.id];
      if (Object.hasOwn(GRADES, grade)) result.grades[a.id] = grade;
    }
    for (const pillar of pillarKeys) {
      const plan = source.plans[pillar];
      if (!plan || (plan.gpa !== '' && !validGpa(plan.gpa))) throw new Error('Invalid current GPA in backup.');
      const completed = sanitizeIds(plan.completed, pillar);
      const upcoming = sanitizeIds(plan.upcoming, pillar).filter(id => !completed.includes(id));
      const grades = {};
      for (const id of upcoming) {
        const grade = plan.grades?.[id];
        if (Object.hasOwn(GRADES, grade)) grades[id] = grade;
      }
      result.plans[pillar] = {gpa: String(plan.gpa), completed, upcoming, grades};
    }
  }
  for (let i = 0; i < attendance.length; i++) {
    if (['attended', 'absent', 'unknown'].includes(source.attendance?.[i])) result.attendance[i] = source.attendance[i];
  }
  return result;
}
