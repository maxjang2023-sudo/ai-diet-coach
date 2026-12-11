// 몸 사진 (24일차): 앞·옆·뒤 사진을 날짜별로 저장하고 불러오기.
// 파일은 Supabase Storage 비공개 저장소 body-photos 의 <내 id>/<날짜>/ 폴더에, 목록은 body_photos 표에.
// 본인만 볼 수 있다 (supabase/sql/body_photos.sql 의 규칙). 사진을 볼 때는 1시간짜리 임시 주소를 만든다.

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { supabase } from './supabase';

export const BUCKET = 'body-photos';
export const POSES = [
  { key: 'front', label: '앞' },
  { key: 'side', label: '옆' },
  { key: 'back', label: '뒤' },
];
export const poseLabel = (key) => POSES.find((p) => p.key === key)?.label ?? key;

const MAX_SIDE = 1600; // 긴 변을 이 크기로 줄여서 올린다 (비교하기에 충분, 용량은 작게)
const JPEG_QUALITY = 0.8;
const URL_SECONDS = 60 * 60;

async function currentUserId() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const id = data.session?.user?.id;
  if (!id) throw new Error('로그인이 필요해요.');
  return id;
}

// base64 글자 → 바이트 (올리기용)
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64ToBytes(b64) {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (B64.indexOf(clean[i]) << 18) |
      (B64.indexOf(clean[i + 1]) << 12) |
      ((B64.indexOf(clean[i + 2]) & 63) << 6) |
      (B64.indexOf(clean[i + 3]) & 63);
    if (p < bytes.length) bytes[p++] = (n >> 16) & 255;
    if (p < bytes.length) bytes[p++] = (n >> 8) & 255;
    if (p < bytes.length) bytes[p++] = n & 255;
  }
  return bytes;
}

// 긴 변 1600px, JPEG 0.8 로 줄이기 → base64
async function shrink({ uri, width, height }) {
  const context = ImageManipulator.manipulate(uri);
  const longSide = Math.max(width ?? 0, height ?? 0);
  if (longSide > MAX_SIDE) context.resize((width ?? 0) >= (height ?? 0) ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY, base64: true });
  return saved.base64;
}

// 사진 한 장 저장: 줄이기 → 저장소에 올리기 → 표에 한 줄. 표 저장이 실패하면 올린 파일을 지운다.
export async function saveBodyPhoto({ date, pose, uri, width, height }) {
  const userId = await currentUserId();
  const base64 = await shrink({ uri, width, height });
  const path = `${userId}/${date}/${pose}-${Date.now()}.jpg`;
  const up = await supabase.storage.from(BUCKET).upload(path, base64ToBytes(base64), {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (up.error) throw new Error('사진을 올리지 못했어요. 인터넷 연결을 확인해 주세요.');
  const { data, error } = await supabase
    .from('body_photos')
    .insert({ photo_date: date, pose, path })
    .select('id, photo_date, pose, path, created_at')
    .single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]).catch(() => {});
    throw new Error('사진 기록을 저장하지 못했어요.');
  }
  return toPhoto(data);
}

const toPhoto = (r) => ({ id: r.id, date: r.photo_date, pose: r.pose, path: r.path, createdAt: r.created_at });

// 전체 목록 → 날짜별 묶음 [{ date, photos: { front, side, back } }] (최근 날짜 먼저, 같은 자세는 마지막에 찍은 것)
export async function loadBodyPhotoDays() {
  const { data, error } = await supabase
    .from('body_photos')
    .select('id, photo_date, pose, path, created_at')
    .order('photo_date', { ascending: false })
    .order('created_at', { ascending: true });
  if (error) throw error;
  const byDate = new Map();
  for (const row of data ?? []) {
    const p = toPhoto(row);
    if (!byDate.has(p.date)) byDate.set(p.date, { date: p.date, photos: {} });
    byDate.get(p.date).photos[p.pose] = p; // 뒤에 찍은 것이 덮어씀
  }
  return [...byDate.values()];
}

// 파일 위치들 → { 위치: 임시 주소 } (1시간)
export async function signedUrls(paths) {
  const list = [...new Set(paths)].filter(Boolean);
  if (!list.length) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(list, URL_SECONDS);
  if (error) throw error;
  const out = {};
  for (const d of data ?? []) if (d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

// 사진 한 장 지우기 (파일 + 표)
export async function deleteBodyPhoto(photo) {
  const { error } = await supabase.from('body_photos').delete().eq('id', photo.id);
  if (error) throw new Error('사진을 지우지 못했어요.');
  await supabase.storage.from(BUCKET).remove([photo.path]).catch(() => {});
}

// 마지막으로 몸 사진을 찍은 날 (없으면 null) — 몸 사진 알림 예약에 씀
export async function latestBodyPhotoDate() {
  const { data, error } = await supabase
    .from('body_photos')
    .select('photo_date')
    .order('photo_date', { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0]?.photo_date ?? null;
}
