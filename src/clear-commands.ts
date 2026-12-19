// ==========================================
// 🧹 スラッシュコマンドの全削除ツール
// ==========================================
// グローバルと、.env で指定されたギルド（複数可）のコマンドを全削除する。
// 重複登録の掃除や、登録し直し前のリセットに使う。

import {
  REST,
  Routes,
  type RESTGetAPIApplicationCommandsResult,
} from "discord.js";

try {
  process.loadEnvFile(new URL("../.env", import.meta.url));
} catch {
  // 📄 .env が無ければ無視する（環境変数で設定されている場合がある）。
}

const token = process.env.DISCORD_TOKEN ?? "";
const appId = process.env.DISCORD_APPLICATION_ID ?? "";
const guildIds = (() => {
  const raw =
    process.env.DISCORD_GUILD_IDS ?? process.env.DISCORD_GUILD_ID ?? "";
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (id) seen.add(id);
  }
  return [...seen];
})();

if (!token || !appId) {
  console.error(
    "[clear-commands] DISCORD_TOKEN と DISCORD_APPLICATION_ID を設定してください。",
  );
  process.exit(1);
}

const rest = new REST().setToken(token);

async function clearScope(label: string, route: `/${string}`): Promise<void> {
  const before = (await rest.get(route)) as RESTGetAPIApplicationCommandsResult;
  console.log(`[clear-commands] ${label}: ${before.length} commands found`);
  await rest.put(route, { body: [] });
  const after = (await rest.get(route)) as RESTGetAPIApplicationCommandsResult;
  if (after.length !== 0) {
    console.error(
      `[clear-commands] ${label}: 削除後の検証に失敗しました（残り ${after.length} 件）。`,
    );
    process.exit(1);
  }
  console.log(`[clear-commands] ${label}: cleared`);
}

async function main(): Promise<void> {
  await clearScope("global", Routes.applicationCommands(appId));
  for (const guildId of guildIds) {
    await clearScope(
      `guild ${guildId}`,
      Routes.applicationGuildCommands(appId, guildId),
    );
  }
  console.log("[clear-commands] 完了しました。");
}

main().catch((error) => {
  console.error("[clear-commands] 削除に失敗しました:", error);
  process.exit(1);
});
