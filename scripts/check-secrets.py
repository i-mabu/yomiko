#!/usr/bin/env python3
# 🔐 秘密情報スキャン（追跡ファイル対象。検出値は表示せず場所と種別だけ報告する）

import pathlib
import re
import subprocess
import sys

# 📌 ルートと、意図的に追跡を許可するファイル（現状なし）
ROOT = pathlib.Path(__file__).resolve().parent.parent
ALLOWED_TRACKED = set()

# 🔎 検出パターン（種別名と正規表現。マッチした値そのものは出力しない）
PATTERNS = [
    ("秘密鍵", re.compile(r"-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----")),
    ("GitHubトークン", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b")),
    ("GitHubトークン", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("AWSアクセスキー", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("Slackトークン", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b")),
    ("Discord Webhook URL", re.compile(
        r"discord(?:app)?\.com/api/webhooks/\d{5,}/[A-Za-z0-9_\-]{20,}")),
    ("Discord Botトークン", re.compile(
        r"\b[MN][A-Za-z0-9_\-]{23,}\.[A-Za-z0-9_\-]{6,}\.[A-Za-z0-9_\-]{27,}\b")),
    ("npm認証トークン", re.compile(r"_authToken\s*=\s*\S+")),
]

# 🚫 追跡してはいけないファイル名（実物の秘密ファイル）
FORBIDDEN_BASENAMES = {"webhook.txt", "public_webhook.txt", "id_rsa", "id_ed25519"}
FORBIDDEN_SUFFIXES = {".pem", ".key", ".p12", ".pfx", ".keystore"}


def tracked_files():
    # 📁 git管理下なら追跡ファイル、そうでなければ作業ツリーを走査する
    if (ROOT / ".git").exists():
        out = subprocess.run(
            ["git", "ls-files", "-z"], cwd=ROOT, capture_output=True, check=True
        ).stdout
        return [p.decode("utf-8", "surrogateescape") for p in out.split(b"\0") if p]
    skip = {".git", "node_modules", "dist", "build"}
    return [
        str(p.relative_to(ROOT))
        for p in sorted(ROOT.rglob("*"))
        if p.is_file() and not skip.intersection(p.relative_to(ROOT).parts)
    ]


def main():
    findings = []
    self_rel = str(pathlib.Path(__file__).resolve().relative_to(ROOT))
    for rel in tracked_files():
        if rel in ALLOWED_TRACKED:
            continue
        name = pathlib.PurePosixPath(rel).name
        if (
            name in FORBIDDEN_BASENAMES
            or pathlib.PurePosixPath(rel).suffix in FORBIDDEN_SUFFIXES
            or (name == ".env" or (name.startswith(".env.") and name != ".env.example"))
        ):
            findings.append((rel, "秘密ファイルの追跡"))
            continue
        if rel == self_rel:
            continue
        path = ROOT / rel
        try:
            data = path.read_bytes()
        except OSError:
            continue
        if b"\0" in data[:8192]:
            continue
        text = data.decode("utf-8", "ignore")
        for kind, pattern in PATTERNS:
            if pattern.search(text):
                findings.append((rel, kind))
    if findings:
        for rel, kind in findings:
            print(f"::error file={rel}::秘密情報の疑い（{kind}）を検出しました")
        print(f"秘密情報スキャン: {len(findings)}件の疑いがあります（値は表示しません）")
        return 1
    print("秘密情報スキャン: 疑いはありません")
    return 0


if __name__ == "__main__":
    sys.exit(main())
