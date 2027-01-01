# checkKanri

[アプリケーション概要図（状態・業務フロー・画面遷移）](../docs/application-overview.md)

## 開発サーバーの起動

`app/` で `pnpm install` と `pnpm dev` を実行し、http://localhost:3000/ を開きます。

画面は `src/views/` に置きます。共通の `Layout` は `src/views/layout.tsx` に置き、`src/app.ts` の `jsxRenderer` で登録し、Controller で `c.render(view, { title })` を呼ぶと適用されます。部分HTMLだけを返す場合は `c.html(view)` を使います。View 自体から `Layout` を呼ぶ必要はありません。共通の `header.tsx` と `footer.tsx` は `layout.tsx` と同じ階層に置き、`Layout` から呼び出します。特定のルート配下に共通するレイアウトが必要な場合は、対応するビューのディレクトリに `layout.tsx` を置き、ルーティング側で `jsxRenderer` を追加します。画面固有の TSX、CSS Modules（`*.module.css`）、ブラウザ側の TypeScript（`*.client.ts`）は同じディレクトリに配置します。

共通CSSは `src/views/common.css` に置きます。CSS収集用の `src/views/css.ts` が共通CSSと `src/views/**/*.module.css` を一括で読み込みます。画面側のTSXはCSS Modulesを import し、`class={styles.content}` のようにクラスを指定します。`*.client.ts` はViteの設定で自動的に個別エントリとして登録されます。画面やコンポーネントで必要なJavaScriptは、そのTSX内に `<Script src="src/views/example/index.client.ts" />` のように配置して読み込みます。`Layout` は共通スタイルの `<Stylesheet />` と共通JavaScriptの `src/views/app.ts`（htmxの読み込み）を読み込み、画面固有のJavaScriptには関与しません。DOM操作には `data-*` 属性を使います。

開発時は `Stylesheet` が `Script` を通して `css.ts` を読み込み、ViteがCSSを読み込みます。本番時は `cssCodeSplit: false` で生成される単一のCSSをマニフェストの `style.css` から解決し、CSS収集用の `css.ts` はブラウザに読み込ませません。`Script` は開発時にはソースを直接参照し、本番時にはマニフェストからビルド後のJSを解決します。共有依存がある場合はViteが共通チャンクを生成できます。SSR専用のCSS Modulesがクライアントビルドで除去されないように、Vite設定で対象モジュールのツリーシェイクを抑止しています。

本番用には `pnpm build` で型チェックとビルドを行い、`pnpm start` で起動します。サーバーは `dist/server/`、配信用のJSとCSSは `dist/client/` に出力されます。


## Lint とフォーマット

`app/` で次のコマンドを実行します。

| コマンド | 処理 |
| --- | --- |
| `pnpm lint` | Biome で TypeScript、TSX、CSS を含むソースを検査する |
| `pnpm format` | Biome のフォーマッターでファイルを整形する |
| `pnpm check` | Lint、フォーマット、import の順序を確認する |

型チェックは `pnpm build` で実行します。

Lint は Biome の `all` プリセットを基準にし、警告もコマンドの失敗として扱います。Hono のサーバー描画用 JSX では他の JSX フレームワーク向けのルールを外し、HTMX と HTML の属性名を許可します。Vite が解決する拡張子なしの import、Node.js 専用ファイルとエントリーポイントの設定は `biome.json` に記載し、CSS Modules の既定エクスポートは該当する import で許可します。

共通 CSS と CSS Modules はどちらも検査対象です。CSS の色を直接指定するときは `rgb()` などの色関数を使います。画面の固定文言は JSX に置き、データ型は `type`、Repository と Service の契約はメソッド形式の `interface` にします。

三項演算子は条件が一つの場合に使えます。入れ子は Lint で検出します。関数の行数は空行を除いて100行を目安とし、シークレット検出の誤検知は確認済みの表示文言だけを個別に抑制します。

## 開発用DBを初期化する

開発用スキーマは [`db/migrations/20261206210300_create_development_schema.sql`](db/migrations/20261206210300_create_development_schema.sql) にまとめています。新規DBには dbmate でこの定義を適用します。適用済みのDBに統合ファイルの変更が自動で反映されることはありません。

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

旧ファイルを適用済みのDBでは、`status` に旧バージョンの `file not found` が表示されることがあります。統合済みの定義を試す場合は空の開発DBを使います。統合ファイルのロールバックはアプリ用テーブルを削除します。

## 開発用データを投入する

マイグレーションを適用したあと、`app` コンテナの `/app/app` で実行します。
`psql` が`app/.env` の `DATABASE_URL` を使い、`seed/data.sql` を適用します。
既存の `app` コンテナに `psql` がない場合は、リポジトリ直下で
`docker compose -f docker/compose.yml up -d --build app` を実行してから入り直してください。

```sh
pnpm run seed
```

架空の会社の社員・役職と、本部の下に店舗運営部・総務部、店舗運営部の下に中央店・南店を置いた組織階層を追加します。総務部の総務主任（`DEMO006`）、店舗運営部の店舗運営担当（`DEMO007`）、南店の設備担当（`DEMO008`）を入れて、組織による役職候補の違いを確認できます。進行中・完了済みの閉店チェックも入ります。
全体管理者は `DEMO000`、閉店チェックの管理者はデモ中央店の店長 `DEMO002` です。
デモでは [ログイン画面](http://localhost:3000/dev/login) でユーザーのボタンを押します。全体管理者で確認するときは `DEMO000` を選びます。
デモ南店にもスタッフと店長を配置します。
チェックシート一覧 `/checkSheet/list` からシートを選ぶと、そのシートの実行一覧 `/checkSheet/runs/:checkSheetId` が開きます。閉店チェックではデモ中央店とデモ南店の進行中・完了済みの実行を確認できます。
開店チェックと月次設備点検は、配布前のサンプルです。
同じ閉店チェックでも、配布ごとに設問・選択肢・担当工程を保存し、店舗ごとの実行をその配布にひもづけます。
進行中の配布にはシード投入から7日後の締切を設定します。閉店作業は対象店舗のスタッフ、次の店長確認は対象店舗の店長が担当します。
担当条件はDBに保存し、候補者の判定はアプリ側で行う設計です。
戸締まりの「通用口を施錠しましたか？」には、補足なし・任意・必須を試せる単一選択の設定を追加します。 [質問の回答形式と補足](../docs/application-overview.md#質問の回答形式と補足)
同じ seed を再実行すると、投入済みの社員や実行を残し、追加のサンプル項目を重複なく投入します。旧seedでデモ店長が全体管理者になっている場合は、`DEMO000` の追加時にシート管理者だけに切り替えます。

## デモログイン

セッションがない状態で業務画面を開くと `/dev/login` に移動します。
有効なデモユーザーのボタンを押すとセッションが作られ、チェックシート一覧が開きます。
デモユーザーは社員コードが `DEMO` と数字で構成されたシードユーザーです。
ヘッダーの「ログアウト」でセッションを終了し、ログイン画面に戻れます。

デモ用のセッションはサーバープロセスのメモリで管理します。サーバーを再起動すると、再ログインが必要です。

## pgAdmin で開発用データベースを開く

リポジトリ直下で、`psql` を含む `app` の再ビルドと pgAdmin の起動をまとめて実行できます。

```sh
docker compose -f docker/compose.yml up -d --build app postgres pgadmin
docker compose -f docker/compose.yml exec app psql --version
```

`http://localhost:5050` を開き、`admin@example.com` と `checkkanri` でログインします。
「Register > Server」で任意の表示名を付け、接続先にホスト `postgres`、ポート `5432`、
データベース名・ユーザー名・パスワードにそれぞれ `checkkanri` を指定します。
