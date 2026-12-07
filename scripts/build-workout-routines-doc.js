// data/workout-routines.json → docs/workout-routines.md (검토용 표, 메모장으로 볼 수 있게)
// 실행: node scripts/build-workout-routines-doc.js
// 루틴 JSON 을 고친 뒤 다시 실행하면 표도 새로 만들어진다.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/workout-routines.json'), 'utf8'));
const OUT = path.join(ROOT, 'docs/workout-routines.md');

const KIND = { 주운동: '주운동', 보조운동: '보조', 코어: '코어' };
const PLACES = ['헬스장', '집(덤벨)', '집(맨몸)'];
const LEVELS = ['초급', '중급', '상급'];
const DAYS = [2, 3, 4, 5, 6];

// "3×10~12회", "3×20~30초", "3×8~10회(한쪽)"
function target(e) {
  const r = e.sec ?? e.reps;
  return `${e.sets}×${r[0]}~${r[1]}${e.sec ? '초' : '회'}${e.perSide ? '(한쪽)' : ''}`;
}
// 증량 단위: "+2.5kg" / "+5kg" / "+2회" / "+5초"
function step(e) {
  if (e.progress === 'weight') return `+${e.stepKg}kg`;
  if (e.progress === 'sec') return `+${e.stepSec}초`;
  return `+${e.stepReps}회`;
}

const ws = data.warmupSet;
const lines = [
  '# 운동 추천 루틴 전체 표',
  '',
  '자동으로 만든 파일이에요. 고칠 때는 data/workout-routines.json 을 고치고 `node scripts/build-workout-routines-doc.js` 를 다시 실행하세요.',
  '',
  '- 순서: 준비 → 주운동 → 보조 → 코어 → 유산소(선택)',
  '- 유산소·코어 데이: 준비 5분 → 유산소(꼭 함) → 코어 2~3종목. 워밍업 세트 없음',
  '- GLP-1 모드: 근력 날이 5일 이상인 묶음은 "GLP-1 모드 순서"로 돈다 (근력 사이에 유산소·코어 데이, 주 횟수만큼의 어느 날들을 봐도 근력 최대 4일)',
  `- 첫 번째 종목은 본 세트 전에 워밍업 1세트: 제안 무게의 약 ${ws.percent}% × ${ws.reps[0]}~${ws.reps[1]}회 (본 세트 수·볼륨에서 제외)`,
  '- 증량: 지난번 모든 본 세트가 범위 위쪽 끝을 채우면 다음에 증량 단위만큼 올림 (무게 / 횟수 / 초)',
  `- 가볍게 버전(GLP-1 + 그날 메스꺼움 또는 피로 2 이상일 때 선택): 세트 ${data.light.setsDelta}(최소 ${data.light.minSets}), 순서 ${data.light.order}, 유산소는 ${data.light.cardio.name} ${data.light.cardio.minutes}분`,
];

for (const place of PLACES) {
  for (const level of LEVELS) {
    for (const days of DAYS) {
      const p = data.programs.find((x) => x.place === place && x.level === level && x.days === days);
      if (!p) continue;
      lines.push('', `## ${place} · ${level} · 주 ${days}회`, '', `순서: ${p.routines.map((r) => r.name).join(' → ')}`);
      if (p.glp1Routines) lines.push('', `GLP-1 모드 순서: ${p.glp1Routines.map((r) => r.name).join(' → ')}`);
      // GLP-1 순서에만 나오는 유산소·코어 데이도 표로
      const extra = (p.glp1Routines ?? []).filter((r) => !p.routines.some((x) => x.name === r.name));
      for (const r of [...p.routines, ...extra]) {
        lines.push('', `### ${r.name}${extra.includes(r) ? ' (GLP-1 모드만)' : ''}`, '', '| 운동 이름 | 구분 | 세트×횟수·시간 | 휴식 | 증량 단위 |', '|---|---|---|---|---|');
        const cardioLine = r.cardio
          ? `| ${r.cardio.name} | ${r.cardio.optional === false ? '유산소' : '유산소 (선택)'} | ${r.cardio.minutes}분 | — | — |`
          : null;
        if (r.warmup) lines.push(`| ${r.warmup.name} | 준비 | ${r.warmup.minutes}분 | — | — |`);
        if (cardioLine && r.cardioFirst) lines.push(cardioLine);
        r.exercises.forEach((e, i) => {
          const name = i === 0 && !r.noWarmupSet && !e.sec ? `${e.name} (+워밍업 1세트)` : e.name;
          lines.push(`| ${name} | ${KIND[e.kind] ?? e.kind} | ${target(e)} | ${e.restSec}초 | ${step(e)} |`);
        });
        if (cardioLine && !r.cardioFirst) lines.push(cardioLine);
      }
    }
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, lines.join('\r\n') + '\r\n'); // 메모장에서 줄이 잘 보이게 CRLF
console.log(`만들었어요: docs/workout-routines.md (${data.programs.length}묶음, 루틴 ${data.programs.reduce((n, p) => n + p.routines.length, 0)}개, ${lines.length}줄)`);
