# Documents

狀態：已啟用 Bounded Context，提供以 `Organization` 為唯一歸屬範圍的組織文件管理與不可變版本控制最小可用實作。

## 責任範圍

Documents 唯一擁有 `Document`、`DocumentRevision`、`CurrentRevision`（`currentVersion`）與文件內容版本一致性。

- 第一版唯一支援 `Organization` 歸屬範圍；不建立平行帳號、成員或權限模型，一律透過 `organization/access.ports` 與 `identity/directory.ports` 取得權威事實。
- 文件僅保存組織文字／Markdown 資訊，MUST NOT 取代 `finance`、`attendance`、`compensation`、`payroll` 或其他領域的權威業務資料。
- 本版不實作 `knowledge`、CMS、RAG、向量資料庫、全文搜尋、附件、簽章、審批、即時協作、封存／刪除或多重 Scope。

## 資料模型與持久化

| 集合名稱            | 文件 ID 格式              | 說明                                             |
| ------------------- | ------------------------- | ------------------------------------------------ |
| `documents`         | `<documentId>`（UUID v4） | 文件主指標與最新中繼資料                         |
| `documentRevisions` | `<documentId>_<version>`  | 不可變歷史版本快照（嚴格 create-only，禁止覆寫） |

### `Document`

- `id`: UUID v4 字串（不可變）
- `organizationId`: 正規化組織代號（不可變）
- `title`: 當前標題（1–200 字元，與 `currentVersion` 修訂同步）
- `currentVersion`: 正安全整數（`>= 1`，單調遞增）
- `createdByAccountId`、`createdAt`: 建立者與建立時間（不可變）
- `updatedByAccountId`、`updatedAt`: 最新修訂者與更新時間（`updatedAt >= createdAt`）

### `DocumentRevision`

- `documentId`: 所屬文件 ID（不可變）
- `organizationId`: 所屬組織代號（MUST 與主文件一致）
- `version`: 正安全整數（`>= 1`，MUST 與文件鍵後綴一致）
- `title`: 該版本標題快照（1–200 字元）
- `content`: 該版本 Markdown 原始內容（上限 100,000 字元，無 null bytes）
- `authorAccountId`: 該版本作者帳號識別碼
- `createdAt`: 該版本建立時間（毫秒整數）

## 核心規則與授權

- **建立文件（`create`）**：僅當前組織 Owner 可建立；系統 MUST 在同一筆 Firestore 交易內原子建立 `Document`（`currentVersion = 1`）與對應的 `DocumentRevision`（`version = 1`），並寫入 `document.create` 組織稽核紀錄。
- **修改文件（`update`）**：僅當前組織 Owner 可修改；請求 MUST 提供 `expectedVersion`。
  - 寫入交易內 MUST 重新驗證組織 Owner 權限、`document.organizationId === org` 與 `expectedVersion === currentVersion`。
  - 若版本不符，系統 MUST NOT 寫入任何文件或修訂，並 MUST 回傳明確衝突結果 `{ kind: 'conflict', currentVersion }`。
  - 若版本相符，系統 MUST 建立新的不可變 `DocumentRevision`（`version = currentVersion + 1`），並於同一筆交易更新 `Document` 指標與寫入 `document.update` 組織稽核紀錄。
- **讀取與歷史檢視（`list` / `view` / `revisions` / `revision`）**：有效組織成員（包含 Owner）皆可讀取；所有查詢（含歷史版本）MUST 於交易內重新驗證目前組織存取權與 `document.organizationId`、`revision.organizationId` 一致性，防止跨組織存取或透過歷史版本繞過授權。
- **安全呈現**：Markdown 內容 MUST 使用既有安全渲染元件（停用原始 HTML）呈現，不加入富文字編輯器或原始 HTML 注入。
- **損壞失敗封閉（Fail Closed）**：任何快照欄位異常、鍵不符、`organizationId` 不一致或 `currentVersion` 指向不存在修訂時，系統 MUST 直接拋錯，不得視為不存在。

## [七層功能分配](../../../ARCHITECTURE.md#seven-scopes)

組織文件由 Owner 建立與改版。團隊或庫引用仍屬規劃，引用者必須另驗原文件及版本讀權。庫協作者不得經連結取得組織文件。

## 版本並行 · 驗收界線

DOC-01 新建從 v1 開始。兩個寫入者以同版為基礎時只能新增一份下一版。歷史版不提供原地編輯。

[設計取捨](DESIGN.md)

## 操作介面

歷史版本唯讀。版本衝突保留草稿，使用者明確選取載入最新版本後才替換草稿及基準版號。
