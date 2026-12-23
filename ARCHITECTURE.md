# 架構與責任

採模組化單體。先以一條可驗證的使用流程決定模組與交易邊界，避免預建空目錄。
讀寫用例可以共用 Firestore。需要不同查詢模型時才拆分。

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
      domain/[<fact>]/
      application/[<fact>]/
      contracts/
      ports/
        inbound/
        outbound/
      adapters/
        inbound/
        outbound/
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
    server/root.server.ts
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
| 新平台 | app/bootstrap.client.ts 接入 client 組裝 | 平台差異收在技術介面，入口重用伺服器用例 |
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

## 現有執行路徑

首頁不依賴 Firebase。伺服器操作首次呼叫 getServices() 才讀取設定並建立具名 Admin App。
同一程序重用 Auth 與 Firestore。更換環境或專案需重啟程序。
初始化日誌只記錄時間、層級與事件。初始化成功不代表已有雲端存取權限。

| 位置 | 責任 |
| --- | --- |
| src/interfaces/routes | 路由、輸入轉換與呈現。透過伺服器處理函式呼叫用例 |
| src/composition/server/root.server.ts | 組裝伺服器依賴。未來將具體 Adapter 注入用例 |
| src/infrastructure | 設定、日誌與供應商連線。集合名稱與業務映射由使用它的 Context 管理 |

## 新增業務時

在 src/contexts 下依業務決策權建立 Context。以同一交易必須維護的規則決定聚合。
domain 只依賴本領域及純 shared。application 協調用例，透過 ports 取得外部能力。
adapters/outbound 實作持久化與供應商轉換。跨 Context 僅引用 contracts，
由組裝入口接線，不直接寫入其他 Context 的集合。共用型別需具備相同語意和變更理由。

## 驗證

dependency-cruiser 檢查來源相依方向和循環。Oxlint 限制外部 SDK 匯入。
Vitest 驗證設定與日誌，模擬器整合測試涵蓋管理端操作和匿名讀取拒絕。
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

contexts 初始為空。新增 Context 時以 kebab-case 識別字登錄，在同一變更提供首個實際用例。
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
place-order.command.ts 只能放在該模組 application。domain 和 application 可按已擁有的事實
分群一層，例如 domain/order/order.aggregate.ts。僅在變更原因一致時分群。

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
