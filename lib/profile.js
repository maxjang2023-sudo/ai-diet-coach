// 내 프로필을 앱 전체에 알려 주는 곳. (lib/auth.js 와 같은 방식)
// 화면에서는 useProfile() 로 꺼내 쓴다:
//   status: 'none'(로그인 안 함) | 'loading' | 'ready' | 'error'
//   profile: 프로필 (ready 인데 null 이면 아직 처음 설정을 안 한 것)
//   reload(): 다시 불러오기,  save(profile): 저장하고 화면에도 바로 반영

import { createContext, useCallback, useContext, useEffect, useState } from 'react';

import { useAuth } from './auth';
import { loadProfile, saveProfile } from './storage';

const ProfileContext = createContext(null);

export function ProfileProvider({ children }) {
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;
  // loadedFor: 어느 사용자의 결과인지 (다른 사람으로 바뀐 직후 예전 프로필을 쓰지 않게)
  const [state, setState] = useState({ loadedFor: null, status: 'loading', profile: null });

  const load = useCallback(async (forUser) => {
    setState({ loadedFor: forUser, status: 'loading', profile: null });
    try {
      const profile = await loadProfile();
      setState((prev) => (prev.loadedFor === forUser ? { loadedFor: forUser, status: 'ready', profile } : prev));
    } catch (e) {
      setState((prev) => (prev.loadedFor === forUser ? { loadedFor: forUser, status: 'error', profile: null } : prev));
    }
  }, []);

  useEffect(() => {
    if (userId) load(userId);
  }, [userId, load]);

  const save = useCallback(async (profile) => {
    const saved = await saveProfile(profile);
    setState({ loadedFor: userId, status: 'ready', profile: saved });
    return saved;
  }, [userId]);

  const reload = useCallback(() => {
    if (userId) load(userId);
  }, [userId, load]);

  let value;
  if (!userId) {
    value = { status: 'none', profile: null, reload, save };
  } else if (state.loadedFor !== userId) {
    value = { status: 'loading', profile: null, reload, save };
  } else {
    value = { status: state.status, profile: state.profile, reload, save };
  }

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  return useContext(ProfileContext);
}
