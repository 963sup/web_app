# 架構與責任

本專案採**模組化單體（Modular Monolith）**架構。先以一條可驗證的使用流程決定模組與交易邊界，避免預建空目錄。讀寫用例可共用 Firestore，僅在需要不同查詢模型時才拆分投影。

> **AI Agent 速查原則**：路徑白名單、Context 登錄（`owns` / `decides` / `consumes`）與層級授權以 `architecture.config.mjs` 為唯一機器真相；各目錄細節規則見對應 `AGENTS.md`。

## 五區責任

| 區域 | 路徑 | 責任 | 放置範例 |
| --- | --- | --- | --- |
| `modules` | `src/modules/<module>/` | 有權拒絕業務狀態轉換的業務模組（含領域、Ports、用例、轉接器、專屬前端呈現、單模組 DI/設定與測試） | 停權、組織資格、儲存庫授權、議題編號、資源排程 |
| `platform` | `src/platform/<capability>/` | 跨入口共用且不依賴供應商的執行機制 | 將已驗證的工作階段轉為本次請求的執行主體、單調遞增序號 |
| `interfaces` | `src/interfaces/` | 薄路由轉接、多模組畫面組合、共用 `shadcn/` 基礎元件與各通道入口接線（`web/`、`messaging/`、`line/`、`telegram/`、`i18n/`、`styles/`） | TanStack 薄路由、`-shell.tsx`、伺服器交易注入、跨模組聚合與事件扇出 |
| `infrastructure` | `src/infrastructure/<area>/` | 外部技術、設定驗證與供應商連線 | Firebase Admin、LINE SDK、Telegram Bot、結構化日誌 |
| `shared` | `src/shared/{primitives,kernel}/` | 穩定且有 `>= 2` 個獨立直接使用者的純概念 | `RepositoryId`、正規化 `@handle`、基礎值驗證 |

## 多入口應用流程

Web、LINE MINI App、Telegram Mini App 共用首頁、治理面板、工作區與登入操作。Messaging Bot（LINE / Telegram）支援 1:1 私訊（註冊、`/me`、議題、討論、專案）與群組 `@Bot` 指令（槽位綁定與議題／討論／專案操作；註冊、個人狀態與非公開詳情限 1:1 私訊）。

下圖描述一般受保護操作的目標流程。註冊與登入先驗證外部身分，尚未登入時不需要現有 Session。

```mermaid
flowchart TD
    W["Web"] --> I["Interfaces 轉換輸入"]
    L["LINE MINI App"] --> I
    T["Telegram Mini App"] --> I
    B["Messaging Bot (私訊 / 群組)"] --> I
    I --> C["App Server Wiring 公開操作"]
    C --> G{"請求授權"}
    G -->|拒絕| R["拒絕結果"]
    G -->|允許| U["Context 用例"]
    U -->|寫入| D["領域判定與交易"]
    U -->|查詢| Q["讀取資料或投影"]
    D --> O["公開結果"]
    Q --> O
    O --> P["Interfaces 依入口呈現"]
    R --> P
    P --> H["Web 與 Mini App 畫面"]
    P --> M["Bot 訊息"]
```

- 寫入可直接回傳操作結果；僅在查詢需要不同模型時才建立獨立投影。
- 用例透過 outbound port 或型別契約使用外部與平台能力，由 `interfaces/{web,messaging,line,telegram}/` 已登錄的伺服器入口注入實作。

## 身分與授權流程

實線代表已實作的程式路徑。正式入口仍需設定供應商與 HTTPS 網域。下圖分開描述首次交換、恢復本人資料與 Bot 單次請求。

```mermaid
flowchart TD
    A["Google、LINE 或 Telegram"] --> V["驗證外部身分"]
    V --> B["Identity 查核綁定與帳號資格"]
    B -->|允許| S["交易內簽發 Session"]
    S --> H["HttpOnly Cookie"]
    H -->|讀取本人資料| C["載入快照並呼叫 authorizeRequest"]
    W["Bot 訊息 (私訊 / 群組)"] --> T["驗證 Webhook 與發言者外部身分"]
    T --> Q["依發言者個人帳號驗證權限並執行指令"]
    C --> P["Platform · resolvePrincipal"]
    P --> F["App Server Wiring 凍結 RequestContext"]
    F --> G{"Platform · isAuthorized 有主體嗎？"}
    G -->|無| N["回傳 null"]
    G -->|有| D{"注入的 decide 回傳 true？"}
    D -->|是| Y["回傳 RequestContext"]
    D -->|否| N
```

- 請求 ID 不得為空白（空白 ID 會拋錯）。本人查詢於授權回呼內重讀帳號狀態。
- 授權閘門不匯入業務模組。新增身分時，交易內另驗證近期工作階段與帳號所有權。

## 五區原始碼相依方向

箭頭由匯入方指向被匯入方。實線是目前手寫 `src/` 的跨區匯入，虛線是允許但尚未使用的方向。圖只列跨區關係，個別檔案仍受下方相依規則及執行環境限制。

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

上圖與表格由 `pnpm architecture:sync` 依政策與手寫來源的相依圖自動更新，禁止手動修改自動生成標記之間的內容。CI 只核對，不改寫。前兩張流程圖描述執行順序，改動用例時須人工審查其流程與目標狀態。

- 平台公開契約與基礎設施所需的平台 Port 只允許型別匯入（`import type`）；`domain`、`ports`、`dtos`、`shared` 不得引用 `platform`。
- 跨模組僅限在 `consumes` 登錄的 `ports/*.ports.ts` 與 `domain/*.events.ts`（禁止跨模組匯入 `*.dtos.ts` 或任何其他檔案）；`modules/*/presentation/` 彼此完全隔離；介面層中只有 `interfaces/routes/` 可直接引用 `src/modules/`；供應商套件受區域與伺服器／瀏覽器邊界限制。
- 介面僅由伺服器處理函式與指定的瀏覽器啟動入口組裝操作；組裝層禁止動態匯入與轉匯。
- 未解析的 `src/` 匯入、未登錄外部套件、Node 內建模組與根目錄工具預設拒絕。
- `tests/contracts/matrix.test.mjs` 在隔離暫存目錄逐對驗證直接、型別、延遲及轉匯相依，並以變異測試確認放寬 `domain` 與收緊 `application` 規則皆會被偵測。條件式限制、業務所有權、間接路徑與 AST 另有獨立反例測試於 `tests/contracts/architecture.test.mjs`。

## 責任樹與演進方式

固定目錄以 `AGENTS.md` 保存局部規範。尖括號 `<...>` 代表按需求建立的名稱，方括號 `[...]` 代表可省略的分組。自動生成檔案由建置工具維護。以下列出責任位置，精確白名單由 `architecture.config.mjs` 決定。

```text
src/
  router.tsx
  routeTree.gen.ts                 # 自動生成，禁止手改
  modules/
    <module>/                      # 模組清單由 architecture.config.mjs 的 contexts 定義
      AGENTS.md
      domain/                      # 扁平結構，<module>-<name>.{aggregates|entities|value-objects|policies|specifications|services|factories|repositories|events|exceptions}.ts
      ports/                       # 扁平結構，六邊形進出埠契約 <module>-<name>.ports.ts
      application/                 # 扁平結構，<module>-<name>.{commands|queries|sagas|event-handlers|dtos|mappers|services|validators}.ts
      adapters/                    # 扁平結構，<module>-<name>.{inbound|outbound}.ts
      presentation/                # 扁平結構，<module>-<name>.{components.tsx|hooks.ts|query-options.ts|schemas.ts}
      infrastructure/              # 扁平結構，<module>-<name>.{config|di|migrations}.ts
      tests/                       # 扁平結構，<module>-<name>.{unit|integration|contract}.test.ts
  platform/
    request/context.contract.ts
    session/{principal.server.ts,session.server.ts,store.port.ts}
    authorization/gate.server.ts
    execution/{sequence.*,idempotency.*,outbox.*,rate-limit.*,bot.port.ts}
    audit/{sink.contract.ts,sink.port.ts,record.server.ts}
  interfaces/
    routes/                        # 薄路由與路由局部 -*.tsx / -*.ts 協調輔助
    web/                           # entry.server.ts, http.server.ts, {identity,session,governance,workspace,activity,notifications,provider}.server.ts, login.client.ts, workspace-api.ts, identity-login.ts
    messaging/                     # bot.server.ts, bot-command.server.ts, bot-account.server.ts
    line/
      mini-app/                    # login.client.ts
      webhook/                     # receive.server.ts
    telegram/
      mini-app/                    # login.client.ts
      webhook/                     # receive.server.ts
    shadcn/                        # 唯一共用 UI 基礎元件目錄（shadcn/ui，含 format.ts 顯示格式化）
    i18n/generated/                # 自動生成，禁止手改
    styles/                        # globals.css
  infrastructure/
    config/
    firebase/
    redis/
    line/
    telegram/
    http/
    messaging/
    observability/
  shared/
    primitives/                    # handle.ts, snapshot.ts, values.ts
    kernel/                        # repository-id.ts
tests/
  unit/[<capability>]/
  contracts/[<capability>]/
  integration/[<capability>]/
  oracles/[<capability>]/
  e2e/[<capability>]/
scripts/
tooling/
.github/workflows/
```

### 變更歸屬決策表

| 變更類型 | 起點 | 拆分條件 |
| --- | --- | --- |
| 業務規則 | 由可拒絕操作的 Context 擁有 | 使用同一事實的模型與操作成群後依 `owns` 登錄；僅具獨立決策權時才拆新 Context |
| 新頁面 | `routes/` 薄轉接組合各模組 `presentation/` | 所有單模組畫面與表單皆放 `modules/<module>/presentation/`；跨模組頁面由 `routes/` 透過 slot／callback 與路由局部 `-*.tsx`／`-*.ts` 組合；共用基礎 UI 元件統一置於 `interfaces/shadcn/`（不另建 `interfaces/components/` 或 `interfaces/hooks/`） |
| 新互動入口 | 各通道 `login.client.ts` 與 `receive.server.ts` | 平台差異收在 `interfaces/{web,line,telegram,messaging}/`，不放 React 業務畫面；單模組工作區／治理／推播入口收斂至 `modules/<module>/adapters/<module>-*.inbound.ts`，透過 `ports/*.ports.ts` 解耦 |
| 新技術服務 | `infrastructure/<area>` 持有連線 | 在使用方的 `adapters/*.outbound.ts` 轉換資料，單模組組合放 `modules/<module>/infrastructure/*.di.ts`，跨模組交易由 `interfaces/{web,messaging}/` 已登錄的 `*.server.ts` 組裝 |
| 跨模組型別 | 先放在擁有者的 `ports/<module>-<name>.ports.ts` 或 `domain/<module>-<name>.events.ts` | 確認 `>= 2` 個獨立直接消費方且具相同語意與變更理由才進 `shared/kernel`；`primitives` 不可反向引用 `kernel` |
| 新測試 | 依驗證行為選測試套件 | 同一能力多案例時可加一層能力目錄；禁止測試套件互相匯入 |

> **範例**：顯示訂單金額時，先在 `modules/orders/presentation/orders-summary.components.tsx` 呈現查詢投影，由 `interfaces/routes/` 組合多模組畫面；能否退款由訂單用例重新驗證。新增 Telegram 入口僅轉換輸入與輸出，不複製退款規則。（此例為說明用途，非已啟用模組。）

### 驗證邊界

- `pnpm check`：依序執行 `build`、`typecheck`、`lint`、`format:check`、`check:architecture`、`test`（unit / general contracts / oracles）與 `analyze:knip`。
- `pnpm check:architecture`：執行檔案白名單與相依圖（含 `ARCHITECTURE.md` 同步核對）、Oxlint 架構規則，以及 Node 測試（`tests/contracts/architecture.test.mjs`、`tests/contracts/matrix.test.mjs`）。
- `pnpm firebase:exec 'pnpm test:integration'`：在 Firebase Emulator（`demo-web-app`）驗證持久化與交易。
- `pnpm test:e2e`：以 Playwright 驗證瀏覽器公開行為。
- `scripts/`、`tooling/`、`.github/workflows/` 各有 `AGENTS.md` 局部指引；檔案白名單與相依圖針對 `src/` 與 `tests/`。

## 平台請求與信任邊界

伺服器內部的 `authorizeRequest` 接收四項可信輸入：請求 ID、已驗證且已綁定內部使用者的 Session 快照、伺服器時間，以及業務所有者提供的判定函式。外部輸入不得直接提供這四項值。`VerifiedSession` 僅為 TypeScript 型別，無法證明資料來源；伺服器只接受經供應商驗證流程建立的身分及 Firestore 中的 Session。

1. `session`：採用毫秒時間，有效區間為 `[issuedAt, expiresAt)`（含簽發時間、不含到期時間）。無效、已撤銷或缺失的快照不得觸發業務判定。
2. `request`：僅攜帶請求 ID 與最少內部身分，逐次建立並凍結（`Object.freeze`），避免共用可變狀態。
3. `authorization`：僅在業務判定明確回傳 `true` 時放行；拒絕時回傳 `null`，例外向上傳遞。
4. **寫入重查**：所有寫入用例須於交易內重新檢查可能變動的資格；請求當下的許可不得取代寫入交易內的判定。
5. `execution`：提供跨 Context 共用的交易序號（`sequence.*` → `counters`，已接線）、Bot 執行狀態 Port（`bot.port.ts` → `botReceipts`、`botGroups`，已接線）、交易內事件箱（`outbox.*` → `outboxEvents`，已接線至 `workspace`/`bot` 主交易並獨立路由 `activity.issue.notify`、`activity.issue.achieve`、`activity.discussion.notify` 與渠道推播）、精確整數滑動視窗限流（`rate-limit.*` → `rateLimits`，已接線至 `/api/identity` login/register/bind/logout、LINE/Telegram Webhook 與 flush 端點），以及冪等防重送（`idempotency.*` → `idempotencyReceipts`，已實作與測試，待前端送出 `requestKey` 契約時接入）。
6. `audit`：只寫、不可竄改的交易內稽核匯入介面（`sink.contract.ts` / `sink.port.ts` / `record.server.ts` → `auditLogs`，以 `tx.create` 確保只增不改，強制阻擋憑證／個資／座標鍵名）；已接線至 `governance.server.ts`（帳號狀態、取消連結、撤銷工作階段、組織／儲存庫／企業治理異動、貢獻幣發行與 Workforce 寫入操作）。

### Platform 相依規則

| 來源 | 可使用的 Platform 能力 |
| --- | --- |
| Module `domain`、`ports`、`application/*.dtos.ts`、`shared` | 不可引用 |
| Module `application`、`adapters`、`presentation`、`infrastructure`、一般介面、瀏覽器組裝 | 僅以 `import type` 匯入公開 `*.contract.ts`；純呈現元件不可引用 |
| `infrastructure` | 僅以 `import type` 匯入 `*.port.ts` |
| `interfaces/{web,messaging,line,telegram}/*.server.ts` | 於 `architecture.config.mjs` 的 `serverScopes` 登錄各自允許組裝的 `*.server.ts` 實作與用例；無全域服務定位器 |
| `platform` 各能力 | 本區、`shared`、及 `architecture.config.mjs` 登錄允許的其他能力契約；不得依賴外部套件、業務模組或技術實作 |

- 契約不引用 Port 或實作；Port 不引用實作。
- 新增平台能力須先證明跨入口或跨用例需求，再同步加入相依宣告、局部 `AGENTS.md`、合法案例與拒絕反例。
- 設定、日誌、SDK 維持既有 `infrastructure` 位置，避免為每個技術服務複製平台包裝層。

## 現有執行路徑

匿名首頁渲染不依賴 Firebase。伺服器操作首次呼叫 `getServices()`（透過 `src/infrastructure/firebase/runtime.server.ts`）才讀取設定並建立具名 Admin App。同一程序重用 Auth 與 Firestore；更換環境或專案須重啟程序。初始化日誌僅記錄時間、層級與事件，初始化成功不代表已取得雲端存取權限。

| 位置 | 責任 |
| --- | --- |
| `src/interfaces/routes` | 薄路由轉接（參數解析、載入資料、掛載 `-shell.tsx`、以 slot／callback 組合多模組 `presentation/`） |
| `src/infrastructure/firebase/runtime.server.ts` | 延遲初始化 Firebase Admin 與 `firebaseTransaction`，供已登錄伺服器入口以單一交易組裝依賴 |
| `src/interfaces/web/{governance,workspace,activity,notifications,identity}.server.ts` | 驗證工作階段與請求主體，委派各模組用例／`adapters/*-inbound.ts`，並組裝跨模組聚合與通知扇出 |
| `src/infrastructure` | 設定、日誌與供應商連線；業務集合名稱與領域映射由使用它的 Context 管理 |

## 領域識別與持久化重建

- `Identity` 擁有帳號識別（UUID v4）；`Organization` 與 `Enterprise` 各自擁有不可改名的正規化自然鍵（小寫代號）。`Identity` 的 `@handle` 與 `Organization` 的登入代號共用 `handles` 唯一命名空間，防止路由與提及衝突（保留字定義於 `src/shared/primitives/handle.ts`）。相同字串不代表相同領域型別。
- `Collaboration` 簽發 `RepositoryId`（定義於 `src/shared/kernel/repository-id.ts`），`Attendance`、`Issues`、`Discussions` 以此識別目標儲存庫，授權仍統一由 `Collaboration` 判定。舊紀錄缺少識別時以 `legacy:` 加既有唯一鍵補值；未來若開放改名，須先固定原識別。
- 讀取端由 `adapters/outbound` 透過 `shared/primitives/snapshot.ts` 驗證文件鍵、欄位與值物件，再交由聚合及政策判斷；**損壞的紀錄不得視為不存在**。
- 授權對象與可見性在領域中使用可區辨聯集（discriminated union），僅由 adapter 轉換儲存格式；讀取投影不充當寫入授權。

AI 用量由 Firebase 的 ai-usage.server.ts 獨占 aiReservations 與 aiUsage。Web 提供計價與預算；日、月額度與收據同交易更新。供應商未確認用量時保留預扣，已結算收據不得再次扣款。

## 查詢與交易邊界

- Web、LINE 與 Telegram 共用授權查詢和每次交易獨立的活動暫存。通道只處理身分來源、群組綁定和回覆；提交前將活動寫入同一交易的 Outbox。
- Governance 依模組契約檢查輸入。`interfaces/web/operations.server.ts` 於單一 Firestore 交易內組裝 `finance`、`attendance`、`compensation` 與 `payroll`，跨模組工作台 View Model 與傳輸契約集中於 `interfaces/web/workspace-contract.ts`。出勤資料只由 Attendance Adapter 還原。
- Query 不匯入 Command。Repository 摘要在授權後從同一交易取得計數，無專案存取權時省略該欄。My Work 保留授權篩選後的完整搜尋與 facets。
- Profile Stars、通知偏好、收件匣與已讀回執歸各自的 Presentation。Routes 注入傳輸函式並協調跨模組快取。

## Context 邊界與交易

### 1. Identity (`src/modules/identity`)

- **擁有事實與集合**：`accounts`（`Account` 聚合根，UUID v4 `AccountId`）、`identities`（唯一索引）、`handles`（個人與組織共用，僅 Identity 可讀寫）、`proofs`（外部交換收據）、`links`（短效跨裝置綁定碼）。公開查詢契約：`identity/channel-binding.ports`、`identity/directory.ports`。Platform 的 `SessionStore` 於 `sessions` 僅存憑證雜湊指向的快照。
- **核心規則與交易**：
  - 外部身分以 `(provider, issuer, subject)` 完整比較（`issuer` 為 Firebase 專案、LINE Login Channel 或 Telegram Bot ID）。不同來源即使顯示名稱或信箱相同亦不自動合併；經入口驗證後，身分尚無擁有者時，交換指令的 login 與 register 都會建帳。bind 必須指定有效操作者。各通道仍須通過自身驗證。
  - Server Composition 在同一 Firestore 交易內讀取資格、寫入索引與聚合、消耗證明、輪替 Session。重送同一證明失敗；新的有效證明可登入同一帳號；停權阻止讀取與綁定。
  - 綁定碼僅由未綁定來源取得；領取者須具 5 分鐘內簽發的有效 Session；2 分鐘內成功使用一次即刪除。登出僅刪除當前 Session。
  - 解除綁定要求 5 分鐘內簽發的本人 Session，禁止移除最後一種登入方式，並同步刪除唯一索引與本人所有 Session。
  - 停權與恢復僅供可信伺服器操作（`changeStatus`），切換狀態時清除所有 Session。
  - Bot 僅驗證發言者外部身分執行單次請求，不建立瀏覽器 Session。
- **驗證**：`tests/oracles/identity.test.ts`、`tests/integration/identity.test.ts`、`tests/integration/login.test.ts`、`tests/e2e/identity.spec.ts`。

### 2. Organization (`src/modules/organization`)

- **擁有事實與集合**：`organizations`、`memberships`、`invitations`，以及組織文件下的 `teams` 與 `teamMemberships`。消費：`identity/directory.ports`；公開查詢契約：`organization/access.ports`。
- **成員與邀請**：
  - 不可變小寫代號識別組織。Composition 於同一交易解析 Session、查核 Identity 有效帳號並注入受邀者資格查詢。
  - 建立組織時透過 Identity Directory 預留名稱，同一交易寫入組織與第一名 Owner；僅 Owner 可邀請、改角色與移除成員。
  - 角色變更僅在 Owner 數量變動時更新組織，拒絕最後一名 Owner 降級或退出；帳號停權不自動移轉所有權。
  - 成員與邀請皆以 `(org, accountId)` 為鍵，每組保留最新邀請（重送有效邀請沿用識別，重新邀請另發識別）。僅受邀者於 7 天內可接受或拒絕；重複接受不改寫角色；移出成員後重送舊邀請不恢復資格。每次加入簽發新成員資格版本（`membershipRevision`），變更角色保留原版本。清單每頁 25 筆。
- **組織內的團隊**：
  - `teams` 以正規化團隊代號為鍵，僅保存單一父代號（空字串為頂層）。Owner 建立或移動團隊時沿目的父鏈讀取，拒絕不存在父節點、自指與間接循環。刪除須確認無直屬子團隊且無直接成員。
  - `teamMemberships` 以 `(teamSlug, accountId)` 為鍵，僅存直接 `member` 或 `maintainer`。一般成員資格向祖先推導（直接角色優先），維護權不繼承且僅 Owner 可任免。移出組織時於同筆交易清除該帳號於此組織的所有直接團隊資格，重新加入不復原。直接名冊每頁 25 人。
- **驗證**：`tests/oracles/organization.test.ts`、`tests/oracles/team.test.ts`、`tests/integration/governance.test.ts`、`tests/integration/team.test.ts`、`tests/e2e/identity.spec.ts`。

### 3. Enterprise (`src/modules/enterprise`)

- **擁有事實與集合**：`enterprises`、`affiliations`、以及企業文件下的 `teams`、`seats`。消費：`organization/access.ports`、`identity/directory.ports`；公開查詢契約：`enterprise/scope.ports`。
- **核心規則與交易**：
  - 以組織代號為歸屬文件鍵，每個組織至多一筆申請中或有效歸屬關係。組織 Owner 提出申請，企業 Owner 核准指定版本時重查申請者帳號與組織角色；任一方 Owner 可撤回或解除關係。
  - 企業 Owner 管理企業團隊，不自動成為組織 Owner 或取得任何儲存庫權限。
  - 企業團隊成員綁定來源組織的歸屬版本與成員資格版本，任一失效即停止授權（採邏輯失效，無背景清除）。既有無版本成員沿用原始標記，重新加入取得新版本。
- **驗證**：`tests/oracles/enterprise.test.ts`、`tests/integration/enterprise.test.ts`、`tests/e2e/repository.spec.ts`。

### 4. Collaboration (`src/modules/collaboration`)

- **擁有事實與集合**：`repositories`、`repositoryGrants`。消費：`organization/access.ports`、`enterprise/scope.ports`、`identity/directory.ports`；公開查詢契約：`collaboration/repository-access.ports`。
- **核心規則與交易**：
  - 禁止使用客戶端提供的角色。`(ownerKind, ownerId, normalizedName)` 組成唯一鍵；建立時簽發 UUID `RepositoryId`。
  - 新儲存庫預設 `private`；個人儲存庫僅能為 `private`。個人本人及當前組織 Owner 管理其所屬儲存庫。外部協作者由組織儲存庫直接授權且當下非組織成員即時推導，不另建重複身分記錄。
  - 每個對象每庫一筆授權；直接帳號、同組織有效團隊（含父團隊繼承，維護者無額外管理權）、與綁定目的組織歸屬版本的企業團隊授權合併取最高等級。`internal` 僅在儲存庫記錄的歸屬版本與現行版本一致時，賦予同企業組織成員讀取權。
  - 移除組織成員或刪除團隊前先讀取該組織相關授權，治理命令成功後於同筆交易撤銷；重新加入或重建同名團隊不恢復舊授權。跨組織與個人儲存庫授權保留。
- **驗證**：`tests/oracles/repository.test.ts`、`tests/integration/repository.test.ts`、`tests/e2e/repository.spec.ts`。

### 5. Finance、Attendance、Compensation 與 Payroll（自原 `operations` 拆分）

原 `src/modules/operations` 已移除，並依單一決策所有權拆分為四個獨立 Bounded Contexts（保留既有 `operations*` Firestore Collection 名稱、文件 ID、`settlement-${attendanceId}` 交易識別與索引，不進行資料搬移）：

- **Finance (`src/modules/finance`)**：
  - **擁有事實與集合**：`operationsWallets`、`operationsTransactions`（唯一寫入者：`adapters/finance-wallet.outbound.ts`）。消費：無。對外契約：`finance/transfer.ports`。詳見 `src/modules/finance/SPEC.md`。
  - **核心規則**：`Contribution` 為單一非負整數最小單位資產；發行（`issue`）僅限可信伺服器入口 `issueContribution` 比對 `WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID`。企業／組織預算採資金保留型配置，所有交易不可變且具 `transactionId` 冪等防重放。
  - **驗證**：`tests/unit/wallet.test.ts`、`tests/oracles/budget.test.ts`、`tests/integration/wallet.test.ts`。
- **Attendance (`src/modules/attendance`)**：
  - **擁有事實與集合**：`operationsAttendances`、`operationsActiveAttendances`、`operationsAttendanceLocationPolicies`、`operationsAttendanceLocationEvidence`（唯一寫入者：`adapters/attendance-record.outbound.ts`）。消費：無。對外契約：`attendance/settlement-source.ports`。詳見 `src/modules/attendance/SPEC.md`。
  - **核心規則**：每個帳號同時至多一筆進行中出勤，保存連續儲存庫工時段並綁定 `membershipRevision`；支援 `unrestricted`、`location_required`、`geofence_required` 定位驗證與證據紀錄。
  - **驗證**：`tests/unit/attendance-location.test.ts`、`tests/integration/attendance.test.ts`。
- **Compensation (`src/modules/compensation`)**：
  - **擁有事實與集合**：`operationsCompensations`（唯一寫入者：`adapters/compensation-record.outbound.ts`）、`operationsSalaryPolicies`、`operationsSalaryBands`（`adapters/compensation-salary-band.outbound.ts`）、`operationsSalaryBandVersions`（`adapters/compensation-salary-band-version.outbound.ts`）。消費：`organization/access.ports`、`workforce/grade.ports`。對外契約：`compensation/rate.ports`。詳見 `src/modules/compensation/SPEC.md`。
  - **核心規則**：薪資帶滿足 `0 <= minimum <= midpoint <= maximum`，版本提案須獨立核准並檢查 `baseVersionId`；個人薪酬須落於現行薪資帶並綁定 `membershipRevision` 與獨立核准。保留既有 `salaryBandOperation` 唯讀／管理相容入口。
  - **驗證**：`tests/unit/salary-band.test.ts`、`tests/unit/compensation.test.ts`、`tests/oracles/workforce.test.ts`。
- **Payroll (`src/modules/payroll`)**：
  - **擁有事實與集合**：`operationsSettlements`（唯一寫入者：`adapters/payroll-settlement.outbound.ts`）。消費：`attendance/settlement-source.ports`、`compensation/rate.ports`、`finance/transfer.ports`。詳見 `src/modules/payroll/SPEC.md`。
  - **核心規則**：僅接受已完成出勤且區間內具單一核准薪酬，以 `BigInt` 向下取整計算應付金額；經獨立核准後於同一 Firestore 交易透過 `FinanceTransferPort` 以 `settlement-${attendanceId}` 執行轉帳與結算付款更新。
  - **驗證**：`tests/unit/settlement-flow.test.ts`、`tests/unit/compensation.test.ts`、`tests/e2e/workforce.spec.ts`。
- **Documents (`src/modules/documents`)**：
  - **擁有事實與集合**：`documents`、`documentRevisions`（唯一寫入者：`adapters/documents-document.outbound.ts`）。消費：`organization/access.ports`、`identity/directory.ports`。詳見 `src/modules/documents/SPEC.md`。
  - **核心規則**：僅支援 `Organization` 歸屬範圍；建立文件原子建立主文件與不可變 `v1` 修訂；修改須提供 `expectedVersion`，衝突回傳結構化 `{ kind: 'conflict', currentVersion }` 且不寫入；每次成功更新建立新版本（`<documentId>_<version>`，嚴格 create-only）並同步快照標題與 Markdown 內文；寫入成功同步記錄 `document.create` / `document.update` 組織稽核紀錄。所有讀寫（含歷史版本查詢）於交易內重驗組織權限與跨組織隔離。
  - **驗證**：`tests/unit/documents.test.ts`、`tests/contracts/documents.test.ts`、`tests/integration/documents.test.ts`。

### 6. Issues (`src/modules/issues`)

- **擁有事實與集合**：`issues`（鍵 `repositoryId + '_' + number`）、`issueComments`、`milestones`、`issueSublinks`、`issueDependencies`。消費：`collaboration/repository-access.ports`、`identity/directory.ports`；公開查詢契約：`issues/issue-access.ports`；公開事件：`issues/issue-activity.events`。
- **核心規則與交易**：
  - 擁有儲存庫範圍的單調遞增編號議題（`#1, #2, #3`）、留言、里程碑、指派人、子議題與依賴關係；編號經 `platform/execution/sequence.contract` 交易分配（scope `repo:<repositoryId>:issue`），永不重用。
  - 所有讀寫皆於同一交易透過 `collaboration/repository-access.ports` 授權：具讀取權即可列表、檢視與留言；建立、編輯、管理里程碑／關聯與變更狀態（`open` / `closed`，原因 `completed` / `not_planned`）需寫入或管理權。
  - 標題 1–200 字元、正文上限 8,000 字元、正規化標籤至多 10 個。
- **驗證**：`tests/oracles/issues.test.ts`。

### 7. Discussions (`src/modules/discussions`)

- **擁有事實與集合**：`discussions`（鍵 `repositoryId + '_' + number`）、`discussionComments`。消費：`collaboration/repository-access.ports`、`identity/directory.ports`；公開事件：`discussions/discussion-activity.events`。
- **核心規則與交易**：
  - 擁有儲存庫範圍的單調遞增編號討論（`#1, #2, #3`）、分類（`general` / `qna` / `ideas` / `announcements`）、鎖定狀態、Q&A 最佳解答（`answerCommentId`）與回覆；編號經 `platform/execution/sequence.contract` 交易分配（scope `repo:<repositoryId>:discussion`），永不重用。
  - 所有讀寫皆於同一交易透過 `collaboration/repository-access.ports` 授權：`announcements` 分類建立／編輯、鎖定／解鎖與版主管理需寫入或管理權；鎖定後僅具管理／寫入權者可回覆；編輯討論限作者或具寫入／管理權者；Q&A 最佳解答僅適用於 `qna` 分類且須指向本討論的既有回覆。
- **驗證**：`tests/oracles/discussions.test.ts`。

### 8. Project (`src/modules/project`)

- **擁有事實與集合**：`projects`（鍵 `ownerKind + ':' + ownerId + ':' + number`）、`projectItems`、`projectFields`。消費：`organization/access.ports`、`issues/issue-access.ports`、`collaboration/repository-access.ports`、`identity/directory.ports`。
- **核心規則與交易**：
  - 擁有擁有者範圍（個人或組織）的單調遞增編號規劃專案（`#1, #2, #3`）、自訂欄位（`text` / `number` / `date` / `single_select` / `iteration`）與追蹤項目（`draft` 草稿或 `issue` 關聯議題，狀態 `todo` / `in_progress` / `done`）；編號經 `platform/execution/sequence.contract` 交易分配（scope `owner:<kind>:<ownerId>:project`），永不重用。
  - 個人專案限本人存取；組織專案透過 `organization/access.ports` 驗證有效組織成員資格。
  - **雙重授權防洩漏**：關聯儲存庫議題於加入及檢視時，均透過 `issues/issue-access.ports` 以當前行為人即時重驗該儲存庫讀權；若檢視者無權讀取該儲存庫，項目內容強制遮罩（`redacted: true`）且不洩漏標題或參照。
- **驗證**：`tests/oracles/projects.test.ts`。

### 9. Notifications (`src/modules/notifications`)

- **擁有事實與集合**：`notifications`（鍵 `${recipientId}_${threadKind}_${repositoryId}_${threadNumber}`）、`notificationSubscriptions`、`notificationPreferences`。消費：`issues/issue-activity.events`、`discussions/discussion-activity.events`、`collaboration/repository-access.ports`、`identity/channel-binding.ports`、`identity/directory.ports`。
- **核心規則與交易**：
  - 每個 `(recipientId, threadKind, repositoryId, threadNumber)` 合併為單一收件匣通知；相同 `sourceEventId` 重送為冪等無操作。
  - 收件匣讀取、未讀數與活動扇出皆透過 `collaboration/repository-access.ports` 即時重驗儲存庫讀權，避免撤權私人庫資訊外洩；外部通道（LINE / Telegram）透過 `identity/channel-binding.ports` 查核綁定並經 `platform/execution/outbox.contract` 寫入 `outboxEvents`。
- **驗證**：`tests/oracles/notifications.test.ts`。

### Workforce 組織人力編制

Workforce 獨占職系 `workforceFamilies`、職等 `operationsJobGrades`、職位及任職的寫入權。沿用職等鍵與識別，移除 Compensation 的建等命令。職位可各自引用一個同組織職系及職等。指派時保存兩個識別。組織頁按生效模式與任職分類組合當期核准帶，限 Owner 取得金額。一般成員可看組織分類及公開任職現況。Owner 於表格行內編輯職位、職系與職等，原版本檢查、更新回執及稽核共用交易。更名與排序不改薪資帶識別或核准版本。

[完整規格](src/modules/workforce/SPEC.md) 記錄組織職位、任職有效期間、企業資格、匯報與分階段驗收。已啟用組織職位與即時主職。企業任職與匯報仍為草案。組織與企業保有治理權；職位不授予任何系統角色。既有 Workforce Workspace 持續組合出勤、薪酬及結算。

## 新增業務與目錄治理

### 新增 Context 流程

1. 在 `architecture.config.mjs` 的 `contexts` 以 kebab-case 登錄 `purpose`、`owns`、`decides`、`consumes`，並於同一變更提供首個實際用例與 `src/modules/<module>/AGENTS.md`。
2. `owns`（權威事實）與 `decides`（可拒絕命令）皆全庫唯一；所有模組的 `domain/`、`ports/`、`application/`、`adapters/`、`presentation/`、`infrastructure/`、`tests/` 維持扁平結構（不可建子目錄）並以 `<module>-` 為檔名前綴。
3. `consumes` 僅能直接引用提供方的 `ports/<provider>-<name>.ports.ts` 或 `domain/<provider>-<name>.events.ts`（禁止跨模組引用 `*.dtos.ts`）。契約依賴圖必須無環。
4. `decides` 登錄的 `<slug>` 對應 `application/<module>-<slug>.commands.ts` 與 `domain/<module>-<slug>.policies.ts`（各自至多一份）。登錄不授予資料庫權限，命令執行時須重新驗證資格。

```js
// architecture.config.mjs 登錄範例（未啟用）
orders: {
  purpose: '接受訂單',
  owns: ['order'],
  decides: ['place-order'],
  consumes: ['catalog/item.ports', 'catalog/price-changed.events'],
}
```

### Infrastructure 登錄

基礎設施的目錄、執行環境（`.server.ts` / `.client.ts`）與相依關係由 `architecture.config.mjs` 的 `infrastructure` 登錄控制。技術區僅可引用本區與 `uses` 列出的區域；跨供應商協作由已登錄的 `interfaces/{web,messaging,line,telegram}/*.server.ts` 注入，避免服務彼此初始化。

| 目錄 | 責任 | 執行環境 |
| --- | --- | --- |
| `config` | 環境設定與驗證（入口 `env.server.ts`、`identity.server.ts`） | server-only（已實作） |
| `firebase` | Firebase Admin / Web 連線、`runtime.server.ts`、`identity.server.ts`、Session、序號、Bot、Audit / Idempotency / Outbox / RateLimit / Storage 儲存 | server / client（已實作；uses `config`、`observability`；禁止 `admin.client.ts`） |
| `observability` | 結構化日誌（入口 `logging.server.ts`，目前僅記錄啟動事件） | server / client（已實作） |
| `redis` | 快取與限流連線 | server-only（預留，僅 `AGENTS.md`，尚無 `.ts` 實作） |
| `line` | LINE Bot、推播與 LIFF | server / client（已實作；uses `http`） |
| `telegram` | Telegram Bot、推播與 Mini App 橋接 | server / client（已實作；uses `http`） |
| `http` | 通用傳輸、逾時與取消 | server / client（預留，僅 `AGENTS.md`，尚無 `.ts` 實作） |
| `messaging` | 佇列傳遞與重試機制 | server-only（預留，僅 `AGENTS.md`，尚無 `.ts` 實作；uses `http`） |

### 前端、間接相依與動態載入限制

- **前端邊界**：UI 介面層中**僅有 `interfaces/routes/`** 可直接引用 `src/modules/`（僅保留薄路由轉接，透過 slot／callback 與路由局部 `-*.tsx`／`-*.ts` 組合多個模組的 `presentation/` 與 `*.dtos.ts`）；所有單模組頁面與表單畫面一律收斂至 `modules/<module>/presentation/`；共用 UI 基礎元件統一由 `interfaces/shadcn/` 提供（`shadcn/utils.ts` 為專屬輔助檔，不另建 `interfaces/components/` 或 `interfaces/hooks/`），`interfaces/routes/` 以外皆禁止直接或間接抵達 `modules/*/presentation/`。`modules/<module>/presentation/` 彼此完全禁止互引，僅允許引用本模組的 `presentation/`、本模組 `application/*.dtos.ts`（禁止 `domain/*.events.ts`）、`interfaces/shadcn/`、`platform` 型別契約與 `shared/`，嚴禁直接或間接抵達其他模組、`domain/`、`application/`（`dtos` 除外）、`adapters/`、`infrastructure/` 或任何 `.server.` 檔案，且層內維持單向依賴（`schemas` ← `query-options` ← `hooks` ← `components`）。畫面依投影呈現可用操作，不自行推導角色權限。
- **Shared 門檻**：`src/shared/` 每個檔案須至少有 2 個獨立直接消費方（同一模組或同一技術層多檔僅計 1 次），且相依路徑不可離開 `shared/`。
- **瀏覽器隔離**：`interfaces/{web,line/mini-app,telegram/mini-app}/*.client.ts`、`modules/*/presentation/`、`interfaces/shadcn/` 與 `interfaces` 中的 client 模組不可直接或經中介抵達任何 `.server.ts`。
- **跨模組契約**：`modules/A` 僅可引用已登錄 `consumes` 的 `modules/B` `*.ports.ts` 與 `*.events.ts`；消費者在內部轉換外部契約，禁止在自己的 `*.ports.ts`、`*.dtos.ts` 或 `*.events.ts` 轉匯其他模組的契約。
- **動態載入與服務綁定**：手寫 TypeScript 禁止計算式模組路徑、`require` 與 `import.meta.glob`；需要延遲載入時以靜態鍵映射字面匯入（例如 `{ details: () => import('./details') }`）。`interfaces/{web,messaging,line,telegram}/*.server.ts` 依 `architecture.config.mjs` 的 `serverScopes` 採具名靜態匯入與具名函式宣告提供操作，Oxlint 追蹤 `getServices()` 綁定（含別名），禁止轉匯、預設匯出或直接回傳服務／SDK 實例。
- **治理驗證**：`pnpm check:architecture` 依序執行檔案白名單、dependency-cruiser、`ARCHITECTURE.md` 同步核對、Oracle Oxlint 及暫存目錄隔離正反例與變異測試。

### 薪資矩陣（已啟用）

[職務分類與任職事實](src/modules/workforce/SPEC.md) 由 Workforce 提供。[矩陣、版本與個人費率](src/modules/compensation/SPEC.md#salary-matrix) 由 Compensation 決定。Compensation 經 workforce/grade.ports 取得主職、職位與分類。人力編制內的矩陣支援職等制及職系 × 職等制。模式切換須獨立核准，個人核薪按有效任職與模式精確取帶。Workforce 不依賴 Compensation。Payroll 僅依已核准個人費率結算。

<a id="seven-scopes"></a>

## 七個層級的功能分配與授權

目前 19 個正式模組。此處描述產品視角。程式相依仍以 architecture.config.mjs 為準。下表「現」表示已有領域能力或契約，畫面另見導覽表。「擬」一律未啟用。「—」表示沒有獨立責任，不能據此推導授權。每列括號內是該業務事實的權威模組，欄位指出所有者、參與方式或投影。表格不授予任何人操作權。

帳號是行為主體，可同時加入多個組織，也可獨立擁有個人庫。企業透過隸屬關係治理組織，組織可獨立營運。兩種團隊集合人員，兩種庫承載工作。團隊與組織庫透過授權形成多對多關係。企業團隊可跨組織，組織團隊的父子關係留在同一組織。移除一條授權不會搬移庫、解散團隊或移除其他有效授權。

### 身分、資源與治理

| 能力（權威模組） | 用戶 | 企業 | 組織 | 企業團隊 | 組織團隊 | 個人庫 | 組織庫 |
|---|---|---|---|---|---|---|---|
| 帳號與登入綁定（identity） | 現 本人管理 | — | — | — | — | — | — |
| 隸屬（enterprise） | 現 依角色操作 | 現 核准及撤回 | 現 申請及撤回 | 現 席位資格來源 | — | — | 現 企業來源驗證 |
| 企業治理（enterprise） | 現 Owner 或席位 | 現 管理共同擁有者與團隊 | 現 提供來源會籍 | 現 有效席位 | — | — | — |
| 會籍與邀請（organization） | 現 接受邀請 | — | 現 治理 | 現 引用會籍 | 現 配置成員與階層 | — | 現 會籍授權來源 |
| 庫與權限（collaboration） | 現 擁有個人庫 | 現 政策及可見清單 | 現 擁有組織庫 | 現 可獲明授 | 現 可獲明授或繼承 | 現 私有、直接協作 | 現 依操作合併能力 |
| 稽核（原操作模組與入口） | 現 行為人 | 現 本級紀錄 | 現 本級紀錄 | 現 操作對象 | 現 操作對象 | — | 現 操作對象 |

### 人力、薪酬與財務

| 能力（權威模組） | 用戶 | 企業 | 組織 | 企業團隊 | 組織團隊 | 個人庫 | 組織庫 |
|---|---|---|---|---|---|---|---|
| 職系與職等（workforce） | 擬 查看適用分類 | 擬 標準範本 | 現 組織分類、擬 職涯軌道 | — | — | — | — |
| 職位、職稱與任職（workforce） | 擬 任職與歷史 | 擬 集團編制 | 現 即時主職、擬 兼任 | 擬 配置 | 現 配置 | 擬 授權展示 | 擬 授權展示 |
| 薪資帶（compensation） | — | 擬 對照範本 | 現 職等及職系矩陣 | — | — | — | — |
| 個人費率（compensation） | 現 計酬對象 | — | 現 提案及獨立核准 | — | — | — | — |
| 出勤與定位（attendance） | 現 打卡及轉場 | 擬 彙總 | 現 管理出勤 | 擬 授權彙總 | 擬 授權彙總 | — | 現 工作區段及定位政策的對象 |
| 薪資結算（payroll） | 現 收款對象 | 擬 彙總 | 現 結算與付款 | — | — | — | 擬 成本歸屬 |
| 錢包與移轉（finance） | 現 帳號錢包 | 現 企業錢包 | 現 組織錢包 | — | — | — | — |
| 預算（finance） | — | 現 配置企業團隊 | 現 配置團隊或庫 | 現 預算對象 | 現 預算對象 | — | 現 預算對象 |

平台發行人與平台錢包另受 Finance 約束，不是第八個產品入口。預算額度不授予提款或發行權。企業若需為集團職位計薪，規劃由明確的總部組織承擔，企業職稱不能替代該組織的成員資格。

### 工作、內容與互動

| 能力（權威模組） | 用戶 | 企業 | 組織 | 企業團隊 | 組織團隊 | 個人庫 | 組織庫 |
|---|---|---|---|---|---|---|---|
| 文件與版本（documents） | 現 依組織權限讀寫 | 擬 制度文件 | 現 擁有與版本寫入 | 擬 引用 | 擬 引用 | 擬 個人文件 | 擬 引用 |
| 知識治理（候選需求） | 擬 收藏 | 擬 標準 | 擬 策展 | 擬 參與 | 擬 參與 | 擬 來源 | 擬 來源 |
| 議題、里程碑（issues） | 現 參與 | 擬 彙總 | 擬 彙總 | 現 依庫權參與 | 現 依庫權參與 | 現 庫內管理 | 現 庫內管理 |
| 討論與問答（discussions） | 現 參與 | 擬 彙總 | 擬 彙總 | 現 依庫權參與 | 現 依庫權參與 | 現 庫內管理 | 現 庫內管理 |
| 跨庫規劃（project） | 現 個人專案 | 擬 組合視圖 | 現 組織專案 | 擬 協作視圖 | 擬 協作視圖 | 現 來源與入口 | 現 來源與入口 |
| 工作流程（automation） | 現 依權操作 | 擬 共用政策 | 擬 集中管理 | 現 庫權來源 | 現 庫權來源 | 現 庫內執行 | 現 庫內執行 |
| 通知（notifications） | 現 收件匣、訂閱與偏好 | — | — | — | — | 現 事件來源 | 現 事件來源 |
| 個人工作（my-work） | 現 唯讀彙總 | — | — | — | — | 現 來源 | 現 來源 |
| 追蹤（social） | 現 帳號關係 | — | — | — | — | — | — |
| 成就（achievements） | 現 徽章及進度 | — | — | — | — | 現 議題事件來源 | 現 議題事件來源 |
| 助理（ai） | 現 草稿與對話 | 擬 治理政策 | 擬 使用政策 | 擬 團隊情境 | 擬 團隊情境 | 擬 擴充庫情境 | 擬 擴充庫情境 |

文件現行僅組織 Owner 寫入，版本衝突由 Documents 判斷，沒有獨立發布核准流程。知識治理尚無獨立寫入模型。AI 預覽需沿用來源授權，草稿不持有來源或執行權。

### 授權關係與撤銷

1. 入口從可信工作階段取得帳號，解析資源固定 ID、目前擁有者及操作。名稱、前端選中的團隊和職稱都不構成授權。用例在交易內重驗會變動的事實，未知操作拒絕。
2. 企業 Owner 不自動成為組織 Owner。組織同時最多一筆待決或有效隸屬。組織 Owner 申請，企業 Owner 核准對應版本，雙方均可撤回。企業席位依來源組織隸屬與會籍版本生效，退組再加入不能復活舊席位。
3. 個人庫由帳號管理，私有且只支援直接 Read、Write 協作者。組織庫由 Collaboration 按操作組合基本權限、全庫角色、直接授權、有效組織團隊及上層繼承、企業團隊授權，再套用限制。Maintainer 不自動取得庫管理權。外部協作者沒有組織基本權限。
4. 企業團隊授權另驗目的組織的隸屬版本。internal 來源只提供符合條件的讀取，重新隸屬不可沿用舊版本。撤權後重算其他合法來源。庫移轉後重新解析所有者，舊自動化授權須重新核准。
5. 資源可見只是前提。Workflow Grant、薪酬核准、發薪及轉帳由各自模組決定。個人專案只供本人，組織專案驗有效會籍，連結議題另驗來源庫。通知、搜尋、引用、AI 和彙總不能擴大讀取範圍。
6. 規劃中的企業報表與團隊視圖需明確用途、來源授權及欄位限制。先過濾再計數，避免透過小群體推算個人薪資或位置。切換身分或撤權須清除不可再見的資料。沒有合適的授權契約時不開放入口。

### 七種導覽視角

現況對照 [路由目錄](src/interfaces/routes) 與模組畫面。下表列入口及頁內區塊，實際顯示取決於後端回傳能力。擬議項不建立空頁。

| 視角 | 現有入口及內容 | 規劃增量 |
|---|---|---|
| 用戶 | 首頁、個人頁、個人庫與專案、追蹤、通知、AI、帳號及安全設定 | 集中查看本人錢包、任職、出勤與薪酬，逐組織切換 |
| 企業 | /enterprises/$enterprise 的庫、組織、團隊、Owners、政策、稽核 | 人員與職位、制度範本、跨組織專案與報表 |
| 組織 | /$owner 的庫、專案、成員、團隊、人力編制、文件、出勤、薪酬、結算、設定與稽核 | 組織圖、財務及自動化總覽 |
| 企業團隊 | 企業頁的團隊及席位管理 | 來源組織、職位、授權資源及跨組織工作 |
| 組織團隊 | /orgs/$org/teams/$team 的團隊詳情及成員 | 職位、授權庫、工作及配置預算的整合視圖 |
| 個人庫 | /$owner/$repo 的概覽、議題、標籤、里程碑、討論、專案、Actions，直接協作管理 | 個人文件，維持與企業營運隔離 |
| 組織庫 | 共用庫路由與工作分頁，按組織權限管理協作者及團隊 | 工作區段、預算、成本及文件引用 |

規劃的導覽依序選擇主體、資源、操作。從團隊進入庫時顯示真正的庫擁有者。從庫進入專案時保留返回路徑，專案詳情仍走 /users/$owner/projects/$number 或 /orgs/$org/projects/$number。深連結與畫面按鈕執行相同授權。區分已授權但無資料、已撤權與未啟用，不能以隱藏導覽取代後端檢查。

### 跨層驗收與演進

- 同一成員加入兩個團隊，兩隊都可讀同一庫。撤回第一隊後仍能透過第二隊讀，撤回最後來源後拒絕。測試另含企業席位失效、目的組織重新隸屬以及個人庫隔離。
- 同一組織的工程師在甲庫 5 小時、乙庫 3 小時，核准時薪 500 Contribution。現有 Attendance 保存連續兩段，Payroll 依單一適用費率結算 4,000，Finance 付款一次。未來成本投影分列 2,500 和 1,500，分攤總額須與結算一致，不能重複扣款或暴露個人費率。
- 集團修改範本後，組織須明確採用並核准新版本。任職變更不調薪。兩項均為[薪資矩陣規格](src/modules/compensation/SPEC.md#salary-matrix)的驗收情境。
- 新功能逐項記錄資料所有者、決策者、生效範圍、參與者、工作資源與可見投影。各模組只接受合法組合。先重用既有契約和授權查詢，不建立通用 Scope 引擎、七套 CRUD、成本模組或額外持久化副本。

## 五種責任如何落在同一流程

| 工作 | 事實所有者 | 操作決策 | 持久化責任 | 投影 | 授權依據 |
| --- | --- | --- | --- | --- | --- |
| 結算 | Attendance 工時、Compensation 費率 | Payroll 是否結算 | Payroll Adapter 保存快照 | 營運頁面 | 組織資格與獨立核准 |
| 發薪 | Payroll 應付款、Finance 餘額 | Payroll 受理，Finance 決定移轉 | 各自 Adapter 共用交易 | 付款結果 | 當前付款權與錢包政策 |
| 專案連結 | Issues 的議題、Project 的規劃 | Project 連結，Issues 確認讀取 | Project 保存連結 | 專案頁 | 專案資格及來源庫權限 |

這是分析同一用例的五個角度，不需建立五套服務。跨域契約只能傳遞其用途所需的事實。
