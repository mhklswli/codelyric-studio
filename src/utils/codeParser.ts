import { CodeLine, CodeStyle } from '../types';
import { parseLrcText } from './lrc';

export function splitWordsPreserveSpace(text: string): string[] {
  const tokens = String(text).match(/\S+|\s+/g);
  return tokens ?? [];
}

export function getWordTokenIndices(words: string[]): number[] {
  const indices: number[] = [];
  for (let i = 0; i < words.length; i++) {
    if (!/^\s+$/.test(words[i])) indices.push(i);
  }
  return indices;
}

export function buildStructuredCodeLines(lyricsText: string, style: CodeStyle): CodeLine[] {
  const parsedLines = parseLrcText(lyricsText);
  const structured: CodeLine[] = [];

  if (style === 'python') {
    structured.push({ id: 'hdr-0', indent: 0, isStructural: true, isEmpty: false, rawCode: 'def ungkapkan_perasaan(hati):', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'hdr-1', indent: 1, isStructural: true, isEmpty: false, rawCode: 'if hati.masih_berharap:', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'hdr-2', indent: 2, isStructural: true, isEmpty: false, rawCode: 'while True:', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
  } else if (style === 'javascript') {
    structured.push({ id: 'hdr-0', indent: 0, isStructural: true, isEmpty: false, rawCode: 'async function putarPerasaan(hati) {', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'hdr-1', indent: 1, isStructural: true, isEmpty: false, rawCode: 'try {', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'hdr-2', indent: 2, isStructural: true, isEmpty: false, rawCode: 'for (const baris of lirik) {', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
  } else if (style === 'cpp') {
    structured.push({ id: 'hdr-0', indent: 0, isStructural: true, isEmpty: false, rawCode: '#include <iostream>', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'hdr-1', indent: 0, isStructural: true, isEmpty: false, rawCode: 'int main() {', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'hdr-2', indent: 1, isStructural: true, isEmpty: false, rawCode: 'while (hati.masihAda()) {', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
  } else if (style === 'rust') {
    structured.push({ id: 'hdr-0', indent: 0, isStructural: true, isEmpty: false, rawCode: 'fn main() {', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'hdr-1', indent: 1, isStructural: true, isEmpty: false, rawCode: 'let mut hati = Hati::baru();', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'hdr-2', indent: 1, isStructural: true, isEmpty: false, rawCode: 'loop {', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
  }

  parsedLines.forEach((entry, index) => {
    const baseIndent = style === 'cpp' ? 2 : 3;
    const extraIndent = index % 4 === 1 ? 1 : 0;
    const indent = baseIndent + extraIndent;
    const isEmpty = entry.text.trim() === '';
    structured.push({
      id: `lyr-${index}`,
      indent,
      isStructural: false,
      isEmpty,
      lyric: entry.text,
      words: splitWordsPreserveSpace(entry.text),
      timeSec: entry.timeSec,
      lyricIndex: index,
    });
  });

  if (style === 'python') {
    structured.push({ id: 'ftr-0', indent: 3, isStructural: true, isEmpty: false, rawCode: 'break  # semoga lega', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
  } else if (style === 'javascript') {
    structured.push({ id: 'ftr-0', indent: 2, isStructural: true, isEmpty: false, rawCode: '}', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'ftr-1', indent: 1, isStructural: true, isEmpty: false, rawCode: '} catch (rindu) {', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'ftr-2', indent: 2, isStructural: true, isEmpty: false, rawCode: 'console.log(rindu);', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'ftr-3', indent: 1, isStructural: true, isEmpty: false, rawCode: '}', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'ftr-4', indent: 0, isStructural: true, isEmpty: false, rawCode: '}', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
  } else if (style === 'cpp') {
    structured.push({ id: 'ftr-0', indent: 1, isStructural: true, isEmpty: false, rawCode: '}', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'ftr-1', indent: 0, isStructural: true, isEmpty: false, rawCode: 'return 0;', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'ftr-2', indent: 0, isStructural: true, isEmpty: false, rawCode: '}', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
  } else if (style === 'rust') {
    structured.push({ id: 'ftr-0', indent: 2, isStructural: true, isEmpty: false, rawCode: 'break;', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'ftr-1', indent: 1, isStructural: true, isEmpty: false, rawCode: '}', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
    structured.push({ id: 'ftr-2', indent: 0, isStructural: true, isEmpty: false, rawCode: '}', lyric: '', words: [], timeSec: null, lyricIndex: -1 });
  }

  return structured;
}

export interface LyricTimelineSegment {
  lineIndex: number;
  lyricIndex: number;
  startSec: number;
  endSec: number;
  line: CodeLine;
}

/**
 * Computes an exact timeline for all lyric lines, supporting both LRC timestamp mode and manual speed mode.
 */
export function computeLyricTimeline(
  lines: CodeLine[],
  syncMode: 'manual' | 'lrc',
  wordSpeedMs: number,
  lineDelayMs: number,
  animationMode: string,
  audioDurationSec?: number | null
): { segments: LyricTimelineSegment[]; totalDurationSec: number } {
  const lyricIndices = lines
    .map((l, idx) => ({ l, idx }))
    .filter(({ l }) => !l.isStructural);

  if (lyricIndices.length === 0) {
    return { segments: [], totalDurationSec: 4 };
  }

  const hasTimestamps = lyricIndices.some(({ l }) => l.timeSec !== null);
  const useLrc = syncMode === 'lrc' && hasTimestamps;

  const segments: LyricTimelineSegment[] = [];

  if (useLrc) {
    // Fill missing timestamps monotonically
    let lastTime = 0;
    const resolvedStarts: number[] = lyricIndices.map(({ l }, i) => {
      if (l.timeSec !== null && isFinite(l.timeSec)) {
        lastTime = Math.max(lastTime, l.timeSec);
        return lastTime;
      }
      if (i === 0) {
        lastTime = 0;
        return 0;
      }
      lastTime += 2.5;
      return lastTime;
    });

    for (let i = 0; i < lyricIndices.length; i++) {
      const { l, idx } = lyricIndices[i];
      const startSec = resolvedStarts[i];
      const nextStart =
        i + 1 < lyricIndices.length
          ? resolvedStarts[i + 1]
          : Math.max(
              startSec + 3.2,
              audioDurationSec && isFinite(audioDurationSec) && audioDurationSec > startSec + 0.5
                ? audioDurationSec
                : startSec + 3.5
            );
      const endSec = Math.max(startSec + 0.4, nextStart);
      segments.push({
        lineIndex: idx,
        lyricIndex: l.lyricIndex,
        startSec,
        endSec,
        line: l,
      });
    }

    const totalDurationSec = segments[segments.length - 1].endSec + 0.8;
    return { segments, totalDurationSec };
  }

  // Manual timing mode
  let cursor = 0.45; // brief intro for structural lines
  for (let i = 0; i < lyricIndices.length; i++) {
    const { l, idx } = lyricIndices[i];
    const startSec = cursor;
    let lineActiveSec = 0.6;
    if (l.isEmpty) {
      lineActiveSec = Math.max(0.35, (lineDelayMs * 0.6) / 1000);
    } else if (animationMode === 'typewriter') {
      const charCount = Math.max(1, l.lyric.length);
      const charMs = wordSpeedMs > 180 ? 55 : wordSpeedMs;
      lineActiveSec = (charCount * charMs + lineDelayMs) / 1000;
    } else {
      const wordCount = Math.max(1, getWordTokenIndices(l.words).length);
      const wMs = wordSpeedMs < 80 ? 320 : wordSpeedMs;
      lineActiveSec = (wordCount * wMs + lineDelayMs) / 1000;
    }
    const endSec = startSec + lineActiveSec;
    segments.push({
      lineIndex: idx,
      lyricIndex: l.lyricIndex,
      startSec,
      endSec,
      line: l,
    });
    cursor = endSec;
  }

  const totalDurationSec = cursor + 0.8;
  return { segments, totalDurationSec };
}
