import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import {
  AnimationMode,
  AspectRatio,
  BackgroundConfig,
  CodeLine,
  CodeStyle,
  DisplayMode,
  ExportOptions,
  ThemeConfig,
} from '../types';
import { CODE_STYLE_DEFAULTS } from '../constants/themes';
import { getWordTokenIndices, LyricTimelineSegment } from './codeParser';
import { evaluateTimelineAt } from './timeline';

export interface RenderSceneParams {
  aspectRatio: AspectRatio;
  theme: ThemeConfig;
  codeStyle: CodeStyle;
  filename: string;
  watermark: string;
  animationMode: AnimationMode;
  displayMode: DisplayMode;
  syncMode: 'manual' | 'lrc';
  lineDelayMs: number;
  fontSize: number;
  indentRainbow: boolean;
  showLineNumbers: boolean;
  background: BackgroundConfig;
  lines: CodeLine[];
  segments: LyricTimelineSegment[];
  totalDurationSec: number;
  audioTrackName: string;
}

export function getExportDimensions(aspectRatio: AspectRatio, resolution: ExportOptions['resolution']): { width: number; height: number } {
  const shortSide = resolution === '4k' ? 2160 : resolution === '1080p' ? 1080 : 720;
  if (aspectRatio === '16:9') {
    const height = shortSide;
    const width = Math.round((height * 16) / 9);
    return { width: width % 2 === 0 ? width : width + 1, height };
  }
  if (aspectRatio === '1:1') {
    return { width: shortSide, height: shortSide };
  }
  // 9:16
  const width = shortSide;
  const height = Math.round((width * 16) / 9);
  return { width, height: height % 2 === 0 ? height : height + 1 };
}

function drawRoundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

const GLITCH_CHARS = '!@#$%^&*<>?/\\[]{}01█▓▒░';
const MATRIX_CHARS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789ABCDEF';

function scrambleTextDeterministic(text: string, seed: number, progress: number, charset: string): string {
  const chars = Array.from(text);
  const revealedCount = Math.floor(progress * chars.length);
  return chars
    .map((ch, idx) => {
      if (ch === ' ' || idx < revealedCount) return ch;
      const hash = Math.abs(Math.floor(Math.sin(seed * 91.7 + idx * 17.3) * 10000));
      return charset[hash % charset.length];
    })
    .join('');
}

function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  media: HTMLImageElement | HTMLVideoElement,
  mediaW: number,
  mediaH: number,
  canvasW: number,
  canvasH: number
) {
  if (!mediaW || !mediaH) return;
  const scale = Math.max(canvasW / mediaW, canvasH / mediaH);
  const drawW = mediaW * scale;
  const drawH = mediaH * scale;
  const dx = (canvasW - drawW) / 2;
  const dy = (canvasH - drawH) / 2;
  ctx.drawImage(media, dx, dy, drawW, drawH);
}

interface DrawableResources {
  bgImage: HTMLImageElement | null;
  bgVideo: HTMLVideoElement | null;
  audioWaveformPeaks: Float32Array | null;
}

export function drawStageFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  scene: RenderSceneParams,
  resources: DrawableResources
) {
  const { theme, background, aspectRatio } = scene;
  const scale = width / (aspectRatio === '16:9' ? 1280 : aspectRatio === '1:1' ? 720 : 720);

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Background Layer
  if (background.type === 'gradient') {
    const rad = ((background.gradientAngle - 90) * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const len = Math.max(width, height) * 0.72;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len
    );
    grad.addColorStop(0, background.gradientColor1);
    grad.addColorStop(1, background.gradientColor2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (background.type === 'image' && resources.bgImage) {
    ctx.save();
    if (background.blurPx > 0) {
      ctx.filter = `blur(${Math.round(background.blurPx * scale)}px)`;
    }
    drawCoverMedia(ctx, resources.bgImage, resources.bgImage.naturalWidth, resources.bgImage.naturalHeight, width, height);
    ctx.restore();
    ctx.fillStyle = `rgba(0, 0, 0, ${background.overlayOpacity})`;
    ctx.fillRect(0, 0, width, height);
  } else if (background.type === 'video' && resources.bgVideo && resources.bgVideo.readyState >= 2) {
    ctx.save();
    if (background.blurPx > 0) {
      ctx.filter = `blur(${Math.round(background.blurPx * scale)}px)`;
    }
    drawCoverMedia(ctx, resources.bgVideo, resources.bgVideo.videoWidth, resources.bgVideo.videoHeight, width, height);
    ctx.restore();
    ctx.fillStyle = `rgba(0, 0, 0, ${background.overlayOpacity})`;
    ctx.fillRect(0, 0, width, height);
  } else {
    // Theme Default Gradient + Ambient Glows
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, theme.stageColors[0]);
    grad.addColorStop(0.5, theme.stageColors[1]);
    grad.addColorStop(1, theme.stageColors[2]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const g1 = ctx.createRadialGradient(width * 0.16, height * 0.12, 0, width * 0.16, height * 0.12, width * 0.55);
    g1.addColorStop(0, theme.glow1Color);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);

    const g2 = ctx.createRadialGradient(width * 0.85, height * 0.88, 0, width * 0.85, height * 0.88, width * 0.55);
    g2.addColorStop(0, theme.glow2Color);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle grid pattern
  const gridStep = Math.round(46 * scale);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
  ctx.lineWidth = Math.max(1, scale);
  ctx.beginPath();
  for (let gx = 0; gx < width; gx += gridStep) {
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
  }
  for (let gy = 0; gy < height; gy += gridStep) {
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
  }
  ctx.stroke();

  // 2. IDE Window Box
  const padX = Math.round((aspectRatio === '16:9' ? 88 : 42) * scale);
  const padTop = Math.round((aspectRatio === '16:9' ? 46 : 54) * scale);
  const padBottom = Math.round((aspectRatio === '16:9' ? 54 : 68) * scale);
  const winX = padX;
  const winY = padTop;
  const winW = width - padX * 2;
  const winH = height - padTop - padBottom;
  const winR = Math.round(24 * scale);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = Math.round(48 * scale);
  ctx.shadowOffsetY = Math.round(20 * scale);
  drawRoundRectPath(ctx, winX, winY, winW, winH, winR);
  ctx.fillStyle = theme.windowBg;
  ctx.fill();
  ctx.restore();

  // Window border
  ctx.save();
  drawRoundRectPath(ctx, winX, winY, winW, winH, winR);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.stroke();
  ctx.clip();

  // Title Bar
  const titleH = Math.round(56 * scale);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.fillRect(winX, winY, winW, titleH);

  // Traffic lights
  const dotY = winY + titleH / 2;
  const dotR = Math.round(7.5 * scale);
  const dotColors = ['#ff5f56', '#ffbd2e', '#27c93f'];
  dotColors.forEach((c, idx) => {
    ctx.beginPath();
    ctx.arc(winX + Math.round((26 + idx * 24) * scale), dotY, dotR, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });

  // Filename pill in titlebar
  const tabW = Math.min(Math.round(320 * scale), winW * 0.45);
  const tabH = Math.round(32 * scale);
  const tabX = winX + (winW - tabW) / 2;
  const tabY = winY + (titleH - tabH) / 2;
  drawRoundRectPath(ctx, tabX, tabY, tabW, tabH, Math.round(10 * scale));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = Math.max(1, scale);
  ctx.stroke();

  ctx.fillStyle = '#e2e8f0';
  ctx.font = `600 ${Math.round(15 * scale)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(scene.filename, winX + winW / 2, dotY);

  // Language badge right
  const langLabel = CODE_STYLE_DEFAULTS[scene.codeStyle].badge;
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 ${Math.round(12 * scale)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'right';
  ctx.fillText(langLabel, winX + winW - Math.round(24 * scale), dotY);

  // Titlebar bottom border
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(winX, winY + titleH, winW, Math.max(1, scale));

  // Breadcrumb bar
  const breadH = Math.round(36 * scale);
  const breadY = winY + titleH;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(winX, breadY, winW, breadH);
  ctx.fillStyle = '#64748b';
  ctx.font = `500 ${Math.round(13 * scale)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'left';
  ctx.fillText(`src  ›  lyrics  ›  ${scene.filename}`, winX + Math.round(24 * scale), breadY + breadH / 2);
  ctx.fillStyle = '#34d399';
  ctx.textAlign = 'right';
  ctx.fillText('UTF-8', winX + winW - Math.round(24 * scale), breadY + breadH / 2);

  // Footer Now Playing Bar
  const footerH = Math.round(62 * scale);
  const footerY = winY + winH - footerH;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(winX, footerY, winW, footerH);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(winX, footerY, winW, Math.max(1, scale));

  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 ${Math.round(13 * scale)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(scene.audioTrackName || 'CodeLyric Studio', winX + Math.round(24 * scale), footerY + Math.round(24 * scale));
  ctx.fillStyle = '#64748b';
  ctx.font = `500 ${Math.round(11 * scale)}px "JetBrains Mono", monospace`;
  ctx.fillText(
    scene.syncMode === 'lrc' ? 'LRC Timestamp Sync' : `${scene.animationMode} mode`,
    winX + Math.round(24 * scale),
    footerY + Math.round(44 * scale)
  );

  // Mini visualizer bars in footer
  const barsCount = 16;
  const barW = Math.round(5 * scale);
  const barGap = Math.round(4 * scale);
  const vizTotalW = barsCount * barW + (barsCount - 1) * barGap;
  const vizX = winX + winW - Math.round(24 * scale) - vizTotalW;
  const maxBarH = Math.round(28 * scale);
  for (let b = 0; b < barsCount; b++) {
    let amp = 0.25 + 0.55 * Math.abs(Math.sin(timeSec * 5.2 + b * 0.65));
    if (resources.audioWaveformPeaks && resources.audioWaveformPeaks.length > 0) {
      const pIdx = Math.min(
        resources.audioWaveformPeaks.length - 1,
        Math.floor((timeSec / Math.max(0.1, scene.totalDurationSec)) * resources.audioWaveformPeaks.length)
      );
      const basePeak = resources.audioWaveformPeaks[pIdx] || 0.3;
      amp = Math.min(1, Math.max(0.18, basePeak * (0.55 + 0.5 * Math.sin(timeSec * 9 + b * 0.9))));
    }
    const bh = Math.max(Math.round(4 * scale), Math.round(amp * maxBarH));
    const bx = vizX + b * (barW + barGap);
    const by = footerY + (footerH + maxBarH) / 2 - bh;
    const bGrad = ctx.createLinearGradient(0, by, 0, by + bh);
    bGrad.addColorStop(0, '#f472b6');
    bGrad.addColorStop(1, '#818cf8');
    ctx.fillStyle = bGrad;
    drawRoundRectPath(ctx, bx, by, barW, bh, Math.round(2.5 * scale));
    ctx.fill();
  }

  // 3. Editor Area
  const edX = winX;
  const edY = breadY + breadH;
  const edW = winW;
  const edH = footerY - edY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(edX, edY, edW, edH);
  ctx.clip();

  const evalFrame = evaluateTimelineAt(
    scene.lines,
    scene.segments,
    timeSec,
    scene.totalDurationSec,
    scene.animationMode,
    scene.lineDelayMs,
    scene.syncMode
  );

  const codeFontSize = Math.round(scene.fontSize * 1.48 * scale);
  const lineH = Math.round(codeFontSize * 1.85);
  const padEdX = Math.round(26 * scale);
  const padEdY = Math.round(24 * scale);

  // Header comment
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 400 ${Math.round(codeFontSize * 0.85)}px "JetBrains Mono", monospace`;
  ctx.fillStyle = theme.comment;
  const commentPrefix = scene.codeStyle === 'python' ? '#' : '//';
  ctx.fillText(`${commentPrefix} Now playing: ${scene.filename} — ${scene.animationMode} mode`, edX + padEdX, edY + padEdY + lineH * 0.35);

  const contentStartY = edY + padEdY + lineH * 1.05;
  const indentUnitW = Math.round(22 * scale);
  const lineNumW = scene.showLineNumbers ? Math.round(36 * scale) : 0;

  const drawCodeRow = (lineObj: CodeLine, rowNum: number, drawY: number, isActiveRow: boolean, isPastRow: boolean, rowOpacity: number) => {
    ctx.save();
    ctx.globalAlpha = rowOpacity;

    if (isActiveRow && !lineObj.isStructural) {
      drawRoundRectPath(ctx, edX + Math.round(12 * scale), drawY - lineH / 2 + Math.round(2 * scale), edW - Math.round(24 * scale), lineH - Math.round(4 * scale), Math.round(8 * scale));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
      ctx.fill();
      ctx.fillStyle = theme.lineAccent;
      ctx.fillRect(edX + Math.round(12 * scale), drawY - lineH / 2 + Math.round(4 * scale), Math.round(3 * scale), lineH - Math.round(8 * scale));
    }

    let curX = edX + padEdX;

    // Line number
    if (scene.showLineNumbers) {
      ctx.fillStyle = theme.lineNum;
      ctx.font = `400 ${Math.round(codeFontSize * 0.82)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(String(rowNum).padStart(2, '0'), curX + lineNumW - Math.round(10 * scale), drawY);
      curX += lineNumW + Math.round(6 * scale);
    }

    // Indent Rainbow blocks
    const rainbowColors = [
      ['rgba(255, 255, 64, 0.08)', 'rgba(255, 255, 64, 0.35)'],
      ['rgba(127, 255, 127, 0.08)', 'rgba(127, 255, 127, 0.35)'],
      ['rgba(255, 127, 255, 0.08)', 'rgba(255, 127, 255, 0.35)'],
      ['rgba(79, 236, 236, 0.08)', 'rgba(79, 236, 236, 0.35)'],
    ];
    for (let lvl = 0; lvl < lineObj.indent; lvl++) {
      const [bgC, borderC] = scene.indentRainbow ? rainbowColors[lvl % 4] : ['transparent', 'rgba(148, 163, 184, 0.16)'];
      ctx.fillStyle = bgC;
      ctx.fillRect(curX, drawY - lineH / 2, indentUnitW, lineH);
      ctx.fillStyle = borderC;
      ctx.fillRect(curX, drawY - lineH / 2, Math.max(1, scale), lineH);
      curX += indentUnitW;
    }
    curX += Math.round(6 * scale);

    ctx.textAlign = 'left';
    ctx.font = `500 ${codeFontSize}px "JetBrains Mono", monospace`;

    if (lineObj.isStructural) {
      ctx.fillStyle = theme.keyword;
      ctx.fillText(lineObj.rawCode || '', curX, drawY);
      ctx.restore();
      return;
    }

    if (lineObj.isEmpty) {
      ctx.restore();
      return;
    }

    const drawToken = (txt: string, color: string) => {
      ctx.fillStyle = color;
      ctx.fillText(txt, curX, drawY);
      curX += ctx.measureText(txt).width;
    };

    // Prefix syntax
    if (scene.codeStyle === 'python') {
      drawToken('print', theme.func);
      drawToken('(', theme.punctuation);
      drawToken('"', theme.string);
    } else if (scene.codeStyle === 'javascript') {
      drawToken('console', theme.type);
      drawToken('.', theme.punctuation);
      drawToken('log', theme.func);
      drawToken('(', theme.punctuation);
      drawToken('"', theme.string);
    } else if (scene.codeStyle === 'cpp') {
      drawToken('std', theme.type);
      drawToken('::', theme.punctuation);
      drawToken('cout', theme.func);
      drawToken(' << "', theme.punctuation);
    } else {
      drawToken('println!', theme.func);
      drawToken('(', theme.punctuation);
      drawToken('"', theme.string);
    }

    // Lyric content
    if (scene.animationMode === 'typewriter') {
      const visChars = isActiveRow ? Math.min(lineObj.lyric.length, evalFrame.visibleUnits) : isPastRow ? lineObj.lyric.length : 0;
      const shown = lineObj.lyric.slice(0, visChars);
      drawToken(shown, theme.string);
      if (isActiveRow) {
        const blinkOn = Math.floor(timeSec * 2) % 2 === 0;
        if (blinkOn) {
          ctx.fillStyle = theme.cursor;
          ctx.fillRect(curX + Math.round(2 * scale), drawY - codeFontSize * 0.55, Math.round(9 * scale), codeFontSize * 1.1);
        }
      }
    } else {
      const wordIndices = getWordTokenIndices(lineObj.words);
      const activeTokenArrIdx = isActiveRow
        ? (evalFrame.visibleUnits < wordIndices.length ? wordIndices[evalFrame.visibleUnits] : 9999)
        : isPastRow
        ? 9999
        : -1;

      const maxLineX = edX + edW - Math.round(34 * scale);

      lineObj.words.forEach((tok, tIdx) => {
        const isSpace = /^\s+$/.test(tok);
        if (isSpace) {
          const w = ctx.measureText(tok).width;
          if (curX + w > maxLineX) {
            // soft wrap inside canvas line
            curX = edX + padEdX + lineNumW + lineObj.indent * indentUnitW + Math.round(20 * scale);
          } else {
            curX += w;
          }
          return;
        }

        let tokenState: 'past' | 'active' | 'upcoming' = 'upcoming';
        if (!isActiveRow && isPastRow) tokenState = 'past';
        else if (isActiveRow) {
          if (tIdx < activeTokenArrIdx) tokenState = 'past';
          else if (tIdx === activeTokenArrIdx) tokenState = 'active';
          else tokenState = 'upcoming';
        }

        let displayTok = tok;
        let fillColor = theme.string;
        let tokAlpha = rowOpacity;
        let blurAmt = 0;
        let offsetY = 0;
        let scaleAmt = 1;

        if (tokenState === 'upcoming') {
          tokAlpha *= scene.animationMode === 'fade' || scene.animationMode === 'blur-sharp' ? 0.08 : 0.24;
          if (scene.animationMode === 'blur-sharp') blurAmt = 6 * scale;
          if (scene.animationMode === 'matrix') {
            fillColor = '#22c55e';
            displayTok = scrambleTextDeterministic(tok, tIdx + Math.floor(timeSec * 8), 0, MATRIX_CHARS);
          }
        } else if (tokenState === 'active') {
          fillColor = scene.animationMode === 'matrix' ? '#86efac' : theme.activeWord;
          if (scene.animationMode === 'bounce') {
            offsetY = -Math.round(4 * scale);
            scaleAmt = 1.09;
          } else if (scene.animationMode === 'karaoke') {
            offsetY = -Math.round(2 * scale);
            scaleAmt = 1.07;
          } else if (scene.animationMode === 'blur-sharp') {
            blurAmt = Math.max(0, (1 - evalFrame.wordProgressFrac * 1.4) * 5 * scale);
          } else if (scene.animationMode === 'glitch') {
            displayTok = scrambleTextDeterministic(tok, Math.floor(timeSec * 22) + tIdx, Math.min(1, evalFrame.wordProgressFrac * 1.5), GLITCH_CHARS);
          } else if (scene.animationMode === 'matrix') {
            displayTok = scrambleTextDeterministic(tok, Math.floor(timeSec * 18) + tIdx, Math.min(1, evalFrame.wordProgressFrac * 1.35), MATRIX_CHARS);
          }
        } else {
          // past
          if (scene.animationMode === 'matrix') fillColor = '#86efac';
          else fillColor = theme.string;
        }

        ctx.save();
        ctx.globalAlpha = tokAlpha;
        if (blurAmt > 0.3) {
          ctx.filter = `blur(${blurAmt.toFixed(1)}px)`;
        }

        const tokW = ctx.measureText(displayTok).width;
        if (tokenState === 'active') {
          ctx.shadowColor = scene.animationMode === 'matrix' ? 'rgba(34,197,94,0.9)' : theme.activeGlow;
          ctx.shadowBlur = Math.round(16 * scale);
          if (scene.animationMode === 'glitch') {
            ctx.fillStyle = '#ff2ea6';
            ctx.fillText(displayTok, curX - Math.round(2 * scale), drawY + offsetY);
            ctx.fillStyle = '#00f0ff';
            ctx.fillText(displayTok, curX + Math.round(2 * scale), drawY + offsetY);
          }
        }

        ctx.translate(curX + tokW / 2, drawY + offsetY);
        ctx.scale(scaleAmt, scaleAmt);
        ctx.fillStyle = fillColor;
        ctx.fillText(displayTok, -tokW / 2, 0);
        ctx.restore();

        curX += tokW;
      });
    }

    // Suffix syntax
    if (scene.codeStyle === 'python') {
      drawToken('"', theme.string);
      drawToken(')', theme.punctuation);
    } else if (scene.codeStyle === 'javascript' || scene.codeStyle === 'rust') {
      drawToken('"', theme.string);
      drawToken(');', theme.punctuation);
    } else {
      drawToken('"', theme.string);
      drawToken(' << ', theme.punctuation);
      drawToken('std', theme.type);
      drawToken('::', theme.punctuation);
      drawToken('endl', theme.func);
      drawToken(';', theme.punctuation);
    }

    ctx.restore();
  };

  if (scene.displayMode === 'single-line') {
    // Focus (Tampil Per Baris) Mode: show structural headers + centered active lyric line
    const structuralHeaders = scene.lines.filter((l) => l.isStructural && l.id.startsWith('hdr-'));
    structuralHeaders.forEach((hdr, i) => {
      drawCodeRow(hdr, i + 1, contentStartY + i * lineH, false, true, 0.72);
    });

    const activeLine = scene.lines[evalFrame.activeLineIndex];
    if (activeLine && !activeLine.isStructural) {
      const centerY = edY + edH * 0.56;
      const enterSlide = (1 - evalFrame.lineEnterProgress) * Math.round(16 * scale);
      drawCodeRow(activeLine, evalFrame.activeLineIndex + 1, centerY + enterSlide, true, false, Math.min(1, evalFrame.lineEnterProgress * 1.3 + 0.15));

      // Subtle next lyric line preview
      const nextLyric = scene.lines.slice(evalFrame.activeLineIndex + 1).find((l) => !l.isStructural && !l.isEmpty);
      if (nextLyric) {
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = theme.comment;
        ctx.font = `400 ${Math.round(codeFontSize * 0.85)}px "JetBrains Mono", monospace`;
        ctx.fillText(`next: "${nextLyric.lyric}"`, edX + padEdX + lineNumW, centerY + lineH * 1.45);
        ctx.restore();
      }
    }
  } else {
    // Scroll IDE mode
    const visibleLines = scene.lines.slice(0, evalFrame.activeLineIndex + 1);
    const availableH = edH - (contentStartY - edY) - Math.round(22 * scale);
    const maxVisibleRows = Math.max(1, Math.floor(availableH / lineH));
    const scrollOffset = Math.max(0, visibleLines.length - maxVisibleRows);

    for (let i = scrollOffset; i < visibleLines.length; i++) {
      const lineObj = visibleLines[i];
      const drawY = contentStartY + (i - scrollOffset) * lineH;
      const isAct = i === evalFrame.activeLineIndex && !lineObj.isStructural;
      const isPast = i < evalFrame.activeLineIndex;
      drawCodeRow(lineObj, i + 1, drawY, isAct, isPast, 1);
    }
  }

  ctx.restore(); // clip editor
  ctx.restore(); // clip window

  // Watermark
  if (scene.watermark.trim()) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.font = `600 ${Math.round(14 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(scene.watermark.toUpperCase(), width / 2, height - padBottom / 2);
    ctx.restore();
  }

  ctx.restore();
}

async function decodeAudioBuffer(audioUrl: string): Promise<AudioBuffer | null> {
  try {
    const resp = await fetch(audioUrl);
    const arrayBuf = await resp.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const decoded = await ctx.decodeAudioData(arrayBuf);
    await ctx.close();
    return decoded;
  } catch {
    return null;
  }
}

function computeWaveformPeaks(buffer: AudioBuffer | null, buckets = 240): Float32Array | null {
  if (!buffer) return null;
  const ch = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(ch.length / buckets));
  const peaks = new Float32Array(buckets);
  for (let i = 0; i < buckets; i++) {
    let max = 0;
    const start = i * step;
    const end = Math.min(ch.length, start + step);
    for (let j = start; j < end; j += 8) {
      const v = Math.abs(ch[j]);
      if (v > max) max = v;
    }
    peaks[i] = Math.min(1, max * 1.25);
  }
  return peaks;
}

async function loadImageElement(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function loadVideoElement(url: string): Promise<HTMLVideoElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.crossOrigin = 'anonymous';
    vid.onloadeddata = () => resolve(vid);
    vid.onerror = () => resolve(null);
    vid.src = url;
  });
}

async function seekVideoTo(vid: HTMLVideoElement, timeSec: number): Promise<void> {
  if (!vid.duration || !isFinite(vid.duration)) return;
  const target = timeSec % vid.duration;
  if (Math.abs(vid.currentTime - target) < 0.02) return;
  await new Promise<void>((resolve) => {
    const onSeeked = () => {
      vid.removeEventListener('seeked', onSeeked);
      resolve();
    };
    vid.addEventListener('seeked', onSeeked);
    vid.currentTime = target;
  });
}

export async function exportVideoFile(
  scene: RenderSceneParams,
  options: ExportOptions,
  audioUrl: string | null,
  onProgress: (percent: number, stageLabel: string) => void,
  signal: AbortSignal
): Promise<{ blob: Blob; filename: string; usedFormat: 'mp4' | 'webm' }> {
  const { width, height } = getExportDimensions(scene.aspectRatio, options.resolution);
  const fps = options.fps;
  const totalFrames = Math.max(1, Math.ceil(scene.totalDurationSec * fps));

  onProgress(2, 'Menyiapkan media & font...');
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const [bgImage, bgVideo, audioBuffer] = await Promise.all([
    scene.background.type === 'image' ? loadImageElement(scene.background.mediaUrl) : Promise.resolve(null),
    scene.background.type === 'video' ? loadVideoElement(scene.background.mediaUrl) : Promise.resolve(null),
    audioUrl ? decodeAudioBuffer(audioUrl) : Promise.resolve(null),
  ]);

  const resources: DrawableResources = {
    bgImage,
    bgVideo,
    audioWaveformPeaks: computeWaveformPeaks(audioBuffer),
  };

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  // Prefer true MP4 encoding via WebCodecs + mp4-muxer when format === 'mp4'
  const supportsWebCodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  if (options.format === 'mp4' && supportsWebCodecs) {
    const avcCandidates = [
      'avc1.640033', // High 5.1 (4K)
      'avc1.640028', // High 4.0 (1080p)
      'avc1.4d002a', // Main 4.2
      'avc1.42001f', // Baseline 3.1
    ];
    let selectedCodec: string | null = null;
    const bitrate = options.resolution === '4k' ? 18_000_000 : options.resolution === '1080p' ? 8_000_000 : 4_500_000;

    for (const codec of avcCandidates) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (res.supported) {
          selectedCodec = codec;
          break;
        }
      } catch {
        // continue
      }
    }

    if (selectedCodec) {
      let audioCodecType: 'aac' | 'opus' | null = null;
      let audioEncoderCodec = '';
      if (audioBuffer && typeof AudioEncoder !== 'undefined') {
        for (const candidate of [
          { mux: 'aac' as const, web: 'mp4a.40.2' },
          { mux: 'opus' as const, web: 'opus' },
        ]) {
          try {
            const sup = await AudioEncoder.isConfigSupported({
              codec: candidate.web,
              sampleRate: audioBuffer.sampleRate,
              numberOfChannels: Math.min(2, audioBuffer.numberOfChannels),
              bitrate: 192_000,
            });
            if (sup.supported) {
              audioCodecType = candidate.mux;
              audioEncoderCodec = candidate.web;
              break;
            }
          } catch {
            // ignore
          }
        }
      }

      const target = new ArrayBufferTarget();
      const muxer = new Muxer({
        target,
        video: {
          codec: 'avc',
          width,
          height,
        },
        audio: audioCodecType && audioBuffer
          ? {
              codec: audioCodecType,
              numberOfChannels: Math.min(2, audioBuffer.numberOfChannels),
              sampleRate: audioBuffer.sampleRate,
            }
          : undefined,
        fastStart: 'in-memory',
      });

      const videoEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (err) => {
          console.error('VideoEncoder error:', err);
        },
      });

      videoEncoder.configure({
        codec: selectedCodec,
        width,
        height,
        bitrate,
        framerate: fps,
      });

      // Encode audio first if supported
      if (audioCodecType && audioBuffer && typeof AudioData !== 'undefined') {
        onProgress(5, 'Mengompresi trek audio...');
        const numCh = Math.min(2, audioBuffer.numberOfChannels);
        const sampleRate = audioBuffer.sampleRate;
        const maxSamples = Math.min(audioBuffer.length, Math.ceil(scene.totalDurationSec * sampleRate));

        const audioEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (err) => console.error('AudioEncoder error:', err),
        });
        audioEncoder.configure({
          codec: audioEncoderCodec,
          sampleRate,
          numberOfChannels: numCh,
          bitrate: 192_000,
        });

        const chunkSize = 1024;
        for (let offset = 0; offset < maxSamples; offset += chunkSize) {
          if (signal.aborted) throw new Error('Export dibatalkan.');
          const framesInChunk = Math.min(chunkSize, maxSamples - offset);
          const interleaved = new Float32Array(framesInChunk * numCh);
          for (let c = 0; c < numCh; c++) {
            const chanData = audioBuffer.getChannelData(c);
            for (let i = 0; i < framesInChunk; i++) {
              interleaved[i * numCh + c] = chanData[offset + i];
            }
          }
          const audioData = new AudioData({
            format: 'f32',
            sampleRate,
            numberOfFrames: framesInChunk,
            numberOfChannels: numCh,
            timestamp: Math.round((offset / sampleRate) * 1_000_000),
            data: interleaved,
          });
          audioEncoder.encode(audioData);
          audioData.close();
        }
        await audioEncoder.flush();
        audioEncoder.close();
      }

      // Encode video frames
      for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
        if (signal.aborted) {
          videoEncoder.close();
          throw new Error('Export dibatalkan.');
        }

        const timeSec = frameIdx / fps;
        if (bgVideo) {
          await seekVideoTo(bgVideo, timeSec);
        }

        drawStageFrameToCanvas(ctx, width, height, timeSec, scene, resources);

        const timestampUs = Math.round((frameIdx / fps) * 1_000_000);
        const durationUs = Math.round((1 / fps) * 1_000_000);
        const frame = new VideoFrame(canvas, { timestamp: timestampUs, duration: durationUs });
        const keyFrame = frameIdx % (fps * 2) === 0;
        videoEncoder.encode(frame, { keyFrame });
        frame.close();

        if (videoEncoder.encodeQueueSize > 8) {
          await videoEncoder.flush();
        }

        if (frameIdx % 4 === 0 || frameIdx === totalFrames - 1) {
          const pct = Math.min(97, Math.round(8 + (frameIdx / totalFrames) * 89));
          onProgress(pct, `Merender MP4 (${frameIdx + 1}/${totalFrames} frame)...`);
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      onProgress(98, 'Menyatukan file MP4...');
      await videoEncoder.flush();
      videoEncoder.close();
      muxer.finalize();

      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      const cleanName = scene.filename.replace(/\.[^.]+$/, '') || 'codelyric';
      return {
        blob,
        filename: `${cleanName}-${options.resolution}-${options.fps}fps.mp4`,
        usedFormat: 'mp4',
      };
    }
  }

  // Fallback / Explicit WebM via MediaRecorder
  return exportViaMediaRecorder(canvas, ctx, width, height, fps, scene, options, resources, audioUrl, onProgress, signal);
}

async function exportViaMediaRecorder(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  fps: number,
  scene: RenderSceneParams,
  options: ExportOptions,
  resources: DrawableResources,
  audioUrl: string | null,
  onProgress: (percent: number, stageLabel: string) => void,
  signal: AbortSignal
): Promise<{ blob: Blob; filename: string; usedFormat: 'mp4' | 'webm' }> {
  const stream = canvas.captureStream(fps);
  let audioEl: HTMLAudioElement | null = null;
  let audioCtx: AudioContext | null = null;

  if (audioUrl) {
    audioEl = new Audio(audioUrl);
    audioEl.crossOrigin = 'anonymous';
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
    const src = audioCtx.createMediaElementSource(audioEl);
    const dest = audioCtx.createMediaStreamDestination();
    src.connect(dest);
    dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
  }

  const mimeCandidates =
    options.format === 'mp4'
      ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

  let chosenMime = 'video/webm';
  for (const m of mimeCandidates) {
    if (MediaRecorder.isTypeSupported(m)) {
      chosenMime = m;
      break;
    }
  }
  const usedFormat: 'mp4' | 'webm' = chosenMime.includes('mp4') ? 'mp4' : 'webm';
  const bitrate = options.resolution === '4k' ? 16_000_000 : options.resolution === '1080p' ? 8_000_000 : 4_500_000;

  const recorder = new MediaRecorder(stream, {
    mimeType: chosenMime,
    videoBitsPerSecond: bitrate,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  if (resources.bgVideo) {
    resources.bgVideo.currentTime = 0;
    resources.bgVideo.play().catch(() => {});
  }

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime }));
    recorder.onerror = () => reject(new Error('MediaRecorder gagal merekam.'));
  });

  recorder.start(200);
  if (audioEl) {
    await audioEl.play().catch(() => {});
  }

  const startMs = performance.now();
  const totalMs = scene.totalDurationSec * 1000;

  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (signal.aborted) {
        reject(new Error('Export dibatalkan.'));
        return;
      }
      const elapsedMs = performance.now() - startMs;
      const timeSec = elapsedMs / 1000;
      drawStageFrameToCanvas(ctx, width, height, timeSec, scene, resources);

      const pct = Math.min(98, Math.round((elapsedMs / totalMs) * 98));
      onProgress(pct, `Merekam ${usedFormat.toUpperCase()} (${timeSec.toFixed(1)}s / ${scene.totalDurationSec.toFixed(1)}s)...`);

      if (elapsedMs >= totalMs) {
        resolve();
        return;
      }
      setTimeout(tick, Math.round(1000 / fps));
    };
    tick();
  }).finally(() => {
    if (recorder.state !== 'inactive') recorder.stop();
    if (audioEl) {
      audioEl.pause();
      audioEl.src = '';
    }
    if (audioCtx) audioCtx.close().catch(() => {});
    if (resources.bgVideo) resources.bgVideo.pause();
    stream.getTracks().forEach((t) => t.stop());
  });

  const blob = await donePromise;
  const cleanName = scene.filename.replace(/\.[^.]+$/, '') || 'codelyric';
  return {
    blob,
    filename: `${cleanName}-${options.resolution}-${options.fps}fps.${usedFormat}`,
    usedFormat,
  };
}
