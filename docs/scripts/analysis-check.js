/* =========================================================
   老師專區「分析對答案」（docs/scripts/analysis-check.js，2026-12-15；smoke.js 會呼叫）
   做什麼：把固定的假資料（fake-records-2026-11-11.json.gz：9 位假學生、約 3,800 筆作答紀錄）匯入識字評量，
     打開老師專區，逐一看「個人」頁、「評量目標比較」頁畫面上的判讀，和下面 EXPECT 的標準答案比對：
     ① 第五張卡（常見錯誤類型／判讀）寫的結論 ② 下面「容易搞混的字／部件」的說明寫一樣的結論 ③ 說明裡的關鍵數字。
   為什麼：分析的數字是研究要用的，算錯不會出現程式錯誤，smoke.js 只確認「打得開」抓不到；這支在合併前就會擋下來。
   標準答案從哪來：docs/plans/goal-review-r3-round1.md「用假資料測試」那張表（2026-11-11 維護者和 Claude 逐位實測過）。
     和那張表不同的地方寫在 EXPECT 每一項的 note。
   為什麼用固定的檔案、不每次重新產生：make_fake_records.js 用平台自己的出題函式，出題函式改過（例如 2026-12-07 部件改用筆畫）
     產生的資料就會變，乙、丁這種故意設計在「差一點」邊緣的學生判讀會翻過去。固定檔案就只剩分析程式改了才會對不上。
     檔案是 11/11 那版 make_fake_records.js 產生的（commit cf2c5dad），全部是假的，沒有任何真實學生資料（check.js 的 ALLOW_DATA 只放行這一個檔）。
   沒過的時候：
     - 不是故意改分析：照錯誤訊息找是哪個判讀、哪個數字變了，修程式。
     - 故意改了分析的算法，或改了部件、干擾字的資料（亂猜預期是用「現在的」部件資料重新分類選項算的，資料改了數字會跟著變）：
       先確認新結果是對的，再改下面 EXPECT，並在 goal-review-r3-round1.md 那張表下面記一行為什麼變。
   用瀏覽器開頁，所以要有 Playwright（同 smoke.js）。
   ========================================================= */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const DATA = path.join(__dirname, 'fake-records-2026-11-11.json.gz');
/* 畫面上的「今天」固定在假資料匯出的隔天，學年等跟日期有關的判斷才不會隨真實日期改變 */
const TODAY = new Date('2026-11-12T10:00:00+08:00');

/* tab：one＝個人頁（只看聽音選字）、goal＝評量目標比較頁；verdict：第五張卡的結論；has：說明裡一定要出現的字（關鍵數字）；
   part：部件別表裡要有這一列（部件、判讀）；none：這位學生在個人頁應該沒有聽音選字的紀錄 */
const EXPECT = [
  {kid: 'X01', who: '甲', tab: 'one', verdict: '同詞', has: ['44 個錯的字中有 36 個選過，亂猜預期約 23.7 個，統計上顯著']},
  {kid: 'X02', who: '乙', tab: 'one', verdict: '沒有特定偏向', has: ['正確率 70%', '錯的 49 個字（共錯 117 題）']},
  {kid: 'X03', who: '丙', tab: 'one', verdict: '形近', has: ['49 個錯的字中有 45 個選過，亂猜預期約 28.9 個，統計上顯著']},
  {kid: 'X04', who: '丁', tab: 'one', verdict: '接近亂猜', has: ['做了 339 題', '有 95% 把握不超過 34%', '亂猜水準約 24%']},
  {kid: 'X05', who: '戊', tab: 'one', verdict: '資料不夠', has: ['錯的字只有 24 個（共錯 36 題）', '至少 35 個不同的錯字']},
  {kid: 'X06', who: '己', tab: 'one', verdict: '沒有特定偏向', has: ['正確率 74%', '錯的 46 個字（共錯 96 題）']},
  {kid: 'X07', who: '庚', tab: 'one', none: true},
  {kid: 'X08', who: '辛', tab: 'one', none: true},
  {kid: 'X09', who: '壬', tab: 'one', verdict: '資料不夠', has: ['錯的字只有 16 個（共錯 21 題）', '大約再累積 26 個不同的錯字（約再作答 59 題']},
  {kid: 'X03', who: '丙', tab: 'goal', goal: 'R4', verdict: '同部件', has: ['44 個錯的字中有 40 個選過，亂猜預期約 30.6 個，統計上顯著'],
    note: '表上寫亂猜預期約 31.6 個；2026-12-07 部件第二層照維護者確認的 192 字更新（#347）後，選項重新分類變成 30.6 個，判讀不變'},
  {kid: 'X08', who: '辛', tab: 'goal', goal: 'R4', verdict: '沒有特定偏向', has: ['正確率 60%', '錯的 46 個字（共錯 146 題）']},
  {kid: 'X04', who: '丁', tab: 'goal', goal: 'R5', verdict: '接近亂猜', has: ['正確率 22%，和亂猜水準約 25% 差不多']},
  {kid: 'X04', who: '丁', tab: 'goal', goal: 'R6', verdict: '接近亂猜', has: ['選到答案部件 43%、選到干擾部件 40%']},
  {kid: 'X05', who: '戊', tab: 'goal', goal: 'R6', verdict: '看不出哪一種比較多', has: ['忘記 14 張・被干擾 6 張']},
  {kid: 'X06', who: '己', tab: 'goal', goal: 'R5', verdict: '主要是忘記部件'},
  {kid: 'X06', who: '己', tab: 'goal', goal: 'R6', verdict: '主要是忘記部件'},
  {kid: 'X07', who: '庚', tab: 'goal', goal: 'R6', verdict: '主要是被干擾', has: ['忘記 20 張・被干擾 115 張'], part: ['口', '容易被它干擾']},
  {kid: 'X07', who: '庚', tab: 'goal', goal: 'R5', verdict: '主要是忘記部件', has: ['忘記 31 題・被干擾 14 題'], part: ['口', '容易被它干擾（9/9 個字，p < 0.001）']},
];

/* 時間軸比較的標準答案：列名|之前|近 1 個月 */
const SPAN_EXPECT = ['日期|2026/9/7～10/9|2026/10/12～11/2', '題數|244 題|88 題', '正確率|66%|81%', '平均反應時間|3.1 秒|2.4 秒', '練習占多少|56%|18%'];

/* 判讀用的門檻（維護者 2026-11-11 決定，說明見 docs/design/analysis-parts-confusion.md「接近亂猜」那一節）。
   有些門檻改了，上面 9 位假學生的判讀剛好不變（例如丁離「接近亂猜」的界線很近），所以門檻本身也對一次：改門檻要先討論、寫決策紀錄 */
const THRESHOLDS = {SIG_ALPHA: 0.05, ABILITY_MARGIN: 0.15, ABILITY_MIN_N: 30, NO_BIAS_MIN_CHARS: 35, TYPE_MIN_DIFF: 0.15, PART_MIN: 5};

/* 在頁面裡執行：切到那一頁、那位學生、那個目標，讀畫面上的字 */
const READ = ([tab, kid, goal]) => {
  T.tab = tab; T.kid = kid; if (goal) T.simpleGoal = goal; renderTeacher();
  const box = document.querySelector('#tSimple'), flat = s => s.replace(/\s+/g, ' ').trim();
  box.querySelectorAll('details').forEach(d => { d.open = true; });   /* 算法和數字收在「怎麼判斷的？」裡（2026-12-24），打開才讀得到 */
  const card = [...box.querySelectorAll('.tstats .tstat')].find(t => /^(常見錯誤類型|判讀（忘記部件／被干擾）)$/.test(t.querySelector('span').textContent));
  const sec = [...box.querySelectorAll('.ssec')].find(s => /^容易搞混的/.test((s.querySelector('h3') || {}).textContent || ''));
  const rows = sec ? [...sec.querySelectorAll('tr')].map(r => [...r.cells].map(c => flat(c.innerText))) : [];
  return {name: flat((box.querySelector('.sname') || {}).textContent || ''), verdict: card ? card.querySelector('b').textContent : null,
    text: sec ? flat(sec.innerText) : '', rows, all: flat(box.innerText)};
};

module.exports = async function analysisErrors(browser, base) {
  const errs = [];
  const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(DATA)).toString('utf8'));
  const page = await browser.newPage();
  await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
  page.on('pageerror', e => errs.push(`程式錯誤：${e.message}`));
  try {
    await page.clock.setFixedTime(TODAY);
    await page.goto(base + 'tools/literacy/index.html', {waitUntil: 'load', timeout: 20000});
    await page.waitForFunction(() => typeof recordsLoaded !== 'undefined' && recordsLoaded, null, {timeout: 10000});
    await page.evaluate(d => restoreBackup(d), data);
    await page.evaluate(() => document.querySelector('#openTeacher').click());
    await page.waitForFunction(() => typeof renderTeacher === 'function' && !document.querySelector('#teacher').hidden, null, {timeout: 10000});
    const now = await page.evaluate(names => Object.fromEntries(names.map(n => [n, eval(n)])), Object.keys(THRESHOLDS));
    for (const [n, v] of Object.entries(THRESHOLDS)) if (now[n] !== v)
      errs.push(`判讀門檻 ${n} 應該是 ${v}（維護者 2026-11-11 決定），程式裡是 ${now[n]}；改門檻要先討論、寫決策紀錄，再改這裡`);
    for (const x of EXPECT) {
      const where = `假學生${x.who}（${x.kid}）${x.tab === 'one' ? '個人頁' : `評量目標比較・${x.goal}`}`;
      const got = await page.evaluate(READ, [x.tab, x.kid, x.goal || '']).catch(e => ({fail: e.message.split('\n')[0]}));
      if (got.fail) { errs.push(`${where}：畫不出來（${got.fail}）`); continue; }
      if (!got.name.includes(`假學生${x.who}`)) { errs.push(`${where}：畫面上不是這位學生（${got.name}）`); continue; }
      if (x.none) {
        if (got.verdict !== null || !got.all.includes('還沒有「聽音選字」的作答紀錄')) errs.push(`${where}：沒做過聽音選字，應該寫「還沒有「聽音選字」的作答紀錄」、不顯示錯誤類型`);
        continue;
      }
      if (got.verdict !== x.verdict) { errs.push(`${where}：第五張卡應該是「${x.verdict}」，畫面上是「${got.verdict}」`); continue; }
      /* 卡片和下面的說明要寫一樣的結論（維護者 2026-11-11） */
      if (!got.text.includes(x.verdict)) errs.push(`${where}：卡片寫「${x.verdict}」，下面「容易搞混的…」說明沒有寫同樣的結論`);
      for (const s of x.has || []) if (!got.text.includes(s) && !got.all.includes(s)) errs.push(`${where}：說明裡應該有「${s}」，沒有找到`);
      if (x.part && !got.rows.some(r => r[0] === x.part[0] && r.some(c => c.includes(x.part[1]))))
        errs.push(`${where}：部件別表應該有「${x.part[0]}」標「${x.part[1]}」，沒有找到`);
    }
    /* 時間軸比較（2026-12-30，docs/plans/learning-profile.md 第 1 節）：假學生甲選「近 1 個月」（今天固定 2026-11-12，所以是 10/12 起），
       數字是另外用原始資料算好的；兩段不能重疊、加起來要等於全部；存檔後要回到「全部」 */
    const span = await page.evaluate(() => {
      const flat = s => s.replace(/\s+/g, ' ').trim(), rows = () => [...document.querySelectorAll('#tSimple .spancmp tbody tr')].map(r => [...r.cells].map(c => flat(c.innerText)).join('|'));
      T.tab = 'one'; T.kid = 'X01'; T.span = 'all'; renderTeacher();
      const none = rows().length; document.querySelector('[data-tspan="m1"]').click(); const cmp = rows(); saveT();
      const saved = load(TEACH_UI, {}).span; T.span = 'all'; renderTeacher();
      return {none, cmp, saved};
    }).catch(e => ({fail: e.message.split('\n')[0]}));
    if (span.fail) errs.push(`時間軸比較：畫不出來（${span.fail}）`);
    else {
      if (span.none) errs.push('時間軸比較：看「全部」時不應該有「和之前比」的表');
      if (span.saved !== 'all') errs.push('時間軸比較：選的時段被存起來了，下次打開應該回到「全部」（維護者 2026-12-29 決定）');
      for (const s of SPAN_EXPECT) if (!span.cmp.includes(s)) errs.push(`時間軸比較：假學生甲近 1 個月應該有「${s}」，畫面上是「${span.cmp.join('；')}」`);
    }
  } catch (e) { errs.push(`打不開：${e.message.split('\n')[0]}`); }
  await page.close();
  if (errs.length) errs.push('（不是故意改分析就修程式；故意改了算法或部件、干擾字資料，確認新結果對了再改 docs/scripts/analysis-check.js 的 EXPECT，見檔案開頭說明）');
  return errs;
};
