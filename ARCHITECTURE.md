# 架構與責任

本專案採**模組化單體（Modular Monolith）**架構。先以一條可驗證的使用流程決定模組與交易邊界，避免預建空目錄。讀寫用例可共用 Firestore，僅在需要不同查詢模型時才拆分投影。

> **AI Agent 速查原則**：路徑白名單、Context 登錄（`owns` / `decides` / `consumes`）與層級授權以 `architecture.config.mjs` 為唯一機器真相；各目錄細節規則見對應 `AGENTS.md`。

## 五區責任

| 區域 | 路徑 | 責任 | 放置範例 |
| --- | --- | --- | --- |
| `modules` | `src/modules/<module>/` | 有權拒絕業務狀態轉換的業務模組（含領域、Ports、用例、轉接器、專屬前端呈現、單模組 DI/設定與測試） | 停權、組織資格、儲存庫授權、議題編號、資產交易 |
| `platform` | `src/platform/<capability>/` | 跨入口共用且不依賴供應商的執行機制 | 將已驗證的工作階段轉為本次請求的執行主體、單調遞增序號 |
| `interfaces` | `src/interfaces/` | 薄路由轉接、多模組畫面組合、通用版面、應用入口與執行期接線（Web、Messaging、Webhook 與各通道 client adapter） | TanStack 薄路由、共用 `AppShell`、伺服器交易注入、跨模組聚合與事件扇出 |
| `infrastructure` | `src/infrastructure/<area>/` | 外部技術、設定驗證與供應商連線 | Firebase Admin、LINE SDK、Telegram Bot、結構化日誌 |
| `shared` | `src/shared/{primitives,kernel}/` | 穩定且有 `>= 2` 個獨立直接使用者的純概念 | `RepositoryId`、正規化 `@handle`、基礎值驗證 |

## 可信伺服器組裝

- 單模組業務用例由 application / inbound adapter 擁有，DI 由 module infrastructure 負責。
- Web HTTP 與 LINE、Telegram Webhook 負責傳輸；Messaging 共用指令解析與執行協調。
- 跨模組用例在登錄的可信入口組裝，私有交易函式維持既有原子性；禁止全域服務容器。
- `architecture.config.mjs` 的 `trustedServerPattern` 與 `serverScopes` 定義入口及精確依賴；新增依賴須同步契約正反例。
- Firebase runtime 延遲初始化；Platform 負責 Session、RequestContext 與授權機制，瀏覽器不得抵達伺服器實作。

## 多入口應用流程

Web、LINE MINI App、Telegram Mini App 共用首頁、治理面板、工作區與登入操作。Messaging Bot（LINE / Telegram）支援 1:1 私訊（註冊、`/me`、議題、討論、專案）與群組 `@Bot` 指令（槽位綁定與議題/討論/專案操作；註冊、個人狀態與非公開詳情限 1:1 私訊）。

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
- 用例透過 outbound port 或型別契約使用外部與平台能力，由可信伺服器組裝邊界注入實作。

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
    P --> F["Platform Authorization 凍結 RequestContext"]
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
    interfaces -.-> shared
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
| presentation | presentation、dtos、platform、shared、shadcn | react、react-dom、@tanstack/react-router、@tanstack/react-start、@tanstack/react-query、@tanstack/react-form |
| moduleInfra | moduleInfra、domain、application、ports、dtos、inputAdapter、outputAdapter、infrastructure、platform、shared | 無 |
| infrastructure | infrastructure、platform、shared | firebase、@firebase、firebase-admin、@vercel/oidc、google-auth-library、@upstash/redis、@line、grammy、@grammyjs、@upstash/qstash、@opentelemetry |
| wiring | wiring、application、domain、dtos、ports、inputAdapter、outputAdapter、moduleInfra、infrastructure、platform、shared | 無 |
| shared | shared | 無 |
| shadcn | shadcn | react、react-dom、@base-ui/react、class-variance-authority、cn、lucide-react、shadcn |
| interfaces | interfaces、wiring、presentation、dtos、platform、shared、shadcn | react、react-dom、@tanstack/react-router、@tanstack/react-start |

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
    <module>/                      # 依 contexts 登錄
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
    storage/{blob.contract.ts,blob.port.ts,policy.server.ts}
    tenancy/                       # 預留，僅規範
  interfaces/
    shadcn/                       # 唯一共用 UI primitives
    routes/
    web/                          # HTTP、登入、治理、工作區、通知執行
      {entry,http,identity,session,provider,governance,workspace,notifications}.server.ts
      login.client.ts
      workspace-api.ts
    messaging/{bot,bot-account,bot-command}.server.ts
    line/{mini-app,webhook}/
    telegram/{mini-app,webhook}/
    i18n/generated/              # 自動生成，禁止手改
    styles/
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
tooling/oracle-lint/
.github/workflows/
```

### 變更歸屬決策表

| 變更類型 | 起點 | 拆分條件 |
| --- | --- | --- |
| 業務規則 | 由可拒絕操作的 Context 擁有 | 使用同一事實的模型與操作成群後依 `owns` 登錄；僅具獨立決策權時才拆新 Context |
| 新頁面 | `routes/` 薄轉接組合各模組 `presentation/` | 所有單模組畫面與表單皆放 `modules/<module>/presentation/`；跨模組頁面由 `routes/` 以 slot／callback 組合；跨模組通用版面或 hook 放在 route-local 輔助檔 |
| 新互動入口 | channel-specific `login.client.ts` adapters 直接接線瀏覽器 SDK | 平台差異收在技術介面，通道入口不放 React 業務畫面；單模組工作區／治理／推播入口收斂至 `modules/<module>/adapters/<module>-*.inbound.ts`，透過 `ports/*.ports.ts` 解耦 |
| 新技術服務 | `infrastructure/<area>` 持有連線 | 在使用方的 `adapters/*.outbound.ts` 轉換資料，單模組組合放 `modules/<module>/infrastructure/*.di.ts`，跨模組交易由明確的可信組裝邊界維持原子性 |
| 跨模組型別 | 先放在擁有者的 `ports/<module>-<name>.ports.ts` 或 `domain/<module>-<name>.events.ts` | 確認 `>= 2` 個獨立直接消費方且具相同語意與變更理由才進 `shared/kernel`；`primitives` 不可反向引用 `kernel` |
| 新測試 | 依驗證行為選測試套件 | 同一能力多案例時可加一層能力目錄；禁止測試套件互相匯入 |

> **範例**：顯示訂單金額時，先在 `modules/orders/presentation/orders-summary.components.tsx` 呈現查詢投影，由 `interfaces/routes/` 組合多模組畫面；能否退款由訂單用例重新驗證。新增 Telegram 入口僅轉換輸入與輸出，不複製退款規則。（此例為說明用途，非已啟用模組。）

### 驗證邊界

- `pnpm check`：依序執行 `build`、`typecheck`、`lint`、`format:check`、`check:architecture`、`test`（unit / general contracts / oracles）與 `analyze:knip`。
- `pnpm check:architecture`：執行檔案白名單與相依圖（含 `ARCHITECTURE.md` 同步核對）、Oracle ESLint（`tooling/oracle-lint`），以及 Node 測試（`tests/contracts/architecture.test.mjs`、`tests/contracts/matrix.test.mjs`）。
- `pnpm firebase:exec 'pnpm test:integration'`：在 Firebase Emulator（`demo-web-app`）驗證持久化與交易。
- `pnpm test:e2e`：以 Playwright 驗證瀏覽器公開行為。
- `scripts/`、`tooling/`、`.github/workflows/` 各有 `AGENTS.md` 局部指引；檔案白名單與相依圖針對 `src/` 與 `tests/`。

## 平台請求與信任邊界

伺服器內部的 `authorizeRequest` 接收四項可信輸入：請求 ID、已驗證且已綁定內部使用者的 Session 快照、伺服器時間，以及業務所有者提供的判定函式。外部輸入不得直接提供這四項值。`VerifiedSession` 僅為 TypeScript 型別，無法證明資料來源；伺服器只接受經供應商驗證流程建立的身分及 Firestore 中的 Session。

1. `session`：採用毫秒時間，有效區間為 `[issuedAt, expiresAt)`（含簽發時間、不含到期時間）。無效、已撤銷或缺失的快照不得觸發業務判定。
2. `request`：僅攜帶請求 ID 與最少內部身分，逐次建立並凍結（`Object.freeze`），避免共用可變狀態。
3. `authorization`：僅在業務判定明確回傳 `true` 時放行；拒絕時回傳 `null`，例外向上傳遞。
4. **寫入重查**：所有寫入用例須於交易內重新檢查可能變動的資格；請求當下的許可不得取代寫入交易內的判定。
5. `execution`：提供跨 Context 共用的交易序號（`sequence.*` → `counters`）、Bot 執行狀態 Port（`bot.port.ts` → `botReceipts`、`botGroups`）、冪等防重送（`idempotency.*` → `idempotencyReceipts`）、交易內事件箱（`outbox.*` → `outboxEvents`）與精確整數滑動視窗限流（`rate-limit.*` → `rateLimits`）。
6. `audit`：只寫、不可竄改的交易內稽核匯入介面（`sink.contract.ts` / `sink.port.ts` / `record.server.ts` → `auditLogs`，以 `tx.create` 確保只增不改，強制阻擋憑證／個資／座標鍵名）；查詢與權限仍由業務 Context 擁有。
7. `storage`：受控檔案／附件契約、Port 與安全政策（`blob.contract.ts` / `blob.port.ts` / `policy.server.ts` → Firebase Storage），強制防路徑穿越鍵名、安全 MIME 白名單、SHA-256 完整性、已驗證主體與短效簽名授權（`<= 15 分鐘`）。
8. `tenancy`：預留區，等待產品定義隔離單位，目前僅保留責任規範。

### Platform 相依規則

| 來源 | 可使用的 Platform 能力 |
| --- | --- |
| Module `domain`、`ports`、`application/*.dtos.ts`、`shared` | 不可引用 |
| Module `application`、`adapters`、`presentation`、`infrastructure`、一般介面、瀏覽器組裝 | 僅以 `import type` 匯入公開 `*.contract.ts`；純呈現元件及共用 `hooks` 不可引用 |
| `infrastructure` | 僅以 `import type` 匯入 `*.port.ts` |
| 登錄的可信 Server 入口 | 依用例白名單組裝 Platform 實作與模組；一般介面不可取得技術 runtime |
| `platform` 各能力 | 本區、`shared`、及 `architecture.config.mjs` 登錄允許的其他能力契約；不得依賴外部套件、業務模組或技術實作 |

- 契約不引用 Port 或實作；Port 不引用實作。
- 新增平台能力須先證明跨入口或跨用例需求，再同步加入相依宣告、局部 `AGENTS.md`、合法案例與拒絕反例。
- 設定、日誌、SDK 維持既有 `infrastructure` 位置，避免為每個技術服務複製平台包裝層。

## 現有執行路徑

匿名首頁渲染不依賴 Firebase。伺服器操作首次呼叫 Firebase Infrastructure runtime 才讀取設定並建立具名 Admin App。同一程序重用 Auth 與 Firestore；更換環境或專案須重啟程序。初始化日誌僅記錄時間、層級與事件，初始化成功不代表已取得雲端存取權限。

| 位置 | 責任 |
| --- | --- |
| `src/interfaces/routes` | 薄路由轉接（參數解析、載入資料、掛載 `PageLayout`、以 slot／callback 組合多模組 `presentation/`） |
| `src/infrastructure/firebase/runtime.server.ts` | 延遲初始化與交易執行；僅可信組裝方可引用 |
| `src/interfaces/web/{identity,session,provider,governance,notifications}.server.ts` | 登入、Session 注入、治理與通知執行 |
| `src/interfaces/messaging/{bot,bot-account,bot-command}.server.ts` | 共用 Bot 指令解析、帳號與交易協調 |
| `src/interfaces/web/workspace.server.ts` | 驗證工作階段與請求主體、建立 `UserDirectoryPort` 並委派單模組 `adapters/*-workspace.inbound.ts`、組裝跨模組聚合（`home` / `owner`）與提交後通知扇出 |
| `src/infrastructure` | 設定、日誌與供應商連線；業務集合名稱與領域映射由使用它的 Context 管理 |

## 領域識別與持久化重建

- `Identity` 擁有帳號識別（UUID v4）；`Organization` 與 `Enterprise` 各自擁有不可改名的正規化自然鍵（小寫代號）。`Identity` 的 `@handle` 與 `Organization` 的登入代號共用 `handles` 唯一命名空間，防止路由與提及衝突（保留字定義於 `src/shared/primitives/handle.ts`）。相同字串不代表相同領域型別。
- `Collaboration` 簽發 `RepositoryId`（定義於 `src/shared/kernel/repository-id.ts`），`Issues`、`Discussions` 以此識別目標儲存庫，授權仍統一由 `Collaboration` 判定。舊紀錄缺少識別時以 `legacy:` 加既有唯一鍵補值；未來若開放改名，須先固定原識別。
- 讀取端由 `adapters/*.outbound.ts` 透過 `shared/primitives/snapshot.ts` 驗證文件鍵、欄位與值物件，再交由聚合及政策判斷；**損壞的紀錄不得視為不存在**。
- 授權對象與可見性在領域中使用可區辨聯集（discriminated union），僅由 adapter 轉換儲存格式；讀取投影不充當寫入授權。

## Context 邊界與交易

模組登錄以 `architecture.config.mjs` 的 `contexts` 為唯一來源。各模組的資料所有權、業務不變量、交易與驗證由 `src/modules/<module>/AGENTS.md` 維護；需要持續演進的領域規格按需建立 `SPEC.md`。跨模組交易只在可信組裝邊界協調。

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

基礎設施的目錄、執行環境（`.server.ts` / `.client.ts`）與相依關係由 `architecture.config.mjs` 的 `infrastructure` 登錄控制。技術區僅可引用本區與 `uses` 列出的區域；跨供應商協作由可信組裝邊界注入，避免服務彼此初始化。

| 目錄 | 責任 | 執行環境 |
| --- | --- | --- |
| `config` | 環境設定與驗證（入口 `env.server.ts`、`identity.server.ts`） | server-only |
| `firebase` | Firebase Admin / Web 連線、Session、序號與 Bot 儲存 | server / client（禁止 `admin.client.ts`） |
| `observability` | 結構化日誌與追蹤（入口 `logging.server.ts`） | server / client |
| `redis` | 快取與限流連線 | server-only |
| `line` | LINE Bot 與 LIFF | server / client（uses `http`） |
| `telegram` | Telegram Bot 與 Mini App 橋接 | server / client（uses `http`） |
| `http` | 通用傳輸、逾時與取消 | server / client |
| `messaging` | 佇列傳遞與重試機制 | server-only（uses `http`） |

### 前端、間接相依與動態載入限制

- **前端邊界**：UI 介面層中**僅有 `interfaces/routes/`** 可直接引用 `src/modules/`（僅保留薄路由轉接，透過 slot／callback 組合多個模組的 `presentation/` 與 `*.dtos.ts`）；所有單模組頁面與表單畫面一律收斂至 `modules/<module>/presentation/`；一般通道介面（不含登錄的可信 Server 入口）、`interfaces/routes/-*` 禁止直接引用 `src/modules/`，且 `interfaces/routes/` 以外皆禁止直接或間接抵達 `modules/*/presentation/`（`interfaces/components/`、`interfaces/hooks/`、`interfaces/features/` 與 `src/composition/` 已廢除）。`modules/<module>/presentation/` 彼此完全禁止互引，僅允許引用本模組的 `presentation/`、`interfaces/shadcn/` 共用 UI primitives、本模組 `application/*.dtos.ts`（禁止 `domain/*.events.ts`）、`platform` 型別契約與 `shared/`，嚴禁直接或間接抵達其他模組、`domain/`、`application/`（`dtos` 除外）、`adapters/`、`infrastructure/` 或任何 `.server.` 檔案，且層內維持單向依賴（`schemas` ← `query-options` ← `hooks` ← `components`）。路由輔助檔 `routes/-*.tsx` 與 `routes/-*.ts` 僅接受呈現資料或回呼。畫面依投影呈現可用操作，不自行推導角色權限。
- **Shared 門檻**：`src/shared/` 每個檔案須至少有 2 個獨立直接消費方（同一模組或同一技術層多檔僅計 1 次），且相依路徑不可離開 `shared/`。
- **瀏覽器隔離**：各通道 `*.client.ts`、`modules/*/presentation/` 與 `interfaces` 中的 client 模組不可直接或經中介抵達任何 `.server.ts`。
- **跨模組契約**：`modules/A` 僅可引用已登錄 `consumes` 的 `modules/B` `*.ports.ts` 與 `*.events.ts`；消費者在內部轉換外部契約，禁止在自己的 `*.ports.ts`、`*.dtos.ts` 或 `*.events.ts` 轉匯其他模組的契約。
- **動態載入與服務綁定**：手寫 TypeScript 禁止計算式模組路徑、`require` 與 `import.meta.glob`；需要延遲載入時以靜態鍵映射字面匯入（例如 `{ details: () => import('./details') }`）。登錄的可信 Server 入口僅以具名靜態匯入與具名函式宣告提供操作，ESLint 追蹤 `getServices()` 綁定（含別名），禁止轉匯、預設匯出或直接回傳服務／SDK 實例。
- **治理驗證**：`pnpm check:architecture` 依序執行檔案白名單、dependency-cruiser、`ARCHITECTURE.md` 同步核對、Oracle ESLint 及暫存目錄隔離正反例與變異測試。

- **UI 元件強制規則**：共用 UI primitives 唯一來源為 `src/interfaces/shadcn/`。路由及模組呈現層禁止直接使用原生 button、input、select、textarea、dialog；語意化 HTML 版面仍允許。由架構檢查的 AST 規則強制執行。

- **Responsive App Shell**：根路由只掛載一次 `AppShell`（`interfaces/routes/-shell.tsx`），行動端底部導航與桌面側欄共用路由目的地；`PageLayout` 僅負責頁面路徑、載入與錯誤狀態。LINE、Telegram 與 Web 共用佈局，不重複初始化通道 SDK。
