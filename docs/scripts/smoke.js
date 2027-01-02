/* =========================================================
   網頁打得開測試（docs/scripts/smoke.js，2026-10-24 加）
   用法：在 repo 最上層執行  node docs/scripts/smoke.js
     要先有 Playwright（自動操作瀏覽器的工具）：GitHub 的自動檢查會自己裝；本機沒有就執行
     npm ci && npx playwright install chromium     （版本固定在 package.json；2026-11-02 起可用 npm run smoke）
   做什麼：在自己電腦開一個小網站，用瀏覽器一頁一頁打開，畫面出現程式錯誤、或網站裡的檔案載入失敗，就算不通過。
     也會打開識字評量的「平板作答」網址（用電腦版產生 QR code 的同一個函數做出網址），確認平板模式能進到作答前的畫面。
   為什麼：check.js 只看語法和資料，不會真的打開網頁。識字評量的檔案靠共用名稱互相呼叫，
     改掉一個名稱可能一打開就是白畫面，check.js 還是通過；這支在合併前就抓得到（docs/code/architecture-notes.md「共用名稱」）。
   注意：外部網站（Google 字型等）一律擋掉不連，結果才不會因為網路不穩忽好忽壞；不檢查作答流程，只檢查打得開。
   另外呼叫 combo.js（識字評量各種設定組合真的作答一題）、analysis-check.js（老師專區的判讀和 9 位假學生的標準答案對答案，2026-12-15）、
   write-online.js（線上書寫照軌跡寫字、存紀錄、改判、平板分包，2026-12-21）。
   ========================================================= */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json' };

/* 要打開的頁面。加了新工具或新網頁，在這裡加一行（漏加時 check.js 第 13 項會報錯） */
const PAGES = [
  'index.html', 'about.html', 'privacy.html',
  'tools/literacy/index.html',   /* 寫字評量（?area=write）在下面「只顯示寫字評量的目標」另外打開 */
  'tools/literacy/say-check.html',   /* 電腦語音試聽頁（2026-12-15）；下面另外檢查題目有列出來 */
  'tools/literacy/write-check.html',   /* 線上書寫試寫頁（2026-12-18）；下面另外照標準軌跡寫一個字 */
  'tools/prep/index.html',
  'tools/practice/index.html',   /* 直式生字練習簿（2026-11-12） */
  'tools/worksheet/draft/draft.html',   /* 同部件學習單樣張（草稿，做成正式工具時換掉） */
];

/* 部件入口 window.Parts（shared/parts-api.js）：不用瀏覽器，直接載入資料檔檢查（2026-10-31 步驟 3a）。
   只檢查規則（沒載入三層資料時回傳 null、起點層不會往回讀、遮第幾塊不超過第一層塊數…），不寫死某個字的拆法，老師改部件表不會讓它失敗 */
function partsApiErrors(){
  const errs = [];
  const load = files => { const w = {}; new Function('window', files.map(f => f === 'lessons' ? require('./lessons-src.js')() : fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n')
    + ';window.__layers = typeof PARTS_LAYERS !== "undefined" ? PARTS_LAYERS : null;')(w); return w; };
  try {
    const bare = load(['lessons', 'shared/parts.js', 'shared/parts-api.js']);
    const r0 = bare.Parts.read('清');
    if (bare.Parts.layer('清', 1) !== null || bare.Parts.layer('清', 2) !== null || !r0 || r0.layer !== 3 || bare.Parts.struct('清') !== '' || bare.Parts.mask('清') !== 0)
      errs.push('沒載入 parts-layers.js 時，第一、二層應該回傳 null（第三層從 parts.js 算，所以 Parts.read 會讀到第三層）、struct 回傳空字串、mask 回傳 0');
    const w = load(['lessons', 'shared/parts.js', 'shared/parts-layers.js', 'shared/parts-api.js']), P = w.Parts, L = w.__layers;
    for (const k of ['layer', 'read', 'struct', 'mask', 'sub']) if (typeof P[k] !== 'function') errs.push(`Parts.${k} 不見了`);
    if (P.sub('足').length || P.sub('酋').length) errs.push('Parts.sub：足、酋應該不再往下拆');
    let n = 0;
    for (const [c, d] of Object.entries(L)) {
      n++;
      for (const k of [1, 2]) if (!!P.layer(c, k) !== !!(d[k] && (d[k].m || d[k].a) && !(k === 1 && d[k].m === c))) errs.push(`${c} 第 ${k} 層：Parts.layer 和資料檔不一致`);   /* 第一層人工手動寫字自己＝不拆，Parts.layer 回傳 null（2026-11-23） */
      if (!!P.layer(c, 3) !== !!P.sub(c).length) errs.push(`${c} 第 3 層：Parts.layer 和 Parts.sub 不一致`);   /* 第三層不存檔，從 parts.js 算 */
      const r1 = P.read(c, { from: 1 }), r2 = P.read(c, { from: 2 }), r3 = P.read(c, { from: 3 });
      if (r2 && r2.layer < 2) errs.push(`${c}：從第 2 層開始讀卻回傳第 ${r2.layer} 層`);
      if (r3 && r3.layer !== 3) errs.push(`${c}：從第 3 層開始讀卻回傳第 ${r3.layer} 層`);
      if (r1 && (!r1.parts.length || !['manual', 'auto'].includes(r1.source))) errs.push(`${c}：Parts.read 的結果不完整`);
      if (P.mask(c) && P.mask(c) > (P.layer(c, 1) ? P.layer(c, 1).parts.length : 0)) errs.push(`${c}：遮第 ${P.mask(c)} 塊，超過第一層的塊數`);
      if (errs.length > 8) break;
    }
    if (n < 2000) errs.push(`parts-layers.js 只有 ${n} 個字，太少了`);
  } catch (e) { errs.push(`載入失敗：${e.message.split('\n')[0]}`); }
  return errs;
}

/* 1. 小網站：照路徑把 repo 裡的檔案送出去 */
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split(/[?#]/)[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

/* 2. 打開一頁，收集錯誤：程式錯誤、console.error、網站裡的檔案 404 */
async function visit(browser, base, url, after){
  const page = await browser.newPage(), errs = [];
  await page.route('**/*', r => r.request().url().startsWith(base) ? r.continue() : r.abort());
  page.on('pageerror', e => errs.push(`程式錯誤：${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) errs.push(`console.error：${m.text()}`); });
  page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) errs.push(`載入失敗 ${r.status()}：${r.url().slice(base.length)}`); });
  try {
    await page.goto(base + url, { waitUntil: 'load', timeout: 20000 });
    await page.waitForTimeout(800);   /* 等網頁載入後才跑的程式也跑完 */
    if (after) await after(page, errs);
  } catch (e) { errs.push(`打不開：${e.message.split('\n')[0]}`); }
  await page.close();
  return errs;
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  let fail = 0;
  const report = (name, errs) => {
    if (errs.length) { fail++; console.log(`錯誤　${name}`); errs.forEach(e => console.log(`　　　${e}`)); }
    else console.log(`通過　${name}`);
  };

  for (const p of PAGES) report(p, await visit(browser, base, p));
  report('shared/parts-api.js 部件入口（不用瀏覽器）', partsApiErrors());
  report('識字評量 組合測試（目標×練習／正式×模式×玩法×作答方式）', await require('./combo.js')(browser, base));
  report('老師專區 分析對答案（9 位假學生的標準答案）', await require('./analysis-check.js')(browser, base));
  report('識字評量 線上書寫（自己寫、再寫一次、描寫、筆順、紀錄、改判、闖關打怪獸、四種模式、平板分包）', await require('./write-online.js')(browser, base));

  /* 首頁卡片（2026-11-10 識字、寫字兩張；2026-12-22 再分出線上書寫評量，2026-12-28 改名寫字評量；紙本那張叫寫字評量卷）：識字評量只看得到識字的目標，寫字評量、寫字評量卷只看得到寫字的目標，
     標題跟著換；寫字評量卷固定紙本、寫字評量固定線上書寫（state.wOnline） */
  for (const [url, want, title, wo] of [['tools/literacy/index.html', 'R', '識字評量', false], ['tools/literacy/index.html?area=write', 'W', '寫字評量卷', false], ['tools/literacy/index.html?area=wonline', 'W', '寫字評量', true]])
    report(`${url} 只顯示${title}的目標`, await visit(browser, base, url, async (page, errs) => {
      const r = await page.evaluate(() => ({ ids: [...document.querySelectorAll('#goals button.goal')].map(b => b.dataset.g), t: document.title, goal: state.goal, wo: !!state.wOnline }));
      if (r.wo !== wo) errs.push(wo ? '應該一打開就是線上書寫，卻不是' : '應該是紙本出卷，卻變成線上書寫');
      if (!r.ids.length || r.ids.some(g => g[0] !== want)) errs.push(`第 1 步的目標應該只有 ${want} 開頭的，現在是 ${r.ids.join('、')}`);
      if (r.t !== title) errs.push(`網頁標題應該是「${title}」，現在是「${r.t}」`);
      if (r.goal[0] !== want) errs.push(`一打開選的目標是 ${r.goal}，應該是 ${want} 開頭的`);
    }));

  /* 老師專區：teacher.js、pivot.js 按了才下載（2026-11-06，app.js 的 loadTeacher），確認按下去真的載得進來、畫面打得開 */
  report('tools/literacy/index.html 打開老師專區（按了才下載）', await visit(browser, base, 'tools/literacy/index.html', async (page, errs) => {
    /* 網頁本身不寫 teacher.js、pivot.js（畫面出現後才在背景下載，見 app.js），設定畫面才會快 */
    if (/<script[^>]+src="(teacher|pivot)\.js/.test(await page.content())) errs.push('網頁一打開就載入了 teacher.js 或 pivot.js（應該畫面出現後才在背景下載）');
    await page.evaluate(() => document.querySelector('#openTeacher').click());
    await page.waitForFunction(() => !document.querySelector('#teacher').hidden, null, { timeout: 10000 }).catch(() => errs.push('按「老師專區」後畫面沒有出現'));
    /* 進階分析暫時隱藏時（data.js 的 ADVANCED_ANALYSIS = false，2026-11-11）：不顯示分頁、不下載 pivot.js、以前停在進階分析的會回到個人；恢復時（true）照原本檢查它打得開 */
    if (await page.evaluate(() => ADVANCED_ANALYSIS)) {
      if (!await page.evaluate(() => typeof renderPivot === 'function')) errs.push('pivot.js 沒有載入');
      await page.evaluate(() => { T.tab = 'pivot'; T.adv = 'pivot'; renderTeacher(); }).catch(e => errs.push(`進階分析打不開：${e.message.split('\n')[0]}`));
    } else {
      if (await page.evaluate(() => typeof renderPivot === 'function')) errs.push('進階分析已隱藏，不該下載 pivot.js');
      await page.evaluate(() => { T.tab = 'pivot'; renderTeacher(); }).catch(e => errs.push(`停在進階分析的老師回不到個人：${e.message.split('\n')[0]}`));
      if (await page.evaluate(() => T.tab) !== 'one') errs.push('進階分析已隱藏，T.tab 應該回到 one');
      if ((await page.evaluate(() => document.querySelector('#tTabs').innerText)).includes('進階分析')) errs.push('進階分析已隱藏，分頁不該出現');
    }
  }));

  /* 電腦語音試聽頁（2026-12-15，tools/literacy/say-check.html）：唸法換過字的題目都要列出來（另外算一次對照），
     按「▶ 唸」唸的要是 Bpmf.say 的文字（和評量一樣），按「對／不對」後結果文字跟著更新。不寫死哪些字，改 SAY 不會讓它失敗 */
  report('tools/literacy/say-check.html 列出換過字的題目、唸法和評量一樣、自己打字試唸', await visit(browser, base, 'tools/literacy/say-check.html', async (page, errs) => {
    const r = await page.evaluate(() => {
      const want = new Set();
      for (const b of Object.keys(BOOKS)) for (const L of Object.values(BOOKS[b].lessons))
        for (const c of (L.write || '') + (L.read || '')) { const w = wordOf(c, b); if (w && Bpmf.say(w, c) !== `${w}的${c}`) want.add(`${w}的${c}`); }
      const said = []; speechSynthesis.speak = u => said.push(u.text);
      const rows = [...document.querySelectorAll('#list .row')];
      rows[0].querySelector('.play').click();
      rows[0].querySelector('.no').click();
      document.querySelectorAll('#list .row')[1].querySelector('.yes').click();
      /* 自己打字試唸（2026-12-16）：「|」要換成零寬空格再唸，按「對」後記進結果 */
      document.querySelector('#tryText').value = '甲|乙的乙'; document.querySelector('#tryPlay').click(); document.querySelector('#tryYes').click();
      return { want: want.size, rows: rows.length, said: said[0], expect: Bpmf.say(items[0].w, items[0].c), heard: !!document.querySelector('#list .row .heard'),
        out: document.querySelector('#out').value, tried: said[1] };
    });
    if (!r.want) errs.push('教材裡找不到唸法換過字的題目（BPMF_SAY 沒載入？）');
    if (r.rows !== r.want) errs.push(`應該列出 ${r.want} 題，畫面上有 ${r.rows} 題`);
    if (r.said !== r.expect) errs.push(`按「▶ 唸」唸的是「${r.said}」，評量會唸「${r.expect}」`);
    if (!r.heard) errs.push('按「不對」後沒有出現「聽到什麼」的輸入框');
    if (r.tried !== '甲\u200b乙的乙') errs.push(`自己打字試唸：打「甲|乙的乙」應該唸「甲（零寬空格）乙的乙」，唸的是「${r.tried}」`);
    if (!/自己打字試唸（1 個）：\n- 甲\|乙的乙：對/.test(r.out)) errs.push('自己打字試唸按「對」後，結果文字沒有記下來');
    if (!/不對（1 題）/.test(r.out) || !/^對（1 題）/m.test(r.out)) errs.push(`按了一題對、一題不對，結果文字沒跟著更新：${r.out.split('\n').slice(2, 5).join(' / ')}`);
  }));

  /* 線上書寫試寫頁（2026-12-18，tools/literacy/write-check.html）：筆畫和軌跡檔載得到；照教育部軌跡用觸控筆寫一個字（手掌同時碰到不算一筆），
     要判斷寫對、5 顆愛心；少寫一筆要判斷沒寫對、錯誤類型有「少寫一筆」；按「老師判斷」後結果文字跟著更新。換字不寫死，用課本第一個有軌跡的字 */
  report('tools/literacy/write-check.html 照標準寫判斷寫對、少寫一筆判斷沒寫對', await visit(browser, base, 'tools/literacy/write-check.html', async (page, errs) => {
    await page.waitForFunction(() => document.querySelector('#loading').hidden, null, { timeout: 15000 })
      .catch(() => errs.push('筆畫資料或書寫軌跡檔載不到（Strokes.load、Strokes.loadTrack）'));
    if (errs.length) return;
    const r = await page.evaluate(() => {
      const c = Object.keys(STROKE_TRACK).find(ch => Strokes.track(ch).length >= 3);
      const own = document.querySelector('#own'); own.value = c; own.dispatchEvent(new Event('input'));
      const pad = document.querySelector('#pad'), R = pad.getBoundingClientRect();
      const ev = (type, id, kind, [x, y]) => pad.dispatchEvent(new PointerEvent(type, {pointerId: id, pointerType: kind, isPrimary: true, bubbles: true, cancelable: true, button: 0,
        clientX: R.left + x / 512 * R.width, clientY: R.top + y / 512 * R.height}));
      const write = strokes => { for (const s of strokes) { ev('pointerdown', 2, 'pen', s[0]); ev('pointerdown', 3, 'touch', [400, 450]);
        s.slice(1).forEach(p => ev('pointermove', 2, 'pen', p)); ev('pointerup', 3, 'touch', [400, 450]); ev('pointerup', 2, 'pen', s[s.length - 1]); } };
      const look = () => ({ verdict: document.querySelector('#verdict').textContent, hearts: document.querySelectorAll('#hearts .on').length, tbl: document.querySelector('#tbl').innerText, how: document.querySelector('#howBody').textContent });
      write(Strokes.track(c)); document.querySelector('#done').click(); const a = look();
      document.querySelector('#tYes').click();
      document.querySelector('#again').click(); write(Strokes.track(c).slice(1)); document.querySelector('#done').click(); const b = look();
      document.querySelector('#tNo').click();
      return { c, a, b, out: document.querySelector('#out').value };
    });
    if (r.a.verdict !== '寫對了！' || r.a.hearts !== 5) errs.push(`照標準軌跡寫「${r.c}」應該寫對、5 顆愛心，結果是「${r.a.verdict}」${r.a.hearts} 顆`);
    if (!/書寫工具\s*觸控筆/.test(r.a.tbl)) errs.push('用觸控筆寫（手掌同時碰到），書寫工具應該只有「觸控筆」');
    if (!/字形吻合（試驗）\s*✔/.test(r.a.tbl)) errs.push('照標準軌跡寫，老師區的「字形吻合（試驗）」應該是 ✔');
    /* 計分怎麼算（2026-12-21）：算式要和上面的百分比一樣 */
    if (!/綜合＝位置和筆形都 ✔ 的 (\d+) 筆 ÷ \1 ＝ 100%/.test(r.a.how) || !/少寫/.test(r.b.how)) errs.push(`「計分怎麼算」的算式不對：照標準寫應該「綜合＝… ÷ … ＝ 100%」、少寫一筆要列出少寫：${r.a.how.slice(0, 60)}`);
    if (!/✘ 沒寫對/.test(r.b.tbl) || !/少寫一筆/.test(r.b.tbl)) errs.push(`「${r.c}」少寫第一筆應該判斷沒寫對、少寫一筆：${r.b.tbl.replace(/\n/g, ' ').slice(0, 80)}`);
    if ((r.out.match(new RegExp(`^- ${r.c}：`, 'gm')) || []).length !== 2) errs.push('按了兩次「老師判斷」，結果文字應該有兩行');
    /* 少寫最外圍的一筆或一整塊部件（2026-12-18 修）：外框變小也要對得準，判斷「少寫的是哪幾筆」要對、其他筆都算寫對。
       課本字裡挑「拿掉後外框變最多」的那一筆、和第一層的每一塊部件，照標準軌跡寫（縮小、移位）；不寫死哪些字 */
    const miss = await page.evaluate(() => {
      const bb = p => [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))];
      const bad = [], cs = Object.keys(STROKE_TRACK).filter((c, i) => i % 20 === 0 && Strokes.track(c).length >= 4);
      for (const c of cs) {
        const std = Strokes.track(c), b0 = bb(std.flat()), gap = k => { const b = bb(std.filter((_, i) => i !== k).flat()); return b.reduce((s, v, i) => s + Math.abs(v - b0[i]), 0); };
        const edge = std.map((_, k) => k).sort((x, y) => gap(y) - gap(x))[0];
        for (const gone of [[edge], ...(Strokes.ranges(c, 1) || []).filter(g => g.length < std.length - 1)]) {
          const r = Handwriting.score(c, std.filter((_, i) => !gone.includes(i)).map(s => s.map(([x, y]) => [x * .8 + 40, y * .8 + 30])));
          if (r.missing.join() !== gone.slice().sort((x, y) => x - y).join() || !r.per.every(p => p.ok)) bad.push(`${c}少第${gone.map(k => k + 1).join(',')}筆→判少第${r.missing.map(k => k + 1).join(',')}筆`);
        }
      }
      return {n: cs.length, bad};
    });
    /* 字形吻合（2026-12-18 試驗）：兩筆連成一筆寫要算寫到；少寫一筆要指出是哪一筆。課本字每 20 個挑一個，不寫死 */
    const cov = await page.evaluate(() => {
      const bad = [], cs = Object.keys(STROKE_TRACK).filter((c, i) => i % 20 === 0 && Strokes.track(c).length >= 4);
      for (const c of cs) {
        const std = Strokes.track(c), mv = s => s.map(([x, y]) => [x * .8 + 40, y * .8 + 30]);
        const k = Math.floor(std.length / 2), merged = std.slice(); merged.splice(k, 2, [...std[k], ...std[k + 1]]);
        const a = Handwriting.cover(c, std.map(mv)), b = Handwriting.cover(c, merged.map(mv)), m = Handwriting.cover(c, std.filter((_, i) => i !== k).map(mv));
        if (!a.correct) bad.push(`${c}照標準寫判錯`);
        if (!b.correct && b.extra <= .1) bad.push(`${c}第${k + 1}、${k + 2}筆連寫判沒寫到第${b.missing.map(j => j + 1)}筆`);
        if (m.correct) bad.push(`${c}少第${k + 1}筆判寫對`);
      }
      return {n: cs.length, bad};
    });
    /* 收筆和鉤（2026-12-23，docs/design/writing-hooks.md）：日、目、白的橫折拿掉結尾往左上收的一段（收筆），三種寬鬆度都要判寫對；
       月、小、可、刀的鉤拿掉，三種寬鬆度都要判沒寫對（筆形不對、少了鉤），照標準寫要判寫對；一筆一筆檢查（描寫）也一樣 */
    const hook = await page.evaluate(() => {
      const bad = [], mv = ss => ss.map(s => s.map(([x, y]) => [x * .8 + 40, y * .8 + 30]));
      const tail = p => { let m = p.length - 1; while (m > 0 && p[m][1] < p[m - 1][1] && p[m][0] <= p[m - 1][0] + 3) m--; return m < p.length - 1 && m > 0 && p[m][1] - p[Math.max(0, m - 2)][1] >= 40 ? m : -1; };
      const cut = (std, k) => std.map((p, j) => j === k ? p.slice(0, tail(p) + 1) : p);
      const cases = [['日', 1, true], ['目', 1, true], ['白', 2, true], ['月', 1, false], ['小', 0, false], ['可', 4, false], ['刀', 0, false]].filter(([c, k]) => Strokes.track(c) && tail(Strokes.track(c)[k]) > 0);
      for (const [c, k, end] of cases) {
        const std = Strokes.track(c), done = std.slice(0, k).map((pts, j) => ({k: j, pts}));
        for (const t of ['loose', 'mid', 'strict']) {
          const full = Handwriting.score(c, mv(std), t), r = Handwriting.score(c, mv(cut(std, k)), t), ch = Handwriting.check(c, k, cut(std, k)[k], done, t, {fixed: true});
          if (!full.correct) bad.push(`${c}照標準寫（${t}）判錯`);
          if (end && (!r.correct || !ch.ok)) bad.push(`${c}第${k + 1}筆沒收筆（${t}）判錯`);
          if (!end && (r.correct || !r.errors.includes('筆形不對') || ch.ok)) bad.push(`${c}第${k + 1}筆沒勾（${t}）判對`);
          if (!end && t !== 'strict' && !r.per.some(p => p.hook === false)) bad.push(`${c}第${k + 1}筆沒勾（${t}）沒標「少了鉤」`);   /* 嚴的時候少了鉤，原本的筆形就判不對了 */
        }
      }
      return {n: cases.length, bad};
    });
    if (hook.n < 4 || hook.bad.length) errs.push(`收筆和鉤：試了 ${hook.n} 個字（要 4 個以上），判錯：${hook.bad.slice(0, 6).join('、')}`);
    if (cov.bad.length > cov.n * .1) errs.push(`字形吻合：試了 ${cov.n} 個字，判錯 ${cov.bad.length} 次（超過一成）：${cov.bad.slice(0, 5).join('、')}`);
    if (miss.bad.length) errs.push(`少寫最外圍的一筆或一塊部件，判斷錯了 ${miss.bad.length} 次（試了 ${miss.n} 個字）：${miss.bad.slice(0, 5).join('、')}`);
  }));

  /* 描寫練習、筆順練習（2026-12-21，writing-v3.md 第 6 節）：寫一筆就檢查。
     畫面：筆順練習第一筆倒著寫要跳紅色 ✘、那一筆不算，0.8 秒後亮出正確的那一筆；照順序寫完要有結果和「寫錯的筆」；
     描寫練習描對的筆要填成黑色。判斷：課本字每 20 個挑一個（縮小、移位寫），照順序寫不能被冤枉（容許 2%），
     先寫下一筆要抓到九成、倒著寫要抓到九成五。不寫死哪些字 */
  report('tools/literacy/write-check.html 描寫練習、筆順練習寫錯跳 ✘、照順序寫完', await visit(browser, base, 'tools/literacy/write-check.html', async (page, errs) => {
    await page.waitForFunction(() => document.querySelector('#loading').hidden, null, { timeout: 15000 })
      .catch(() => errs.push('筆畫資料或書寫軌跡檔載不到（Strokes.load、Strokes.loadTrack）'));
    if (errs.length) return;
    await page.evaluate(() => {
      window.__c = Object.keys(STROKE_TRACK).find(ch => Strokes.track(ch).length >= 3);
      window.__W = (s, mv = p => p) => { const pad = document.querySelector('#pad'), R = pad.getBoundingClientRect();
        const ev = (type, [x, y]) => pad.dispatchEvent(new PointerEvent(type, {pointerId: 2, pointerType: 'pen', isPrimary: true, bubbles: true, cancelable: true, button: 0,
          clientX: R.left + mv([x, y])[0] / 512 * R.width, clientY: R.top + mv([x, y])[1] / 512 * R.height}));
        ev('pointerdown', s[0]); s.slice(1).forEach(p => ev('pointermove', p)); ev('pointerup', s[s.length - 1]); };
      window.__pick = (mode, c) => { document.querySelector(`input[name=mode][value=${mode}]`).click(); const own = document.querySelector('#own'); own.value = c; own.dispatchEvent(new Event('input')); };
    });
    const a = await page.evaluate(() => { const c = __c, t = Strokes.track(c), mv = ([x, y]) => [x * .8 + 40, y * .8 + 30];
      __pick('order', c); __W(t[0].slice().reverse(), mv);
      return { c, x: !!document.querySelector('#fx line'), err: (cur.errs[0][0] || {}).error, ink: document.querySelectorAll('#ink polyline').length }; });
    if (!a.x || a.err !== '方向相反') errs.push(`筆順練習「${a.c}」第一筆倒著寫，應該跳紅色 ✘、判「方向相反」，結果 ✘ ${a.x ? '有' : '沒有'}、判「${a.err}」`);
    await page.waitForTimeout(1000);
    const b = await page.evaluate(() => { const c = __c, t = Strokes.track(c), mv = ([x, y]) => [x * .8 + 40, y * .8 + 30];
      const after = { ink: document.querySelectorAll('#ink polyline').length, hint: !!document.querySelector('#hint path'), oops: !document.querySelector('#oopsP').hidden };
      for (const s of t) __W(s, mv);
      return { after, res: !document.querySelector('#result').hidden, tbl: document.querySelector('#tbl').innerText, n: t.length }; });
    if (b.after.ink || !b.after.hint || !b.after.oops) errs.push(`筆順練習寫錯 0.8 秒後：那一筆要拿掉（還有 ${b.after.ink} 筆）、正確的那一筆要亮（${b.after.hint}）、老師改判按鈕要出現（${b.after.oops}）`);
    if (!b.res || !/寫錯的筆\s*第 1 筆 1 次（方向相反）/.test(b.tbl) || !new RegExp(`一次就寫對\\s*${b.n - 1} 筆／共 ${b.n} 筆`).test(b.tbl))
      errs.push(`筆順練習照順序寫完，結果應該有「一次就寫對 ${b.n - 1} 筆」和「第 1 筆 1 次（方向相反）」：${b.tbl.replace(/\n/g, ' ').slice(0, 100)}`);
    const t = await page.evaluate(() => { const c = __c, s = Strokes.track(c); __pick('trace', c); for (const x of s) __W(x);
      return { c, how: document.querySelector('#howBody').textContent, fill: document.querySelectorAll('#fill path').length, n: s.length, verdict: document.querySelector('#verdict').textContent, out: document.querySelector('#out').value }; });
    if (t.fill !== t.n || !/每一筆都一次就寫對/.test(t.verdict)) errs.push(`描寫練習照著描「${t.c}」：描對的 ${t.n} 筆都要填成黑色（填了 ${t.fill} 筆）、結果要是全對（「${t.verdict}」）`);
    if (!/（描寫練習，嚴）/.test(t.out) || !/（筆順練習，中）/.test(t.out)) errs.push('結果文字應該有描寫練習（自動嚴一級＝嚴）和筆順練習（中）各一行');
    if (!new RegExp(`愛心＝一次就寫對的 ${t.n} 筆 ÷ ${t.n} 筆 ＝ 100%`).test(t.how)) errs.push(`描寫練習全對，「計分怎麼算」應該是「一次就寫對的 ${t.n} 筆 ÷ ${t.n} 筆 ＝ 100%」：${t.how.slice(0, 60)}`);
    const e = await page.evaluate(() => {
      const cs = Object.keys(STROKE_TRACK).filter((c, i) => i % 20 === 0 && Strokes.track(c).length >= 2), mv = s => s.map(([x, y]) => [x * .8 + 40, y * .8 + 30]);
      let n = 0, fa = 0, nx = 0, nxOk = 0, rv = 0, rvOk = 0; const bad = [];
      for (const c of cs) { const std = Strokes.track(c).map(mv), done = [];
        for (let k = 0; k < std.length; k++) {
          if (k + 1 < std.length) { nx++; if (!Handwriting.check(c, k, std[k + 1], done, 'mid').ok) nxOk++; }
          rv++; if (!Handwriting.check(c, k, std[k].slice().reverse(), done, 'mid').ok) rvOk++;
          n++; if (!Handwriting.check(c, k, std[k], done, 'mid').ok) { fa++; bad.push(`${c}第${k + 1}筆`); }
          done.push({k, pts: std[k]}); } }
      /* 提示跟著學生的字（2026-12-21）：字寫成 70% 大、偏右下，照提示（Handwriting.frame 反過來換）寫要判對 */
      let hn = 0, hOk = 0; const sm = s => s.map(([x, y]) => [x * .7 + 130, y * .7 + 130]);
      for (const c of cs) { const std = Strokes.track(c), done = [];
        for (let k = 0; k < std.length; k++) {
          if (k) { const T = Handwriting.frame(c, k, done); hn++; if (T && Handwriting.check(c, k, std[k].map(([x, y]) => [(x - T.bx) / T.ax, (y - T.by) / T.ay]), done, 'mid').ok) hOk++; }
          done.push({k, pts: sm(std[k])}); } }
      return { cs: cs.length, n, fa, bad, nx: nxOk / nx, rv: rvOk / rv, hint: hOk / hn };
    });
    if (e.fa > e.n * .02) errs.push(`筆順練習照順序寫，${e.n} 筆裡被冤枉 ${e.fa} 筆（超過 2%）：${e.bad.slice(0, 5).join('、')}`);
    if (e.nx < .9) errs.push(`筆順練習先寫下一筆，只抓到 ${Math.round(e.nx * 100)}%（要九成）`);
    if (e.rv < .95) errs.push(`筆順練習倒著寫，只抓到 ${Math.round(e.rv * 100)}%（要九成五）`);
    if (e.hint < .97) errs.push(`筆順練習字寫小、偏一邊時，照提示寫只有 ${Math.round(e.hint * 100)}% 判對（要九成七；提示要跟著學生的字，Handwriting.frame）`);
  }));

  /* 匯入備份檔（2026-12-15）：畫面說「已匯入」的時候，資料庫要已經寫完。以前一筆一筆寫、不等寫完，
     老師看到「已匯入」馬上重新整理或關掉網頁，紀錄一筆都沒存到（records.js 的 saveRecords） */
  report('tools/literacy/index.html 匯入備份檔後馬上重新整理，紀錄都還在', await visit(browser, base, 'tools/literacy/index.html', async (page, errs) => {
    const N = 2000;   /* 假資料：測試學生 T01，沒有任何真實學生 */
    const msg = await page.evaluate(n => restoreBackup({app:'literacy', kind:'backup', version:2,
      kids:[{code:'T01', name:'測試學生', grade:2, sy:115, since:'2026-09-01'}],
      records:Array.from({length:n}, (_, i) => ({fmt:3, device:'電腦', kid:'T01', kidName:'測試學生', grade:2, kind:'practice', goal:'R3',
        book:'2', lesson:'1', session:'smoke-' + (i >> 4), at:new Date(Date.UTC(2026, 8, 1) + i * 60000).toISOString(), char:'一', word:'一個', firstPick:'一', correct:true}))}), N)
      .catch(e => { errs.push(`匯入出錯：${e.message.split('\n')[0]}`); return ''; });
    if (msg && !msg.startsWith(`已匯入 ${N} 筆`)) errs.push(`匯入的訊息不對：${msg.slice(0, 40)}`);
    await page.goto(page.url(), { waitUntil: 'load' });   /* 一看到訊息就重新整理 */
    await page.waitForFunction(() => typeof recordsLoaded !== 'undefined' && recordsLoaded, null, { timeout: 10000 });
    const n = await page.evaluate(() => records.length);
    if (n !== N) errs.push(`匯入 ${N} 筆，馬上重新整理後只剩 ${n} 筆（畫面說「已匯入」時資料庫還沒寫完）`);
  }));

  /* 3. 平板作答：在電腦版用產生 QR code 的同一個函數做出網址，再用新分頁打開 */
  let tabUrl = '';
  report('tools/literacy/index.html 產生平板網址', await visit(browser, base, 'tools/literacy/index.html', async (page, errs) => {
    tabUrl = await page.evaluate(() => { settings.tabletForm = settings.tabletForm || {id:'smoke-test', entry:'1'};   /* 平板要有表單網址；測試用假的，不會真的送出 */
      /* 選一課：用拆出去的課本檔（BOOK_FILES 第一本），順便測平板只下載用到的課本（R4b） */
      const b = BOOK_FILES.find(x => BOOKS[x]); state.lessons = [b + '-' + Object.keys(BOOKS[b].lessons)[0]];
      return location.href.split('#')[0] + '#t=' + b64url(JSON.stringify(tabletPack())); }).catch(e => { errs.push(`做不出平板網址：${e.message.split('\n')[0]}`); return ''; });
  }));
  if (tabUrl) report('tools/literacy/index.html 平板作答（#t=）', await visit(browser, base, tabUrl.slice(base.length), async (page, errs) => {
    await page.waitForTimeout(1500);   /* 平板模式會再下載用到的課本 */
    const text = await page.evaluate(() => document.body.innerText);
    if (!text.trim()) errs.push('畫面是空白的');
    else if (/找不到，請重新|重新掃描/.test(text)) errs.push('平板顯示「請重新掃描」：讀不到 QR code 的設定或課本');
    else if (!await page.evaluate(() => document.documentElement.classList.contains('tablet'))) errs.push('沒有進到平板模式');
  }));

  await browser.close();
  server.close();
  console.log(`\n網頁打得開測試完成：${fail ? `${fail} 項有錯誤` : '全部通過'}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
