# 架構與責任

採模組化單體。先以一條可驗證的使用流程決定模組與交易邊界，避免預建空目錄。
讀寫用例可以共用 Firestore。需要不同查詢模型時才拆分。

## 六區責任

| 區域 | 由誰負責 | 放置範例 |
| --- | --- | --- |
| contexts | 有權拒絕業務狀態轉換的所有者 | 停權、組織資格、退款政策 |
| platform | 跨入口共用且不依賴供應商的執行機制 | 將已驗證的工作階段轉為本次請求的執行主體 |
| interfaces | 接收輸入、轉換傳輸格式與呈現結果 | Web 路由、表單、訊息入口 |
| infrastructure | 外部技術與連線 | Firebase Admin、LINE SDK、記錄輸出 |
| composition | 依執行環境組裝服務與用例 | 伺服器把資格判定函式交給授權閘門 |
| shared | 穩定且有多個直接使用者的純概念 | 無供應商依賴的通用值 |

## 多入口應用流程

Web、LINE MINI App、Telegram Mini App 共用首頁和登入操作。Bot 私訊只提供 /me 帳號狀態。
下圖描述一般受保護操作的目標流程。註冊與登入先驗證外部身分，尚未登入時不需要現有 Session。

```mermaid
flowchart TD
    W["Web"] --> I["Interfaces 轉換輸入"]
    L["LINE MINI App"] --> I
    T["Telegram Mini App"] --> I
    B["Messaging Bot"] --> I
    I --> C["Server Composition 公開操作"]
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

寫入可直接回傳操作結果。只有查詢需要不同模型時才建立獨立投影。
用例透過 outbound port 使用外部能力，由組裝端注入實作。

## 身分與授權流程

實線代表已實作的程式路徑。正式入口仍需設定供應商與 HTTPS 網域。
下圖分開描述首次交換、恢復本人資料與 Bot 單次請求。

```mermaid
flowchart TD
    A["Google、LINE 或 Telegram"] --> V["驗證外部身分"]
    V --> B["Identity 查核綁定與帳號資格"]
    B -->|允許| S["交易內簽發 Session"]
    S --> H["HttpOnly Cookie"]
    H -->|讀取本人資料| C["載入快照並呼叫 authorizeRequest"]
    W["Bot 私訊"] --> T["驗證 Webhook 與行為人"]
    T --> Q["查詢已綁定帳號狀態"]
    C --> P["Platform · resolvePrincipal"]
    P --> F["Composition 凍結 RequestContext"]
    F --> G{"Platform · isAuthorized 有主體嗎？"}
    G -->|無| N["回傳 null"]
    G -->|有| D{"注入的 decide 回傳 true？"}
    D -->|是| Y["回傳 RequestContext"]
    D -->|否| N
```

圖中假設請求 ID 有效。空白 ID 會拋錯。本人查詢在授權回呼內重讀帳號狀態。
閘門不匯入業務模組。新增身分時，交易內另驗證近期工作階段與帳號所有權。

## 六區原始碼相依方向

箭頭由匯入方指向被匯入方。實線是目前手寫 src 的跨區匯入，虛線是允許但尚未使用的方向。
圖只列跨區關係，個別檔案仍受下方相依規則及執行環境限制。

<!-- architecture:begin -->

```mermaid
flowchart TD
    composition --> contexts
    composition --> infrastructure
    composition --> platform
    composition -.-> shared
    contexts --> infrastructure
    contexts -.-> platform
    contexts --> shared
    infrastructure --> platform
    infrastructure -.-> shared
    interfaces --> composition
    interfaces -.-> contexts
    interfaces -.-> platform
    interfaces -.-> shared
    platform -.-> shared
```

### 直接相依矩陣

每列是匯入方。未列出的目標預設拒絕，列出的方向仍受契約、執行環境及個別能力限制。

| 責任層 | 可引用的內部層 | 可引用的外部套件或範圍 |
| --- | --- | --- |
| platform | platform、shared | 無 |
| domain | domain、shared | 無 |
| application | application、domain、contracts、inbound、outbound、platform、shared | 無 |
| contracts | contracts、shared | 無 |
| inbound | inbound、contracts、shared | 無 |
| outbound | outbound、domain、contracts、shared | 無 |
| inputAdapter | inputAdapter、inbound、application、contracts、platform、shared | 無 |
| outputAdapter | outputAdapter、outbound、domain、contracts、infrastructure、platform、shared | 無 |
| infrastructure | infrastructure、platform、shared | firebase、@firebase、firebase-admin、@vercel/oidc、google-auth-library、@upstash/redis、@line、grammy、@grammyjs、@upstash/qstash、@opentelemetry |
| composition | composition、application、domain、contracts、inbound、outbound、inputAdapter、outputAdapter、infrastructure、platform、shared | 無 |
| shared | shared | 無 |
| interfaces | interfaces、contracts、composition、platform、shared | react、react-dom、@tanstack/react-router、@tanstack/react-start |

<!-- architecture:end -->

上圖與表格由 `pnpm architecture:sync` 依政策與手寫來源的相依圖更新。CI 只核對，不改寫。
前兩張流程圖描述執行順序，改動用例時須人工審查其流程與目標狀態。

- 平台公開契約與基礎設施所需的平台 Port 只允許型別匯入。Domain、Shared 不得引用平台。
- 跨 Context 限定已登錄的消費契約。供應商套件仍受區域與伺服器、瀏覽器限制。
- 介面僅由伺服器處理函式與指定的瀏覽器啟動入口組裝操作。組裝層另禁止動態匯入與轉匯。
- 未解析的 src 匯入、未登錄外部套件、Node 內建模組與根目錄工具預設拒絕。
- 矩陣測試在獨立資料夾建立每層的代表檔案，逐對驗證直接、型別、延遲及轉匯相依。
  這是圖層的覆蓋範圍。條件式限制、業務所有權、間接路徑與 AST 另有獨立反例。
- 測試暫時放寬 Domain 與收緊 Application 規則，驗證兩種方向錯誤都能被偵測。

## 責任樹與演進方式

固定目錄以 AGENTS.md 保存局部規範。尖括號代表按需求建立的名稱，方括號代表可省略的分組。
自動生成檔案由建置工具維護。以下列出責任位置，精確白名單由 architecture.config.mjs 決定。

```text
src/
  router.tsx
  routeTree.gen.ts
  contexts/
    <context>/
      AGENTS.md
      domain/
      application/
      contracts/
      ports/
        inbound/
        outbound/
      adapters/
        inbound/
        outbound/
  platform/
    request/context.contract.ts
    session/principal.server.ts
    authorization/gate.server.ts
    tenancy/
    execution/
  interfaces/
    routes/
    app/
      i18n/generated/
      styles/
    features/
      <capability>/
        components/
        hooks/
    components/
      ui/
    hooks/
  composition/
    server/
      root.server.ts
      request.server.ts
    client/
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
    primitives/
    kernel/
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

### 先決定誰需要一起改

| 變更 | 起點 | 何時分開 |
| --- | --- | --- |
| 業務規則 | 由可拒絕操作的 Context 擁有 | 使用同一事實的模型與操作成群後，依 owns 分組。只有獨立決策權才拆 Context |
| 新頁面 | routes 組合 features 下的單一畫面 | 先抽成功能內的 components 或 hooks，有跨功能需求再提到 interfaces 共用區 |
| 新互動入口 | app/bootstrap.client.ts 接入 client 組裝 | 平台差異收在技術介面，入口重用伺服器用例 |
| 新技術服務 | infrastructure 持有連線 | 在使用方的 outbound adapter 轉換資料，由 server 組裝依賴 |
| 跨模組型別 | 先放在擁有者的 contracts | 相同語意與變更理由才可進 kernel。primitives 不得反向引用 kernel |
| 新測試 | 依驗證行為選測試套件 | 同一能力有多個案例時可增加一層能力目錄。禁止互相匯入測試套件 |

例如顯示訂單金額時，先在 features/orders/summary.tsx 呈現查詢投影。
只有該功能使用的列元件放在 features/orders/components/row.tsx。
能否退款由訂單用例重新驗證。新增 Telegram 入口只需轉換輸入與輸出，
不複製退款規則。此例不會啟用訂單模組。

### 驗證邊界

pnpm check 包含路徑、相依圖、治理反例、單元測試、一般契約測試與 Oracle 測試。
架構契約由 Node 單獨執行。整合測試使用模擬器，端對端測試使用 Playwright。
scripts、tooling 及工作流程有局部指引，檔案白名單與相依圖針對 src 與 tests。

## 平台請求與信任邊界

伺服器內部的 authorizeRequest 接收請求 ID、已驗證且已綁定內部使用者的 Session 快照、
伺服器時間及業務所有者提供的判定函式。外部輸入不得直接提供這四項值。
VerifiedSession 是 TypeScript 型別，無法證明資料來源。伺服器只接受由供應商驗證流程建立的身分及 Firestore 中的 Session。

1. session 使用毫秒時間，以簽發時間為含、到期時間為不含的區間。無效、已撤銷或缺失的快照不觸發業務判定。
2. request 只傳遞請求 ID 與最少的內部身分，逐次建立並凍結，避免共用可變狀態。
3. authorization 只接受業務判定明確回傳 true。拒絕時回傳 null，例外向上傳遞。
4. 寫入用例在交易內重新檢查可能變動的資格。請求時的許可不能替代寫入時的判定。

### 相依規則

| 來源 | 可使用的 Platform 能力 |
| --- | --- |
| Context domain、contracts、ports、Shared | 不可引用 |
| Context application、adapters、一般介面、瀏覽器組裝 | 僅以 import type 匯入公開 *.contract.ts。純呈現元件及共用 hooks 不可引用 |
| Infrastructure | 僅以 import type 匯入 *.port.ts |
| Server Composition | 組裝 *.server.ts 實作與用例。介面不可直接引用內部 request.server.ts 或 root.server.ts |
| Platform 各能力 | 本區、Shared、登錄允許的其他能力契約。不得依賴外部套件、業務模組或技術實作 |

契約不引用 Port 或實作，Port 不引用實作。能力登錄與目錄規則共用 architecture.config.mjs。
只有 request 提供目前其他能力所需的共用契約。
tenancy 等待產品定義隔離單位，execution 等待重複出現的執行需求。兩者只有責任規範。
新增能力先證明有跨入口或跨用例需求，再加入相依宣告、局部指引、合法案例與拒絕反例。
設定、日誌、SDK 維持既有位置。避免為每個技術服務複製平台包裝層。

## 現有執行路徑

匿名首頁渲染不依賴 Firebase。伺服器操作首次呼叫 getServices() 才讀取設定並建立具名 Admin App。
同一程序重用 Auth 與 Firestore。更換環境或專案需重啟程序。
初始化日誌只記錄時間、層級與事件。初始化成功不代表已有雲端存取權限。

| 位置 | 責任 |
| --- | --- |
| src/interfaces/routes | 路由、輸入轉換與呈現。透過伺服器處理函式呼叫用例 |
| src/composition/server/root.server.ts | 組裝伺服器依賴。在同一交易中注入帳號與 Session 儲存實作 |
| src/infrastructure | 設定、日誌與供應商連線。集合名稱與業務映射由使用它的 Context 管理 |

## 領域識別與持久化重建

Identity 擁有帳號識別，Organization 與 Enterprise 各自擁有不可改名的自然鍵。相同字串不代表相同領域型別。
Collaboration 簽發 RepositoryId，Operations 以此識別使用中的儲存庫。兩者共用識別格式，授權仍由 Collaboration 判斷。
舊紀錄缺少識別時以原有 owner 與 name 重建 legacy 參照，未來若開放改名，須先固定該識別。

讀取端由 outbound adapter 驗證文件鍵、欄位與值物件，再交由聚合及政策判斷。損壞的紀錄不得視為不存在。
授權對象與可見性在領域中使用可區辨聯集，只有 adapter 轉換儲存格式。讀取投影不充當寫入授權。

## Identity 邊界與交易

Account 是聚合根，AccountId 使用 UUID v4。IdentityBinding 在帳號內以 ExternalIdentity 識別。
外部身分以 provider、issuer、subject 完整比較。issuer 表示 Firebase 專案、LINE Login Channel 或 Telegram Bot ID。
不同來源即使顯示名稱或信箱相同也不自動合併。僅本人明確註冊時建立帳號。

- Identity 擁有 accounts、identities 唯一索引、proofs 交換紀錄和 links 短效綁定碼。
- Platform 使用 SessionStore。Firebase 實作只在 sessions 儲存憑證雜湊所指向的快照。
- Server Composition 在同一 Firestore 交易中讀取資格、寫入索引與聚合、消耗證明、輪替 Session。
  重送同一證明失敗。新的有效證明可登入同一帳號。停權會阻止讀取及綁定。
- 綁定碼只能由尚未綁定的來源取得。領取者需要五分鐘內簽發的有效 Session。
  兩分鐘內成功使用一次即刪除。登出刪除當前 Session。其他裝置各自登入。
- 解除綁定要求五分鐘內簽發的本人 Session，禁止移除最後一種登入方式。解除時同步刪除唯一索引與本人所有 Session。停權與恢復只供可信伺服器操作，切換狀態時清除所有 Session。
- Bot 僅讀取本人狀態，不建立瀏覽器 Session。其他業務操作仍需由其所有者授權。

## Organization 邊界與交易

組織擁有 organizations、memberships、invitations。不可變的小寫代號識別組織。
Composition 在同一筆交易內解析 Session、檢查 Identity 的有效帳號並注入受邀者資格查詢。
Organization 決定誰能邀請、改變角色與移除成員。建立時原子寫入第一名 Owner。
角色變更只在 Owner 數量改變時更新組織，拒絕最後一名 Owner 降級或退出。
Owner 數量代表角色筆數，帳號停權不會移轉所有權。

成員及邀請各以組織與帳號為鍵。每組保留最新邀請，重送有效邀請沿用識別，
重新邀請另發識別。只有受邀者能在七天內接受或拒絕。重複接受不改寫角色，
移除成員後重送舊邀請不恢復資格。清單依文件鍵每頁 25 筆。
驗證見 tests/oracles/organization.test.ts 與 tests/integration/governance.test.ts。

### 組織內的團隊

Organization 擁有 Team 與 Team Membership，沿用本人 Session 與同一筆 Firestore 交易。
每個組織文件下的 teams 以正規化團隊代號為鍵，只保存一個父代號，空字串代表頂層。
建立或移動由 Owner 執行。交易沿目的父鏈讀取，拒絕不存在的父節點、自指與間接循環。
刪除必須同時確認無直屬子團隊和直接成員。子團隊由父代號反查。

teamMemberships 以團隊代號與帳號 ID 為鍵，只保存直接 member 或 maintainer。
一般成員資格向祖先推導，直接角色優先。維護權不繼承，只有 Owner 可任免維護者。
Owner 保留管理權，因此空團隊與無維護者團隊皆合法。新增與升任需有效組織成員。
移出組織時在同一交易清除該帳號在此組織的所有直接資格，重新加入不復原。
開啟團隊清單讀取該組織的團隊節點與本人的直接資格，直接名冊每頁 25 人。
驗證見 tests/oracles/team.test.ts、tests/integration/team.test.ts 與 tests/e2e/identity.spec.ts。

## Enterprise 邊界與交易

Enterprise 擁有 enterprises、affiliations 與企業下的 teams、seats。
組織代號作為歸屬文件鍵，最多一筆申請中或有效關係。組織 Owner 提出申請，
企業 Owner 核准指定版本時重查申請者的帳號與組織角色。任一方 Owner 可解除關係。
企業 Owner 管理企業團隊，不自動成為組織 Owner 或取得任何儲存庫權限。

Enterprise 透過 Organization 的 access.query 取得組織角色和資格版本。
企業團隊成員綁定來源組織的歸屬版本及成員版本，任一失效即停止授權。
既有無版本成員沿用原始資格標記，重新加入取得新版本。
Collaboration 透過 Enterprise 的 scope.query 取得目前歸屬與有效企業團隊。
Internal 僅在儲存庫記錄的歸屬版本與現行版本相同時，賦予同企業組織成員讀取權。
企業團隊授權綁定目的組織歸屬版本，與直接和組織團隊授權取最高權限。
版本不符的舊資料不再參與授權，採邏輯失效，未做背景清除。
驗證見 tests/oracles/enterprise.test.ts、tests/integration/enterprise.test.ts、tests/e2e/repository.spec.ts。

## Collaboration 邊界與交易

Collaboration 擁有 repositories 與 repositoryGrants，Organization 透過 access.query
提供組織角色、團隊存在性及本人有效團隊。Composition 在同一筆交易內注入查詢與帳號資格。
禁止使用客戶端提供的角色。Owner 類型、帳號 ID 或組織代號與正規化名稱組成唯一鍵。
新儲存庫預設私人。個人儲存庫只能是私人。個人本人及當前組織 Owner 管理其擁有的儲存庫。
外部協作者是組織儲存庫的直接協作者且當下沒有組織資格，不建立重複身分記錄。

每個對象每庫一筆授權。直接帳號與同組織有效團隊分別授權，取最高等級。
父團隊授權適用子團隊成員，維護者無額外管理權。讀寫單庫以文件鍵批次查核授權。
移除組織成員或刪除團隊前先讀取該組織相關授權，治理命令成功後在同筆交易內撤銷。
重新加入或重建同名團隊不恢復舊授權。跨組織與個人儲存庫的授權保留。
驗證見 tests/oracles/repository.test.ts、tests/integration/repository.test.ts 和 tests/e2e/repository.spec.ts。

## 新增業務時

在 src/contexts 下依業務決策權建立 Context。以同一交易必須維護的規則決定聚合。
domain 只依賴本領域及純 shared。application 協調用例，透過 ports 取得外部能力。
adapters/outbound 實作持久化與供應商轉換。跨 Context 僅引用 contracts，
由組裝入口接線，不直接寫入其他 Context 的集合。共用型別需具備相同語意和變更理由。

Admin 讀寫前由用例驗證操作資格。不得將原始服務、憑證或例外回傳給用戶端。

## 目錄與相依治理

根目錄的 architecture.config.mjs 定義合法檔案與相依矩陣。
layers 每列依序為路徑前綴、檔名規則及可直接引用的目標層。
新增檔案先找責任歸屬。src 和 tests 的檔案路徑預設拒絕，空目錄不納入 Git 治理。
路由與多語系產物保留框架命名，shadcn 的輔助函式限定在 components/ui/utils.ts。
基礎設施的目錄、執行環境及相依關係由 architecture.config.mjs 的 infrastructure 登錄控制。
根目錄只保留 AGENTS.md。各區必須有自己的 AGENTS.md，實作採用 kebab-case 與
.server.ts 或 .client.ts，按實際需求新增。技術區只可引用本區與 uses 列出的區域。
需要其他供應商能力時由 composition 組裝注入，避免服務彼此初始化。

| 目錄 | 責任 |
| --- | --- |
| config | 環境設定與驗證，入口為 env.server.ts |
| firebase | Firebase 連線，Admin 入口為 admin.server.ts |
| observability | 結構化日誌與追蹤，入口為 logging.server.ts |
| redis | 快取與限流連線 |
| line | LINE Bot 與 LIFF |
| telegram | Bot 與瀏覽器橋接 |
| http | 通用傳輸、逾時與取消 |
| messaging | 佇列傳遞與重試機制 |

新增技術區需同步提供責任規範、可接受相依及拒絕案例。目錄存在不代表服務已啟用。

已啟用的業務邊界以 architecture.config.mjs 的 contexts 登錄為準。新增 Context 時以 kebab-case 識別字登錄，在同一變更提供首個實際用例。
例如訂單模組可以登錄以下內容。

```js
orders: {
  purpose: '接受訂單',
  owns: ['order'],
  decides: ['place-order'],
  consumes: ['catalog/item.query', 'catalog/price-changed.integration-event'],
}
```

owns 是權威事實，decides 是可拒絕的命令。兩者分別全庫唯一。
place-order.command.ts 只能放在該模組 application。所有 Context 的 domain 與 application 僅允許直接放置檔案。
例如 domain/order.aggregate.ts。owns 登記業務事實，不授予子目錄權限。

consumes 是跨界依賴的唯一登錄。上例必須直接引用 catalog/contracts 下的
item.query.contract.ts 與 price-changed.integration-event.ts。
命令和投影分別採用 *.command.contract.ts 與 *.projection.contract.ts。
契約依賴圖必須無環。事件描述已成立事實，投影需標明可接受的延遲。
登錄不會授予資料庫權限，命令執行時須重新驗證資格。
審查者仍須核對資料庫寫入、同義事實及決策是否真正集中。

前端以路由組合功能，各功能不得直接引用其他功能。元件與 hooks 僅接受呈現資料或回呼。
伺服器入口只呼叫組裝好的操作。畫面依投影呈現可用操作，不自行推導角色權限。
Shared 檔案需有兩個獨立直接使用方，同一 Context 或同一技術層的多個檔案只算一次。
共用語意與變更理由由審查確認。

pnpm check:architecture 先檢查檔案路徑，再以 dependency-cruiser 檢查實際匯入，
最後在暫存目錄驗證正反例。型別匯入同樣接受邊界檢查，循環檢查只針對執行期依賴。
pnpm check 與 GitHub Verification 共用這個入口。

## 間接相依與轉匯

路由可以組合多個功能。App 不可引用功能，功能經任何中介抵達另一個功能也會違規。
Shared 的相依路徑不得離開 Shared 進入其他 src 目錄。瀏覽器組裝和介面中的 client 模組
不可經中介抵達 server 檔案。跨 Context 的契約由消費者在內部轉換，禁止從自己的
contracts 直接匯入其他 Context 的契約。

Composition 以具名函式提供操作。ESLint 限制直接轉匯、預設匯出及直接回傳
getServices() 或其成員。別名、包裝物件和執行期動態組裝仍須審查。
相依圖只涵蓋工具可解析的匯入，無法判定兩份實作是否表達相同業務決策。

pnpm check:architecture 在暫存目錄逐一停用 App 直接規則與功能可達性規則，
驗證另一道防線會獨立拒絕違規。另以 Identity 與 Organization 的記憶體範例
驗證公開查詢、資格拒絕與加入結果。這些測試不啟用正式業務或驗證持久化交易。

## 動態載入、服務與決策所有權

pnpm check:architecture 同時執行相依圖、ESLint 語法與綁定檢查、治理反例。
載入時以鍵選擇已列舉的函式，例如 `{ details: () => import('./details') }`。
手寫 TypeScript 禁止計算式模組路徑、require 和 import.meta.glob。
Composition 使用具名靜態匯入。ESLint 追蹤 getServices 的匯入綁定，含別名。
只允許直接呼叫服務方法，結果必須由實作者轉成公開資料。

decides 中的 refund-order 對應 refund-order.command.ts 和 refund-order.policy.ts，
兩者可各自按需建立一次。具名判斷 canRefundOrder 保留給該政策檔。
其他入口讀取權威結果。相同結果的不同命名、內嵌算式與 SDK 方法的回傳內容
無法單靠語法保證，仍須以邊界案例、行為測試與審查確認。

## Operations 資源與交易

Operations 擁有組織範圍內的 Worker、Engagement、Assignment、Asset、Allocation。
Workforce 與 Physical 共用半開期間及配置歷史。WorkAssignment 依工作關係判定資格，AssetAllocation 依設備狀態與排他時段判定。
WorkLocation 管理圍欄，Attendance 保存場次及當時的地點證據。
Account、Membership 與工作關係各自獨立。

組裝端在既有請求交易內提供 organization/access.query 與
collaboration/repository-access.query。只有組織 Owner 能異動資源配置，配置另需同組織
Repository 的寫入或管理權。在配置摘要中，Internal 和其他讀取者只取得時段、類型、狀態與配置識別。
本人指派依組織內的帳號連結查詢，不授予儲存庫資格。

Collaboration 建立儲存庫時簽發 UUID。舊記錄以 legacy: 加既有唯一鍵補值，
編輯後保存。未來實作改名或移轉時必須先固定原識別。配置以此識別關聯，
名稱僅是當時的顯示快照。現階段沒有改名操作。

operations/{org} 下以設備代號或工作關係 ID 分隔日程，配置寫入同時更新
設備或工作關係版本，讓並行異動在同一文件衝突。取消與提前結束只移除日程索引，
保留歷史。自然到期以查詢時間推導。配置 ID 限定在組織內，重送須符合原行為人、
目標、資源、類型與完整期間。直接清單以文件鍵分頁，每頁 25 筆。

### 出勤與移動

Physical 的工作地點由組織 Owner 配置至同組織儲存庫。Workforce 以組織內
Worker 為一致性邊界。登入請求與已驗證私訊共用 attendance 命令。每次轉換
在同一交易更新 duty、追加 changes、保存 receipts。活動區間由前次狀態和
兩個伺服器時間點形成。開始移動同時結束來源場次，抵達重新驗證指派、工作關係、
儲存庫權限與目的地圍欄後建立新場次。取消回到未出勤。簽退使用入場時的地點快照，
允許有效帳號本人在指派失效後結束場次。停權仍由身分層拒絕。
定位僅記錄於成功操作，歷史投影排除座標。正式上線前須確認保存期限與清理程序。

### 五類資源的決策邊界

Operations 透過具名操作讀寫，集合、日程索引與交易映射留在 outbound adapter。
Composition 將授權查詢和寫入綁到同一筆交易。既有配置與出勤沿用原始資料格式。

- Finance 由組織 Owner 建立 Budget，配置還要驗證目的儲存庫可寫。
  預算餘額與 Funding 一同提交，解除只標記時間並返還額度，未結清不可關閉。
- Information 以組織儲存庫穩定 ID 隔離 Document。讀取依有效讀權，建立與發布需寫權，
  封存需管理權。每次發布比對前版號，原子新增不可覆寫的 Revision 並推進版本。
- Intangible 由組織 Owner 管理 License。指派綁定成員資格版本，離開再加入不復活。
  查詢本人權益時驗證登入資格、成員版本、有效期間及終止狀態。停權期間保留席次。
  寫入前檢查已配置的成員版本，剔除失效占用。每張授權至多 100 席以限制交易讀取量。

三類新寫入使用組織、行為人與請求 UUID 辨識重送。相同意圖回傳原識別，
衝突意圖拒絕。收據與狀態同時提交，文件正文只存版本紀錄。清單每頁 25 筆。
