# 架構與責任

Web、LINE 和 Telegram 共用同一組業務用例。這個模組化單體以決策權劃分模組。多個模組可以共用一次 Firestore 交易，各自保有資料寫入權。

## 變更應放在哪裡

| 需要改變的行為 | 責任區域 |
| --- | --- |
| 路由、通道驗證、跨模組畫面或交易組裝 | [interfaces](src/interfaces/) |
| 業務判斷、用例、資料映射或功能畫面 | [modules](src/modules/) |
| 跨入口的請求、工作階段、執行與稽核機制 | [platform](src/platform/) |
| 供應商 SDK、憑證、連線或可觀測性 | [infrastructure](src/infrastructure/) |
| 至少兩個獨立使用者共享、語意與變更原因一致的純值 | [shared](src/shared/) |

[架構設定](architecture.config.mjs) 的 `contexts` 登錄模組權責與依賴。各模組按需明列公開符號，內部直接匯入實作。外部只從以下入口引用。

| 入口 | 使用範圍 |
| --- | --- |
| `policy.ts` | 跨模組共用的領域規則，僅匯出已登錄的領域函式與型別。 |
| `contracts.ts` | 介面共用的資料格式與驗證器。其他業務模組僅能以 `import type` 引用已登錄的相依模組。 |
| `server.ts` | 後端組裝交易與用例。 |
| `ui.ts` | 路由載入畫面元件與互動邏輯。 |

單元和整合測試可直接測試內部實作。端對端測試只經由使用者介面操作。

<a id="seven-scopes"></a>

## 資源與授權

- **帳號、企業、組織、團隊**　以提供者、簽發者和主體識別帳號。企業隸屬、組織會籍與團隊資格各有範圍。退出再加入須重驗版本，職稱不授予管理權。
- **儲存庫、專案、工作項目**　存取資源前先解析目前擁有者。儲存庫綜合直接授權、團隊繼承和組織政策。撤銷一項授權後重算其餘來源。專案連結、通知、搜尋、統計與 AI 摘要都須按來源讀權過濾。
- **寫入**　入口驗證工作階段或通道證明，Membership 提供當前資格與版本，Authorization 計算組織與儲存庫權限，用例在交易內重驗角色、版本與狀態。缺少可信依據時拒絕操作。跨模組透過已登錄的埠或事件協作。

## 交易邊界

**協作流程**　議題變更與後續投遞分開處理。自動化依觸發版本及有效授權執行，通知另查收件者的訂閱和讀權。投遞失敗時只重試失敗的工作，使用原操作識別避免重複執行。

**業務授權與審批**　組織擁有者可授權給當期成員、團隊直屬成員或指定團隊的維護者。排班、請假與工時支援團隊範圍。請假送出時保存責任範圍，工時依對應班次或當時主職判定。跨團隊須涵蓋所有責任團隊，無歸屬時須有全組織權限。首頁和收件匣依當前授權顯示待辦，寫入時重新檢查。審批人不得為申請人，結算審批和付款也須由不同人執行。

**編制與薪酬**　Team 管理平行的企業團隊與可巢狀的組織團隊。每個組織團隊最多啟用一套編制，代碼在組織內唯一。Workforce 推導九列職位與九欄職等，各團隊獨立設定基薪、增幅與公式，組織統一核准版本。任職只綁定直接團隊成員，每人在組織內最多一個主職與兩個不同職系的兼任，任職異動共同建立新版本。同職系升職限下一職級第 1 等。兼任開關及係數由薪資政策核准，各項津貼分別四捨五入後與主職時薪合計，停用時保留任職並停止給付。離開團隊或組織前須先結束任職。矩陣人數由有效任職推導。Compensation 依核准的公式計薪，另一位 Owner 審核後生效。調職時在同一交易結束舊任職、建立新任職並更新費率，降薪須有同意紀錄。

**工時與付款**　Scheduling 安排團隊班次，Leave 管理有薪與無薪假。Timesheet 依已完成出勤與核准假期即時計算，僅保存異常處理。上下班與班次按分鐘吻合即自動確認，計薪保留實際時長。Payroll 只接受已確認工時，以相同任職版本且覆蓋整段工時的單一費率保存結算快照。Finance 在核准後原子扣款與入帳。結果未明時先查交易紀錄，避免重複付款。

## 變更架構

修改相依方向前，先在 [契約測試](tests/contracts/) 加入允許與拒絕的例子，再調整登錄。新增模組須有獨立決策與實際用例。完成後執行 `pnpm check:architecture`。若下方生成區與預期變更不一致，確認匯入方向後執行 `pnpm architecture:sync` 並審查差異。

## 原始碼相依方向

箭頭由匯入方指向被匯入方。實線代表實際匯入，虛線代表已允許但尚未使用的方向。

<!-- architecture:begin -->

```mermaid
flowchart TD
    infrastructure --> platform
    infrastructure --> shared
    interfaces --> infrastructure
    interfaces --> modules
    interfaces --> platform
    interfaces --> shared
    modules --> infrastructure
    modules --> interfaces
    modules --> platform
    modules --> shared
    platform -.-> shared
```

### 直接相依矩陣

每列是匯入方。未列出的目標預設拒絕，列出的方向仍受契約、執行環境及個別能力限制。

| 責任層 | 可引用的內部層 | 可引用的外部套件或範圍 |
| --- | --- | --- |
| policy | domain | 無 |
| contracts | ports、dtos、domain | 無 |
| ui | presentation | 無 |
| server | application、domain、inputAdapter、outputAdapter、moduleInfra、ports、dtos | 無 |
| platform | platform、shared | 無 |
| domain | domain、shared | 無 |
| dtos | dtos、shared | 無 |
| ports | ports、domain、dtos、shared | 無 |
| application | application、domain、dtos、ports、platform、shared | 無 |
| inputAdapter | inputAdapter、ports、application、dtos、platform、shared | 無 |
| outputAdapter | outputAdapter、ports、domain、dtos、infrastructure、platform、shared | 無 |
| presentation | presentation、dtos、platform、shared、shadcn | react、react-dom、@tanstack/react-router、@tanstack/react-start、@tanstack/react-query、@tanstack/react-form、@tanstack/react-table、@tanstack/react-pacer、@tanstack/react-hotkeys |
| moduleInfra | moduleInfra、domain、application、ports、dtos、inputAdapter、outputAdapter、infrastructure、platform、shared | 無 |
| infrastructure | infrastructure、platform、shared | firebase、@firebase、firebase-admin、@vercel/oidc、google-auth-library、@upstash/redis、@line、grammy、@grammyjs、@tanstack/ai、@tanstack/ai-openai、@upstash/qstash、@opentelemetry |
| wiring | wiring、contracts、server、infrastructure、platform、shared | 無 |
| shared | shared | 無 |
| shadcn | shadcn | react、react-dom、@base-ui/react、class-variance-authority、cn、lucide-react、shadcn、@tanstack/markdown、@tanstack/highlight |
| interfaces | interfaces、wiring、ui、contracts、platform、shared、shadcn | @tanstack/ai-react、@tanstack/react-ai-devtools、@tanstack/react-devtools、react、react-dom、@tanstack/react-router、@tanstack/react-start、@tanstack/react-query |

<!-- architecture:end -->
