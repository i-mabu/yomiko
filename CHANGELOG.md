# 📜 更新履歴

更新履歴はこのファイルに記録します。

## [Unreleased]

- 構成最適化: 巨大化した `src/commands.ts`（約45KB）を `command-helpers`（共通部品）/ `command-voice`（読み上げ操作）/ `command-settings`（設定・辞書）/ `command-definitions`（スラッシュコマンド定義）へ分割し、`commands.ts` は振り分けと従来の公開名の再公開だけにした。この環境は依存未導入のため型検査・テストは実行できず、TypeScript変換による構文確認のみ実施した。

- CONTRIBUTING・SECURITYを日本語正本化し（日本語 `*.md`／英語 `*.en.md`）、言語切替リンクと参照を更新した。

- ドキュメント構成を最適化: 日本語READMEを正本（`README.md`）とし、英語版を `README.en.md` へ移した（言語切替リンクと参照を更新）。

- 依存関係の不安定化を防ぐ機構をそろえた（Dependabotのminor/patchグループ化・major分離、CI依存監査 `npm audit`、更新・戻し手順の文書化）

- イシューフォーム・PRテンプレートの表記を英日併記の統一形へそろえた。あわせて空イシューを無効化した（リポジトリ固有項目は保持）

- イシュー・プルリクエスト運用を全リポジトリ共通の形へ統一した（小さい話題ごとにイシューを一つ作成し、節目ごとにメモコメントを残す。イシューテンプレート3種、PRテンプレート、ラベル体系、CONTRIBUTINGの明記）。

- 文書: READMEを英日二本立て化（README.md=英語、README.ja.md=日本語、冒頭に言語切替リンク）。CONTRIBUTING.ja.mdとSECURITY英日版を追加し、ライセンス表記（MIT確定済み）と状態表記の陳腐化を是正
- CIをNode 24/26＋Windowsのマトリクス化し、mainへのpushはキャンセルしない（PRのみ）よう変更。版一致検証（package.json / package-lock.json）・秘密情報スキャン（検出値は表示せず場所と種別のみ）・テスト0件ガードを追加
- Releaseは型チェック・ビルド・テストとタグ／版一致・CHANGELOG節の検証を通ってから公開するよう変更（従来は無検証）。書き込み権限はReleaseジョブのみに限定
- engines（Node 24以上）を`.npmrc`のengine-strictとbuild.sh / build.batの前提チェックで実効化

## v1.0.0（2026-11-29）

- 本番反映: 未反映（本番稼働は確認していない。節目タグのみ）
- 実機確認: 未実施（このタグ付けに伴う実機確認は行っていない）

- 本番反映: 未反映（本番稼働は確認していない。節目タグのみ）
- 実機確認: 未実施（このタグ付けに伴う実機確認は行っていない）

- フリート再構築に伴い、yomiko を新規に作り直し（バージョンを 1.0.0 にリセット）。機能・コマンド・保存形式・環境変数は作り直し前と同一（パリティの詳細は [DESIGN.md](DESIGN.md)）
- スラッシュコマンド全23件の登録 JSON が従来と機械的に一致することをテストで固定（`src/test/commands.test.ts` を追加、テスト合計52件）
- CI（GitHub Actions、workflow_dispatch 付き）を最初から整備
- 一括ビルドスクリプト `build.sh` / `build.bat` を同梱
