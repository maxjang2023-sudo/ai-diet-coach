// 내 영양제 (26일차): 등록·수정·지우기 + 날짜별 체크.
// 앱은 영양제를 추천하거나 먹는 양을 정하지 않는다. 사용자가 이미 먹는 것을 적고 체크만 한다.

import { supabase } from './supabase';

export const TIMINGS = ['아침', '점심', '저녁', '자기 전'];

const toSupp = (r) => ({ id: r.id, name: r.name, timing: r.timing, memo: r.memo ?? '', active: r.active });

// 목록 (먹는 때 순서 → 등록 순서). activeOnly: 지금 먹는 것만
export async function loadSupplements({ activeOnly = false } = {}) {
  let q = supabase.from('supplements').select('id, name, timing, memo, active, created_at').order('created_at');
  if (activeOnly) q = q.eq('active', true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []).map(toSupp).sort((a, b) => TIMINGS.indexOf(a.timing) - TIMINGS.indexOf(b.timing));
}

export async function saveSupplement({ id, name, timing, memo, active = true }) {
  const row = { name: name.trim(), timing, memo: (memo ?? '').trim(), active };
  const { error } = id
    ? await supabase.from('supplements').update(row).eq('id', id)
    : await supabase.from('supplements').insert(row);
  if (error) throw new Error('저장하지 못했어요. 인터넷 연결을 확인해 주세요.');
}

export async function deleteSupplement(id) {
  const { error } = await supabase.from('supplements').delete().eq('id', id);
  if (error) throw new Error('지우지 못했어요.');
}

// 그날 체크한 영양제 id 들 (Set)
export async function loadChecks(dateKey) {
  const { data, error } = await supabase.from('supplement_checks').select('supplement_id').eq('check_date', dateKey);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.supplement_id));
}

// 체크 켜기/끄기
export async function setChecked(supplementId, dateKey, checked) {
  const { error } = checked
    ? await supabase
        .from('supplement_checks')
        .upsert(
          { supplement_id: supplementId, check_date: dateKey },
          { onConflict: 'supplement_id,check_date', ignoreDuplicates: true }
        )
    : await supabase.from('supplement_checks').delete().eq('supplement_id', supplementId).eq('check_date', dateKey);
  if (error) throw new Error('체크를 저장하지 못했어요.');
}
