# 程式地圖：識字評量 `tools/literacy/`（architecture-literacy.md）

2026-10-31 從 `docs/code/architecture.md` 第 4 節拆出（那份超過 1 萬字），**內容只搬移、沒有修改**。
識字評量每個 `.js` 檔做什麼、誰用誰、一次評量的流程。其他部分（全景、載入順序、`shared/`、資料存在哪裡、對外連線、改這裡要檢查哪裡）還在 `architecture.md`。
新增、刪除、改名識字評量的 `.js` 檔時，更新這份（自動檢查會同時讀 `architecture.md` 和這份）。

## 4. 識字評量 `tools/literacy/`

| 檔案 | 節 | 做什麼 | 主要對外名稱（別的檔案會用） |
|---|---|---|---|
| `data.js` | 1～3 | 基本設定與選項表（首頁卡片 `AREA`（`?area=write`＝寫字評量（紙本出卷），2026-11-10；`?area=wonline`＝線上書寫評量，`WR_ONLINE_PAGE`，2026-12-22）；目標、提示、玩法；遮擋位置 `maskBox`（預設）、`maskShapes`（人工調整優先）、`maskGroup`、`loadMaskFix`；`GOAL_CAPS` 目標能力表：每個評量目標能不能正式評量／流暢性／賓果、哪些字不出題、哪些提示不適用、答案是不是部件，2026-10-31 B12）、存讀 localStorage、學生名單（`newKidCode` 產生新學生的隨機代號，2026-10-31；`kidLabel` 名字不重複就只顯示名字；封存名單 `kidsArchived`、`knownKid`；名字不能重複 `nameTaken`）與分組（`getGroups`／`saveGroups`，存在 `literacy-teacher` 的 `groups`）、教學日期與前後測（`daysAfterEnd`、`PREPOST`）、紀錄格式版本 | `state`、`settings`、`kids`、`teach`、`teachFor`、`daysAfterEnd`、`PREPOST`、`key`、`iso`、`today`、`RECORD_FORMAT`、`HINT_UNFIT`、`fitHints`、`partsOf` |
| `mask-fix.js` | 聽音補部件（R5）的遮擋位置人工調整資料（`MASK_FIX` 個別字、`MASK_GROUP_FIX` 整組；由 `docs/scripts/make_mask_fix.js` 從 `docs/materials/mask-fix.json` 產生，不要手改）；選聽音補部件或開始作答時才由 `data.js` 的 `loadMaskFix` 載入；`data.js` 的 `maskShapes` 讀它 |
| `teacher.css` | — | 老師專區的樣子（只管 `#teacher`；圖表、表格的基本樣式在 `index.html`） | — |
| `sheets.css` | — | 彈出視窗的樣子（外框全部共用；內容管 `#kidsSheet`、`#datesSheet`、`#setSheet`） | — |
| `kid.css` | — | 學生看到的「題目以外」的畫面：平板點名字、練習前說明、獎盃、結果、貼紙簿（作答畫面的樣式在 `index.html`，不寫在這裡）；字寶用 `play.js` 的 `zibao()` 畫 | — |
| `check.css` | — | 兩個老師用的測試頁（`say-check.html`、`write-check.html`）共用的樣式（2026-12-30，字寶風格）；識字評量本身不載入 |
| `setup.css` | — | 設定畫面的樣子（只管 `#setup`；作答畫面、老師專區的樣式在 `index.html`） | — |
| `setup.js` | 4～5 | 設定畫面（快速開始、四個步驟、正式評量的前測／後測按鈕 `renderPrepost`）、學生名單（新增、封存、`deleteKid` 刪除學生連同紀錄與貼紙、新學期 `renderTidy` 整理名單）／教學日期／細部設定面板 | `render()`（任何設定改變都呼叫）、`setUi`、`splitKey`、`rtiDays`、`openSheet` |
| `records.js` | 6～7 | 作答紀錄存取（IndexedDB）、`COLS` 紀錄欄位、Excel 匯出、紀錄面板、備份還原、匯入檔案（平板紀錄裡名單沒有的代號：`unknownPanel`、`unknownApply`，舊代號記在學生的 `oldCodes`，見 `design/kid-roster.md`「匯入規則」） | `records`（全部紀錄）、`saveRecord`、`updateRecord`、`exportXlsx`、`addBackupPart` |
| `wordsets.js` | — | 只考有教的字（字組、鎖定、分享） | `wsPick`（這課要考哪些字）、`wsStart`、`wsImport` |
| `play.js` | 8～10 | 出題、組選項、提示、語音、開始前先下載字型（讀取條）、作答畫面、賓果卡、打怪獸過場、貼紙夥伴（選夥伴、出場）、流暢性、結果畫面 | `startSession`、`prepareThen`（`collect.js` 的 `chooseTheme` 呼叫）、`sessionText`、`loadFonts`（`tablet.js` 也用）、`endItem`、`finish`、`G`（這次作答的狀態） |
| `writing.js` | — | 寫字組第 1 版（W1～W4，E3，2026-11-10；W4 2026-12-08）：第 3 步出題設定、大螢幕一題一題出、答案頁；**不存作答紀錄**；設定只有 3 步由 `setup.js` 的 `wsteps`、`isWriting`（`data.js`）切換 | `renderWriting`（`setup.js` 的 `render` 呼叫）、`writingStart`、`W`（這次出題的狀態）、`wrSkip`（第 3 步拿掉不考的字，`play.js` 的 `testChars` 讀）、`WS`（這份題目，存在 `literacy-writing-sets`，`exam.js` 也用）、`wrDraw`、`wrEnsure`、`wrSave`、`renderWrRecent`（`setup.js` 的 `renderGoals` 呼叫） |
| `write-play.js` | — | 線上書寫作答（寫字第 3 版練習版，2026-12-21）：按「開始」才和 `shared/handwriting.js` 一起載入（`play.js` 的 `wrLoad`）；寫字的格子、寫完再檢查（寫好了再判斷、看答案、再寫一次）、一筆一筆檢查（寫一筆就檢查）；四種模式（2026-12-23，`plans/writing-modes.md`）：教學模式先看語詞和延伸造詞（`stim`）、抄寫的範字、遮擋書寫（CCC）（`look`；看範字時格子上的倒數 `countHtml`），默寫 W1～W4；設定第 1 步在 `setup.js` 的 `wrGoalsHtml`、第 4 步在 `writing.js` 的 `renderWrOnline`（延伸造詞 `wrMoreWords`）；闖關打怪獸（第 2 步）：`play.js` 的 `sceneStart` 交給 `WrPlay.gameStart`、`endItem` 之後交給 `WrPlay.beat`，傷害 `WrPlay.damage`；自動檢查 `docs/scripts/write-online.js` | `WrPlay.item`（`newItem` 看到 `G.wr` 呼叫）、`WrPlay.rec`（`endItem` 加寫字欄位）、`WrPlay.intro` |
| `exam.js` | — | 寫字組第 2 版考卷（E3／E10，2026-11-10）：第 3 步考卷設定（格子大小、字型尺提示、W2 挖空語詞、答案頁）、A4 考卷預覽與列印（`@media print`）；字型尺格子由 `shared/ruler-cell.js` 的 `RulerCell` 畫（2026-11-12 搬出去，`exam.js` 的 `cellHtml` 只傳進「要不要字型尺」）；**不存作答紀錄** | `renderExamOpts`（`writing.js` 的 `renderWriting` 呼叫）、`examStart`、`examOpt`、`EX` |
| `collect.js` | 11～14 | 選主題、頭像、得到貼紙、貼紙簿、「進化！」畫面 | `chooseTheme`、`drawStickers`、`giveStickers`、`importStickers`、`showEvo` |
| `gacha.js` | — | 扭蛋機：拉拉桿揭曉貼紙、各星等特效與聲音 | `showGacha`（`collect.js` 的 `showReveals` 呼叫） |
| `scenes.js` | — | 打怪獸的四個場景動畫（線上書寫的闖關多傳第 4 個參數 `opt`：「再寫 N 個字」；2026-12-23 起寫完全部的字一關） | 由 `play.js` 的 3-3、`write-play.js` 的闖關呼叫 |
| `teacher.js` | 15～20 | 老師專區：一位學生的圖表、全班總表、逐字學習紀錄 | `renderTeacher`、`openCharLog` |
| `write-teacher.js` | — | 老師專區「寫字」分頁（2026-12-23，`writing-v3.md` 第 8 節）：線上書寫的寫對率（照模式分開）、錯誤類型、常寫錯的字和筆跡、一致率和用存下的筆跡重算；`app.js` 的 `loadTeacher` 在 `teacher.js` 之後下載 | `renderWriteTab` |
| `pivot.js` | 21～23 | 進階分析（樞紐分析表）。**2026-11-11 起暫時隱藏**：`data.js` 的 `ADVANCED_ANALYSIS = false` 時不顯示分頁、`app.js` 的 `loadTeacher` 不下載它，程式還在 | `renderPivot` |
| `tablet.js` | — | 平板作答（F2）：表單網址設定、產生 QR code、平板點代號與送出、匯入 Google 試算表的 Excel | `tabletQr`、`tabletStart`、`tabletSend`（`finish` 呼叫）、`tabletSheet`（`records.js` 的匯入檔案呼叫） |
| `homesheet.js` | — | 回家學習單（2026-12-08；寫字評量的線上書寫 2026-12-31 也有，`WR_ONLINE_PAGE` 時目標換成 W1～W7）：第 1 步目標畫面的一張卡片（`setup.js` 的 `renderGoals`）開啟視窗，選目標、課別、出題方式、主題，輸出 A4 的 QR code 學習單（依課別分區塊，每個 QR code 上方標玩法，一頁最多 3×4）；QR code 用 `tabletPack([code], true)`（h:1，每位學生一份、有這位學生的名字、有表單網址），做完紀錄標 `place:"home"`、不算進統計（`isHome`），只能用在練習 | `hwOpen`（`setup.js` 呼叫）、`homeUrl`（用到 `tablet.js` 的 `tabletPack`、`loadQr`） |
| `app.js` | — | 全部載入後畫出第一個畫面（平板作答時改成點代號的畫面）、過夜換日提醒 | — |

### 一次評量的流程（從設定到存紀錄）

1. **設定**（`setup.js`）：老師選目標、學生、課次、玩法 → 存進 `state`、`settings`。課次要考的字由 `wordsets.js` 的 `wsPick` 決定。
2. **選主題**（`collect.js` `chooseTheme`）→ 呼叫 `play.js` 的 `startSession()`。
3. **出題**（`play.js` 第 8 節）：`pickItems` 抽字（「常錯優先」會讀 `records`）→ 多位學生輪流時 `interleaveLists` 排順序（相鄰題不出同一個字）→ `makeOptions` 組選項（用 `common.js` 的 `confOf`、`wordOf`）→ `hintHtml` 做提示（`data.js` 的 `fitHints` 跳過不適合的提示）。
4. **作答**（第 9 節）：每題結束呼叫 `endItem` → 組成一筆紀錄，前後測用 `play.js` 開始時記下的 `G.prepost`，教學後天數用 `data.js` 的 `daysAfterEnd`、字組資訊用 `wordsets.js` → `records.js` 的 `saveRecord` 存進 IndexedDB。
5. **結果**（第 10 節 `finish`）：中途離開的紀錄標 `quit` → `collect.js` 的 `drawStickers` 抽好寫進紀錄 → 平板送出 → `giveStickers` → 扭蛋機 `showGacha` 揭曉。
- **寫字組（W1～W4）不走 2～5**：第 3 步按「開始出題」→ `writing.js` 的 `writingStart`（用 `play.js` 的 `pickItems` 抽字、`prepareThen` 先下載字型）→ 一題一題出 → 答案頁；不存紀錄、沒有主題和貼紙。
6. **老師專區**（`teacher.js`、`write-teacher.js`、`pivot.js`）：只讀 `records`，不寫回。錯誤類型的「亂猜會佔」用 `play.js` 的 `optType`（傳入紀錄的 `goal`）替舊紀錄的選項重新分類，改 `optType` 時要一起檢查；`pivot.js` 的「目標字在語詞的位置」用 `teacher.js` 的 `wposOf`。

## 喇叭按鈕的圖案（2026-11-21）

有學生怕喇叭符號，老師可以在「畫面與聲音」設定的「喇叭按鈕的圖案」換成笑臉、小貓、小兔、星星、愛心（預設還是喇叭）。圖案清單 `SPEAKER_ICONS` 和畫圖用的 `speakerSvg()` 在 `data.js`；`play.js`（題目喇叭、提示小喇叭）和 `writing.js`（寫字評量的喇叭）都呼叫它；選項在 `setup.js` 的 `renderView`（`index.html` 的 `#vSpk`）。設定存在 `settings.speakerIcon`（平板會跟著設定一起帶過去）。只換按鈕裡的圖，大小、位置、樣式（`.speaker`、`.hspk`、`.wspk`、`.whint`）都沒改，不影響作答紀錄。每個圖案有自己的配色（`c` 底色、`d` 立體陰影），用 CSS 變數 `--spk`、`--spk-d` 由 `speakerStyle()` 帶進按鈕，`index.html` 的 `.speaker`、`.hspk`、`.wspk`、`.whint` 讀（沒帶變數就是原本的紅色、綠色）。新增圖案：在 `SPEAKER_ICONS` 加一筆 24×24 的 SVG（用 `currentColor`）和兩個顏色。
