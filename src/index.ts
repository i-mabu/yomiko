// ==========================================
// 🚀 エントリポイント
// ==========================================

import {
  ActivityType,
  Client,
  GatewayIntentBits,
  Partials,
} from "discord.js";
import { loadConfig } from "./config.js";
import { YomikoStore } from "./store.js";
import { VoicevoxClient } from "./voicevox.js";
import { TtsCache } from "./ttsCache.js";
import { PlayerManager } from "./player.js";
import {
  sendPublicEmbed,
  EMBED_COLOR_ERROR,
  type CommandContext,
} from "./commands.js";
import { registerEvents } from "./events.js";

// 📄 リポジトリ直下の .env を読む。読み込めなくても致命的ではない
// （環境変数が直接渡されていれば起動できる）。loadEnvFile は既存の
// 環境変数を上書きしないため、.env があっても pm2 / シェル側の値が優先される。
try {
  process.loadEnvFile(new URL("../.env", import.meta.url));
} catch {
  // 📄 .env が無ければ無視する（環境変数で設定されている場合がある）。
}

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    console.error("[yomiko] 設定エラー:", error);
    process.exit(1);
  }

  const store = new YomikoStore(config.dataDir, config.defaultSpeaker);
  const voicevox = new VoicevoxClient(config.voicevoxUrl);
  const cache = new TtsCache(config.cacheDir, {
    ttlMs: config.cacheTtlMs,
    maxBytes: config.cacheMaxBytes,
  });
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildVoiceStates,
    ],
    partials: [
      Partials.Message,
      Partials.Channel,
      Partials.GuildMember,
      Partials.User,
    ],
  });
  const players = new PlayerManager({
    store,
    voicevox,
    cache,
    defaultSpeaker: config.defaultSpeaker,
    maxAudioBytes: config.maxAudioBytes,
    // ❌ 再生失敗の通知は、対象チャンネルへ公開 Embed で送る。
    notifyError: (_guildId, channelId, message) => {
      if (!channelId) return;
      void client.channels
        .fetch(channelId)
        .then((ch) => {
          if (ch?.isTextBased()) {
            void sendPublicEmbed(
              ch,
              "❌ 読み上げに失敗しました",
              message,
              EMBED_COLOR_ERROR,
            );
          }
        })
        .catch(() => undefined);
    },
  });

  const ctx: CommandContext = { store, players, voicevox, config };
  registerEvents(client, ctx);

  // 📣 ログイン完了後、Presence を設定し、キャッシュ GC を起動する。
  client.once("ready", (readyClient) => {
    console.log(`✅ Logged in as ${readyClient.user.tag}`);
    readyClient.user.setActivity("メッセージの読み上げ", {
      type: ActivityType.Listening,
    });
    cache.gc();
  });

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[yomiko] ${signal} を受信。終了処理を開始します。`);
    void (async () => {
      try {
        players.destroyAll();
        await client.destroy();
      } catch (error) {
        console.error("[yomiko] 終了処理に失敗しました:", error);
      } finally {
        store.close();
        process.exit(0);
      }
    })();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  await client.login(config.token);
}

main().catch((error) => {
  console.error("[yomiko] 起動に失敗しました:", error);
  process.exit(1);
});
