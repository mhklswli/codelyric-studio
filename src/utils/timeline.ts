import { AnimationMode, CodeLine } from '../types';
import { getWordTokenIndices, LyricTimelineSegment } from './codeParser';

export interface EvaluatedPlaybackFrame {
  activeSegmentIdx: number; // -1 if before first segment
  activeLineIndex: number;  // index in CodeLine[]
  visibleUnits: number;     // word token index (count) or char count in typewriter
  wordProgressFrac: number; // 0..1 progress within active word/transition
  lineEnterProgress: number;// 0..1 progress since line became active
  isFinished: boolean;
}

export function evaluateTimelineAt(
  lines: CodeLine[],
  segments: LyricTimelineSegment[],
  timeSec: number,
  totalDurationSec: number,
  animationMode: AnimationMode,
  lineDelayMs: number,
  syncMode: 'manual' | 'lrc'
): EvaluatedPlaybackFrame {
  if (segments.length === 0) {
    return {
      activeSegmentIdx: -1,
      activeLineIndex: Math.max(0, lines.length - 1),
      visibleUnits: 0,
      wordProgressFrac: 0,
      lineEnterProgress: 1,
      isFinished: true,
    };
  }

  if (timeSec >= totalDurationSec) {
    const lastSeg = segments[segments.length - 1];
    const totalUnits =
      animationMode === 'typewriter'
        ? lastSeg.line.lyric.length
        : getWordTokenIndices(lastSeg.line.words).length;
    return {
      activeSegmentIdx: segments.length - 1,
      activeLineIndex: lines.length - 1,
      visibleUnits: totalUnits + 1,
      wordProgressFrac: 1,
      lineEnterProgress: 1,
      isFinished: true,
    };
  }

  // Before first lyric segment
  if (timeSec < segments[0].startSec) {
    return {
      activeSegmentIdx: -1,
      activeLineIndex: Math.max(0, segments[0].lineIndex - 1),
      visibleUnits: 0,
      wordProgressFrac: 0,
      lineEnterProgress: Math.min(1, timeSec / Math.max(0.2, segments[0].startSec)),
      isFinished: false,
    };
  }

  // Find active segment
  let segIdx = segments.length - 1;
  for (let i = 0; i < segments.length; i++) {
    if (timeSec >= segments[i].startSec && timeSec < segments[i].endSec) {
      segIdx = i;
      break;
    }
    if (timeSec < segments[i].startSec) {
      segIdx = Math.max(0, i - 1);
      break;
    }
  }

  const seg = segments[segIdx];
  const segDuration = Math.max(0.25, seg.endSec - seg.startSec);
  const elapsed = Math.max(0, timeSec - seg.startSec);

  const holdSec =
    syncMode === 'lrc'
      ? Math.min(0.6, segDuration * 0.22)
      : Math.min(segDuration * 0.75, lineDelayMs / 1000);

  const revealDuration = Math.max(0.18, segDuration - holdSec);
  const progress = Math.min(1, Math.max(0, elapsed / revealDuration));
  const lineEnterProgress = Math.min(1, elapsed / 0.36);

  if (seg.line.isEmpty) {
    return {
      activeSegmentIdx: segIdx,
      activeLineIndex: seg.lineIndex,
      visibleUnits: 0,
      wordProgressFrac: 1,
      lineEnterProgress,
      isFinished: false,
    };
  }

  if (animationMode === 'typewriter') {
    const len = seg.line.lyric.length;
    const exact = progress * len;
    const visibleUnits = progress >= 1 ? len : Math.floor(exact);
    return {
      activeSegmentIdx: segIdx,
      activeLineIndex: seg.lineIndex,
      visibleUnits,
      wordProgressFrac: exact - Math.floor(exact),
      lineEnterProgress,
      isFinished: false,
    };
  }

  const wordIndices = getWordTokenIndices(seg.line.words);
  const totalWords = Math.max(1, wordIndices.length);
  const exact = progress * totalWords;
  const visibleUnits = progress >= 1 ? totalWords : Math.min(totalWords - 1, Math.floor(exact));

  return {
    activeSegmentIdx: segIdx,
    activeLineIndex: seg.lineIndex,
    visibleUnits,
    wordProgressFrac: progress >= 1 ? 1 : exact - Math.floor(exact),
    lineEnterProgress,
    isFinished: false,
  };
}
