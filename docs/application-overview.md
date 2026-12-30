# checkKanri のアプリケーション概要図

checkKanri は、チェックシートを店舗や社員に配布し、作業の回答と担当者による確認の進み具合を管理するアプリケーションです。以下では「閉店チェック」を例に使います。

## 1. 状態

### チェックシートと実行

チェックシートは版ごとに設問と担当グループを持ちます。配布では使う版を指定し、共通の締切を設定できます。配布先が複数ある場合も、進捗と回答は対象ごとの実行に記録します。

```mermaid
flowchart TB
    Manager(("シート管理担当"))
    Staff(("店舗スタッフ"))
    Reviewer(("店長"))

    Sheet["チェックシート"]
    Version["版（設問・工程の担当グループ）"]
    Dispatch["配布（共通の締切）"]
    Run["実行（対象ごとのチェック）"]
    Target["対象（店舗などの組織・社員）"]
    Progress["工程ごとの進捗・回答"]

    Manager -->|作成する| Sheet
    Manager -->|配布する| Dispatch
    Sheet -->|複数の版を持てる| Version
    Dispatch -->|使う版を指定| Version
    Dispatch -->|対象ごとに実行を持つ| Run
    Run -->|対象| Target
    Run -->|記録を持つ| Progress
    Version -->|設問と担当を定める| Progress
    Staff -->|回答・作業完了| Progress
    Reviewer -->|確認・確認工程を完了| Progress
```

閉店作業と店長確認の担当候補は、それぞれ対象店舗と役職の組み合わせで決まります。

根拠：[開発用DB定義](../app/db/migrations/20261206210300_create_development_schema.sql)・[開発用データ](../app/seed/data.sql)

### 質問の回答形式と補足

質問の `answer_type` は、自由記述（`TEXT`）または単一選択（`SINGLE_CHOICE`）です。セクションの `answer_type` は `NULL` です。

単一選択の選択肢は、質問にひもづけて文言と表示順を保存します。選択肢は質問を通じてシートの版に属します。各選択肢の `comment_mode` で補足欄を設定できます。

| 設定 | 補足欄 |
| --- | --- |
| `NONE`（初期値） | なし |
| `OPTIONAL` | 任意 |
| `REQUIRED` | 必須 |

回答は同じ実行グループの質問につき1行まで保存できます。単一選択では `selected_option_id` に選択肢の ID、`answer` に補足を保存します。外部キーで同じテナント・版・質問に属する選択肢に限定します。自由記述では `answer` に本文を保存します。選択の必須条件や補足の入力要件は、回答の保存・完了時にアプリケーションで検証します。 [回答形式と選択肢の DB 定義](../app/db/migrations/20261206210300_create_development_schema.sql)

### 認証とログイン状態

開発用DBでは、OIDCの認証IDをテナント内の業務ユーザーにひもづけます。業務ユーザーは、認証IDをひもづける前にも取り込めます。店舗や役職は、閉店チェックなどの担当候補を決めるときに使います。

```mermaid
flowchart LR
    Person(("利用者"))
    Identity["OIDCの認証ID"]
    Account["業務ユーザー<br/>権限・有効／無効"]
    Tenant["テナント"]
    Masters["所属店舗・役職など"]

    Person -->|認証で使う| Identity
    Identity -->|ひもづく| Account
    Account -->|所属| Tenant
    Account -->|割り当てられる| Masters
```

ログイン状態の保持方法（セッションやCookieなど）は、現行の設計資料とデモ実装からは確認できません。

根拠：[業務ユーザーと認証IDのDB定義](../app/db/migrations/20261206210300_create_development_schema.sql#L13)・[ユーザーへのマスタ割り当て](../app/db/migrations/20261206210300_create_development_schema.sql#L90)・[現行のデモ実装](../app/src/app.ts)

## 2. 業務フロー

### 閉店チェック

開発用DBの設計に沿った閉店チェックの流れです。開発用データには、スタッフが回答を記録し、店長確認が開始待ちになっている例があります。

```mermaid
flowchart TB
    Prepare["シート管理担当<br/>設問と担当工程を用意する"]
    Dispatch["シート管理担当<br/>使う版を指定し、対象店舗へ配布する"]
    Work["対象店舗のスタッフ<br/>閉店作業を行い、回答して工程を完了する"]
    Review["対象店舗の店長<br/>作業結果を確認し、確認工程を完了する"]
    Done["システム<br/>対象店舗のチェックを完了として記録する"]

    Prepare --> Dispatch
    Dispatch -->|店舗ごとのチェック| Work
    Work -->|作業完了後、店長へ| Review
    Review -->|確認完了| Done
```

根拠：[開発用DB定義](../app/db/migrations/20261206210300_create_development_schema.sql)・[開発用データ](../app/seed/data.sql)
