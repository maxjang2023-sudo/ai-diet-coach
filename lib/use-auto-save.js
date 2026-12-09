import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useNavigation, usePreventRemove } from 'expo-router';

/*
  자동 저장 도우미 (19일차). 운동 수정 화면 · 내 정보 화면에서 쓴다.

  const autoSave = useAutoSave(async (value) => { ...저장... }, { delay: 1000 });
  autoSave.schedule(value)                    // 입력 멈추고 delay 뒤 저장 (글자·숫자 입력)
  autoSave.schedule(value, { immediate: true }) // 바로 저장 (버튼·체크)
  await autoSave.flush()                       // 남은 변경을 지금 저장하고 끝날 때까지 기다림 → true(성공) / false(실패)
  autoSave.retry()                             // 실패한 저장 다시 시도
  await autoSave.discard()                     // 남은 변경 버리기 (삭제 전에). 보내는 중인 저장은 끝날 때까지 기다림
  autoSave.status: 'idle' | 'pending'(기다리는 중) | 'saving' | 'saved' | 'error' | 'skipped'
  autoSave.dirty: 아직 저장 안 된 변경이 있는지 (pending · saving · error)
  autoSave.error: 마지막 실패 오류, autoSave.note: 저장을 건너뛴 이유 (skipped)

  - 저장은 한 번에 하나씩만 보낸다. 보내는 동안 바뀐 값은 기다렸다가 "가장 마지막 값"만 보낸다 (순서가 꼬이지 않게).
  - save 함수가 { skipped: '안내 문구' } 를 돌려주면 저장하지 않은 것 (예: 이름이 비어 있음) → status 'skipped'.
  - 실패하면 그 값을 남겨 두고 멈춘다. 새로 바뀌거나 retry() 하면 가장 마지막 값으로 다시 보낸다.
  - 화면이 닫힐 때(사라질 때) 남은 변경이 있으면 바로 보낸다 (기다리지 않음).
*/
export function useAutoSave(save, { delay = 1000 } = {}) {
  const saveRef = useRef(save);
  saveRef.current = save;
  const pending = useRef(null); // { value } 아직 보내지 않은 가장 마지막 값
  const timer = useRef(null);
  const running = useRef(null); // 보내는 중인 작업 (Promise<boolean>)
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  const [note, setNote] = useState('');

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  // 남은 값을 하나씩 보낸다. 이미 보내는 중이면 그 작업이 남은 값까지 이어서 보낸다.
  const run = useCallback(() => {
    clearTimer();
    if (running.current) return running.current;
    if (!pending.current) return Promise.resolve(true);
    const work = (async () => {
      let ok = true;
      let skipped = null;
      while (pending.current) {
        const { value } = pending.current;
        pending.current = null;
        setStatus('saving');
        try {
          const result = await saveRef.current(value);
          skipped = result && result.skipped ? result.skipped : null;
        } catch (e) {
          if (!pending.current) pending.current = { value }; // 그동안 새 값이 없으면 이 값을 다시 보낼 수 있게 남김
          setError(e);
          setStatus('error');
          ok = false;
          break;
        }
      }
      running.current = null;
      if (ok) {
        setError(null);
        setNote(skipped ?? '');
        setStatus(skipped ? 'skipped' : 'saved');
      }
      return ok;
    })();
    running.current = work;
    return work;
  }, []);

  const schedule = useCallback(
    (value, { immediate = false } = {}) => {
      pending.current = { value };
      if (!running.current) setStatus('pending');
      if (immediate) {
        run();
        return;
      }
      clearTimer();
      timer.current = setTimeout(run, delay);
    },
    [delay, run]
  );

  const flush = useCallback(() => run(), [run]);
  const retry = useCallback(() => run(), [run]);

  const discard = useCallback(() => {
    clearTimer();
    pending.current = null;
    return running.current ?? Promise.resolve(true);
  }, []);

  // 화면이 사라질 때 남은 변경 보내기
  useEffect(
    () => () => {
      if (pending.current) run();
    },
    [run]
  );

  const dirty = status === 'pending' || status === 'saving' || status === 'error';
  return { status, dirty, error, note, schedule, flush, retry, discard };
}

/*
  화면을 나갈 때(닫기·뒤로가기·아래로 밀기·다른 화면으로 바꾸기) 남은 변경을 저장하고 나간다.
  const markLeaving = useSaveBeforeLeave(autoSave);
    - 저장 안 된 변경이 있으면 나가기를 잠깐 막고 flush → 성공하면 나간다
    - 실패하면 물어본다: 머무르기 / 저장 안 하고 나가기
    - markLeaving(): 저장 확인 없이 나가게 할 때 (예: 삭제한 뒤)
*/
export function useSaveBeforeLeave(autoSave) {
  const navigation = useNavigation();
  const leaving = useRef(false);
  const [leaveAction, setLeaveAction] = useState(null);

  usePreventRemove(autoSave.dirty && !leaving.current, ({ data }) => {
    autoSave.flush().then((ok) => {
      if (ok) {
        leaving.current = true;
        setLeaveAction(data.action);
        return;
      }
      Alert.alert('저장하지 못했어요', '인터넷 연결을 확인해 주세요. 저장하지 않고 나가면 마지막 변경이 사라져요.', [
        { text: '머무르기', style: 'cancel' },
        {
          text: '저장 안 하고 나가기',
          style: 'destructive',
          onPress: () => {
            leaving.current = true;
            autoSave.discard();
            setLeaveAction(data.action);
          },
        },
      ]);
    });
  });

  // 막아 둔 이동을 다시 실행 (나가기 막음이 풀린 다음 그림에서)
  useEffect(() => {
    if (leaveAction) navigation.dispatch(leaveAction);
  }, [leaveAction, navigation]);

  return useCallback(() => {
    leaving.current = true;
  }, []);
}
