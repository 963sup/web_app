# web_app

這個 TanStack Start 開發基座保留 LINE、Telegram、Firebase、shadcn、TanStack、Vitest 與 ast-grep。預裝 SDK 尚未連接正式服務。

## 初次使用

準備 Node.js 26.15.0。Firebase 模擬器另需 JDK 25。

```sh
npm install -g pnpm@12.29.0
pnpm install --frozen-lockfile
pnpm check
pnpm dev
```

依終端顯示的網址開啟首頁。可用 TANSTACK_DEVTOOLS=1 pnpm dev 開啟開發工具。首次建置產生路由與多語系檔案，請先建置再單獨執行型別檢查或單元測試。

## 驗證

- pnpm check 依序執行建置、型別、Lint、格式、相依邊界及 Vitest。
- pnpm exec playwright install --with-deps chromium 後執行 pnpm test:e2e。
- pnpm dev:firebase 啟動 demo-web-app，限本機使用。Auth 19099、Firestore 18080、Storage 19199、UI 14000。規則預設拒絕所有用戶端讀寫。
- pnpm analyze:knip 納入 pnpm check。knip.json 逐項列出預留套件與間接載入的工具，新增依賴仍需通過檢查。
- pnpm check:oracles 以隔離工作區執行 TanStack Oracle 規則。ESLint 的 TypeScript 解析器要求低於 6.1，因此只在此工具內使用 TypeScript 6。應用型別檢查維持 TypeScript 7。
- skills-lock.json 管理六項本地技能。TanStack 套件透過 pnpm-workspace.yaml 另外提供技能。

## 伺服器基礎設施

參閱 [架構與責任](ARCHITECTURE.md)。首頁無需設定 Firebase。
使用 JDK 25，先停止同一組連接埠上的模擬器，再執行以下任一指令。

```sh
pnpm firebase:exec 'pnpm test:integration'
pnpm firebase:exec 'pnpm dev'
```

腳本設定 WEB_APP_ENV=local 和 WEB_APP_FIREBASE_PROJECT=demo-web-app。
Firebase CLI 將模擬器位址傳給子程序。單獨啟動 dev:firebase 時，其他終端需自行設定上述值及
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:19099、FIRESTORE_EMULATOR_HOST=127.0.0.1:18080。

部署時分別設定 WEB_APP_ENV 為 preview 或 production，以 WEB_APP_FIREBASE_PROJECT
指向各自獨立的 Firebase 專案。由執行環境提供 Application Default Credentials。
雲端不得設定模擬器位址。部署前由營運者核對專案與服務身分的對應關係。

## 架構與擴充

先讀 [六區責任與目錄樹](ARCHITECTURE.md) 和目標目錄的 AGENTS.md。
[架構設定](architecture.config.mjs) 管理合法位置、業務所有權和跨區相依。
執行 `pnpm check:architecture` 檢查邊界，執行 `pnpm test` 驗證請求與授權行為。

登入、本人查詢與綁定由 Identity 和 Platform 共同處理。
租戶隔離及共用執行機制只保留規範。新增業務時先實作第一條用例，domain 與 application 維持扁平。

## 相依治理

- `pnpm check:dependencies` 核對目錄、實際匯入、使用情況和架構文件的生成區。
- `pnpm architecture:sync` 在檢視跨區變更後更新 ARCHITECTURE.md 的原始碼方向圖與矩陣。
- `pnpm check:architecture` 另執行語法規則、獨立反例、矩陣和變異測試。提交前執行 `pnpm check`。

套件已安裝不代表所有區域可以匯入。新服務需明確指定其技術區與執行環境。

## 登入設定

請使用獨立的測試或正式專案。機密只放在伺服器部署環境。所有 VITE_ 變數皆為公開建置設定。

| 入口 | 設定 |
| --- | --- |
| 共用 | WEB_APP_ORIGIN 設為完整 HTTPS origin，不含尾斜線。配置 WEB_APP_ENV、WEB_APP_FIREBASE_PROJECT，非 WIF 環境使用 Admin 預設憑證 |
| Vercel 正式環境 | WEB_APP_WIF_PROJECT_NUMBER 設為 Google Cloud 專案編號。Firebase Auth 與 Firestore 共用 WIF，服務帳號除 Firestore 權限外須有 firebaseauth.users.get，以檢查撤銷與帳號停用 |
| Google | 啟用 Firebase Google 登入並授權網域。VITE_FIREBASE_API_KEY、VITE_FIREBASE_AUTH_DOMAIN、VITE_FIREBASE_PROJECT 必須對應同一專案 |
| LINE | VITE_LIFF_ID、WEB_APP_LINE_CHANNEL_ID，啟用 openid。Bot 與登入 Channel 必須在同一 LINE Provider |
| Telegram | WEB_APP_TELEGRAM_BOT_TOKEN，從官方 Mini App 啟動並保留 tgWebAppData |
| LINE Bot | POST /api/hooks/line，使用 WEB_APP_LINE_CHANNEL_SECRET、WEB_APP_LINE_DESTINATION、WEB_APP_LINE_ACCESS_TOKEN |
| Telegram Bot | POST /api/hooks/telegram，設定 webhook secret_token 與 WEB_APP_TELEGRAM_WEBHOOK_SECRET 一致 |

首頁首次註冊請勾選同意建立帳號。已綁定者直接登入。切換裝置時，在未登入的新入口選「跨裝置綁定」取得碼，
再到剛登入的原帳號選同一功能貼上本人取得的碼。請勿代輸他人的碼。完成後重新開啟新入口取得新證明登入。
Bot 在私人對話使用 /me。登入端點 POST /api/identity 僅接受指定來源的 JSON。
外部證明採五分鐘時效並拒絕重送，逾時請重新驗證。Session 有效七天，登出僅撤銷本裝置。
供應商撤銷在重新交換時檢查，應用程式帳號停權在每次受保護操作檢查。

在 Firestore 為 sessions、links、proofs 的 expiresAt 設定 TTL 清除過期文件。存取判定不依賴背景清除時間。
測試使用 demo-web-app，正式環境需逐一驗證 Google 彈窗、LIFF、Telegram WebView 與兩個 Bot 私訊。

## 帳號與組織

登入後在「我的組織」輸入代號與名稱，建立者自動成為 Owner。
代號限 1 至 39 個英數字元與中間單一連字號，不分大小寫，建立後固定。
選擇組織，貼上另一位已註冊使用者的帳號 ID。對方在「收到的邀請」接受或拒絕。
邀請有效七天，Owner 可在「已送出邀請」撤銷。邀請只出現在應用程式內。
「登入紀錄」顯示有效工作階段與登入時間，可個別或全部登出。
解除綁定需在登入後五分鐘內完成，成功後需用剩餘方式重新登入。
停權與恢復僅提供伺服器操作 changeStatus，沒有公開管理端點。唯一 Owner 停權前應先安排其他 Owner。

## 組織團隊

登入後從「我的組織」選擇組織，再按「組織團隊」。只有主動開啟時才載入團隊清單。
Owner 可以建立頂層團隊，選定一支團隊後可建立子團隊或調整父團隊。
按「重新整理團隊」回到頂層。代號沿用組織代號格式，在各組織內唯一。
只能刪除沒有子團隊和直接成員的團隊。

先邀請對方加入組織，再以帳號 ID 加入團隊。Owner 可任免直接成員為維護者。
維護者只能增減本團隊的一般成員。團隊列表標示本人資格，選定團隊後列出直接成員。
若顯示「繼承成員」，需在所屬子團隊調整直接資格。移出組織會清除該組織的所有直接團隊資格。

## 私人儲存庫

登入後按「個人儲存庫」，或從「我的組織」選定組織後按該組織的儲存庫按鈕。
個人本人或組織 Owner 可建立儲存庫。名稱為 1 至 100 個英數字、點、底線或連字號，
不分大小寫，不能是單點或雙點。相同名稱可分屬不同擁有者。

在儲存庫內輸入已註冊帳號 ID，或選擇同組織團隊代號，再選讀取或寫入。
送出即生效，對同一對象再送出會更新等級。寫入可修改儲存庫說明，無法管理授權。
直接分享給非組織成員即建立外部協作關係，不會授予組織或團隊資格。
「直接分享給我」顯示直接授權等級，進入儲存庫後顯示所有來源合併的有效權限。
透過團隊取得的儲存庫可在所屬組織內找到。撤銷單一來源不會移除其他有效來源。

## 企業與跨組織協作

從「我的企業」建立企業，或由組織 Owner 輸入企業與組織代號申請歸屬。
企業建立者是唯一企業 Owner。企業與團隊代號使用 1 至 39 個英數字及中間單一連字號。
企業 Owner 開啟該企業核准申請。任一方 Owner 可取消申請或解除歸屬。
企業 Owner 選擇企業團隊，指定有效來源組織與帳號 ID 加入成員，也可逐人移除。

組織 Owner 在所屬儲存庫按「開放企業內部讀取」並確認，或直接授權企業團隊讀取或寫入。
在「我的企業」選擇已關聯組織，再開啟該組織的儲存庫清單。Internal 僅提供讀取。
改為私人會取消企業範圍的預設讀取，仍保留個別來源的明確授權。
解除歸屬後重新加入必須重新設定 Internal、企業團隊資格和受影響的企業團隊授權。

## 營運資源

登入後在「我的組織」選取擁有的組織，展開「營運資源」。先建立同組織的儲存庫。

- 登記設備後用設備編號配置。時段可相接，不可重疊。開始前可取消，使用中可提前解除。
- 登記人員可暫不填帳號。以人員 ID 建立工作關係，再用工作關係 ID 指派至儲存庫。
  可從清單取得各 ID。工作關係結束前需先處理尚未到期的指派。
- 時間以裝置當地時間輸入，伺服器採毫秒時間戳記，結束時刻不計入期間。
- 使用組織代號查詢「我的工作指派」。有儲存庫讀取權時可另查「儲存庫資源摘要」。
  人員清單、設備與完整歷史限組織 Owner。個人及跨組織配置未開放。

### 出勤與地點

組織 Owner 登記工作地點（預設半徑 100 公尺），選取地點並配置到儲存庫。
Web、LINE MINI App、Telegram Mini App 共用「出勤與地點」。查目前狀態，
輸入「營運資源 → 我的工作指派」的 ID，再查地點並選取。移動填目的地指派與地點。
簽到、簽退、開始移動、抵達需要 HTTPS 或 localhost 的定位許可，精度至多
50 公尺，取樣至多 60 秒。定位由裝置提供，不保證本人在場。無背景追蹤。
LINE、Telegram 私訊輸入「目前狀態 studio」「出勤 studio」「休息 studio」
「結束休息 studio」「取消移動 studio」，以實際組織代號替換 studio。
需要定位的操作請開啟 Mini App。群組不回傳出勤資料。

### 預算、文件與授權

在「營運資源」切換資源操作。管理預算與授權前，先選取自己擁有的組織。
清單提供後續操作需要的 ID。有效期間包含開始時間，不含結束時間。

- 建立預算時輸入正整數，TWD 用元，USD 用美分。以相同幣別配置到可寫的組織儲存庫。
  從「預算配置紀錄」取得配置 ID，解除所有配置後才能關閉。餘額不代表已付款金額。
- 文件限組織儲存庫，文字上限 8,000 個 UTF-16 單位。讀取時空白版號表示最新。
  發布請填目前版本號，若版本已變動請先讀取最新版。封存後仍可讀取歷史版本。
- 登記 1 至 100 席的授權，輸入有效組織成員的帳號 ID 指派或撤銷。
  成員以「我的使用權」查詢本人資格。終止後不可再指派。
