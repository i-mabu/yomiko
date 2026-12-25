#!/bin/sh
# 🧪 yomiko 一括ビルドスクリプト（依存関係のインストール → 型チェック → ビルド → テスト）
# 途中で失敗した場合はそのステップ名を表示して即終了する。
set -eu
cd "$(dirname "$0")"

step() {
  printf '\n=== [%s] %s ===\n' "$1" "$2"
}

fail() {
  printf '\nBUILD FAILED: %s\n' "$1" >&2
  exit 1
}

step "1/5" "前提チェック (node / npm)"
command -v node >/dev/null 2>&1 || fail "node が見つかりません。Node.js 24 以上をインストールしてください。"
command -v npm >/dev/null 2>&1 || fail "npm が見つかりません。"
node --version
npm --version
# ⚙️ engines（Node 24以上）を満たさない環境では早めに止める
node -e 'process.exit(parseInt(process.versions.node, 10) < 24 ? 1 : 0)' \
  || fail "Node.js 24 以上が必要です（現在: $(node --version)）"

step "2/5" "依存関係のインストール"
if [ -f package-lock.json ]; then
  npm ci || fail "npm ci"
else
  npm install || fail "npm install"
fi

step "3/5" "型チェック (tsc --noEmit)"
npm run typecheck || fail "typecheck"

step "4/5" "ビルド (tsc)"
npm run build || fail "build"

step "5/5" "テスト (node --test)"
npm test || fail "test"

printf '\nBUILD OK — yomiko のビルドとテストが完了しました。（成果物: dist/）\n'
