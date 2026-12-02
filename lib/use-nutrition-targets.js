// 내 프로필 + 가장 최근 체중으로 목표 칼로리·단백질을 계산해 주는 도우미.
// 화면에 들어올 때마다 최근 체중을 새로 불러온다. 체중을 저장한 뒤에는 refresh() 를 부르면 된다.
// 계산 자체는 lib/nutrition-targets.js 에 있다.

import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { targetsForProfile } from './nutrition-targets';
import { useProfile } from './profile';
import { loadLatestWeight } from './storage';

export function useNutritionTargets() {
  const { profile } = useProfile();
  const [latest, setLatest] = useState(undefined); // undefined = 불러오는 중, null = 기록 없음

  const refresh = useCallback(() => {
    let active = true;
    loadLatestWeight()
      .then((w) => active && setLatest(w))
      .catch(() => active && setLatest(null)); // 못 불러오면 시작 체중으로 계산
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(refresh);

  const targets = useMemo(
    () => (latest === undefined ? null : targetsForProfile(profile, latest, new Date().getFullYear())),
    [profile, latest]
  );

  return { targets, loading: latest === undefined, refresh };
}
