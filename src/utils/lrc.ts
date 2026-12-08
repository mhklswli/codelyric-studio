export interface ParsedLrcLine {
  timeSec: number | null;
  text: string;
}

const LRC_TAG_REGEX = /^\[(\d{1,3}):(\d{1,2})(?:\.(\d{1,3}))?\]\s*(.*)$/;
const LRC_META_REGEX = /^\[(ti|ar|al|by|offset|re|ve):.*\]$/i;

export function formatLrcTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '00:00.00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const cs = Math.floor((seconds - Math.floor(seconds)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function formatClockTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function parseLrcText(raw: string): ParsedLrcLine[] {
  const normalized = raw.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const result: ParsedLrcLine[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (LRC_META_REGEX.test(trimmed)) {
      continue; // skip ID3-style LRC metadata header lines
    }
    const match = line.match(LRC_TAG_REGEX);
    if (match) {
      const mm = parseInt(match[1], 10);
      const ss = parseInt(match[2], 10);
      const fracStr = match[3] || '0';
      const frac = fracStr.length === 3 ? parseInt(fracStr, 10) / 1000 : parseInt(fracStr.padEnd(2, '0'), 10) / 100;
      const timeSec = mm * 60 + ss + frac;
      result.push({
        timeSec,
        text: match[4] ?? '',
      });
    } else {
      result.push({
        timeSec: null,
        text: line,
      });
    }
  }

  return result;
}

export function hasAnyLrcTimestamps(raw: string): boolean {
  return parseLrcText(raw).some((item) => item.timeSec !== null);
}

export function stripLrcTimestamps(raw: string): string {
  return parseLrcText(raw)
    .map((item) => item.text)
    .join('\n');
}

export function applyTimestampToLine(raw: string, targetLineIdx: number, timeSec: number): string {
  const parsed = parseLrcText(raw);
  if (targetLineIdx < 0 || targetLineIdx >= parsed.length) return raw;
  parsed[targetLineIdx] = {
    ...parsed[targetLineIdx],
    timeSec: Math.max(0, timeSec),
  };
  return parsed
    .map((item) => (item.timeSec !== null ? `[${formatLrcTime(item.timeSec)}]${item.text}` : item.text))
    .join('\n');
}

export function generateAutoTimestamps(raw: string, wordSpeedMs: number, lineDelayMs: number): string {
  const parsed = parseLrcText(raw);
  let cursorSec = 0.5;
  return parsed
    .map((item) => {
      const tagged = `[${formatLrcTime(cursorSec)}]${item.text}`;
      const wordsCount = Math.max(1, item.text.trim().split(/\s+/).filter(Boolean).length);
      const lineDurSec = item.text.trim() === ''
        ? Math.max(0.4, (lineDelayMs * 0.6) / 1000)
        : (wordsCount * Math.max(180, wordSpeedMs) + lineDelayMs) / 1000;
      cursorSec += lineDurSec;
      return tagged;
    })
    .join('\n');
}
