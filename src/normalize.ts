// ==========================================
// 📝 読み上げ前の本文正規化
// ==========================================
// 読み上げ前の本文正規化（元の yomiage には無かった改善）。
// 辞書を適用し、URL・メンション・絵文字・コードブロックを
// 読みやすい形に直してから VOICEVOX へ渡す。
export interface NormalizeContext {
  resolveUser?: (id: string) => string | null;
  resolveChannel?: (id: string) => string | null;
  resolveRole?: (id: string) => string | null;
}

export interface DictEntryLike {
  word: string;
  reading: string;
}

// 📌 ルーン数（[...text].length と同じ）
export function runeLength(text: string): number {
  return [...text].length;
}

export function truncateRunes(text: string, maxRunes: number): string {
  const runes = [...text];
  return runes.length <= maxRunes ? text : runes.slice(0, maxRunes).join("");
}

// 📝 辞書置換は最長一致の単一パスで行う。
// 左から右へ走査し、各位置で最も長く一致するエントリを採用する。
// 置換後の読みは再走査しないため、「猫→犬」と「犬→いぬ」が両方ある場合に
// 猫 が いぬ まで化けるような連鎖置換は起きない。
function applyDict(text: string, dict: DictEntryLike[]): string {
  const entries = dict.filter((entry) => entry.word.length > 0);
  if (entries.length === 0 || text.length === 0) return text;
  // 📌 先頭文字ごとに候補をまとめ、候補の中では長い順に並べておく。
  const byFirstChar = new Map<string, DictEntryLike[]>();
  for (const entry of entries) {
    const key = entry.word.charAt(0);
    const list = byFirstChar.get(key);
    if (list) list.push(entry);
    else byFirstChar.set(key, [entry]);
  }
  for (const list of byFirstChar.values()) {
    list.sort((a, b) => b.word.length - a.word.length);
  }
  let out = "";
  let i = 0;
  while (i < text.length) {
    let hit: DictEntryLike | null = null;
    const candidates = byFirstChar.get(text.charAt(i));
    if (candidates) {
      for (const entry of candidates) {
        if (text.startsWith(entry.word, i)) {
          hit = entry;
          break;
        }
      }
    }
    if (hit) {
      out += hit.reading;
      i += hit.word.length;
    } else {
      out += text.charAt(i);
      i += 1;
    }
  }
  return out;
}

const URL_PATTERN = /https?:\/\/[^\s<>()\[\]{}"']+/g;
const INVITE_PATTERN = /(?:discord\.gg|discord\.com\/invite)\/[A-Za-z0-9_-]+/g;

export function normalizeText(
  text: string,
  dict: DictEntryLike[],
  ctx: NormalizeContext = {},
): string {
  let result = applyDict(text, dict);

  // 📝 コードブロックとインラインコードは読まない
  result = result.replace(/```[\s\S]*?```/g, "");
  result = result.replace(/`[^`\n]*`/g, "");
  // 📝 カスタム絵文字は読まない（`>` を含むため Markdown 除去より先に処理）
  result = result.replace(/<a?:[A-Za-z0-9_]+:\d+>/g, "");
  // 📝 Markdown 記号を落とす。行頭の `#`・`>` だけを対象にするのは、
  // メンション構文（`<@123>` や `#チャンネル名`）を壊さないため。
  // `*_~` は文中のどこにあっても除去する。
  result = result.replace(/^#+\s?/gm, "");
  result = result.replace(/^>\s?/gm, "");
  result = result.replace(/[*_~]/g, "");
  // 🔗 URL と招待リンクは「URL」と読む
  result = result.replace(URL_PATTERN, "URL");
  result = result.replace(INVITE_PATTERN, "URL");
  // 💬 ユーザーメンションは表示名（取れなければ「メンション」）
  result = result.replace(
    /<@!?(\d+)>/g,
    (_match, id: string) => ctx.resolveUser?.(id) ?? "メンション",
  );
  // 💬 ロールメンションはロール名（取れなければ「メンション」）
  result = result.replace(
    /<@&(\d+)>/g,
    (_match, id: string) => ctx.resolveRole?.(id) ?? "メンション",
  );
  // 💬 チャンネルメンションは「#チャンネル名」（取れなければ「チャンネル」）
  result = result.replace(/<#(\d+)>/g, (_match, id: string) => {
    const name = ctx.resolveChannel?.(id);
    return name ? `#${name}` : "チャンネル";
  });
  // 📝 スポイラーは中身だけ読む
  result = result.replace(/\|\|([\s\S]*?)\|\|/g, "$1");
  // 📝 Unicode 絵文字は読まない
  result = result.replace(/\p{Extended_Pictographic}/gu, "");
  // 📝 改行は空白に変え、空白の連続を整える
  result = result.replace(/[\r\n]+/g, " ");
  result = result.replace(/\s+/g, " ").trim();
  return result;
}
