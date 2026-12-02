// Supabase(인터넷 데이터베이스)와 연결하는 곳. 앱 전체가 이 연결 하나를 같이 쓴다.
// 주소와 키는 프로젝트 루트의 .env 파일에서 읽는다. (.env는 GitHub에 올라가지 않음)

import 'react-native-url-polyfill/auto'; // 휴대폰에서 인터넷 주소(URL)를 제대로 다루게 해 주는 보조 도구
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    '.env 파일에 EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_KEY 가 없어요. 파일을 확인하고 서버를 다시 켜 주세요.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    storage: AsyncStorage, // 로그인 정보를 휴대폰 안에 저장 → 앱을 껐다 켜도 로그인 유지
    autoRefreshToken: true, // 로그인 정보가 만료되기 전에 알아서 새로 받기
    persistSession: true,
    detectSessionInUrl: false, // 앱에서는 웹 주소로 로그인하지 않으므로 끔
  },
});

// 앱이 화면에 떠 있을 때만 로그인 자동 갱신을 돌린다. (백그라운드에서는 멈춤)
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
