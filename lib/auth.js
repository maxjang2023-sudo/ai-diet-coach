// 지금 로그인되어 있는지를 앱 전체에 알려 주는 곳.
// 화면에서는 useAuth()로 { session, isLoading } 을 꺼내 쓴다.
//   session: 로그인 정보 (로그인 안 했으면 null)
//   isLoading: 앱을 켠 직후, 저장된 로그인 정보를 확인하는 중이면 true

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase';

const AuthContext = createContext({ session: null, isLoading: true });

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // 1) 앱을 켰을 때 휴대폰에 저장된 로그인 정보 확인
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
      .finally(() => setIsLoading(false));

    // 2) 로그인 / 로그아웃 / 자동 갱신이 일어날 때마다 알림 받기
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setIsLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={{ session, isLoading }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
