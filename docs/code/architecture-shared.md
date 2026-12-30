# 程式地圖：共用檔案 `shared/`（architecture-shared.md）

2026-12-11 從 `architecture.md` 第 3 節原文搬來（那份超過 1 萬字，內容只搬移、沒有修改）。程式地圖的其他部分（全景、載入順序、資料存在哪裡、對外連線、改這裡要一起檢查哪裡）仍在 `architecture.md`；識字評量的檔案在 `architecture-literacy.md`。

## 3. 共用檔案 `shared/`

| 檔案 | 內容（主要名稱） | 誰在用 | 怎麼改 |
|---|---|---|---|
| `lessons.js` | `BOOKS`（課本→課次→習寫字 write、認讀字 read；課次可有 `title`、`sayChar`＝題目只唸字，見 play.js 的 `promptOf`）、`WORDS`/`WORDS_ED` 語詞、`SENT`/`SENT_ED` 例句、`CONF`/`CONF_ED` 干擾字、`PICS`、`POLY_ED`；最早四本和共用表在這裡，`BOOK_FILES` 依序載入其他課本、`ALL_LESSON_CHARS` 所有課本的字（2026-10-24 R4b） | 識字評量、備課分析、自動檢查、所有 make_*.py | 人工改；新增課本後跑 `make_lessons.js` 和三支 make_*.py |
| `lessons-代號.js` | 其他各本課本：`BOOKS.代號` 和這本的 `*_ED`（例如 `lessons-k5.js`）；平板只載入用到的（`tools/literacy/index.html` 的 `LESSON_ONLY`） | 同上 | 人工改 |
| `parts.js` | `PARTS_AUTO` 自動拆的部件（第三層的原料，備課分析「拆到最細」往下拆用） | 透過 `parts-api.js` 的 `Parts` | `make_parts.py` 只新增，可手改錯的 |
| `parts-layers.js` | `PARTS_LAYERS` 部件第一、第二層資料（每個字：結構、電腦拆法、老師的人工手動拆法與狀態、正式評量遮第幾塊；第三層不存，由 `Parts` 從 `parts.js` 算；見 `docs/design/parts-layers.md`） | 只有 `Parts` 讀；識字評量、備課分析網頁載入 | 跑 `make_parts_columns.py` |
| `bpmf.js` | `BPMF_TXT`、`BPMF_CH`、`BPMF_SAY`、`BPMF_SAY_BY`、`Bpmf`（注音顯示、唸題換字；`Bpmf.engine`＝唸法分組） | 識字評量（`play.js` 的 `sayOf`、選項注音） | **不要手改**，跑 `make_bpmf.py`；讀音例外寫在它的 `CHECKED` |
| `bpmf-read.js` | `BPMF_READ`（課本生字裡的破音字 → 各個讀音，順序和注音字型的異體字選擇子一樣，2026-11-10） | 識字評量的寫字考卷「調整題目」（`exam.js`，老師自己輸入語詞時點選讀音） | **不要手改**，跑 `make_bpmf_read.js`；新增課本後要重跑 |
| `ruler.js` | `RULER`（2026-11-17 起包圍字多一種資料：左下包圍的字是 `[左,上,寬,高]`（裡面那一塊的方框，沒有的字用固定預設比例）；左右、上下、左中右、上中下結構的課本生字 → 分線在格子裡的位置 0～1；2026-11-14 起用教育部筆畫資料算，只收確定的字（1,656 個），不確定的字沒有，網頁畫十字格） | 識字評量的寫字考卷（`exam.js` 的字型尺提示）、生字練習簿（`RulerCell`、部件褪除） | **不要手改**，跑 `make_ruler.py`；量錯的字加進它的 `RULER_FIX` |
| `stroke/*.png` | 教育部全筆順圖（每個字一張，檔名是「國字.png」，全部 6,063 個字（含非課本字），約 17.5 MB；原樣複製、不改圖；2026-11-12） | 生字練習簿（`tools/practice/` 的筆順示範）；之後其他工具要印筆順也讀這裡 | **不要手改、不要重新壓縮**，用 `docs/scripts/make_stroke.py` 從教育部下載的 zip 複製；`check.js` 的 `ALLOW_IMAGE_DIRS` 只放行這個資料夾的 png；授權細節見 `materials/stroke-data.md` |
| `ruler-cell.js`、`ruler-cell.css` | `RulerCell.html(字, {ruler})` 畫一個格子（字型尺或十字格）、`RulerCell.blocks(字, ruler)` 回傳分區；樣式 `.excell`（格子邊長由頁面設 `--cell`）（2026-11-12 從 `exam.js` 搬來，畫面沒變） | 識字評量的寫字考卷（`exam.js` 的 `cellHtml`）；之後的直式練習簿 | 需先載入 `parts-api.js`、`ruler.js`；頁面自己的格子樣式（答案格加粗等）留在頁面 |
| `freq.js` | `FREQ`（字→排名） | 識字評量（常用字、字頻優先、高字頻）、備課分析 | 從原始檔重新產生 |
| `parts-api.js` | `window.Parts` 部件資料入口：`read`（從起點層往下讀）、`layer`、`struct`、`mask`、`sub`（電腦自動往下拆一層）；**只有它能讀 `PARTS_AUTO`、`PARTS_LAYERS`**（自動檢查）（2026-10-31） | 識字評量 `data.js`（部件提示、部件重組從第二層讀）、備課分析 `prep.js`（第一層、第二層、拆到最細） | 資料來源或讀取規則的改動只改這裡 |
| `strokes-api.js` | `window.Strokes` 教育部筆畫入口：`load`（用到才下載 `stroke-parts.js`、可設最多等幾秒）、`ready`、`tried`、`of`（字的部件筆畫）、`part`／`parts`／`whole`（照部件表筆畫範圍切，2026-12-07）、`box`（路徑外框）、`fit`（等比例縮放置中）、`each`（每一筆各自的路徑，2026-12-18）、`svg`（畫一段筆畫）、`loadTrack`／`trackReady`／`track`（書寫軌跡，用到才下載 `stroke-track.js`，2026-12-18）、`SOURCE`（出處文字）；練習簿、識字評量、線上書寫試寫頁共用（2026-11-21 從兩邊合併出來） |
| `handwriting.js` | `window.Handwriting` 線上書寫計分（2026-12-18）：`score(字, 學生筆畫, 寬鬆度)` 回傳寫對了沒、四個百分比（綜合、筆畫、筆順、結構）、愛心、錯誤類型、沒寫對的部件；`cover(字, 學生筆畫, 寬鬆度)` 字形吻合（不管筆數、筆順，2026-12-18；2026-12-30 起寫字評量沒選「看筆畫和筆順」時學生的對錯用它和 `unjoin`）、`unjoin(字, 學生筆畫, 寬鬆度)` 連筆在轉折處切開再比（2026-12-30）、`check(字, 第幾筆, 這一筆, 前面寫對的筆, 寬鬆度)` 寫一筆就檢查是不是下一筆（描寫、筆順練習，2026-12-21）、`frame(字, 第幾筆, 前面寫對的筆)` 筆順練習的提示跟著學生的字畫（2026-12-21）、`hearts`、`TOL`（寬中嚴的門檻）、`TOL_NAME`、`HOOK`（鉤要多長，2026-12-23；收筆和鉤的分法 `tails` 用到筆畫外形 `Strokes.each` 和 canvas，見 `design/writing-hooks.md`）；只計算、不碰畫面、不存資料，要先載入 `strokes-api.js` | 線上書寫試寫頁 `tools/literacy/write-check.html` | 規則改了要對照 `writing-v3.md`，門檻改了舊紀錄的分數會不同 |
| `common.js` | `esc`（防止文字變成程式碼）、`BOOK_ORDER`、`bookName`、`gradeTerm`（「二上」「六下」寫法）、`lessonName`、`lessonKeys`、`wordOf`、`sentOf`、`confOf`、`setMsg`、`loadXlsx` | 識字評量、備課分析 | 規則只寫在這裡，**改一處兩個工具都變** |
| `themes.js`、`themes.css` | `window.Themes`：四主題、貼紙清單與圖、星等、代號、抽貼紙、進化條件 `evoStatus`/`evoText`、作答背景 `backdrop`（新圖在 sticker-art.js） | `collect.js`、`scenes.js`、`play.js`、`rewards.js` | |
| `rewards.js` | `window.Rewards`：頭像、貼紙收藏、`ready`、`award`、`owned`、`hasSession`、進化 `evolve`/`evolveAll`/`unseenEvo`/`markSeen`、`exportAll`/`importAll`、`remove`（刪除一位學生的收藏）、`resetKids`／`afterReset`（清空勾選學生的貼紙，每位被清空的學生記 `resetAt`） | 識字評量各處（頭像）、`collect.js`（發貼紙） | 之後的新工具也可以發貼紙 |
| `fonts/` | `tw-kai*` 楷書、`bpmf-kai*` 注音字型（依用到的字切成小檔）、`bpmf-only-fix.woff2`（同一個字型，注音已放在字框正中央、左邊留白資料修正過；練習簿用，原檔的位置在各系統畫出來不一樣，2026-11-23）、`bpmf-only.woff2`（「字嗨注音而已」：每個課本生字只畫它的注音，寫字 W1 看注音寫國字用，2026-11-10） | 所有頁面 | 跑 `make_kai.py`、`make_bpmf.py`、`make_bpmf_only.py`，不要手改 |
