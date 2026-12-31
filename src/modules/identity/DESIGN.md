# 帳號與外部身分｜帳號與唯一索引

現行設計 · [程式入口](application/identity-account.services.ts) · [行為規格](SPEC.md) · [所有權契約](AGENTS.md)

## 資料流與決策點

accounts 與 identities 唯一索引在同一交易維護。外部證明以 proofs 防止重播，handles 為個人和組織共用唯一命名空間。登入和機器人註冊分別核對入口條件。

## 一致性與邊界

解除綁定時一併撤銷對應索引及帳號工作階段。停權與恢復只開放伺服器操作，均撤銷舊工作階段。成員資格由 Organization 判定。

## 驗證重點

用兩個帳號競爭綁定同一外部身分，核對帳號清單與唯一索引只指向同一位擁有者。首登行為見 [交換指令](application/identity-exchange.commands.ts)。

## 身分交換 · 取捨與反例

登入與註冊收斂至同一唯一索引，避免並行建帳分裂。解除最後憑證必須失敗。不同入口是否另要求註冊同意仍由產品決定。

[行為契約](SPEC.md)
