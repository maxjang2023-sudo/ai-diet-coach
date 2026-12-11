// 앱 전체에서 같이 쓰는 색깔 모음. 여기만 바꾸면 모든 화면 색이 같이 바뀐다.
// 디자인 1단계 (27일차): 밝은 회색 바탕 + 흰 카드, 포인트 색은 사용자가 고른다 (내 정보 → 앱 색).
//   고른 색은 이 휴대폰에 바로 읽을 수 있게(동기) 저장하고 (expo-sqlite/kv-store),
//   앱이 켜질 때 이 파일이 그 색으로 colors 를 만든다. 색을 바꾸면 앱을 다시 불러와서 모든 화면에 적용.
//   저장된 색이 없으면 기본 블루.

import Storage from 'expo-sqlite/kv-store';

const ACCENT_KEY = 'app-accent:v1';

// 포인트 색: primary(버튼·선택), primaryLight(연한 배경), primaryDark(진한 글자)
// 흰 글자를 올려도 잘 읽히는 진하기로 고름
export const ACCENTS = [
  { key: 'blue', label: '블루', primary: '#2F5FE0', primaryLight: '#EEF3FF', primaryDark: '#1F45B0' },
  { key: 'mint', label: '민트', primary: '#0B7F61', primaryLight: '#E8F7F2', primaryDark: '#075A45' },
  { key: 'coral', label: '코랄', primary: '#D63F26', primaryLight: '#FFF0EC', primaryDark: '#A82E19' },
  { key: 'green', label: '초록', primary: '#2E7D32', primaryLight: '#E8F5E9', primaryDark: '#1B5E20' },
];
export const DEFAULT_ACCENT = 'blue';

function readAccent() {
  try {
    const saved = Storage.getItemSync(ACCENT_KEY);
    return ACCENTS.some((a) => a.key === saved) ? saved : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

// 지금 쓰는 포인트 색 key (앱이 켜질 때 정해짐)
export const currentAccent = readAccent();
const accent = ACCENTS.find((a) => a.key === currentAccent);

// 고른 색 저장 (다음에 앱을 불러올 때 적용 → 화면에서 reloadAppAsync 로 바로 다시 불러옴)
export function saveAccent(key) {
  Storage.setItemSync(ACCENT_KEY, key);
}

export const colors = {
  primary: accent.primary, // 포인트 색 (버튼, 선택된 것, 탭 아이콘)
  primaryLight: accent.primaryLight, // 연한 포인트 색 (선택된 버튼 배경 등)
  primaryDark: accent.primaryDark,
  text: '#191B1F',
  subText: '#5F6570',
  border: '#D9DDE3',
  background: '#F5F6F8', // 화면 바탕 (밝은 회색)
  card: '#FFFFFF',
  warningBg: '#FFF4E5',
  warningBorder: '#F0A040',
  warningText: '#7A3E00',
};
