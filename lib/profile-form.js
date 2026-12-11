// 프로필 입력칸의 선택지·설명·입력 확인 규칙.
// 처음 설정(온보딩) 화면과 "내 정보" 화면이 같이 쓴다.

import { isDateKey, todayKey } from './date';
import { INJECTION_INTERVAL_MAX, INJECTION_INTERVAL_MIN } from './injection-schedule';
import { minimumAgeFromBirthYear } from './nutrition-targets';
import { toNumber, toText } from './number-input';

export const ADULT_AGE = 19;

export const SEX_OPTIONS = [
  { value: '여', label: '여성' },
  { value: '남', label: '남성' },
];

export const ACTIVITY_OPTIONS = [
  { value: '낮음', label: '낮음', description: '대부분 앉아서 지내고, 운동은 거의 안 해요' },
  { value: '보통', label: '보통', description: '가벼운 운동을 주 1~3회 해요' },
  { value: '높음', label: '높음', description: '운동을 주 3~5회 해요' },
  { value: '매우 높음', label: '매우 높음', description: '거의 매일 운동하거나, 몸을 많이 쓰는 일을 해요' },
];

export const MODE_OPTIONS = [
  { value: '기본', label: '기본', description: '식단·운동으로 감량' },
  { value: 'GLP-1', label: 'GLP-1', description: '마운자로·위고비 등 주사 치료 중' },
  { value: '유지기', label: '유지기', description: '감량 후 체중 유지' },
];

export const GLP1_DRUGS = ['마운자로', '위고비', '삭센다', '기타'];

// 식단 추천의 한식 비중 ("내 정보" 화면에서만 고름. 처음 설정 화면에는 없음 → 기본 '보통')
export const KOREAN_PREF_OPTIONS = [
  { value: '낮음', label: '낮음' },
  { value: '보통', label: '보통' },
  { value: '높음', label: '높음' },
];

// 식단 추천의 유제품 (20일차, "내 정보" 화면에서만 고름. 기본 '우유 빼기')
export const DAIRY_PREF_OPTIONS = [
  { value: '우유 빼기', label: '우유 빼기' },
  { value: '모두 먹어요', label: '모두 먹어요' },
  { value: '유제품 모두 빼기', label: '유제품 모두 빼기' },
];

// 운동 추천 설정 ("내 정보" 화면에서만 고름. 처음 설정 화면에는 없음 → 기본 헬스장·초급·주 3회)
export const WORKOUT_PLACE_OPTIONS = [
  { value: '헬스장', label: '헬스장' },
  { value: '집(맨몸)', label: '집(맨몸)' },
  { value: '집(덤벨)', label: '집(덤벨)' },
];
export const WORKOUT_LEVEL_OPTIONS = [
  { value: '초급', label: '초급' },
  { value: '중급', label: '중급' },
  { value: '상급', label: '상급' },
];
// 루틴 스타일 (18일차): 자동이면 성별이 '여'일 때 여성 루틴
export const ROUTINE_STYLE_OPTIONS = [
  { value: '자동', label: '자동(성별)' },
  { value: '기본', label: '기본' },
  { value: '여성', label: '여성' },
];
// 분할 (33일차): 자동이면 주 운동 횟수에 맞춰 추천. 운동 탭에서 오늘 할 부위를 고를 수 있다
export const WORKOUT_SPLIT_OPTIONS = [
  { value: '자동', label: '자동', description: '주 운동 횟수에 맞춰 골라 줘요' },
  { value: '무분할', label: '무분할', description: '매번 전신' },
  { value: '2분할', label: '2분할', description: '상체 · 하체' },
  { value: '3분할', label: '3분할', description: '밀기 · 당기기 · 하체' },
  { value: '4분할', label: '4분할', description: '가슴·삼두 · 등·이두 · 하체 · 어깨' },
  { value: '5분할', label: '5분할', description: '가슴 · 등 · 하체 · 어깨 · 팔' },
  { value: '나만의 분할', label: '나만의 분할', description: '하루마다 부위를 골라 직접 만들어요 (예: 등+팔)' },
];
// 하루 운동 시간 (33일차): 정하면 그 시간에 맞게 종목 수를 맞춘다
export const WORKOUT_MINUTES_OPTIONS = [
  { value: 0, label: '제한 없음' },
  { value: 30, label: '30분' },
  { value: 45, label: '45분' },
  { value: 60, label: '1시간' },
  { value: 90, label: '1시간 30분' },
  { value: 120, label: '2시간' },
];
// 나만의 분할을 처음 고를 때 들어가는 예시
export const CUSTOM_SPLIT_EXAMPLE = [{ blocks: ['가슴', '어깨'] }, { blocks: ['등', '팔'] }, { blocks: ['하체', '복근'] }];
export const WORKOUT_DAYS_OPTIONS = [
  { value: 2, label: '주 2회' },
  { value: 3, label: '주 3회' },
  { value: 4, label: '주 4회' },
  { value: 5, label: '주 5회' },
  { value: 6, label: '주 6회' },
];

// 화면 입력용 빈 상태 (숫자 칸은 입력 중이라 글자)
export const EMPTY_PROFILE_FORM = {
  nickname: '',
  sex: null,
  birthYear: '',
  heightCm: '',
  startWeightKg: '',
  goalWeightKg: '',
  activityLevel: null,
  mode: null,
  glp1Drug: null,
  glp1StartDate: '',
  koreanPref: null, // 처음 설정 화면에서는 안 고름 (저장할 때 보내지 않음)
  workoutPlace: null, // 운동 설정 3개도 처음 설정 화면에서는 안 고름
  workoutLevel: null,
  workoutDays: null,
  routineStyle: null,
  workoutSplit: null,
  workoutCustomSplit: null,
  workoutMinutes: null,
  dairyPref: null, // 처음 설정 화면에서는 안 고름 (DB 기본값 '우유 빼기')
  injectionBaseDate: '', // 주사 주기도 처음 설정 화면에서는 안 받음 ("내 정보"의 GLP-1 모드에서만)
  injectionIntervalDays: '', // 비어 있으면 보내지 않음 → DB 기본값 7
  injectionPeriods: null, // 지난 주기: 처음 설정 화면에서는 보내지 않음 (DB 기본값 빈 목록)
  waterGuide: null, // 물 섭취량 안내: 처음 설정 화면에서는 안 고름 (보내지 않음 → DB 기본값 켜짐)
};

// 저장된 프로필 → 입력 상태
export function profileToForm(p) {
  if (!p) return EMPTY_PROFILE_FORM;
  return {
    nickname: p.nickname ?? '',
    sex: p.sex ?? null,
    birthYear: toText(p.birthYear),
    heightCm: toText(p.heightCm),
    startWeightKg: toText(p.startWeightKg),
    goalWeightKg: toText(p.goalWeightKg),
    activityLevel: p.activityLevel ?? null,
    mode: p.mode ?? null,
    glp1Drug: p.glp1Drug ?? null,
    glp1StartDate: p.glp1StartDate ?? '',
    koreanPref: p.koreanPref ?? '보통',
    workoutPlace: p.workoutPlace ?? '헬스장',
    workoutLevel: p.workoutLevel ?? '초급',
    workoutDays: p.workoutDays ?? 3,
    routineStyle: p.routineStyle ?? '자동',
    workoutSplit: p.workoutSplit ?? '자동',
    workoutCustomSplit: p.workoutCustomSplit ?? [],
    workoutMinutes: p.workoutMinutes ?? 0,
    dairyPref: p.dairyPref ?? '우유 빼기',
    injectionBaseDate: p.injectionBaseDate ?? '',
    injectionIntervalDays: toText(p.injectionIntervalDays ?? 7),
    injectionPeriods: p.injectionPeriods ?? [],
    waterGuide: p.waterGuide !== false,
  };
}

// 입력 상태 → 저장할 프로필
export function formToProfile(f) {
  return {
    nickname: f.nickname.trim(),
    sex: f.sex,
    birthYear: toNumber(f.birthYear),
    heightCm: toNumber(f.heightCm),
    startWeightKg: toNumber(f.startWeightKg),
    goalWeightKg: toNumber(f.goalWeightKg),
    activityLevel: f.activityLevel,
    mode: f.mode,
    // 모드를 바꿔도 예전에 적은 약 정보는 지우지 않는다
    glp1Drug: f.glp1Drug,
    glp1StartDate: f.glp1StartDate.trim() ? f.glp1StartDate.trim() : null,
    koreanPref: f.koreanPref ?? null,
    workoutPlace: f.workoutPlace ?? null,
    workoutLevel: f.workoutLevel ?? null,
    workoutDays: f.workoutDays ?? null,
    routineStyle: f.routineStyle ?? null,
    workoutSplit: f.workoutSplit ?? null,
    // 나만의 분할: 부위를 하나도 안 고른 날은 빼고 저장
    workoutCustomSplit: Array.isArray(f.workoutCustomSplit)
      ? f.workoutCustomSplit.filter((d) => d.blocks?.length).map((d) => ({ blocks: d.blocks }))
      : null,
    workoutMinutes: f.workoutMinutes ?? null,
    dairyPref: f.dairyPref ?? null,
    injectionBaseDate: (f.injectionBaseDate ?? '').trim() || null,
    injectionIntervalDays: toNumber(f.injectionIntervalDays ?? ''),
    injectionPeriods: Array.isArray(f.injectionPeriods) ? f.injectionPeriods : null,
    waterGuide: typeof f.waterGuide === 'boolean' ? f.waterGuide : null,
  };
}

// 숫자만 받아 "YYYY-MM-DD" 모양으로 하이픈을 넣는다. 예: "20261101" → "2026-11-01"
export function formatDateInput(text) {
  const d = text.replace(/[^0-9]/g, '').slice(0, 8);
  if (d.length <= 4) return d;
  if (d.length <= 6) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
}

function inRange(text, min, max) {
  const n = toNumber(text);
  return n !== null && n >= min && n <= max;
}

// 입력칸 하나 확인. 문제가 있으면 한국어 안내, 없으면 ''
export function validateProfileField(key, f, currentYear = new Date().getFullYear()) {
  switch (key) {
    case 'nickname': {
      const n = f.nickname.trim();
      if (!n) return '닉네임을 입력해 주세요.';
      if (n.length > 20) return '닉네임은 20자까지 쓸 수 있어요.';
      return '';
    }
    case 'sex':
      return f.sex ? '' : '성별을 골라 주세요.';
    case 'birthYear': {
      const y = toNumber(f.birthYear);
      if (y === null || String(f.birthYear).length !== 4 || y < 1900 || y > currentYear) {
        return '태어난 해를 4자리로 입력해 주세요. 예: 1985';
      }
      if (minimumAgeFromBirthYear(y, currentYear) < ADULT_AGE) {
        return `이 앱은 성인용이에요. 만 ${ADULT_AGE}세 이상만 사용할 수 있어요.`;
      }
      return '';
    }
    case 'heightCm':
      return inRange(f.heightCm, 100, 250) ? '' : '키를 cm로 입력해 주세요. (100~250)';
    case 'startWeightKg':
      return inRange(f.startWeightKg, 30, 300) ? '' : '체중을 kg으로 입력해 주세요. (30~300)';
    case 'goalWeightKg':
      return inRange(f.goalWeightKg, 30, 300) ? '' : '목표 체중을 kg으로 입력해 주세요. (30~300)';
    case 'activityLevel':
      return f.activityLevel ? '' : '활동량을 골라 주세요.';
    case 'mode': {
      if (!f.mode) return '관리 방식을 골라 주세요.';
      if (f.mode === 'GLP-1') {
        if (!f.glp1Drug) return '사용 중인 약을 골라 주세요.';
        // 시작일은 입력칸이 없어져 확인하지 않는다 (예전에 저장된 값은 그대로 다시 저장)
      }
      return '';
    }
    default:
      return '';
  }
}

// 주사 주기 칸 확인 ("내 정보"의 GLP-1 모드에서만 씀). 문제가 있으면 한국어 안내, 없으면 ''
export function validateInjectionFields(f) {
  const date = (f.injectionBaseDate ?? '').trim();
  if (date && (!isDateKey(date) || date > todayKey())) {
    return '마지막 맞은 날을 예: 2026-12-07 처럼 입력해 주세요. (오늘 이후 날짜는 안 돼요)';
  }
  const days = toNumber(f.injectionIntervalDays ?? '');
  if (days === null || !Number.isInteger(days) || days < INJECTION_INTERVAL_MIN || days > INJECTION_INTERVAL_MAX) {
    return `주기를 일 단위 숫자로 입력해 주세요. (${INJECTION_INTERVAL_MIN}~${INJECTION_INTERVAL_MAX})`;
  }
  return '';
}

export const PROFILE_FIELD_ORDER = [
  'nickname',
  'sex',
  'birthYear',
  'heightCm',
  'startWeightKg',
  'goalWeightKg',
  'activityLevel',
  'mode',
];

// 전체 확인: 첫 번째 문제 → { key, message }, 없으면 null
export function validateProfile(f, currentYear) {
  for (const key of PROFILE_FIELD_ORDER) {
    const message = validateProfileField(key, f, currentYear);
    if (message) return { key, message };
  }
  return null;
}
