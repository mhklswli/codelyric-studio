import React, { useEffect, useMemo, useRef } from 'react';
import { FileCode2 } from 'lucide-react';
import {
  AnimationMode,
  AspectRatio,
  BackgroundConfig,
  CodeLine,
  CodeStyle,
  DisplayMode,
  ThemeConfig,
} from '../types';
import { CODE_STYLE_DEFAULTS } from '../constants/themes';
import { getWordTokenIndices } from '../utils/codeParser';
import { EvaluatedPlaybackFrame } from '../utils/timeline';

interface StagePreviewProps {
  theme: ThemeConfig;
  aspectRatio: AspectRatio;
  codeStyle: CodeStyle;
  filename: string;
  watermark: string;
  fontSize: number;
  indentRainbow: boolean;
  showLineNumbers: boolean;
  animationMode: AnimationMode;
  displayMode: DisplayMode;
  background: BackgroundConfig;
  lines: CodeLine[];
  evalFrame: EvaluatedPlaybackFrame;
  isPlaying: boolean;
  isStaticPreview: boolean;
  audioTrackName: string;
  audioStatusText: string;
  visualizerCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  clockTick: number;
}

const GLITCH_CHARSET = '!@#$%^&*<>?/\\[]{}01█▓▒░';
const MATRIX_CHARSET = 'アイウエオカキクケコサシスセソタチツテト0123456789';

function scrambleWord(word: string, seed: number, progress: number, charset: string): string {
  const chars = Array.from(word);
  const revealed = Math.floor(progress * chars.length);
  return chars
    .map((ch, i) => {
      if (ch === ' ' || i < revealed) return ch;
      const hash = Math.abs(Math.floor(Math.sin(seed * 47.3 + i * 19.1) * 10000));
      return charset[hash % charset.length];
    })
    .join('');
}

function renderStructuralTokens(rawCode: string, theme: ThemeConfig): React.ReactNode {
  const tokenRegex = /(".*?"|'.*?'|\/\/.*$|#.*$|\b(?:def|if|while|True|break|return|async|function|try|catch|for|const|let|of|int|include|loop|fn|mut|match)\b|\b(?:print|console|log|main|ungkapkan_perasaan|putarPerasaan|masih_berharap|masihAda|Hati|baru)\b|\b(?:std|cout|endl|String|Status|Menunggu)\b)/g;
  const parts = rawCode.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^(".*"|'.*')$/.test(part)) {
      return <span key={idx} style={{ color: theme.string }}>{part}</span>;
    }
    if (/^(\/\/|#)/.test(part)) {
      return <span key={idx} style={{ color: theme.comment }}>{part}</span>;
    }
    if (/^(def|if|while|True|break|return|async|function|try|catch|for|const|let|of|int|include|loop|fn|mut|match)$/.test(part)) {
      return <span key={idx} style={{ color: theme.keyword }}>{part}</span>;
    }
    if (/^(print|console|log|main|ungkapkan_perasaan|putarPerasaan|masih_berharap|masihAda|Hati|baru)$/.test(part)) {
      return <span key={idx} style={{ color: theme.func }}>{part}</span>;
    }
    if (/^(std|cout|endl|String|Status|Menunggu)$/.test(part)) {
      return <span key={idx} style={{ color: theme.type }}>{part}</span>;
    }
    return <span key={idx} style={{ color: theme.punctuation }}>{part}</span>;
  });
}

export const StagePreview: React.FC<StagePreviewProps> = ({
  theme,
  aspectRatio,
  codeStyle,
  filename,
  watermark,
  fontSize,
  indentRainbow,
  showLineNumbers,
  animationMode,
  displayMode,
  background,
  lines,
  evalFrame,
  isPlaying,
  isStaticPreview,
  audioTrackName,
  audioStatusText,
  visualizerCanvasRef,
  clockTick,
}) => {
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (scrollAreaRef.current && !isStaticPreview && displayMode === 'scroll') {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [evalFrame.activeLineIndex, isStaticPreview, displayMode]);

  useEffect(() => {
    if (bgVideoRef.current && background.type === 'video' && background.mediaUrl) {
      bgVideoRef.current.play().catch(() => {});
    }
  }, [background.type, background.mediaUrl]);

  const ratioClass = useMemo(() => {
    if (aspectRatio === '16:9') return 'max-w-full aspect-video';
    if (aspectRatio === '1:1') return 'max-w-[520px] aspect-square';
    return 'max-w-[420px] aspect-[9/16]';
  }, [aspectRatio]);

  const stageStyle = useMemo<React.CSSProperties>(() => {
    if (background.type === 'gradient') {
      return {
        backgroundImage: `linear-gradient(${background.gradientAngle}deg, ${background.gradientColor1}, ${background.gradientColor2})`,
      };
    }
    if (background.type === 'theme') {
      return {
        backgroundImage: theme.stageGradientCss,
      };
    }
    return {
      backgroundColor: '#05070d',
    };
  }, [background, theme]);

  const linesToDisplay = useMemo(() => {
    if (displayMode === 'single-line') {
      const headers = lines.filter((l) => l.isStructural && l.id.startsWith('hdr-'));
      if (isStaticPreview) {
        const firstLyric = lines.find((l) => !l.isStructural && !l.isEmpty);
        return {
          mode: 'single-line' as const,
          headers,
          activeLine: firstLyric ?? null,
          activeRowIndex: firstLyric ? lines.indexOf(firstLyric) : 0,
          nextLyric: lines.find((l) => !l.isStructural && l !== firstLyric && !l.isEmpty) ?? null,
        };
      }
      const active = lines[evalFrame.activeLineIndex] ?? null;
      const nextLyric = lines.slice(evalFrame.activeLineIndex + 1).find((l) => !l.isStructural && !l.isEmpty) ?? null;
      return {
        mode: 'single-line' as const,
        headers,
        activeLine: active && !active.isStructural ? active : null,
        activeRowIndex: evalFrame.activeLineIndex,
        nextLyric,
      };
    }

    if (isStaticPreview) {
      return {
        mode: 'scroll' as const,
        items: lines.map((line, index) => ({ line, index })),
      };
    }

    const end = Math.max(0, Math.min(evalFrame.activeLineIndex, lines.length - 1));
    return {
      mode: 'scroll' as const,
      items: lines.slice(0, end + 1).map((line, index) => ({ line, index })),
    };
  }, [displayMode, lines, isStaticPreview, evalFrame.activeLineIndex]);

  const renderIndentGuides = (indentCount: number) => {
    if (indentCount <= 0) return null;
    return (
      <span className="inline-flex items-stretch select-none shrink-0 mr-1.5">
        {Array.from({ length: indentCount }).map((_, lvl) => (
          <span
            key={lvl}
            aria-hidden="true"
            className={`indent-block ${indentRainbow ? `indent-level-${lvl % 4}` : 'indent-guide-only'}`}
          />
        ))}
      </span>
    );
  };

  const renderLyricContent = (line: CodeLine, isCurrent: boolean, isPast: boolean) => {
    if (animationMode === 'typewriter') {
      const visChars = isStaticPreview || isPast ? line.lyric.length : isCurrent ? Math.min(line.lyric.length, evalFrame.visibleUnits) : 0;
      const shown = line.lyric.slice(0, visChars);
      const rest = line.lyric.slice(visChars);
      return (
        <span className="lyric-words mode-typewriter">
          <span style={{ color: theme.string }}>{shown}</span>
          {isCurrent && !isStaticPreview && visChars < line.lyric.length && (
            <span className="opacity-25" style={{ color: theme.string }}>{rest}</span>
          )}
        </span>
      );
    }

    const wordIndices = getWordTokenIndices(line.words);
    const activeTokenIdx =
      isStaticPreview || isPast
        ? 9999
        : isCurrent
        ? evalFrame.visibleUnits < wordIndices.length
          ? wordIndices[evalFrame.visibleUnits]
          : 9999
        : -1;

    return (
      <span
        className={`lyric-words mode-${animationMode}`}
        style={{
          ['--word-glow' as string]: theme.activeGlow,
          ['--line-accent' as string]: theme.lineAccent,
        }}
      >
        {line.words.map((token, tIdx) => {
          const isSpace = /^\s+$/.test(token);
          if (isSpace) {
            return (
              <span key={tIdx} className="word-token" style={{ color: theme.string }}>
                {token}
              </span>
            );
          }

          let cls = 'word-upcoming';
          let color = theme.string;
          let displayText = token;

          if (isStaticPreview || isPast || tIdx < activeTokenIdx) {
            cls = 'word-past';
            if (animationMode === 'matrix') color = '#86efac';
          } else if (tIdx === activeTokenIdx && isCurrent) {
            cls = 'word-active';
            color = animationMode === 'matrix' ? '#86efac' : theme.activeWord;
            if (animationMode === 'glitch') {
              displayText = scrambleWord(token, clockTick + tIdx, Math.min(1, evalFrame.wordProgressFrac * 1.45), GLITCH_CHARSET);
            } else if (animationMode === 'matrix') {
              displayText = scrambleWord(token, clockTick + tIdx, Math.min(1, evalFrame.wordProgressFrac * 1.35), MATRIX_CHARSET);
            }
          } else if (animationMode === 'matrix' && isCurrent) {
            displayText = scrambleWord(token, Math.floor(clockTick / 2) + tIdx, 0, MATRIX_CHARSET);
          }

          return (
            <span
              key={tIdx}
              className={`word-token ${cls}`}
              style={{
                color,
                ['--word-glow' as string]: animationMode === 'matrix' ? 'rgba(34,197,94,0.9)' : theme.activeGlow,
              }}
            >
              {displayText}
            </span>
          );
        })}
      </span>
    );
  };

  const renderCodeRow = (line: CodeLine, rowNum: number, isCurrent: boolean, isPast: boolean, extraClass = '') => {
    const activeRow = isCurrent && !isStaticPreview && !line.isStructural;
    return (
      <div
        key={`${line.id}-${rowNum}`}
        className={`flex items-start gap-2.5 leading-7 px-2 -mx-2 ${activeRow ? 'active-lyric-row' : ''} ${extraClass}`}
        style={activeRow ? { ['--line-accent' as string]: theme.lineAccent } : undefined}
      >
        {showLineNumbers && (
          <span
            className="select-none w-6 text-right shrink-0 text-[11px] leading-7 tabular-nums"
            style={{ color: theme.lineNum }}
          >
            {String(rowNum).padStart(2, '0')}
          </span>
        )}
        <div className="flex items-start flex-1 min-w-0">
          {renderIndentGuides(line.indent)}
          {line.isStructural ? (
            <span className="truncate">{renderStructuralTokens(line.rawCode || '', theme)}</span>
          ) : line.isEmpty ? (
            <span className="select-none opacity-40">&nbsp;</span>
          ) : (
            <div className="break-words flex-1 min-w-0">
              {codeStyle === 'python' && (
                <>
                  <span style={{ color: theme.func }}>print</span>
                  <span style={{ color: theme.punctuation }}>(</span>
                  <span style={{ color: theme.string }}>"</span>
                  {renderLyricContent(line, isCurrent, isPast)}
                  <span style={{ color: theme.string }}>"</span>
                  <span style={{ color: theme.punctuation }}>)</span>
                </>
              )}
              {codeStyle === 'javascript' && (
                <>
                  <span style={{ color: theme.type }}>console</span>
                  <span style={{ color: theme.punctuation }}>.</span>
                  <span style={{ color: theme.func }}>log</span>
                  <span style={{ color: theme.punctuation }}>(</span>
                  <span style={{ color: theme.string }}>"</span>
                  {renderLyricContent(line, isCurrent, isPast)}
                  <span style={{ color: theme.string }}>"</span>
                  <span style={{ color: theme.punctuation }}>);</span>
                </>
              )}
              {codeStyle === 'cpp' && (
                <>
                  <span style={{ color: theme.type }}>std</span>
                  <span style={{ color: theme.punctuation }}>::</span>
                  <span style={{ color: theme.func }}>cout</span>
                  <span style={{ color: theme.punctuation }}> &lt;&lt; </span>
                  <span style={{ color: theme.string }}>"</span>
                  {renderLyricContent(line, isCurrent, isPast)}
                  <span style={{ color: theme.string }}>"</span>
                  <span style={{ color: theme.punctuation }}> &lt;&lt; </span>
                  <span style={{ color: theme.type }}>std</span>
                  <span style={{ color: theme.punctuation }}>::</span>
                  <span style={{ color: theme.func }}>endl</span>
                  <span style={{ color: theme.punctuation }}>;</span>
                </>
              )}
              {codeStyle === 'rust' && (
                <>
                  <span style={{ color: theme.func }}>println!</span>
                  <span style={{ color: theme.punctuation }}>(</span>
                  <span style={{ color: theme.string }}>"</span>
                  {renderLyricContent(line, isCurrent, isPast)}
                  <span style={{ color: theme.string }}>"</span>
                  <span style={{ color: theme.punctuation }}>);</span>
                </>
              )}
              {activeRow && (
                <span
                  className={`inline-block align-middle ml-1 animate-cursor-blink ${
                    animationMode === 'typewriter' ? 'w-2 h-4' : 'w-[2px] h-4 opacity-75'
                  }`}
                  style={{ backgroundColor: theme.cursor }}
                />
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const commentPrefix = codeStyle === 'python' ? '#' : '//';

  return (
    <div
      id="stage-container"
      style={stageStyle}
      className={`${ratioClass} w-full rounded-[26px] p-4 sm:p-6 flex items-center justify-center relative overflow-hidden shadow-2xl border border-white/10 transition-all duration-300`}
    >
      {/* Custom Image / Video Background */}
      {background.type === 'image' && background.mediaUrl && (
        <>
          <img
            src={background.mediaUrl}
            alt={background.mediaName || 'Custom Background'}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            style={{ filter: background.blurPx > 0 ? `blur(${background.blurPx}px)` : undefined, transform: 'scale(1.04)' }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundColor: `rgba(0, 0, 0, ${background.overlayOpacity})` }}
          />
        </>
      )}

      {background.type === 'video' && background.mediaUrl && (
        <>
          <video
            ref={bgVideoRef}
            src={background.mediaUrl}
            muted
            loop
            autoPlay
            playsInline
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            style={{ filter: background.blurPx > 0 ? `blur(${background.blurPx}px)` : undefined, transform: 'scale(1.04)' }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundColor: `rgba(0, 0, 0, ${background.overlayOpacity})` }}
          />
        </>
      )}

      {/* Theme ambient glows */}
      {background.type === 'theme' && (
        <>
          <div
            className="absolute -top-24 -left-20 w-72 h-72 rounded-full blur-3xl pointer-events-none transition-colors duration-500"
            style={{ backgroundColor: theme.glow1Color }}
          />
          <div
            className="absolute -bottom-24 -right-16 w-72 h-72 rounded-full blur-3xl pointer-events-none transition-colors duration-500"
            style={{ backgroundColor: theme.glow2Color }}
          />
        </>
      )}

      <div className="absolute inset-0 stage-grid opacity-35 pointer-events-none" />

      {/* macOS IDE Window */}
      <div
        className="w-full h-full max-h-full rounded-2xl overflow-hidden flex flex-col border border-white/10 relative z-10 transition-colors duration-300"
        style={{
          backgroundColor: theme.windowBg,
          boxShadow: '0 30px 80px -20px rgba(0,0,0,0.85)',
        }}
      >
        {/* Title Bar */}
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 border-b border-white/10 bg-black/25 select-none">
          <div className="flex items-center gap-1.5 w-16 shrink-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
          </div>
          <div className="min-w-0 flex-1 max-w-[240px] mx-auto flex items-center justify-center gap-2 px-3 py-1 rounded-lg bg-white/5 border border-white/10 text-xs font-mono text-slate-200">
            <FileCode2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="truncate">{filename}</span>
          </div>
          <div className="w-16 shrink-0 text-right">
            <span className="text-[10px] font-mono tracking-wider text-slate-400">
              {CODE_STYLE_DEFAULTS[codeStyle].badge}
            </span>
          </div>
        </div>

        {/* Breadcrumb */}
        <div className="px-4 py-1.5 text-[11px] font-mono text-slate-500 border-b border-white/5 flex items-center justify-between gap-3 bg-black/15">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span>src</span>
            <span className="text-slate-600">›</span>
            <span>lyrics</span>
            <span className="text-slate-600">›</span>
            <span className="text-slate-300 truncate">{filename}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-indigo-300/80 hidden sm:inline">{animationMode}</span>
            <span className="text-emerald-400/90">UTF-8</span>
          </div>
        </div>

        {/* Editor Body */}
        <div
          ref={scrollAreaRef}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 font-mono relative flex flex-col"
          style={{
            fontSize: `${fontSize}px`,
            lineHeight: fontSize >= 18 ? '2rem' : fontSize >= 16 ? '1.85rem' : '1.75rem',
          }}
        >
          <div className="italic mb-3 select-none text-[11px] sm:text-xs" style={{ color: theme.comment }}>
            {commentPrefix} Now playing: {filename} — {animationMode} mode
          </div>

          {linesToDisplay.mode === 'scroll' ? (
            <div className="space-y-0.5 pb-6">
              {linesToDisplay.items.map(({ line, index }) => {
                const isCurrent = !isStaticPreview && index === evalFrame.activeLineIndex;
                const isPast = isStaticPreview || index < evalFrame.activeLineIndex;
                return renderCodeRow(line, index + 1, isCurrent, isPast);
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between pb-4">
              <div className="space-y-0.5 opacity-75">
                {linesToDisplay.headers.map((hdr, idx) => renderCodeRow(hdr, idx + 1, false, true))}
              </div>

              <div className="my-auto py-4">
                {linesToDisplay.activeLine ? (
                  <div key={linesToDisplay.activeLine.id} className="focus-line-enter">
                    {renderCodeRow(
                      linesToDisplay.activeLine,
                      linesToDisplay.activeRowIndex + 1,
                      !isStaticPreview,
                      isStaticPreview
                    )}
                    {linesToDisplay.nextLyric && (
                      <p
                        className="mt-3 pl-9 text-xs opacity-35 truncate select-none"
                        style={{ color: theme.comment }}
                      >
                        next: "{linesToDisplay.nextLyric.lyric}"
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs italic opacity-50 pl-6" style={{ color: theme.comment }}>
                    Menunggu baris lirik berikutnya...
                  </p>
                )}
              </div>
              <div />
            </div>
          )}
        </div>

        {/* Footer Now Playing */}
        <div className="px-3.5 py-2.5 border-t border-white/10 bg-black/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`${isPlaying ? '' : 'eq-paused'} flex items-end gap-[2px] h-4 w-5 shrink-0`}>
              <span className="eq-bar h-2" />
              <span className="eq-bar h-4" />
              <span className="eq-bar h-3" />
              <span className="eq-bar h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-200 font-medium truncate">{audioTrackName}</p>
              <p className="text-[10px] text-slate-400 truncate">{audioStatusText}</p>
            </div>
          </div>
          <canvas
            ref={visualizerCanvasRef}
            width={112}
            height={26}
            className="shrink-0 rounded-md bg-black/25 border border-white/5"
          />
        </div>
      </div>

      {/* Custom Watermark */}
      {watermark.trim() && (
        <div className="absolute bottom-2 left-0 right-0 text-center pointer-events-none z-20">
          <span className="text-[9px] sm:text-[10px] font-mono tracking-[0.26em] uppercase text-white/40">
            {watermark}
          </span>
        </div>
      )}
    </div>
  );
};
