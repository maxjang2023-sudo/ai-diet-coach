// 정리된 가공식품(data/processed_raw/_processed.json)을 Supabase foods 에 1,000개씩 upsert
//
// 실행: node scripts/upload-processed-foods.js          (처음부터)
//       node scripts/upload-processed-foods.js 120      (120번째 묶음부터 이어서)
//
// - secret key: scripts/.env.local 의 SUPABASE_SECRET_KEY (화면에 절대 출력하지 않음)
// - upsert(id 기준) 라서 같은 묶음을 다시 넣어도 결과는 같다
// - 실패하면 몇 번 다시 시도, 계속 실패하면 멈추고 몇 번째 묶음인지 알려줌

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const ROOT = path.join(__dirname, '..');
const IN_FILE = path.join(ROOT, 'data', 'processed_raw', '_processed.json');
const BATCH = 1000;
const RETRY_WAITS_MS = [2000, 5000, 15000];

function readEnv(file, name) {
  const line = fs
    .readFileSync(path.join(ROOT, file), 'utf8')
    .split(/\r?\n/)
    .find((l) => l.startsWith(name + '='));
  return line ? line.slice(name.length + 1).trim() : '';
}

const KEY = readEnv('scripts/.env.local', 'SUPABASE_SECRET_KEY');
if (!KEY.startsWith('sb_secret_')) {
  console.log('❌ scripts/.env.local 에 secret key(sb_secret_...)가 없어요.');
  process.exit(1);
}
const hide = (s) => String(s).split(KEY).join('***');
const sb = createClient(readEnv('.env', 'EXPO_PUBLIC_SUPABASE_URL'), KEY, { auth: { persistSession: false } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function upsertBatch(rows, no) {
  let lastErr;
  for (let attempt = 0; attempt <= RETRY_WAITS_MS.length; attempt++) {
    if (attempt > 0) {
      console.log(`   ↻ ${no}번째 묶음 다시 시도 ${attempt}/${RETRY_WAITS_MS.length}`);
      await sleep(RETRY_WAITS_MS[attempt - 1]);
    }
    const { error } = await sb.from('foods').upsert(rows, { onConflict: 'id' });
    if (!error) return;
    lastErr = error;
    console.log(`   ⚠ ${no}번째 묶음 실패: ${hide(error.message)}`);
  }
  throw new Error(`${no}번째 묶음이 계속 실패했어요 (${hide(lastErr.message)}). 고친 뒤 "node scripts/upload-processed-foods.js ${no}" 로 이어서 넣으세요.`);
}

async function main() {
  const rows = JSON.parse(fs.readFileSync(IN_FILE, 'utf8'));
  const batches = Math.ceil(rows.length / BATCH);
  const startNo = Math.max(1, Number(process.argv[2]) || 1);

  const { count: before, error } = await sb.from('foods').select('id', { count: 'exact', head: true });
  if (error) throw new Error('foods 읽기 실패: ' + hide(error.message));
  console.log(`넣을 줄 ${rows.length.toLocaleString()} = ${batches}묶음 · ${startNo}번째 묶음부터 · 지금 foods ${before.toLocaleString()}건`);

  const started = Date.now();
  for (let no = startNo; no <= batches; no++) {
    await upsertBatch(rows.slice((no - 1) * BATCH, no * BATCH), no);
    const done = no - startNo + 1;
    if (no % 10 === 0 || no === batches) {
      const secLeft = ((Date.now() - started) / done) * (batches - no) / 1000;
      console.log(`[${no}/${batches}] ${((no / batches) * 100).toFixed(1)}% · 남은 시간 약 ${Math.ceil(secLeft / 60)}분`);
    }
  }

  const { count: after } = await sb.from('foods').select('id', { count: 'exact', head: true });
  const { count: processed } = await sb.from('foods').select('id', { count: 'exact', head: true }).eq('source', '가공식품');
  console.log(`✅ 완료: foods ${before.toLocaleString()} → ${after.toLocaleString()}건 (그중 가공식품 ${processed.toLocaleString()}건)`);
}

main().catch((e) => {
  console.log('❌ 멈춤:', hide(e.message));
  process.exit(1);
});
