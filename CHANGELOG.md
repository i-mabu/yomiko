# 📜 更新履歴

更新履歴はこのファイルに記録します。

## v1.0.0（2026-11-29）

- フリート再構築に伴い、yomiko を新規に作り直し（バージョンを 1.0.0 にリセット）。機能・コマンド・保存形式・環境変数は作り直し前と同一（パリティの詳細は [DESIGN.md](DESIGN.md)）
- スラッシュコマンド全23件の登録 JSON が従来と機械的に一致することをテストで固定（`src/test/commands.test.ts` を追加、テスト合計52件）
- CI（GitHub Actions、workflow_dispatch 付き）を最初から整備
- 一括ビルドスクリプト `build.sh` / `build.bat` を同梱
