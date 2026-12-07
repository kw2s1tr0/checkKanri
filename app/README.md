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
