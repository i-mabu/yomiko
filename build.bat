@echo off
rem ------------------------------------------------------------
rem yomiko 一括ビルドスクリプト（依存関係のインストール → 型チェック → ビルド → テスト）
rem 途中で失敗した場合はそのステップ名を表示して即終了する。
rem ------------------------------------------------------------
setlocal
cd /d "%~dp0"

echo.
echo === [1/5] 前提チェック (node / npm) ===
where node >nul 2>nul || goto :fail_node
where npm >nul 2>nul || goto :fail_npm
node --version
call npm --version

echo.
echo === [2/5] 依存関係のインストール ===
if exist package-lock.json (
  call npm ci || goto :fail_ci
) else (
  call npm install || goto :fail_install
)

echo.
echo === [3/5] 型チェック (tsc --noEmit) ===
call npm run typecheck || goto :fail_typecheck

echo.
echo === [4/5] ビルド (tsc) ===
call npm run build || goto :fail_build

echo.
echo === [5/5] テスト (node --test) ===
call npm test || goto :fail_test

echo.
echo BUILD OK — yomiko のビルドとテストが完了しました。（成果物: dist/）
exit /b 0

:fail_node
echo BUILD FAILED: node が見つかりません。Node.js 24 以上をインストールしてください。 1>&2
exit /b 1
:fail_npm
echo BUILD FAILED: npm が見つかりません。 1>&2
exit /b 1
:fail_ci
echo BUILD FAILED: npm ci 1>&2
exit /b 1
:fail_install
echo BUILD FAILED: npm install 1>&2
exit /b 1
:fail_typecheck
echo BUILD FAILED: typecheck 1>&2
exit /b 1
:fail_build
echo BUILD FAILED: build 1>&2
exit /b 1
:fail_test
echo BUILD FAILED: test 1>&2
exit /b 1
