# 🔊 yomiko

[English](README.md) | [日本語](README.ja.md)

A Discord bot that reads chat aloud with VOICEVOX.

| Item | Detail |
| --- | --- |
| Version | 1.0.0 |
| Status | Milestone release published (production use not verified) |
| Runs on | Not recorded in this repository |
| Implementation | TypeScript (Node.js 24+, discord.js 14) |
| Changelog | [CHANGELOG.md](CHANGELOG.md) |

Design decisions are recorded in [DESIGN.md](DESIGN.md) (Japanese).

## ✨ Features

- Automatically reads the text channel of the voice channel it is in (queued, max 30)
- Speech synthesis via VOICEVOX Engine (`audio_query` -> `synthesis`)
- TTS cache (SHA-256 keys, 7-day TTL, 256 MiB cap, mtime-based LRU)
- Speaker, volume, speed, and pitch configurable per server and per user
- Reading dictionary (per server)
- Normalizes URLs, mentions, emoji, and code blocks into readable form
- Stays up with a clear error message even when VOICEVOX is unreachable
- No ffmpeg needed (VOICEVOX WAV is converted in-process to 48 kHz stereo PCM)
- Auto-leaves when left alone in a voice channel (default after 60 seconds)

## 📝 Usage (commands)

All commands are slash commands. `!` message commands (17) also work (replies are public embeds).

### Basic (everyone)

| Command | Description |
| --- | --- |
| `/join` | Join your voice channel and start reading |
| `/leave` | Disconnect and stop reading |
| `/say <text>` | Read the given text (up to 120 characters) |
| `/status` | Show current reading status |
| `/queue` | Show the pending reading queue |
| `/help` | Show available commands |
| `/speakers` | List VOICEVOX speakers |
| `/voicevox` | Check the VOICEVOX Engine connection |
| `/ping` | Check bot responsiveness |

### Queue control (administrators)

| Command | Description |
| --- | --- |
| `/skip` | Skip the current reading (queue is kept) |
| `/clear` | Cancel all pending readings |
| `/remove <index>` | Remove the numbered item from the queue |
| `/pause` | Pause the next reading (the current one plays to the end) |
| `/resume` | Resume reading |

### Settings (administrators)

| Command | Description |
| --- | --- |
| `/speaker <id>` | Change the server speaker ID (1 or higher) |
| `/volume <value>` | Change the server volume (0.0-2.0) |
| `/speed <value>` | Change the server reading speed (0.5-2.0) |
| `/pitch <value>` | Change the server pitch (-0.15 to 0.15) |
| `/channel <action> <channel>` | Configure read-aloud channels (`allow` / `block` / `remove`) |
| `/user <action> <user>` | Configure read-aloud users (`block` / `remove`) |
| `/toggle <on\|off>` | Turn reading on/off |
| `/dict <add\|remove\|list>` | Manage the reading dictionary (`add <word> <reading>`) |

### Your own voice (everyone)

| Command | Description |
| --- | --- |
| `/myvoice set [speaker] [volume] [speed] [pitch]` | Set your own speaker/volume/speed/pitch (overrides server defaults) |
| `/myvoice show` | Show your voice settings |
| `/myvoice reset` | Reset your voice settings |

### Buttons

Bot replies carry a button row: 🎙️ Join / 🛑 Leave / 📊 Status / 📚 Queue / 🧹 Clear all.
The clear-all button is administrator-only.

## 🚀 Setup

### Requirements

- Node.js 24 or later
- VOICEVOX Engine (listening on `http://localhost:50021`, or another host)
- A Discord bot token (from the Developer Portal)
- Bot intents: Guilds, Guild Messages, **Message Content** (privileged; enable it in the Developer Portal), Guild Voice States
- Bot permissions: connect/speak in voice channels, send messages, send embeds

```bash
git clone https://github.com/i-mabu/yomiko.git
cd yomiko
cp .env.example .env
# Edit .env and set DISCORD_TOKEN / DISCORD_APPLICATION_ID
npm ci
npm run build
npm run sync:commands   # overwrite-sync slash commands (required once)
```

See [.env.example](.env.example) for a sample configuration.

> `npm run sync:commands` is the only place commands are registered; the bot never syncs on startup.
> With `DISCORD_GUILD_ID` set, commands sync to that server (instant, for development); otherwise they sync globally.
> Use `npm run clear:commands` to delete all commands.

### Running

```bash
npm start
```

For development, `npm run dev` (tsx) also works.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `DISCORD_TOKEN` | none (required) | Discord bot token |
| `DISCORD_APPLICATION_ID` | none (required for sync) | Discord application ID |
| `DISCORD_GUILD_ID` | empty | Server ID for instant command sync during development |
| `VOICEVOX_URL` | `http://localhost:50021` | VOICEVOX Engine URL |
| `VOICEVOX_SPEAKER` | `3` | Initial speaker ID |
| `DATA_DIR` | `./data` | Where the settings DB and cache live |
| `YOMIKO_CACHE_DIR` | `DATA_DIR/cache/tts` | TTS cache directory |
| `YOMIKO_CACHE_TTL` | `168h` | Cache lifetime (units s/m/h/d; bare numbers are milliseconds) |
| `YOMIKO_CACHE_MAX_BYTES` | `268435456` | Total cache size cap (bytes) |
| `YOMIKO_MAX_AUDIO_BYTES` | `33554432` | Per-audio-file size cap (bytes) |
| `YOMIKO_AUTO_LEAVE_DELAY_MS` | `60000` | Wait before auto-leaving when alone in VC (milliseconds) |

## 🔄 Operations

### Where settings live

- `data/yomiko.db` (SQLite): per-server settings, per-user voice settings, channel/user exclusions, dictionary
- `data/cache/tts/` (WAV): TTS cache. Regenerated if deleted, so it needs no backup

Backing up is just copying `data/yomiko.db`:

```bash
cp data/yomiko.db "yomiko-$(date +%Y%m%d-%H%M%S).db"
```

### VPS + pm2

```bash
# Install Node.js 24 and pm2 (Ubuntu example)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs
sudo npm install -g pm2

# Deploy the bot, build, sync commands
git clone https://github.com/i-mabu/yomiko.git ~/yomiko
cd ~/yomiko
cp .env.example .env   # fill in the token etc.
npm ci
npm run build
npm run sync:commands

# Start under pm2 and enable autostart
pm2 start ecosystem.config.cjs
pm2 startup   # run the command it prints
pm2 save
```

Day-to-day:

```bash
pm2 status            # status
pm2 logs yomiko       # logs
pm2 restart yomiko    # restart (after updates)
pm2 stop yomiko       # stop
```

Updating (keep VOICEVOX Engine running separately):

```bash
cd ~/yomiko
git pull --ff-only
npm ci
npm run build
npm run sync:commands   # only when command definitions changed
pm2 restart yomiko
```

> `ecosystem.config.cjs` parses the repository-root `.env` and passes it as environment variables,
> so no extra pm2 env loading is needed. On Node below 24 it automatically adds `--experimental-sqlite`
> for `node:sqlite` (not needed on Node 24).

#### VOICEVOX on another host

Just point `VOICEVOX_URL` in `.env` at `http://<VOICEVOX host>:50021`.
Restrict port 50021 with a firewall so only the bot host can reach it (same host, LAN, Tailscale, etc.).

### Troubleshooting

#### "Could not connect to VOICEVOX"

1. Check VOICEVOX Engine is running (`curl http://localhost:50021/version`).
2. Check the host/port in `VOICEVOX_URL` in `.env`.
3. In a split setup, check the bot host can reach TCP `50021` on the VOICEVOX host.

`/voicevox` shows connection status (version, speaker count).

#### Slash commands do not appear

- Check you ran `npm run sync:commands` (global sync can take up to an hour; use `DISCORD_GUILD_ID` guild sync for instant reflection while developing).
- You may need to re-invite the bot with the `applications.commands` scope.

#### No audio

- Check the bot is connected to VC with `/status`.
- Check the server volume is not 0 with `/status`.
- Check the VOICEVOX speaker ID exists with `/speakers`.
- Check `pm2 logs yomiko` for playback failures.

#### Fails to start with `DISCORD_TOKEN is required`

Check `.env` is at the repository root and `DISCORD_TOKEN` is set.

#### `node:sqlite` errors (Node below 24)

Use Node 24+, or start via pm2 (`ecosystem.config.cjs`), which adds `--experimental-sqlite` automatically.
Running directly, use `node --experimental-sqlite dist/index.js`.

## 🧪 Tests

```bash
npm run typecheck   # type check
npm run build       # build (dist/)
npm test            # tests (node:test)
npm run dev         # development run (tsx)
```

Tests live in `src/test/` (settings persistence, exclusion checks, dictionary, normalization,
WAV conversion, TTS cache, VOICEVOX mock integration, playback queue, command-definition identity).

`build.sh` / `build.bat` run install, typecheck, build, and tests in one command.

## 📋 Behavior notes

- Scope: messages in text channels of servers where the bot is in VC and reading is ON (bot messages, DMs, and `!` commands excluded)
- Length: normalized text up to 120 characters (runes). Longer messages are silently skipped
- Exclusions are checked in order: blocked user -> blocked channel -> allowed channels (registering any makes it a whitelist)
- Normalization: URLs/invite links become "URL", mentions become display names, channel mentions become "#channel-name", custom/Unicode emoji and code blocks are skipped, spoilers are read by content only. The dictionary replaces by longest match
- Queue: max 30. When full, automatic readings are silently dropped and `/say` returns an error
- Playback failures: retried up to 2 times at 500 ms intervals; if still failing, a public embed notifies the channel, that sentence is dropped, and playback continues
- Auto-leave: 60 seconds after being left alone in VC by default (cancelled if someone joins)

## 🧭 Design records

Design decisions are in [DESIGN.md](DESIGN.md); the feature analysis is in [docs/analysis.md](docs/analysis.md) (both Japanese).

## 🔗 Related

📜 Changelog: [CHANGELOG.md](CHANGELOG.md)
🤝 Contributing: [CONTRIBUTING.md](CONTRIBUTING.md) / [CONTRIBUTING.ja.md](CONTRIBUTING.ja.md)
🔒 Security: [SECURITY.md](SECURITY.md) / [SECURITY.ja.md](SECURITY.ja.md)

## 📄 License

[MIT License](LICENSE).
