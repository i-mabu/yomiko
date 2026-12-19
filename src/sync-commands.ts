// ==========================================
// ⌨️ スラッシュコマンドの登録・同期ツール
// ==========================================
// Discord のアプリケーションコマンドは起動時には同期されない。
// このツールで一括上書き（PUT）することで、追加・削除を反映する。

import {
  REST,
  Routes,
  type RESTGetAPIApplicationCommandsResult,
} from "discord.js";
import { yomikoCommands } from "./commands.js";

try {
  process.loadEnvFile(new URL("../.env", import.meta.url));
} catch {
  // 📄 .env が無ければ無視する（環境変数で設定されている場合がある）。
}

const token = process.env.DISCORD_TOKEN ?? "";
const appId = process.env.DISCORD_APPLICATION_ID ?? "";
const guildId = process.env.DISCORD_GUILD_ID?.trim() ?? "";

if (!token || !appId) {
  console.error(
    "[sync-commands] DISCORD_TOKEN と DISCORD_APPLICATION_ID を設定してください。",
  );
  process.exit(1);
}

const body = yomikoCommands.map((command) => command.toJSON());
const rest = new REST().setToken(token);

function commandNames(
  commands: RESTGetAPIApplicationCommandsResult | unknown,
): Set<string> {
  const set = new Set<string>();
  if (Array.isArray(commands)) {
    for (const entry of commands) {
      if (entry && typeof entry === "object" && "name" in entry) {
        const name = (entry as { name: unknown }).name;
        if (typeof name === "string") set.add(name);
      }
    }
  }
  return set;
}

function sameNames(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const name of a) {
    if (!b.has(name)) return false;
  }
  return true;
}

async function main(): Promise<void> {
  const scope = guildId ? `guild ${guildId}` : "global";
  const route = guildId
    ? Routes.applicationGuildCommands(appId, guildId)
    : Routes.applicationCommands(appId);

  const before = (await rest.get(route)) as RESTGetAPIApplicationCommandsResult;
  console.log(
    `[sync-commands] scope: ${scope}; live commands before: ${before.length}`,
  );

  const result = (await rest.put(route, {
    body,
  })) as RESTGetAPIApplicationCommandsResult;
  console.log(`[sync-commands] PUT completed: ${result.length} commands`);

  // 🔍 PUT の戻りだけでは削除反映の確認にならないため、再取得して
  // ローカル定義と名前集合が一致するか検証する。
  const after = (await rest.get(route)) as RESTGetAPIApplicationCommandsResult;
  const localNames = new Set(body.map((c) => c.name));
  const afterNames = commandNames(after);
  if (!sameNames(localNames, afterNames)) {
    console.error(
      `[sync-commands] 検証に失敗しました。local=[${[...localNames].join(", ")}] remote=[${[...afterNames].join(", ")}]`,
    );
    process.exit(1);
  }

  const beforeNames = commandNames(before);
  const added = [...afterNames].filter((n) => !beforeNames.has(n));
  const removed = [...beforeNames].filter((n) => !afterNames.has(n));
  console.log(
    `[sync-commands] Verified: live commands match local definitions (${after.length}).`,
  );
  console.log(
    `[sync-commands] Added: ${added.length ? added.join(", ") : "(none)"}`,
  );
  console.log(
    `[sync-commands] Removed: ${removed.length ? removed.join(", ") : "(none)"}`,
  );
  console.log(
    `[sync-commands] Live commands: ${[...afterNames].sort().join(", ")}`,
  );
}

main().catch((error) => {
  console.error("[sync-commands] 同期に失敗しました:", error);
  process.exit(1);
});
