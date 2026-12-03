// 사진으로 음식 기록: 사진 고르기 → 줄이기 → Edge Function(food-photo) 로 보내기.
// 사진은 어디에도 저장하지 않는다 (서버로 보내 분석만 하고 버림).
// AI 는 음식 이름 + 대략의 양만 돌려준다. 칼로리·영양값은 앱이 foods 표에서 찾아 계산한다 (lib/photo-meal.js).

import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { supabase } from './supabase';

const MAX_SIDE = 1024; // 긴 변을 이 크기로 줄인다
const JPEG_QUALITY = 0.7;

export const PERMISSION_MESSAGE = '아이폰 설정 > Expo Go에서 카메라·사진 접근을 켤 수 있어요.';

// 권한이 없을 때 던지는 오류 (화면에서 안내 문구를 보여 주려고 구분)
export class PhotoPermissionError extends Error {
  constructor() {
    super(PERMISSION_MESSAGE);
    this.name = 'PhotoPermissionError';
  }
}

/*
  사진 고르기. source: 'camera'(사진 찍기) | 'library'(앨범에서 고르기)
  → { uri, width, height } | null(취소)
  권한을 거절했으면 PhotoPermissionError
*/
export async function pickPhoto(source) {
  const options = { mediaTypes: 'images', quality: 1, allowsEditing: false, exif: false };
  let result;
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new PhotoPermissionError();
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    // 앨범 고르기는 권한을 먼저 묻지 않아도 열린다 (Expo 문서). 그래도 못 열면 권한 안내.
    try {
      result = await ImagePicker.launchImageLibraryAsync(options);
    } catch {
      throw new PhotoPermissionError();
    }
  }
  if (result.canceled || !result.assets?.length) return null;
  const { uri, width, height } = result.assets[0];
  return { uri, width, height };
}

// 긴 변을 1024px 로 줄이고 JPEG(0.7)로 압축 → { uri, base64 }
export async function shrinkPhoto({ uri, width, height }) {
  const context = ImageManipulator.manipulate(uri);
  const longSide = Math.max(width ?? 0, height ?? 0);
  if (longSide > MAX_SIDE) {
    context.resize((width ?? 0) >= (height ?? 0) ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
  return { uri: saved.uri, base64: saved.base64 };
}

// ───────── Edge Function 부르기 ─────────

async function errorMessage(error) {
  try {
    const body = await error.context.json();
    if (body?.error) return { message: body.error, remaining: body.remaining ?? null };
  } catch {
    // 서버 응답이 없거나 JSON 이 아님 (인터넷 끊김 등)
  }
  return { message: '사진 분석 서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.', remaining: null };
}

async function callFoodPhoto(body) {
  const { data, error } = await supabase.functions.invoke('food-photo', { body });
  if (error) {
    const { message, remaining } = await errorMessage(error);
    const e = new Error(message);
    e.remaining = remaining;
    throw e;
  }
  return data;
}

// 오늘 남은 횟수 → { remaining, limit } (횟수 안 줄어듦)
export function fetchPhotoStatus() {
  return callFoodPhoto({ mode: 'status' });
}

// 사진 분석 → { foods: [{ name, amount_g, amount_text, confidence }], reason, remaining, limit }
export function analyzeFoodPhoto(base64) {
  return callFoodPhoto({ mode: 'analyze', image: base64 });
}
