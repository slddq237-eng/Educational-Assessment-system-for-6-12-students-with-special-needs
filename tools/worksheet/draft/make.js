/* 用 draft.html 產生兩份 Word 檔。用法：先在 repo 根目錄開 python3 -m http.server 8123，再跑 node tools/worksheet/draft/make.js 輸出資料夾 */
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const out = process.argv[2] || __dirname, b = await chromium.launch(), p = await b.newPage({ acceptDownloads: true });
  p.on('pageerror', e => console.log('頁面錯誤', e.message));
  await p.goto('http://localhost:8123/tools/worksheet/draft/draft.html');
  const names = ['部件計算機-青-翰林二上.docx', '學習單格式設定表.docx'];
  for (const n of [0, 1]) {
    const [d] = await Promise.all([p.waitForEvent('download'), p.locator('button').nth(n).click()]);
    await d.saveAs(path.join(out, names[n])); console.log(names[n]);
  }
  await b.close();
})().catch(e => { console.log(e.message); process.exit(1); });
