// AI 코치 Edge Function(ai-coach) 부르기.
// 로그인 토큰은 supabase.functions.invoke 가 알아서 같이 보낸다.
// API 키는 앱에 없다. (서버의 Supabase secret 에만 있음)

import { supabase } from './supabase';

// 서버가 보낸 오류 문구를 꺼낸다. 못 꺼내면 기본 문구.
async function errorMessage(error) {
  try {
    const body = await error.context.json();
    if (body?.error) return { message: body.error, remaining: body.remaining ?? null };
  } catch {
    // 서버 응답이 없거나 JSON 이 아님 (인터넷 끊김 등)
  }
  return { message: 'AI 코치에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.', remaining: null };
}

async function callCoach(body) {
  const { data, error } = await supabase.functions.invoke('ai-coach', { body });
  if (error) {
    const { message, remaining } = await errorMessage(error);
    const e = new Error(message);
    e.remaining = remaining;
    throw e;
  }
  return data;
}

// 남은 횟수 + 오늘 마지막 코멘트 → { remaining, limit, lastComment } (횟수 안 줄어듦)
export function fetchCoachStatus() {
  return callCoach({ mode: 'status' });
}

// 오늘 요약을 보내 코멘트 받기 → { comment, remaining, limit }
export function requestCoachFeedback(summary) {
  return callCoach({ mode: 'feedback', summary });
}
