export type ThemeKey = 'dracula' | 'onedark' | 'monokai' | 'nord' | 'github' | 'cyberpunk';

export type CodeStyle = 'python' | 'javascript' | 'cpp' | 'rust';

export type AspectRatio = '9:16' | '16:9' | '1:1';

export type AnimationMode =
  | 'karaoke'
  | 'fade'
  | 'bounce'
  | 'typewriter'
  | 'glitch'
  | 'matrix'
  | 'blur-sharp';

export type DisplayMode = 'scroll' | 'single-line';

export type PlaybackSyncMode = 'manual' | 'lrc';

export type BackgroundType = 'theme' | 'gradient' | 'image' | 'video';

export type ExportResolution = '720p' | '1080p' | '4k';

export type ExportFormat = 'mp4' | 'webm';

export interface ThemeConfig {
  key: ThemeKey;
  name: string;
  windowBg: string;
  stageGradientCss: string;
  stageColors: [string, string, string];
  glow1Color: string;
  glow2Color: string;
  lineNum: string;
  keyword: string;
  func: string;
  type: string;
  string: string;
  punctuation: string;
  comment: string;
  cursor: string;
  activeWord: string;
  activeGlow: string;
  lineAccent: string;
}

export interface BackgroundConfig {
  type: BackgroundType;
  gradientColor1: string;
  gradientColor2: string;
  gradientAngle: number;
  mediaUrl: string;
  mediaName: string;
  blurPx: number;
  overlayOpacity: number;
}

export interface CodeLine {
  id: string;
  indent: number;
  isStructural: boolean;
  isEmpty: boolean;
  rawCode?: string;
  lyric: string;
  words: string[];
  timeSec: number | null;
  lyricIndex: number; // -1 for structural lines
}

export interface ProjectConfig {
  version: number;
  savedAt: string;
  lyricsText: string;
  theme: ThemeKey;
  codeStyle: CodeStyle;
  filename: string;
  watermark: string;
  aspectRatio: AspectRatio;
  animationMode: AnimationMode;
  displayMode: DisplayMode;
  syncMode: PlaybackSyncMode;
  wordSpeed: number;
  lineDelay: number;
  fontSize: number;
  indentRainbow: boolean;
  showLineNumbers: boolean;
  githubUrl?: string;
  background: Omit<BackgroundConfig, 'mediaUrl'> & { mediaDataUrl?: string };
}

export interface ExportOptions {
  resolution: ExportResolution;
  fps: 30 | 60;
  format: ExportFormat;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}
