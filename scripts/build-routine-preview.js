// 확인용: 장소 3 × 레벨 3 × 주 2~6회 × 기본/여성 조합의 "첫 주" 루틴 → docs/routine-preview.md
// 실행: node scripts/build-routine-preview.js [날짜 YYYY-MM-DD, 없으면 오늘]
//   앱이 쓰는 계산(lib/routine-builder.js · lib/workout-recommend.js)을 그대로 불러서 만든다.
//   첫 주 = 아직 아무 루틴도 완료하지 않은 상태(매번 바뀌는 칸은 첫 후보), 고정 칸은 그 날짜의 4주 블록.
// 데이터(data/exercise-dictionary.json, data/routine-templates.json)를 고친 뒤 다시 실행하면 표도 새로 만들어진다.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs/routine-preview.md');

// 앱 코드(JSON import · 확장자 없는 import)를 Node 에서 불러올 수 있게 임시 폴더에 .mjs 로 복사
function loadLibs() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'routine-preview-'));
  for (const name of ['equipment-search', 'exercise-dictionary', 'gym-equipment', 'routine-builder', 'workout-recommend']) {
    let src = fs.readFileSync(path.join(ROOT, 'lib', `${name}.js`), 'utf8');
    src = src.replace(/import (\w+) from '\.\.\/data\/([\w-]+\.json)';/g, (_, v, file) => {
      const p = path.join(ROOT, 'data', file).replace(/\\/g, '/');
      return `import fs from 'fs'; const ${v} = JSON.parse(fs.readFileSync('${p}', 'utf8'));`;
    });
    src = src.replace(/from '\.\/([\w-]+)';/g, "from './$1.mjs';");
    fs.writeFileSync(path.join(dir, `${name}.mjs`), src);
  }
  return Promise.all([
    import(pathToFileURL(path.join(dir, 'routine-builder.mjs')).href),
    import(pathToFileURL(path.join(dir, 'workout-recommend.mjs')).href),
  ]).then(([B, W]) => ({ B, W, dir }));
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const STYLES = [
  ['기본', '기본'],
  ['여성', '여성'],
];
const PLACES = ['헬스장', '집(덤벨)', '집(맨몸)'];
const LEVELS = ['초급', '중급', '상급'];
const DAYS = [2, 3, 4, 5, 6];

function step(e) {
  if (e.progress === 'weight') return `+${e.stepKg}kg`;
  if (e.progress === 'sec') return `+${e.stepSec}초`;
  return `+${e.stepReps}회`;
}

loadLibs().then(({ B, W, dir }) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(process.argv[2] ?? '') ? process.argv[2] : todayKey();
  const problems = [];
  const lines = [
    '# 루틴 미리보기 (첫 주)',
    '',
    `자동으로 만든 확인용 파일이에요. 기준 날짜 ${date} (4주 블록 ${B.blockOf(date)}번). 다시 만들기: \`node scripts/build-routine-preview.js [날짜]\``,
    '',
    '- 첫 주 = 아직 완료한 루틴이 없을 때. 보조·코어·펌핑·마무리·유산소 칸은 루틴을 완료할 때마다 다음 후보로 바뀌고, 주운동·준비 칸은 4주 동안 같아요.',
    '- 첫 주운동 앞 워밍업 1세트(제안 무게 50% × 10~15회)는 표에 "(+워밍업 1세트)"로 표시. 유산소·코어 데이는 워밍업 세트 없음.',
    '- GLP-1 모드 순서: 근력 날이 5일 이상이면 근력 사이에 유산소·코어 데이 (주 횟수만큼의 어느 날들을 봐도 근력 최대 4일).',
  ];

  for (const [styleLabel, routineStyle] of STYLES) {
    lines.push('', `# ${styleLabel} 루틴`);
    for (const place of PLACES) {
      for (const level of LEVELS) {
        for (const days of DAYS) {
          const settings = { place, level, days, routineStyle };
          const p = W.programFor(settings, { logs: [], date });
          const g = W.programFor({ ...settings, mode: 'GLP-1' }, { logs: [], date });
          const where = `${styleLabel} · ${place} · ${level} · 주 ${days}회`;
          lines.push('', `## ${where}`, '', `순서: ${p.routines.map((r) => r.name).join(' → ')}`);
          if (g.glp1) lines.push('', `GLP-1 모드 순서: ${g.routines.map((r) => r.name).join(' → ')}`);

          // 확인: 이름 겹침(다음 루틴 찾기), GLP-1 근력 최대 4일, 빈 칸
          for (const prog of [p, g]) {
            const names = prog.routines.map((r) => r.name);
            if (new Set(names).size !== names.length) problems.push(`${where}: 루틴 이름 겹침 (${names.join(', ')})`);
          }
          if (g.glp1 && B.maxStrengthInWindow(g.keys, days) > 4) problems.push(`${where}: GLP-1 근력 4일 초과`);

          const extra = g.routines.filter((r) => !p.routines.some((x) => x.name === r.name));
          for (const r of [...p.routines, ...extra]) {
            const t = B.TEMPLATES.templates[r.key];
            const used = r.exercises.length + (r.warmup ? 1 : 0) + (r.cardio ? 1 : 0);
            if (t && used < t.slots.length) problems.push(`${where} ${r.name}: 후보가 없어 빠진 칸 ${t.slots.length - used}개`);
            const plan = W.buildPlan(r, []);
            lines.push('', `### ${r.name}${extra.includes(r) ? ' (GLP-1 모드만)' : ''}`, '');
            lines.push('| 칸 | 운동 이름 | 구분 | 세트×횟수·시간 | 휴식 | 증량 단위 |', '|---|---|---|---|---|---|');
            const cardioLine = r.cardio
              ? `| ${r.cardio.optional ? '유산소 (선택)' : '유산소'} | ${r.cardio.name} | 유산소 | ${r.cardio.minutes}분 | — | — |`
              : null;
            if (r.warmup) lines.push(`| 준비 | ${r.warmup.name} | 준비 | ${r.warmup.minutes}분 | — | — |`);
            if (cardioLine && r.cardioFirst) lines.push(cardioLine);
            plan.items.forEach(({ exercise: e, warmupSet }) => {
              const name = warmupSet ? `${e.name} (+워밍업 1세트)` : e.name;
              lines.push(`| ${e.label} | ${name} | ${W.KIND_LABEL[e.kind] ?? e.kind} | ${e.sets}×${W.repsText(e)} | ${e.restSec}초 | ${step(e)} |`);
            });
            if (cardioLine && !r.cardioFirst) lines.push(cardioLine);
            lines.push('', `예상 ${W.estimateMinutes(r, { withCardio: false })}분${r.cardio ? ` (유산소 포함 ${W.estimateMinutes(r)}분)` : ''}`);
          }
        }
      }
    }
  }

  if (problems.length) lines.splice(7, 0, '', '## 확인 필요', '', ...problems.map((p) => `- ${p}`));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, lines.join('\r\n') + '\r\n'); // 메모장에서 줄이 잘 보이게 CRLF
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`만들었어요: docs/routine-preview.md (기준 ${date}, ${lines.length}줄)`);
  console.log(problems.length ? `확인 필요 ${problems.length}개:\n- ${problems.join('\n- ')}` : '확인: 이름 겹침 없음 · GLP-1 근력 최대 4일 · 빠진 칸 없음');
});
