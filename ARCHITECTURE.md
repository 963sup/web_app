# 架構與責任

Web、LINE 和 Telegram 共用同一組業務用例。這個模組化單體以決策權劃分模組。多個模組可以共用一次 Firestore 交易，各自保有資料寫入權。

## 變更應放在哪裡

| 需要改變的行為 | 責任區域 |
| --- | --- |
| 路由、通道驗證、跨模組畫面或交易組裝 | [interfaces](src/interfaces/) |
| 業務判斷、用例、資料映射或功能畫面 | [modules](src/modules/) |
| 跨入口的請求、工作階段、授權、執行與稽核機制 | [platform](src/platform/) |
| 供應商 SDK、憑證、連線或可觀測性 | [infrastructure](src/infrastructure/) |
| 至少兩個獨立使用者共享、語意與變更原因一致的純值 | [shared](src/shared/) |

[架構設定](architecture.config.mjs) 登錄模組權責與允許的依賴。查業務規則先看 `contexts`，查伺服器入口看 `serverScopes`，查套件與分層限制看 `external` 和 `layers`。

<a id="seven-scopes"></a>

## 資源與授權

- **帳號、企業、組織、團隊**　以提供者、簽發者和主體識別帳號。企業隸屬、組織會籍與團隊資格各有範圍。退出再加入須重驗版本，職稱不授予管理權。
- **儲存庫、專案、工作項目**　存取資源前先解析目前擁有者。儲存庫綜合直接授權、團隊繼承和組織政策。撤銷一項授權後重算其餘來源。專案連結、通知、搜尋、統計與 AI 摘要都須按來源讀權過濾。
- **寫入**　入口驗證工作階段或通道證明，資源模組判定存取權，用例在交易內重驗角色、版本與狀態。缺少可信依據時拒絕操作。跨模組透過已登錄的埠或事件協作。

## 交易邊界

**協作流程**　議題變更與後續投遞分開處理。自動化依觸發版本及有效授權執行，通知另查收件者的訂閱和讀權。投遞失敗時只重試失敗的工作，使用原操作識別避免重複執行。

**編制與薪酬**　Workforce 從職系推導九列職位與九欄職等。多個單人名額可共用同一職務代碼。Compensation 依核准的公式計薪，另一位 Owner 審核後生效。調職時在同一交易結束舊任職、建立新任職並更新費率，降薪須有同意紀錄。

**出勤與付款**　Attendance 保留連續工時與資格版本。Payroll 只接受覆蓋整段工時的單一有效費率，保存結算快照。Finance 在核准後原子扣款與入帳。結果未明時先查交易紀錄，避免重複付款。

## 變更架構

修改相依方向前，先在 [契約測試](tests/contracts/) 加入允許與拒絕的例子，再調整登錄。新增模組須有獨立決策與實際用例。完成後執行 `pnpm check:architecture`。若下方生成區與預期變更不一致，確認匯入方向後執行 `pnpm architecture:sync` 並審查差異。

## 原始碼相依方向

箭頭由匯入方指向被匯入方。實線代表實際匯入，虛線代表已允許但尚未使用的方向。

<!-- architecture:begin -->

```mermaid
flowchart TD
    infrastructure --> platform
    infrastructure -.-> shared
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
| wiring | wiring、application、domain、dtos、ports、inputAdapter、outputAdapter、moduleInfra、infrastructure、platform、shared | 無 |
| shared | shared | 無 |
| shadcn | shadcn | react、react-dom、@base-ui/react、class-variance-authority、cn、lucide-react、shadcn、@tanstack/markdown、@tanstack/highlight |
| interfaces | interfaces、wiring、presentation、dtos、platform、shared、shadcn | @tanstack/ai-react、@tanstack/react-ai-devtools、@tanstack/react-devtools、react、react-dom、@tanstack/react-router、@tanstack/react-start、@tanstack/react-query |

<!-- architecture:end -->
