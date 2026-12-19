// ==========================================================
// 🧩 pm2 用のプロセス定義
// pm2 は .env を自動では読み込まないため、このファイル自身が
// リポジトリ直下の .env を解析して env として渡す。
// ==========================================================

const fs = require("node:fs");
const path = require("node:path");

// ------------------------------------------------------------
// 🔤 ダブルクォート値のエスケープ展開（\n \r \t \" \\ のみ）。
// ------------------------------------------------------------
function unescapeDoubleQuoted(value) {
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "\\" && i + 1 < value.length) {
      const next = value[i + 1];
      if (next === "n") {
        out += "\n";
        i++;
        continue;
      }
      if (next === "r") {
        out += "\r";
        i++;
        continue;
      }
      if (next === "t") {
        out += "\t";
        i++;
        continue;
      }
      if (next === '"') {
        out += '"';
        i++;
        continue;
      }
      if (next === "\\") {
        out += "\\";
        i++;
        continue;
      }
    }
    out += ch;
  }
  return out;
}

// ------------------------------------------------------------
// 📄 .env の1行を KEY=VALUE として解析する。対応しない行は null。
// ------------------------------------------------------------
function parseEnvLine(line) {
  let text = line.trim();
  if (!text || text.startsWith("#")) return null;
  if (text.startsWith("export ")) text = text.slice("export ".length).trim();
  const eq = text.indexOf("=");
  if (eq === -1) return null;
  const key = text.slice(0, eq).trim();
  if (!key) return null;
  let value = text.slice(eq + 1).trim();
  if (value.startsWith('"')) {
    // ------------------------------------------------------------
    // 🔍 閉じクォートまでを値とし、それ以降（コメント等）は無視する。
    // ------------------------------------------------------------
    let end = -1;
    for (let i = 1; i < value.length; i++) {
      if (value[i] === "\\") {
        i++;
        continue;
      }
      if (value[i] === '"') {
        end = i;
        break;
      }
    }
    value =
      end === -1
        ? unescapeDoubleQuoted(value.slice(1))
        : unescapeDoubleQuoted(value.slice(1, end));
  } else if (value.startsWith("'")) {
    const end = value.indexOf("'", 1);
    value = end === -1 ? value.slice(1) : value.slice(1, end);
  } else {
    // ------------------------------------------------------------
    // 💬 非クォート値は ` #` 以降をインラインコメントとして切り落とす。
    // ------------------------------------------------------------
    const commentAt = value.indexOf(" #");
    if (commentAt !== -1) value = value.slice(0, commentAt).trimEnd();
  }
  return [key, value];
}

function loadDotEnv(filePath) {
  const env = {};
  let content;
  try {
    content = fs.readFileSync(filePath, "utf8");
  } catch {
    return env;
  }
  for (const line of content.split(/\r?\n/)) {
    const parsed = parseEnvLine(line);
    if (parsed) env[parsed[0]] = parsed[1];
  }
  return env;
}

const envFromFile = loadDotEnv(path.join(__dirname, ".env"));

if (!envFromFile.DISCORD_TOKEN || !envFromFile.DISCORD_APPLICATION_ID) {
  console.warn(
    "[yomiko] 警告: .env に DISCORD_TOKEN / DISCORD_APPLICATION_ID が設定されていません。Bot が起動できない可能性があります。",
  );
}

// -----------------------------------------------------------
// 🧪 node:sqlite は Node 24 で安定化しているため、24 未満では
// --experimental-sqlite フラグが必要。
// -----------------------------------------------------------
const nodeMajor = Number.parseInt(
  process.versions.node.split(".")[0] ?? "0",
  10,
);

module.exports = {
  apps: [
    {
      name: "yomiko",
      script: "dist/index.js",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "300M",
      kill_timeout: 5000,
      node_args: nodeMajor < 24 ? "--experimental-sqlite" : "",
      env: {
        NODE_ENV: "production",
        ...envFromFile,
      },
    },
  ],
};

// ------------------------------------------------------------
// 🧪 ecosystem.env の単体テスト用エクスポート（pm2 は無視する）。
// ------------------------------------------------------------
module.exports.parseEnvLine = parseEnvLine;
module.exports.loadDotEnv = loadDotEnv;
