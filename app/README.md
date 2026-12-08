```
npm install
npm run dev
```

```
open http://localhost:3000
```

## dbmate でマイグレーションを試す

dbmate は `db/migrations/` の SQL をファイル名の先頭にあるバージョン順に適用します。`-- migrate:up` に適用時の処理、`-- migrate:down` にロールバック時の処理を書きます。

試すときは、リポジトリ直下から Compose の `app` と `postgres` を起動し、`app` コンテナに入ります。

```sh
docker compose -f docker/compose.yml up -d app postgres
docker compose -f docker/compose.yml exec -w /app/app app bash
pnpm install
```

`app/.env` には Compose のサービス名 `postgres` を接続先として設定します。

```dotenv
DATABASE_URL=postgres://checkkanri:checkkanri@postgres:5432/checkkanri?sslmode=disable
```

`app` ディレクトリで、まず適用状況を確認できます。

```sh
pnpm exec dbmate status
```

未適用のマイグレーションを適用するには `pnpm exec dbmate --no-dump-schema migrate` を実行します。この例では `db/schema.sql` の自動生成を省きます。

次の SQL ファイルを作るには `pnpm exec dbmate new add_check_sheet_field` を使い、生成されたファイルの `up` と `down` に SQL を書きます。

## 開発用データを投入する

マイグレーションを適用したあと、`app` コンテナの `/app/app` で実行します。
`psql` が`app/.env` の `DATABASE_URL` を使い、`seed/data.sql` を適用します。
既存の `app` コンテナに `psql` がない場合は、リポジトリ直下で
`docker compose -f docker/compose.yml up -d --build app` を実行してから入り直してください。

```sh
pnpm run seed
```

架空のテナント「デモ商店（架空）」に社員・店舗・役職と、進行中の閉店チェックを追加します。
閉店作業は「デモ中央店」かつ「スタッフ」に該当する社員が担当し、次の店長確認は固定メンバーが担当します。
同じ seed を再実行すると、投入済みのデモテナントをスキップします。

## pgAdmin で開発用データベースを開く

リポジトリ直下で、`psql` を含む `app` の再ビルドと pgAdmin の起動をまとめて実行できます。

```sh
docker compose -f docker/compose.yml up -d --build app postgres pgadmin
docker compose -f docker/compose.yml exec app psql --version
```

`http://localhost:5050` を開き、`admin@example.com` と `checkkanri` でログインします。
「Register > Server」で任意の表示名を付け、接続先にホスト `postgres`、ポート `5432`、
データベース名・ユーザー名・パスワードにそれぞれ `checkkanri` を指定します。
