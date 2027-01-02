# 程式地圖（architecture.md）

整個平台的程式「誰做什麼、誰用誰、資料從哪裡來、存到哪裡」。**改程式前先看這份**，找出會一起受影響的地方，避免改一處壞另一處。
（2026-10-23 建立。只寫「關係」，細節看各檔案開頭的中文說明；檔案內的「第 ○ 節」就是下面表格的節號。）

**維護規則**：新增、刪除、改名 `.js` 檔，或改了檔案之間的關係（新的共用函數、新的儲存位置、新的對外連線），在同一個 PR 更新這份。整理（重構）程式時照 `docs/code/refactor.md` 的規則，做完更新那裡的進度清單。自動檢查 `docs/scripts/check.js` 會幫忙抓：有 .js 檔或儲存名稱沒列在這份地圖、有檔案繞過入口直接存資料（見 `refactor.md` 規則 1）。

## 1. 全景

```
                 ┌──────────── 教材與字型（自動產生或人工整理，所有工具共用）────────────┐
 docs/scripts/   │ shared/lessons.js  課本、生字、語詞、例句、干擾字（人工整理）        │
 make_parts.py ─→│ shared/parts.js    部件（自動產生，可手改）                         │
 make_bpmf.py  ─→│ shared/bpmf.js、fonts/bpmf-kai*  注音讀音表與注音字型（自動產生）    │
 make_bpmf_only.py→│ shared/fonts/bpmf-only.woff2  只有注音的字型（寫字 W1 用）        │
 make_ruler.py ─→│ shared/ruler.js  字型尺分線位置（寫字考卷用，自動產生）              │
 make_kai.py   ─→│ shared/fonts/tw-kai*  標準楷書字型（自動產生）                        │
                 │ shared/freq.js     字頻排名                                         │
                 └──────────────────────────────┬──────────────────────────────────────┘
                                                │ 讀
                 ┌──────────── 共用程式 ─────────┴──────────────────────────────────────┐
                 │ shared/common.js   課本排序與名稱、語詞、干擾字、載入 Excel 元件          │
                 │ shared/themes.js   主題、貼紙圖形（window.Themes）                     │
                 │ shared/rewards.js  學生貼紙收藏與頭像（window.Rewards，存 IndexedDB）  │
                 └───────────────┬──────────────────────────────┬──────────────────────┘
                                 │                              │
              tools/literacy/ 識字評量                   tools/prep/ 備課分析
              （設定→作答→存紀錄→老師專區）              （部件排行、生字一覽、字頻）
                                 │
                     老師自己的瀏覽器（localStorage、IndexedDB）
                     ＋ 備份檔 .json、匯出 Excel（老師自己下載）
```

- 沒有後端、沒有資料庫伺服器：所有程式都在老師的瀏覽器裡跑，資料只存在那台電腦（見第 6 節）。
- 首頁 `index.html`、`about.html`（關於我們）、`privacy.html`（資料與隱私）只有文字、連結和圖，只載入楷書字型，不載入程式。

## 2. 每個頁面載入哪些檔案（順序很重要）

所有 `.js` 都是一般的 `<script>`，上面的檔案定義的名稱（例如 `BOOKS`、`esc`、`records`），下面的檔案直接拿來用。**順序錯了網頁會壞**；新增檔案要放對位置。

| 頁面 | 載入順序 |
|---|---|
| `tools/literacy/index.html` | lessons → bpmf → freq → parts → common → sticker-art → themes → rewards → data → setup → records → wordsets → play → collect → gacha → scenes → tablet → app → tour（平板作答不載入 tour，見下方）；teacher → pivot 不在網頁一打開時載入，設定畫面出現後由 `app.js` 的 `loadTeacher` 在背景依序下載（按「老師專區」時還沒好就當場下載，2026-11-06） |
| `tools/prep/index.html` | lessons → parts → freq → common → prep |
| `tools/practice/index.html` | lessons → bpmf → parts → parts-layers → parts-api → ruler → ruler-cell → common（一個檔案，程式寫在頁面裡；2026-11-12 雛形） |
| `tools/literacy/say-check.html` | lessons → bpmf → common（電腦語音試聽頁，一個檔案，程式寫在頁面裡；2026-12-15。挑聲音的方法抄自 `play.js` 的 `pickVoice`、`speak`，改那邊要一起改；不存任何資料，見 `pronunciation.md`） |
| `tools/literacy/write-check.html` | lessons → parts → parts-layers → parts-api → strokes-api → handwriting → common → write-practice → write-explain（線上書寫試寫頁，程式寫在頁面裡；描寫練習、筆順練習（寫一筆就檢查，2026-12-21）在 `write-practice.js`（`window.Practice`，用頁面的 `cur`、`log` 等名稱，按下去才呼叫）；老師區的「計分怎麼算」在 `write-explain.js`（`window.Explain`，只把算好的結果換成文字；改了計分方法要一起改說明）；2026-12-18，寫字第 3 版開工第 1 步。開網頁後才下載筆畫檔和書寫軌跡檔（`Strokes.load`、`Strokes.loadTrack`）；判斷全靠 `Handwriting.score`、`check`，頁面只管寫字、畫結果；不存任何資料，見 `writing-v3.md` 第 5、6 節） |

- 每個 `<script src>`、`<link>` 後面都有 `?v=日期`，**所有頁面要一樣**；改了任何 js、css 就全部換成新的版本號，老師的瀏覽器才會抓新檔（自動檢查第 3 項）。
- Excel 元件 `shared/vendor/xlsx-0.18.5.full.min.js` 不在上表：要匯出、匯入 Excel 時才由 `common.js` 的 `loadXlsx()` 載入。QR code 元件 `shared/vendor/qrcode-generator-1.4.4.js` 也一樣，按「產生 QR code」時才由 `tablet.js` 的 `loadQr()` 載入。老師專區 `teacher.js`、`pivot.js` 也是用到才載入（見上表）：**其他檔案不能在網頁一打開時就用這兩個檔的東西**，要用的共用小工具放 `data.js`。

## 3. 共用檔案 `shared/`

見 `architecture-shared.md`（2026-12-11 拆出，原文搬移沒有修改）：`shared/` 每個檔案的內容、誰在用、怎麼改。**改共用檔案前讀它。**

## 4. 識字評量 `tools/literacy/`

見 `architecture-literacy.md`（2026-10-31 拆出，原文搬移沒有修改）：識字評量每個 `.js` 檔做什麼、誰用誰、一次評量的流程。**改識字評量的程式前讀它。**

## 5. 備課分析 `tools/prep/`

`prep.js` 一個檔案：讀 `BOOKS`、部件（`Parts`）、`FREQ`，算部件排行、生字一覽、字頻；畫面狀態存 localStorage；可匯出 Excel。**不讀、不寫任何學生資料。**

## 5b. 直式生字練習簿 `tools/practice/`（2026-11-12 雛形）

只有 `index.html` 一個檔案，**不寫任何資料**，2026-11-14 起首頁有入口；字從課本課次選（讀 `BOOKS`，用 `common.js` 的課本名稱、`bpmf.js` 的讀音、`char-info.js` 的筆劃數和部首），也可以自己改字；格子大小可選小（1.5 公分）、中（1.8）、大（2.2），一頁放幾個字（小 7、中 6、大 5）和獨立練習放幾格都自動算，多的字自動分頁（最多 60 個字）；欄和欄中間有一條橫的摺線（沿線往上摺，蓋住上面的字再寫獨立練習）。一個字一欄、欄由右到左：看（旁邊印注音，只給看、不用寫）、筆順示範（教育部筆順圖原樣縮放，放在 `shared/stroke/`，用 `make_stroke.py` 從教育部下載的 zip 複製，`check.js` 只放行這個資料夾的 png；沒有圖的字顯示「沒有筆順圖」）、描、褪除、獨立練習（部件示範 2026-11-12 維護者決定刪掉）；格子用共用的 `RulerCell`，部件分區用 `RulerCell.blocks`，字放的位置、大小和 `ruler.js` 量分線時一致（頁面裡的 `fit`）。部件褪除依教育部筆畫（`shared/strokes-api.js` 的 `Strokes`，2026-11-16 起），沒有筆畫資料的字才用字型沿線切，再不行就字變淡（`docs/design/practice-design.md` 第 4、7 節）。設計與討論結論見 `docs/plans/roadmap-plans.md`「寫字學習單」。

`shared/stroke-parts.js`（約 5 MB，自動產生，`make_ruler.py` 一起產生）：`STROKE_DATA`（2026-12-07 起，字 → `s` 每一筆的 SVG 路徑、`r1`／`r2` 部件表第一、二層每塊是第幾畫、`g` 練習簿的分組；格式見 `parts-strokes.md` 第 6 節），網頁只透過 `Strokes.of`、`Strokes.part` 讀。網址的版本號不跟網頁的 `?v=`，用檔案內容的指紋（`strokes-api.js` 的 `DATA_V`，筆畫資料沒變就不重新下載；`bump.js` 自動更新、`check.js` 檢查，2026-12-11）。練習簿的部件褪除用，開網頁時不載、用到才載；識字評量的聽音補部件、聽音選部件也用（2026-11-21，`tools/literacy/data.js` 的 `strokeMaskOf`，只用標了 `l`＝部件分組和第一層對得上的字；`play.js` 的 `partSources` 找部件從哪個字切）。下載和畫法都透過 `strokes-api.js` 的 `Strokes`，不要各自寫；沒有這個字或載不到就用字型切的備案。

`shared/stroke-track.js`（約 580 KB，自動產生，`docs/scripts/make_track.py`，2026-12-18）：`STROKE_TRACK`（字 → 每一筆的書寫軌跡 `"x y x y;x y …"`，座標 0～512，和 `stroke-parts.js` 一筆對一筆，產生時逐筆檢查外形一模一樣），網頁只透過 `Strokes.track` 讀；版本號 `TRACK_V` 和 `DATA_V` 一樣是內容指紋（`bump.js` 更新、`check.js` 檢查）。`shared/handwriting.js` 的 `Handwriting.score` 用它判斷線上書寫寫得對不對（規則見 `writing-v3.md`；試寫頁、`write-play.js` 用）。

## 6. 資料存在哪裡

全部在老師自己的瀏覽器（換電腦要靠備份檔）。
識字評量 localStorage、sessionStorage 的名稱只寫在 `data.js` 的 `KEYS`（2026-10-24），其他檔案用 `KEYS.xxx` 拿；下表「讀寫的檔案」是用到它的檔案。新增名稱時表和 `KEYS` 都要加。

| 存放位置 | 名稱 | 內容 | 讀寫的檔案 |
|---|---|---|---|
| IndexedDB | `literacy` / `records` | **作答紀錄**（每題一筆，欄位見 `records.js` 的 `COLS`） | `records.js`（只有它直接存取） |
| IndexedDB | `platform-rewards` / `kids` | 貼紙收藏、頭像（可能有照片） | `shared/rewards.js` |
| localStorage | `literacy-kids` | 學生名單 | `data.js` |
| localStorage | `literacy-kids-term` | 新學期整理名單：已處理過提醒的學期（例如 `"115上"`），換學期才再提醒 | `setup.js` |
| localStorage | `literacy-kids-archived` | 封存的學生（從 `literacy-kids` 搬過來，只多一個 `archivedAt`；遊玩頁、分析頁、平板都只讀 `kids`，所以看不到；分析頁用 `archivedCodes()` 把他們的紀錄排除；備份檔有 `kidsArchived`） | `data.js`、`setup.js`、`records.js`、`teacher.js`、`pivot.js` |
| localStorage | `literacy-teach` | 教學日期（全班預設＋個別學生；用「一組」加的個別設定多記組名 `grp`，一組顯示成一列、組內一起改） | `data.js` |
| localStorage | `literacy-settings` | 細部設定 | `data.js` |
| localStorage | `literacy-wordsets` | 字組 | `wordsets.js` |
| localStorage | `literacy-ui`、`literacy-preset` | 設定畫面停在哪 | `setup.js` |
| localStorage | `literacy-teacher`、`literacy-pivot`、`literacy-pivots` | 老師專區、進階分析的選單 | `teacher.js`、`pivot.js` |
| localStorage | `literacy-lastBackup` | 上次下載備份檔的日期（超過 30 天提醒） | `records.js` |
| localStorage | `literacy-writing-sets` | 寫字評量存過的題目（最近 10 份：哪些字、順序、語詞、拿掉的字、考卷設定；不存學生寫得對不對；跟著備份檔走，2026-11-10） | `writing.js`（`exam.js` 也用） |
| localStorage | `prep-ui`、`prep-ranges` | 備課分析的選擇 | `prep.js` |
| sessionStorage | `literacy-tablet` | 平板作答：這個分頁的練習設定（含學生名字），關掉分頁就不見；不放進備份 | `data.js` |

- **備份檔**（.json）：`records.js` 組成，內含作答紀錄、學生名單、教學日期、設定，以及用 `addBackupPart` 登記的其他資料（目前有字組 `wordsets.js`、貼紙與頭像 `collect.js`）。新增要存的資料時，記得用 `addBackupPart` 加進備份。
- 作答紀錄格式的規則在 `docs/design/records.md`：只加新欄位、不改舊欄位的意思，**改格式前先討論**。

## 7. 對外連線

| 連到哪裡 | 用途 | 連不上時 |
|---|---|---|
| Google Fonts（fonts.googleapis.com、fonts.gstatic.com） | 介面字型 Huninn | 改用電腦內建字型，照常使用 |
| 瀏覽器的語音（Chrome 的 Google 語音會連雲端） | 唸題目；唸學生名字只用本機語音 | 沒有語音時提醒老師 |
| Google 表單（docs.google.com） | 許願池、問題回報連結 | 只是連結 |
| 老師自己的 Google 表單（docs.google.com/forms/…/formResponse） | 平板作答：學生做完送出作答紀錄（只有代號），見 `tablet.js` | 結果畫面顯示「送不出去」，可再送或下載紀錄檔 |

新增對外連線時要更新 `privacy.html` 和 `docs/materials/data-sources.md`。

## 8. 改這裡，要一起檢查哪裡

| 要改的東西 | 會一起受影響 |
|---|---|
| 新增課本（加一個 `shared/lessons-代號.js`） | 跑 `make_lessons.js`（更新課本檔清單和所有課本的字）、`make_parts.py`、`make_bpmf.py`、`make_bpmf_only.py`、`make_bpmf_read.js`、`make_kai.py`、`make_ruler.py`；跑自動檢查；兩個工具的課本清單會自動更新 |
| `shared/common.js` 的任何函數 | 識字評量**和**備課分析都要打開試一次 |
| 作答紀錄欄位（`play.js` 的 `endItem`、`records.js` 的 `COLS`） | Excel 匯出、老師專區、進階分析（`pivot.js` 的 `DIMS`）、備份與匯入、`RECORD_FORMAT` 版本、`docs/design/records.md`；**先討論** |
| 前後測（`data.js` 的 `state.prepost`；`setup.js` 的 `renderPrepost`；`play.js` 寫進紀錄的 `prepost`） | 紀錄欄位、Excel 匯出 `records.js` 的 `COLS`、老師專區 `teacher.js` 的 `phaseOf`、進階分析 `pivot.js` 的 `prepost` 分組；屬 A8（`docs/design/a8-terms.md`），**改欄位前先討論** |
| 教學日期的存法（`teach`、`teachFor`） | 時期判斷、老師專區「教學開始後第幾天」（用現在的教學日期回推）、備份 |
| 提示的種類或順序（`data.js` 的 `HINT_ORDER`、目標能力表 `GOAL_CAPS` 的 `hintUnfit`） | 設定畫面、`play.js` 的 `hintHtml`、紀錄的 `hintSet`、老師專區「提示層級」 |
| 字組（`wordsets.js`） | 設定第 3 步、出題 `testChars`、紀錄的 `ws` 欄、備份、匯入檔案 |
| 主題、貼紙（`shared/themes.js`、`rewards.js`） | 設定第 4 步、作答背景、打怪獸場景、貼紙簿、備份 |
| 新增 localStorage／IndexedDB 名稱 | 第 6 節的表、備份（`addBackupPart`）、`privacy.html` |
| 新增 `.js`、`.css` 檔 | 頁面的載入順序（第 2 節）、所有頁面的 `?v=`、這份地圖 |
| 頁面上的中文字 | 跑 `make_kai.py`（新字才有楷書） |
| 哪種螢幕用哪種排法（識字評量 `index.html` 開頭的 `LAYOUTS`） | 所有 `:where([data-layout=…])` 樣式、`play.js` 的 `fitPrompt`（`layoutIs`）；見 `code/layout.md` |

## 9. 自動產生資料的程式 `docs/scripts/`

`check.js`、`smoke.js`（含 `combo.js` 識字評量組合測試、`analysis-check.js` 老師專區分析對答案，讀固定的假資料 `fake-records-2026-11-11.json.gz`）、`make_fake_records.js`（老師專區測試用的假資料備份檔，不放進 repo 的資料裡；只有 2026-11-11 那一份固定下來給 `analysis-check.js` 用）、`bump.js`、`changelog.js`、`make_lessons.js`、`lessons-src.js`、`make_parts*.py`、`make_mask_fix.js`（遮擋位置調整資料）、`make_mask_tool.js`（遮擋位置調整工具）、`make_bpmf.py`、`make_bpmf_only.py`（寫字 W1 只有注音的字型）、`make_bpmf_read.js`（破音字讀音表）、`make_ruler.py`（寫字考卷的字型尺分線）、`make_kai.py`、`make_conf_candidates.py`：各產生什麼、什麼時候跑，見 `docs/scripts/README.md`（2026-10-24 搬去）。

## 10. 現在架構的特點與注意事項

見 `architecture-notes.md`（2026-10-24 拆出）：共用名稱、平板作答模式、作答紀錄的存取界線、日期、整理程式。**改程式前一定要讀。**
