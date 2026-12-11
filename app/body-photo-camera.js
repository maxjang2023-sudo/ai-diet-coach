import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Speech from 'expo-speech';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BodyPoseGuide from '../components/body-pose-guide';
import { colors } from '../constants/theme';
import { todayKey } from '../lib/date';
import { POSES, saveBodyPhoto } from '../lib/body-photos';
import { rescheduleBodyPhotoReminders } from '../lib/notifications';

// 몸 사진 찍기 (24일차). 앞 → 옆 → 뒤 세 장을 찍고, 마지막에 한 번에 확인·저장한다.
//   처음에 찍는 방법을 고른다:
//   - 혼자 찍기: 앞(셀카) 카메라라 멀리서도 화면의 가이드 선이 보인다. 시작을 누르면
//     10초 뒤 앞모습 → (음성 안내) 8초 뒤 옆모습 → 8초 뒤 뒷모습을 자동으로 찍는다. 숫자를 소리로 세어 준다.
//     (아이폰이 무음 모드면 소리가 안 난다 → 화면에 큰 숫자도 보여 줌)
//   - 다른 사람이 찍어 주기: 뒤 카메라. 광각(0.5x) 렌즈가 있으면 기본으로 광각 → 덜 멀리 가도 전신이 들어온다.
//     자세마다 셔터(타이머 끔·3초·10초)를 누른다.
//   확인 화면: 세 장을 보고, 마음에 안 드는 자세만 다시 찍기 → 모두 저장. 건너뛴 자세는 저장 안 함.
//   사진은 휴대폰 앨범에 저장하지 않는다. 앞 카메라 사진도 좌우를 뒤집지 않는다(뒤 카메라 사진과 같은 방향으로 비교).

const TIMERS = [0, 3, 10];
const SOLO_FIRST = 10; // 혼자 찍기: 첫 장 전 대기 (폰 세워 두고 걸어갈 시간)
const SOLO_NEXT = 8; // 다음 자세로 돌아설 시간
const POSE_SAY = {
  front: '정면을 보고 서세요',
  side: '옆으로 돌아서세요. 매번 같은 방향으로요',
  back: '뒤로 돌아서세요',
};

function say(text) {
  Speech.stop().catch(() => {});
  Speech.speak(text, { language: 'ko-KR', rate: 1.0 });
}

export default function BodyPhotoCameraScreen() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef(null);
  const [mode, setMode] = useState(null); // null(고르기) | 'solo' | 'helper'
  const [facing, setFacing] = useState('back');
  const [timer, setTimer] = useState(0);
  const [index, setIndex] = useState(0); // 지금 자세 (POSES 순서)
  const [only, setOnly] = useState(false); // 확인 화면에서 한 장만 다시 찍는 중
  const [count, setCount] = useState(null); // 남은 초 (null = 안 셈)
  const [shots, setShots] = useState({}); // { front: {uri,width,height}, ... } 건너뛰면 없음
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [ultraLens, setUltraLens] = useState(null);
  const [wide, setWide] = useState(true);
  const busy = useRef(false); // 찍는 중 (두 번 찍히지 않게)
  const date = useRef(todayKey()).current;
  const pose = POSES[index];
  const solo = mode === 'solo';

  useEffect(() => () => Speech.stop().catch(() => {}), []);

  // 1초마다 세기. 혼자 찍기는 마지막 3초를 소리로
  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      setCount(null);
      takePicture();
      return;
    }
    if (solo && count <= 3) say(String(count));
    const t = setTimeout(() => setCount((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [count]);

  // ───── 렌즈 (다른 사람이 찍어 주기, 아이폰 뒤 카메라) ─────
  function findLenses(list) {
    const ultra = (list ?? []).find((l) => String(l?.deviceType ?? '').includes('UltraWide'));
    setUltraLens(ultra ? ultra.deviceType : null);
  }
  async function handleCameraReady() {
    try {
      findLenses(await cameraRef.current?.getAvailableLensesAsync?.());
    } catch {
      setUltraLens(null);
    }
  }
  const useUltra = facing === 'back' && wide && ultraLens;

  function choose(m) {
    setMode(m);
    setFacing(m === 'solo' ? 'front' : 'back');
    setTimer(0);
    setUltraLens(null);
  }

  // ───── 찍기 ─────
  async function takePicture() {
    if (busy.current) return;
    busy.current = true;
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.9 });
      if (photo?.uri) {
        afterShot({ uri: photo.uri, width: photo.width, height: photo.height });
      }
    } catch {
      setMessage('사진을 찍지 못했어요. 다시 눌러 주세요.');
    } finally {
      busy.current = false;
    }
  }

  // 찍었거나(shot) 건너뛰었을 때(null) → 다음 자세 또는 확인 화면
  function afterShot(shot) {
    setShots((prev) => {
      const next = { ...prev };
      if (shot) next[pose.key] = shot;
      else delete next[pose.key];
      return next;
    });
    if (only || index + 1 >= POSES.length) {
      setOnly(false);
      setReviewing(true);
      if (solo && !only) say('다 찍었어요. 사진을 확인해 주세요');
      return;
    }
    const nextIndex = index + 1;
    setIndex(nextIndex);
    if (solo) {
      say(`${POSES[nextIndex].label}모습. ${POSE_SAY[POSES[nextIndex].key]}`);
      setCount(SOLO_NEXT);
    }
  }

  function handleShutter() {
    setMessage('');
    if (count !== null) {
      setCount(null); // 세는 중에 누르면 멈춤
      Speech.stop().catch(() => {});
      return;
    }
    if (solo) {
      say(`${SOLO_FIRST}초 뒤에 찍어요. ${pose.label}모습. ${POSE_SAY[pose.key]}`);
      setCount(SOLO_FIRST);
    } else if (timer > 0) setCount(timer);
    else takePicture();
  }

  function retake(i) {
    setIndex(i);
    setOnly(true);
    setReviewing(false);
    setMessage('');
  }

  async function handleSaveAll() {
    setSaving(true);
    setMessage('');
    try {
      for (const p of POSES) {
        const shot = shots[p.key];
        if (shot) await saveBodyPhoto({ date, pose: p.key, ...shot });
      }
      rescheduleBodyPhotoReminders().catch(() => {}); // 다음 몸 사진 알림을 오늘 기준으로
      router.back();
    } catch (e) {
      setMessage(e.message || '저장하지 못했어요.');
      setSaving(false);
    }
  }

  // ───── 권한 ─────
  if (!permission) return <View style={styles.black} />;
  if (!permission.granted) {
    return (
      <View style={[styles.black, styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.permText}>몸 사진을 찍으려면 카메라 사용을 허락해 주세요.</Text>
        <Pressable
          onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>{permission.canAskAgain ? '카메라 허락하기' : '설정 열기'}</Text>
        </Pressable>
        <Pressable onPress={() => router.back()} style={styles.textButton} accessibilityRole="button">
          <Text style={styles.textButtonText}>닫기</Text>
        </Pressable>
      </View>
    );
  }

  // ───── 찍는 방법 고르기 ─────
  if (!mode) {
    return (
      <View style={[styles.light, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.chooseHeader}>
          <Text style={styles.chooseTitle}>어떻게 찍을까요?</Text>
          <Pressable onPress={() => router.back()} hitSlop={10} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="닫기">
            <MaterialCommunityIcons name="close" size={28} color={colors.text} />
          </Pressable>
        </View>
        <Pressable onPress={() => choose('solo')} style={({ pressed }) => [styles.modeCard, pressed && styles.pressed]} accessibilityRole="button">
          <MaterialCommunityIcons name="account-outline" size={30} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={styles.modeTitle}>혼자 찍기</Text>
            <Text style={styles.modeDesc}>
              앞 카메라로 화면을 보며 맞춰요. 휴대폰을 세워 두고 시작을 누르면 앞·옆·뒤를 소리로 안내하며 자동으로 찍어요.
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={() => choose('helper')} style={({ pressed }) => [styles.modeCard, pressed && styles.pressed]} accessibilityRole="button">
          <MaterialCommunityIcons name="account-multiple-outline" size={30} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={styles.modeTitle}>다른 사람이 찍어 주기</Text>
            <Text style={styles.modeDesc}>뒤 카메라로 더 선명하게. 광각(0.5x)이 있으면 가까이서도 전신이 들어와요.</Text>
          </View>
        </Pressable>
        <Text style={styles.tip}>
          같은 시간·같은 옷·같은 장소에서, 휴대폰을 허리 높이에 세워 찍으면 비교하기 좋아요.{'\n'}
          혼자 찍기는 아이폰 무음 모드를 끄면 소리 안내가 나와요.
        </Text>
      </View>
    );
  }

  // ───── 확인 화면 ─────
  if (reviewing) {
    const count3 = POSES.filter((p) => shots[p.key]).length;
    return (
      <View style={[styles.light, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.chooseTitle}>사진 확인</Text>
        <ScrollView contentContainerStyle={styles.reviewRow} horizontal={false}>
          <View style={styles.reviewGrid}>
            {POSES.map((p, i) => (
              <View key={p.key} style={styles.reviewCol}>
                {shots[p.key] ? (
                  <Image source={{ uri: shots[p.key].uri }} style={styles.reviewImage} resizeMode="cover" accessibilityLabel={`${p.label}모습 사진`} />
                ) : (
                  <View style={[styles.reviewImage, styles.reviewEmpty]}>
                    <Text style={styles.reviewEmptyText}>건너뜀</Text>
                  </View>
                )}
                <Text style={styles.reviewLabel}>{p.label}</Text>
                <Pressable
                  onPress={() => retake(i)}
                  disabled={saving}
                  style={({ pressed }) => [styles.retake, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.label}모습 다시 찍기`}
                >
                  <Text style={styles.retakeText}>{shots[p.key] ? '다시 찍기' : '찍기'}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </ScrollView>
        {message ? <Text style={styles.errorDark}>{message}</Text> : null}
        <Pressable
          onPress={handleSaveAll}
          disabled={saving || count3 === 0}
          style={({ pressed }) => [styles.primaryButton, (pressed || saving || count3 === 0) && styles.pressed]}
          accessibilityRole="button"
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>{count3}장 저장</Text>}
        </Pressable>
        <Pressable onPress={() => router.back()} disabled={saving} style={styles.cancel} accessibilityRole="button">
          <Text style={styles.cancelText}>저장하지 않고 닫기</Text>
        </Pressable>
      </View>
    );
  }

  // ───── 카메라 ─────
  return (
    <View style={styles.black}>
      <CameraView
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing={facing}
        mirror={false}
        selectedLens={useUltra ? ultraLens : undefined}
        onCameraReady={handleCameraReady}
        onAvailableLensesChanged={(e) => findLenses(e?.lenses)}
      />
      <BodyPoseGuide pose={pose.key} />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => {
            setCount(null);
            Speech.stop().catch(() => {});
            if (only) setReviewing(true);
            else router.back();
          }}
          hitSlop={10}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel="닫기"
        >
          <MaterialCommunityIcons name="close" size={28} color="#fff" />
        </Pressable>
        <View style={styles.titleBox}>
          <Text style={styles.poseTitle}>
            {pose.label}모습 · {index + 1}/{POSES.length}
          </Text>
          <Text style={styles.poseHint}>{POSE_SAY[pose.key].split('.')[0]} · 머리와 발이 점선 안에</Text>
        </View>
        <Pressable
          onPress={() => {
            setUltraLens(null);
            setFacing((f) => (f === 'back' ? 'front' : 'back'));
          }}
          hitSlop={10}
          style={styles.iconButton}
          accessibilityRole="button"
          accessibilityLabel="앞뒤 카메라 바꾸기"
        >
          <MaterialCommunityIcons name="camera-flip-outline" size={28} color="#fff" />
        </Pressable>
      </View>

      {count !== null ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          <Text style={styles.countText}>{count}</Text>
        </View>
      ) : null}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        {message ? <Text style={styles.error}>{message}</Text> : null}
        {!solo ? (
          <View style={styles.timerRow}>
            {facing === 'back' && ultraLens ? (
              <Pressable
                onPress={() => setWide((w) => !w)}
                style={[styles.timerChip, styles.lensChip]}
                accessibilityRole="button"
                accessibilityLabel={wide ? '광각 0.5배 사용 중, 누르면 1배' : '1배 사용 중, 누르면 광각 0.5배'}
              >
                <Text style={styles.timerText}>{wide ? '0.5x' : '1x'}</Text>
              </Pressable>
            ) : null}
            {TIMERS.map((t) => {
              const on = t === timer;
              return (
                <Pressable
                  key={t}
                  onPress={() => setTimer(t)}
                  style={[styles.timerChip, on && styles.timerChipOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.timerText, on && styles.timerTextOn]}>{t === 0 ? '타이머 끔' : `${t}초`}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text style={styles.soloHint}>
            {count !== null ? '누르면 멈춰요' : only ? '시작을 누르면 10초 뒤에 찍어요' : '시작을 누르면 앞·옆·뒤를 자동으로 찍어요'}
          </Text>
        )}
        <View style={styles.shutterRow}>
          <View style={styles.side} />
          <Pressable
            onPress={handleShutter}
            style={({ pressed }) => [styles.shutter, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={count !== null ? '멈추기' : solo ? '시작' : '사진 찍기'}
          >
            {solo && count === null ? (
              <Text style={styles.startText}>시작</Text>
            ) : (
              <View style={[styles.shutterInner, count !== null && styles.shutterCounting]} />
            )}
          </Pressable>
          <Pressable
            onPress={() => {
              setCount(null);
              afterShot(null);
            }}
            style={styles.side}
            accessibilityRole="button"
          >
            <Text style={styles.skipText}>건너뛰기</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  black: { flex: 1, backgroundColor: '#000' },
  light: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 16 },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  permText: { color: '#fff', fontSize: 18, lineHeight: 26, textAlign: 'center', marginBottom: 20 },
  chooseHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  chooseTitle: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: 12 },
  modeCard: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
  },
  modeTitle: { fontSize: 19, fontWeight: '700', color: colors.text },
  modeDesc: { marginTop: 4, fontSize: 15, lineHeight: 22, color: colors.subText },
  tip: { marginTop: 8, fontSize: 14, lineHeight: 21, color: colors.subText },
  reviewRow: { paddingVertical: 8 },
  reviewGrid: { flexDirection: 'row', gap: 8 },
  reviewCol: { flex: 1, alignItems: 'center' },
  reviewImage: { width: '100%', aspectRatio: 3 / 4, borderRadius: 10, backgroundColor: colors.card },
  reviewEmpty: { alignItems: 'center', justifyContent: 'center' },
  reviewEmptyText: { fontSize: 14, color: colors.subText },
  reviewLabel: { marginTop: 6, fontSize: 15, fontWeight: '700', color: colors.text },
  retake: { marginTop: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.border, justifyContent: 'center', backgroundColor: colors.card },
  retakeText: { fontSize: 14, fontWeight: '600', color: colors.text },
  errorDark: { color: '#C62828', fontSize: 15, fontWeight: '600', textAlign: 'center', marginBottom: 10 },
  cancel: { marginTop: 10, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 16, color: colors.subText, textDecorationLine: 'underline' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  titleBox: { flex: 1, alignItems: 'center' },
  poseTitle: { color: '#fff', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  poseHint: { color: '#fff', fontSize: 13, marginTop: 2, textAlign: 'center' },
  countText: { color: '#fff', fontSize: 160, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 14 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  error: { color: '#FFD2CC', fontSize: 15, fontWeight: '600', textAlign: 'center', marginBottom: 10 },
  soloHint: { color: '#fff', fontSize: 15, textAlign: 'center', marginBottom: 12 },
  timerRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 14 },
  timerChip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' },
  lensChip: { borderWidth: 1.5, borderColor: '#fff', marginRight: 6 },
  timerChipOn: { backgroundColor: '#fff' },
  timerText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  timerTextOn: { color: '#000' },
  shutterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 90, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
  shutter: { width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff' },
  shutterCounting: { width: 30, height: 30, borderRadius: 6, backgroundColor: '#FF5A4A' },
  startText: { color: '#fff', fontSize: 20, fontWeight: '800' },
  skipText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  primaryButton: { height: 56, paddingHorizontal: 24, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  textButton: { marginTop: 14, padding: 10 },
  textButtonText: { color: '#fff', fontSize: 16, textDecorationLine: 'underline' },
});
