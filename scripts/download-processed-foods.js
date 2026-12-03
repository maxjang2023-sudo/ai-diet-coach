// 가공식품 영양성분 공공데이터 전체를 페이지별 원본 파일로 받기
//
// 실행: node scripts/download-processed-foods.js
//
// - 인증키: supabase/functions/.env 의 DATA_GO_KR_KEY (화면에 절대 출력하지 않음)
// - 저장: data/processed_raw/page-0001.json ... (API 응답 원본 그대로, .gitignore 됨)
// - 이어받기: 이미 정상으로 받은 페이지 파일은 건너뜀 → 끊기면 다시 실행만 하면 됨
// - 재시도: 실패하면 몇 번 기다렸다가 다시 시도, 계속 실패하면 멈춤
// - 호출 제한: 오늘(한국 날짜) 호출 횟수를 _calls.json 에 세고, 한도에 닿으면 멈춤

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ENV_FILE = path.join(ROOT, 'supabase', 'functions', '.env');
const OUT_DIR = path.join(ROOT, 'data', 'processed_raw');
const CALLS_FILE = path.join(OUT_DIR, '_calls.json');
const META_FILE = path.join(OUT_DIR, '_meta.json');

const BASE = 'https://api.data.go.kr/openapi/tn_pubr_public_nutri_process_info_api';
const ROWS = 1000; // API 최대값 (1000 초과는 오류)
const DAILY_STOP = 9000; // 하루 제한(보통 10,000)보다 여유 있게 멈춤
const RETRY_WAITS_MS = [2000, 5000, 15000]; // 첫 시도 + 재시도 3번
const GAP_MS = 200; // 호출 사이 잠깐 쉬기

function readKey() {
  const line = fs
    .readFileSync(ENV_FILE, 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith('DATA_GO_KR_KEY='));
  const key = line ? line.slice('DATA_GO_KR_KEY='.length).trim() : '';
  if (!key) throw new Error('supabase/functions/.env 에 DATA_GO_KR_KEY 가 비어 있어요.');
  return key;
}
const KEY = readKey();
// 출력하는 글자에 혹시라도 키가 섞이면 가림
const hide = (s) => String(s).split(KEY).join('***').split(encodeURIComponent(KEY)).join('***');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); // 한국 날짜
const pageFile = (n) => path.join(OUT_DIR, `page-${String(n).padStart(4, '0')}.json`);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

// 오늘 호출 횟수 세기 (파일에 저장해서 다시 실행해도 이어서 셈)
const calls = readJson(CALLS_FILE, {});
function countCall() {
  const d = today();
  calls[d] = (calls[d] ?? 0) + 1;
  fs.writeFileSync(CALLS_FILE, JSON.stringify(calls, null, 2));
  return calls[d];
}
const callsToday = () => calls[today()] ?? 0;

// 응답 글자에서 header / body / items 꺼내기 (이 API는 response 로 감싸지 않음)
function parse(text) {
  const data = JSON.parse(text);
  const root = data?.response ?? data;
  let items = root?.body?.items?.item ?? root?.body?.items ?? [];
  if (!Array.isArray(items)) items = items ? [items] : [];
  return {
    code: root?.header?.resultCode,
    msg: root?.header?.resultMsg,
    total: Number(root?.body?.totalCount),
    items,
  };
}

// 한 페이지 요청 (재시도 포함). 성공하면 { text, parsed }
async function fetchPage(pageNo) {
  let lastErr;
  for (let attempt = 0; attempt <= RETRY_WAITS_MS.length; attempt++) {
    if (callsToday() >= DAILY_STOP) {
      throw new Error(`오늘 호출이 ${callsToday()}번이라 한도(${DAILY_STOP})에 닿았어요. 내일 다시 실행하면 이어서 받아요.`);
    }
    if (attempt > 0) {
      const wait = RETRY_WAITS_MS[attempt - 1];
      console.log(`   ↻ ${pageNo}페이지 다시 시도 ${attempt}/${RETRY_WAITS_MS.length} (${wait / 1000}초 후)`);
      await sleep(wait);
    }
    try {
      countCall();
      const params = new URLSearchParams({
        serviceKey: KEY,
        pageNo: String(pageNo),
        numOfRows: String(ROWS),
        type: 'json',
      });
      const res = await fetch(`${BASE}?${params}`, { signal: AbortSignal.timeout(60000) });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      let parsed;
      try {
        parsed = parse(text);
      } catch {
        throw new Error(`JSON 이 아닌 응답: ${text.slice(0, 200)}`);
      }
      if (parsed.code !== '00') throw new Error(`결과코드 ${parsed.code} (${parsed.msg})`);
      return { text, parsed };
    } catch (e) {
      lastErr = new Error(hide(e.message));
      console.log(`   ⚠ ${pageNo}페이지 실패: ${lastErr.message}`);
    }
  }
  throw new Error(`${pageNo}페이지를 여러 번 시도했지만 실패했어요. 마지막 오류: ${lastErr.message}`);
}

// 이미 받은 페이지 파일이 정상인지 (마지막 페이지가 아니면 1000줄이어야 함)
function pageIsDone(n, lastPage, total) {
  const saved = readJson(pageFile(n), null);
  if (!saved) return false;
  try {
    const { code, items } = parse(JSON.stringify(saved));
    const expected = n < lastPage ? ROWS : total - ROWS * (lastPage - 1);
    return code === '00' && items.length === expected;
  } catch {
    return false;
  }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1페이지로 전체 건수 확인 (1페이지가 없으면 받아서 저장까지)
  let total;
  if (fs.existsSync(pageFile(1))) {
    total = parse(fs.readFileSync(pageFile(1), 'utf8')).total;
  } else {
    const { text, parsed } = await fetchPage(1);
    fs.writeFileSync(pageFile(1), text);
    total = parsed.total;
  }
  const lastPage = Math.ceil(total / ROWS);

  const meta = readJson(META_FILE, null);
  if (meta && meta.totalCount !== total) {
    console.log(`⚠ 전체 건수가 예전(${meta.totalCount})과 지금(${total})이 달라요. 데이터가 바뀌었을 수 있으니 폴더를 비우고 처음부터 받는 걸 권해요.`);
    process.exit(1);
  }
  fs.writeFileSync(
    META_FILE,
    JSON.stringify({ totalCount: total, numOfRows: ROWS, lastPage, startedAt: meta?.startedAt ?? new Date().toISOString() }, null, 2),
  );

  const todo = [];
  for (let n = 1; n <= lastPage; n++) if (!pageIsDone(n, lastPage, total)) todo.push(n);
  console.log(`전체 ${total.toLocaleString()}건 = ${lastPage}페이지 · 이미 받음 ${lastPage - todo.length} · 남음 ${todo.length} · 오늘 호출 ${callsToday()}번`);

  const started = Date.now();
  let done = 0;
  for (const n of todo) {
    const { text, parsed } = await fetchPage(n);
    if (parsed.total !== total) {
      throw new Error(`받는 도중 전체 건수가 ${total} → ${parsed.total} 로 바뀌었어요. 처음부터 다시 받는 게 안전해요.`);
    }
    fs.writeFileSync(pageFile(n), text);
    done++;
    const finished = lastPage - todo.length + done;
    const secLeft = ((Date.now() - started) / done) * (todo.length - done) / 1000;
    if (done % 10 === 0 || done === todo.length) {
      console.log(
        `[${finished}/${lastPage}] ${((finished / lastPage) * 100).toFixed(1)}% · 남은 시간 약 ${Math.ceil(secLeft / 60)}분 · 오늘 호출 ${callsToday()}번`,
      );
    }
    await sleep(GAP_MS);
  }

  // 마지막 점검
  const missing = [];
  let rows = 0;
  for (let n = 1; n <= lastPage; n++) {
    if (!pageIsDone(n, lastPage, total)) missing.push(n);
    else rows += parse(fs.readFileSync(pageFile(n), 'utf8')).items.length;
  }
  if (missing.length) {
    console.log(`⚠ 아직 정상이 아닌 페이지: ${missing.join(', ')} → 다시 실행하면 이어서 받아요.`);
    process.exit(1);
  }
  console.log(`✅ 완료: ${lastPage}페이지, ${rows.toLocaleString()}줄 (totalCount ${total.toLocaleString()}) · 오늘 호출 ${callsToday()}번`);
}

main().catch((e) => {
  console.log(`❌ 멈춤: ${hide(e.message)}`);
  process.exit(1);
});
