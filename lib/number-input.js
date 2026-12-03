// 숫자 입력칸을 다루는 작은 도구들.

// 입력한 글자에서 숫자와 소수점(최대 maxDecimals자리)만 남긴다. 쉼표는 소수점으로 바꾼다.
export function cleanNumber(text, maxDecimals) {
  let t = text.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const dot = t.indexOf('.');
  if (dot !== -1) {
    const intPart = t.slice(0, dot);
    const decPart = t.slice(dot + 1).replace(/\./g, '');
    t = maxDecimals === 0 ? intPart : `${intPart}.${decPart.slice(0, maxDecimals)}`;
  }
  return t;
}

// 글자 → 숫자 (비어 있으면 null)
export function toNumber(text) {
  const t = String(text ?? '').trim();
  if (t === '' || t === '.') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// 숫자 → 글자 (null 이면 빈칸)
export function toText(n) {
  return n === null || n === undefined ? '' : String(n);
}

// 부호 붙인 숫자: 1.2 → "+1.2", -0.8 → "-0.8", 0 → "0" (변화량 표시용)
export function formatSigned(n, maxDecimals = 1) {
  const text = formatNumber(Math.abs(n), maxDecimals);
  if (text === '0') return '0';
  return `${n > 0 ? '+' : '-'}${text}`;
}

// 화면용 숫자: 세 자리마다 쉼표, 소수는 최대 maxDecimals자리. 예: 3000 → "3,000", 12.5 → "12.5"
export function formatNumber(n, maxDecimals = 1) {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(n * factor) / factor;
  const [intPart, decPart] = String(Math.abs(rounded)).split('.');
  const sign = rounded < 0 ? '−' : '';
  return `${sign}${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${decPart ? `.${decPart}` : ''}`;
}
