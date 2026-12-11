// 운동 팁 (32일차): data/exercise-tips.json (사람이 고치는 파일, 트레이너 검토 전 초안)
// 이름 또는 예전 이름(aliases)으로 찾는다. 없으면 null.
import tipsData from '../data/exercise-tips.json';
import { findExercise } from './exercise-dictionary';

const TIPS = tipsData.tips ?? {};

export function exerciseTip(name) {
  const e = findExercise(name);
  return (e && TIPS[e.name]) || TIPS[(name ?? '').trim()] || null;
}
