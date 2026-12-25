# コントリビューションガイド

[English](CONTRIBUTING.md) | [日本語](CONTRIBUTING.ja.md)

このプロジェクトは、メンテナーのリポジトリ群で共通の開発ワークフローに従います。

## 開発ワークフロー

1. **まず Issue を立てる。** すべての変更は Issue から始めます（Issue テンプレートを使用）。
   目的、予定する作業、完了条件を書いてください。
2. **`main` からブランチを作る。** 名前は `<type>/<issue-number>-<slug>` 形式
   （例: `feat/12-test-command`、`fix/9-summary-resend`、`docs/3-readme`）。
3. **実装とテスト。** プロジェクトのビルドとテストをローカルで実行し、両方通ることを確認します。
4. **プルリクエストを開く。** PR テンプレートを埋め、`Closes #<number>` で Issue とリンクします。
5. **「Rebase and merge」でマージ**して `main` の履歴を直線に保ち、ブランチを削除します。

## コミットメッセージ

コミットメッセージは **英語の Conventional Commits** 形式です。

```
feat: add master data counts display
fix: persist the posted date to stop re-sending after restarts
docs: update documentation for v1.1.1
```

使用する type: `feat`、`fix`、`docs`、`test`、`chore`、`refactor`。

## リリース

リリースは `main` から切ります。バージョンを上げ、`vX.Y.Z` タグを付け、
ノートのみ（バイナリ添付なし）の GitHub Release を公開します。プロジェクトに別の定めがある場合を除きます。

## プロジェクト固有の注意

- ビルドとテスト: `./build.sh` がインストール・型チェック・ビルド・テストを一括実行します。
  テストは `dist/` に対して走るため、`npm test` 単体実行の前に必ずビルドしてください。
- スラッシュコマンドの登録は `npm run sync:commands`（上書き同期）のみです。
  Bot 起動時に自動同期はしません。
- 秘密情報をコミットしないでください。設定は `.env`（`.env.example` 参照）に入れ、`.env` は gitignore 済みです。

## イシューとプルリクエスト

- イシューは小さい話題ごとに一つ作成してください。大きな作業は
  小さい話題へ分けてイシューを切り、親イシューには子イシューへの
  リンクと全体像だけを残してください。
- 作業の節目ごとに、進捗・判断と理由・検証結果・残件をメモとして
  イシューへコメントでまとめて追加してください。イシューを閉じる前に
  結果（コミット、テスト・CI、未確認事項）をコメントし、イシューだけ
  読めば経緯が追える形にしてください。
- イシューテンプレート（バグ報告 / 機能要望 / 作業）を使ってください。
  ラベルは種類 `bug` / `enhancement` / `task` / `documentation`、
  優先度 `priority: high` / `priority: low`、
  状態 `blocked` / `needs decision` です。
- Pull Request は小さく、1イシューの範囲に絞り、`Closes #<番号>` で
  イシューと連携してください。検証結果を書き、CI が緑のときだけ
  マージしてください。
- コミットメッセージは英語の
  [Conventional Commits](https://www.conventionalcommits.org/) 形式で、
  コミットには GPG 署名を付けてください。
- 秘密情報や個人情報をイシュー・Pull Request に書かないでください。
  伏せてから貼ってください。

## 依存関係の更新

- 直接依存は `package.json`、推移的依存は `package-lock.json` で固定します。
  導入は `npm ci`（ロック一致インストール）を使い、`npm install` で
  ロックを書き換えたまま進めないでください。
- 更新は Dependabot の PR（週次、minor/patch はグループ化、major は
  個別、GitHub Actions も対象）で提案されます。CI（ビルド・依存監査
  `npm audit`）が緑のものだけ取り込んでください。major 更新は変更内容と
  影響範囲を確認してから取り込んでください。
- 手で上げる場合は `package.json` と `package-lock.json` を同じ変更で
  更新し、`npm ci` と `npm audit` を通してください。
- 監査の除外は、修正版が無い場合だけ理由と確認日を添えて1件ずつ
  入れてください。修正版が出たら除外を外して版を上げてください。
- 戻す場合は、更新コミットを revert するだけで宣言とロックが一緒に
  戻ります。ロックだけ・宣言だけを戻さないでください。
