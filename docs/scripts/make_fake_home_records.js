/* 回家作業假資料產生器（2026-12-09）
   用法：node docs/scripts/make_fake_home_records.js 輸出檔.json
   輸出「備份檔」格式，用老師專區「作答紀錄 → 匯入檔案」載入，再看「回家作業」分頁（時間範圍選「全部」）。
   內容：同一天（2026-12-08）5 位假學生（代號 H01～H05，名字「假學生A～E」）在回家學習單玩不同的玩法
   （聽音選字、部件重組、聽音補部件、聽音選部件、部件拼圖），有的玩多次、有的跨課、有一次橫跨超過 10 分鐘、一次不到 1 分鐘；
   另外多放前一天（12-07）一位學生，看多個日期卡片。全部是假的，沒有真實學生資料。
   載入到自己平常用的瀏覽器會和真實紀錄混在一起，請用私人（無痕）視窗載入。固定亂數種子，每次一樣。 */
const fs = require('fs');
const OUT = process.argv[2];
if (!OUT) { console.error('用法：node docs/scripts/make_fake_home_records.js 輸出檔.json'); process.exit(1); }
let s = 20261208;
const rng = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
const CH = { 1: '天地人日月山水火木土', 2: '口手足目耳心花草鳥魚' };   /* 第 1、2 課的字（假資料只用來顯示） */
const GOAL = { R3: '聽音選字', R4: '部件重組', R5: '聽音補部件', R6: '聽音選部件', R8: '部件拼圖' };
const kids = 'ABCDE'.split('').map((n, i) => ({ code: 'H0' + (i + 1), name: '假學生' + n, grade: 2, sy: 2026, since: '2026-09-01' }));
/* [學生, 日期, 開始時間, 玩法, 課, 題數, 答對率, 每題間隔（秒）] */
const PLAN = [
  [0, '2026-12-08', '16:05', 'R3', 1, 10, 0.9, 6],
  [0, '2026-12-08', '19:40', 'R4', 1, 8, 0.6, 9],
  [1, '2026-12-08', '17:30', 'R3', 2, 12, 0.5, 8],
  [1, '2026-12-08', '17:50', 'R5', 2, 10, 0.7, 7],
  [2, '2026-12-08', '18:15', 'R6', 1, 10, 0.8, 8],
  [2, '2026-12-08', '20:10', 'R8', 1, 6, 0.5, 30],   /* 拼圖比較久 */
  [3, '2026-12-08', '07:20', 'R3', 1, 4, 1, 3],      /* 不到 1 分鐘 */
  [4, '2026-12-08', '21:00', 'R8', 2, 8, 0.4, 25],
  [4, '2026-12-08', '21:30', 'R3', 2, 10, 0.7, 7],
  [4, '2026-12-08', '21:45', 'R4', 2, 10, 0.9, 8],
  [0, '2026-12-07', '18:00', 'R3', 1, 10, 0.7, 6],
];
const records = [];
PLAN.forEach(([ki, day, hm, goal, lesson, n, acc, gap], si) => {
  const kid = kids[ki], t0 = new Date(`${day}T${hm}:00+08:00`).getTime(), chars = CH[lesson];
  for (let i = 0; i < n; i++) {
    const ok = rng() < acc, c = chars[i % chars.length], wrong = ok ? 0 : 1 + Math.floor(rng() * 2);
    records.push({
      place: 'home', fmt: 3, device: 'phone', session: `fakehome-${si}`, at: new Date(t0 + Math.round(i * gap * 1000 + rng() * 2000)).toISOString(),
      kid: kid.code, kidName: kid.name, grade: 2, studyGrade: 2, kind: 'practice', goal, mode: 'acc', answer: '', method: '',
      timeLimit: '', book: '2', bookName: '', lesson: String(lesson), char: c, word: '', boost: false, choices: 4, options: '',
      firstPick: ok ? c : '', firstCorrect: ok, errorType: ok ? '' : '選到干擾字', passed: true, revealed: false, wrongCount: wrong, crossed: wrong,
      hintLevel: 0, hints: '', teacherPrompt: '', firstSec: gap, correctSec: gap, prepost: '', daysAfter: '', planId: '', planVer: '', rphase: '',
    });
  }
});
records.sort((a, b) => a.at < b.at ? -1 : 1);
fs.writeFileSync(OUT, JSON.stringify({ app: 'literacy', kind: 'backup', version: 2, savedAt: '2026-12-09T00:00:00.000Z', settings: {}, kids, kidsArchived: [], teach: {}, records }));
console.log(`已產生 ${records.length} 筆、${PLAN.length} 次練習、${kids.length} 位學生 → ${OUT}`);
