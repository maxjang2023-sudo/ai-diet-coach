// 내 헬스장 기구 (22일차): data/gym-equipment.json (사람이 고치는 파일)
// 화면과 상관없는 순수 계산만 둔다. 저장은 lib/storage.js 의 saveGymMissingEquipment.
//   프로필에는 "없는" 기구의 코드만 저장한다 (gymMissingEquipment, 기본 [] = 모두 있음).
//   루틴 추천(lib/routine-builder.js)이 canDoAtGym 으로 없는 기구의 운동을 뺀다.

import equipmentData from '../data/gym-equipment.json';
import { EXERCISES } from './exercise-dictionary';
import { equipmentSearchText, matchesWords } from './equipment-search';

export const EQUIPMENT_GROUPS = equipmentData.groups;
export const GYM_EQUIPMENT = equipmentData.equipment;
export const TOTAL_EQUIPMENT = GYM_EQUIPMENT.length;

const CODES = new Set(GYM_EQUIPMENT.map((e) => e.code));

// 헬스장 운동마다 필요한 기구: [[모두 있어야 하는 코드], ...] 중 하나면 됨. [] = 기구 없이 가능
const NEEDS = equipmentData.needs;

// 개발 중에만: 헬스장 운동인데 필요한 기구(needs)가 안 적힌 것, 목록에 없는 코드를 알려 준다
if (typeof __DEV__ !== 'undefined' && __DEV__) {
  const noNeeds = EXERCISES.filter((e) => e.places?.includes('gym') && !NEEDS[e.name]).map((e) => e.name);
  if (noNeeds.length) console.warn(`data/gym-equipment.json needs 에 없는 운동: ${noNeeds.join(', ')}`);
  const unknown = [...new Set(Object.values(NEEDS).flat(2))].filter((c) => !CODES.has(c));
  if (unknown.length) console.warn(`data/gym-equipment.json 에 없는 기구 코드: ${unknown.join(', ')}`);
}

// 없는 기구(missing)를 빼고도 헬스장에서 할 수 있는 운동인지 (루틴 추천에서 사용)
export function canDoAtGym(exerciseName, missing) {
  const options = NEEDS[exerciseName];
  if (!options) return true;
  const none = new Set(cleanMissing(missing));
  return options.some((codes) => codes.every((c) => !none.has(c)));
}

// 저장된 목록 정리: 목록에 있는 코드만, 한 번씩
export const cleanMissing = (list) =>
  Array.isArray(list) ? [...new Set(list.filter((c) => CODES.has(c)))] : [];

// 있는 기구 수 (전체 n개 중 n개 있음)
export const countHave = (missing) => TOTAL_EQUIPMENT - cleanMissing(missing).length;

// 묶음별 기구 → [{ group, items: [...] }] (기구가 없는 묶음은 뺀다)
export function equipmentByGroup(items = GYM_EQUIPMENT) {
  return EQUIPMENT_GROUPS.map((group) => ({ group, items: items.filter((e) => e.group === group) })).filter(
    (g) => g.items.length
  );
}

// 검색: 이름·운동·브랜드·브랜드 제품 이름. 띄어쓰기·대소문자 무시, 여러 낱말이면 모두 들어간 것
//   예: "레그컬" → 레그 컬 머신들, "해머 하이로우" → 하이 로우 머신, "파나타" → 파나타 제품이 있는 머신
const SEARCH_TEXT = new Map(GYM_EQUIPMENT.map((e) => [e.code, equipmentSearchText(e)]));
export function searchEquipment(query) {
  if (!(query ?? '').trim()) return GYM_EQUIPMENT;
  return GYM_EQUIPMENT.filter((e) => matchesWords(SEARCH_TEXT.get(e.code), query));
}

// 그 기구로 하는 운동 이름 (화면의 작은 글씨). 기구 이름과 같은 운동은 되풀이하지 않는다
const bare = (s) => s.replace(/\(.*?\)|머신|벤치|\s/g, '');
const EXAMPLES = new Map(
  GYM_EQUIPMENT.map((e) => [e.code, (e.examples ?? []).filter((n) => bare(n) !== bare(e.name))])
);
export const equipmentExamples = (code) => EXAMPLES.get(code) ?? [];
