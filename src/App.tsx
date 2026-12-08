import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  FileDown,
  FileUp,
  Film,
  FolderOpen,
  Headphones,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  Music2,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
  Video,
  Wand2,
} from 'lucide-react';
import {
  AnimationMode,
  AspectRatio,
  BackgroundConfig,
  CodeStyle,
  DisplayMode,
  PlaybackSyncMode,
  ProjectConfig,
  ThemeKey,
  ToastItem,
} from './types';
import {
  ANIMATION_MODES,
  CODE_STYLE_DEFAULTS,
  GRADIENT_PRESETS,
  SAMPLE_LYRICS_PRESETS,
  THEMES,
} from './constants/themes';
import {
  formatClockTime,
  generateAutoTimestamps,
  hasAnyLrcTimestamps,
  stripLrcTimestamps,
} from './utils/lrc';
import { buildStructuredCodeLines, computeLyricTimeline } from './utils/codeParser';
import { evaluateTimelineAt } from './utils/timeline';
import { StagePreview } from './components/StagePreview';
import { ExportModal } from './components/ExportModal';
import { TapSyncModal } from './components/TapSyncModal';
import { RenderSceneParams } from './utils/videoExporter';

const STORAGE_KEY = 'codelyric_studio_project_v2';

type ControlTab = 'lyrics' | 'animation' | 'appearance' | 'project';

const DEFAULT_BACKGROUND: BackgroundConfig = {
  type: 'theme',
  gradientColor1: '#0f172a',
  gradientColor2: '#312e81',
  gradientAngle: 135,
  mediaUrl: '',
  mediaName: '',
  blurPx: 4,
  overlayOpacity: 0.45,
};

const DEFAULT_GITHUB_URL = 'https://github.com/Kalltyz';

function GitHubIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  );
}

function loadInitialProject(): Partial<ProjectConfig> | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<ProjectConfig>;
  } catch {
    return null;
  }
}

export default function App() {
  const saved = useMemo(() => loadInitialProject(), []);

  // Core Project State
  const [lyricsText, setLyricsText] = useState<string>(saved?.lyricsText ?? SAMPLE_LYRICS_PRESETS[0]);
  const [themeKey, setThemeKey] = useState<ThemeKey>(saved?.theme ?? 'dracula');
  const [codeStyle, setCodeStyle] = useState<CodeStyle>(saved?.codeStyle ?? 'python');
  const [filename, setFilename] = useState<string>(saved?.filename ?? 'perasaan.py');
  const [watermark, setWatermark] = useState<string>(saved?.watermark ?? '@codelyric.studio');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(saved?.aspectRatio ?? '9:16');
  const [animationMode, setAnimationMode] = useState<AnimationMode>(saved?.animationMode ?? 'karaoke');
  const [displayMode, setDisplayMode] = useState<DisplayMode>(saved?.displayMode ?? 'scroll');
  const [syncMode, setSyncMode] = useState<PlaybackSyncMode>(saved?.syncMode ?? 'lrc');
  const [wordSpeed, setWordSpeed] = useState<number>(saved?.wordSpeed ?? 320);
  const [lineDelay, setLineDelay] = useState<number>(saved?.lineDelay ?? 900);
  const [fontSize, setFontSize] = useState<number>(saved?.fontSize ?? 14);
  const [indentRainbow, setIndentRainbow] = useState<boolean>(saved?.indentRainbow ?? true);
  const [showLineNumbers, setShowLineNumbers] = useState<boolean>(saved?.showLineNumbers ?? true);
  const [githubUrl, setGithubUrl] = useState<string>(saved?.githubUrl ?? DEFAULT_GITHUB_URL);
  const [background, setBackground] = useState<BackgroundConfig>(() => {
    if (saved?.background) {
      return {
        type: saved.background.type === 'video' ? 'theme' : saved.background.type,
        gradientColor1: saved.background.gradientColor1 ?? DEFAULT_BACKGROUND.gradientColor1,
        gradientColor2: saved.background.gradientColor2 ?? DEFAULT_BACKGROUND.gradientColor2,
        gradientAngle: saved.background.gradientAngle ?? DEFAULT_BACKGROUND.gradientAngle,
        mediaUrl: saved.background.mediaDataUrl ?? '',
        mediaName: saved.background.mediaName ?? '',
        blurPx: saved.background.blurPx ?? DEFAULT_BACKGROUND.blurPx,
        overlayOpacity: saved.background.overlayOpacity ?? DEFAULT_BACKGROUND.overlayOpacity,
      };
    }
    return DEFAULT_BACKGROUND;
  });

  // UI & Playback State
  const [activeTab, setActiveTab] = useState<ControlTab>('lyrics');
  const [isCleanView, setIsCleanView] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isTapSyncOpen, setIsTapSyncOpen] = useState(false);
  const [sampleIdx, setSampleIdx] = useState(0);
  const [lastSavedAt, setLastSavedAt] = useState<string>(saved?.savedAt ?? '');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Playback Clock
  const [isPlaying, setIsPlaying] = useState(false);
  const [isStaticPreview, setIsStaticPreview] = useState(true);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [clockTick, setClockTick] = useState(0);

  // Audio State
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioTrackName, setAudioTrackName] = useState('Belum ada audio dipilih');
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [audioOnlyPlaying, setAudioOnlyPlaying] = useState(false);

  // Screen Record Fallback State
  const [isScreenRecording, setIsScreenRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);

  // Refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const visualizerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioGraphReadyRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const lastFrameMsRef = useRef<number>(0);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  // Derived Code Lines & Timeline
  const theme = THEMES[themeKey] ?? THEMES.dracula;
  const hasLrc = useMemo(() => hasAnyLrcTimestamps(lyricsText), [lyricsText]);
  const effectiveSyncMode: PlaybackSyncMode = syncMode === 'lrc' && hasLrc ? 'lrc' : 'manual';

  const codeLines = useMemo(
    () => buildStructuredCodeLines(lyricsText, codeStyle),
    [lyricsText, codeStyle]
  );

  const { segments, totalDurationSec } = useMemo(
    () =>
      computeLyricTimeline(
        codeLines,
        effectiveSyncMode,
        wordSpeed,
        lineDelay,
        animationMode,
        audioDuration
      ),
    [codeLines, effectiveSyncMode, wordSpeed, lineDelay, animationMode, audioDuration]
  );

  const evalFrame = useMemo(
    () =>
      evaluateTimelineAt(
        codeLines,
        segments,
        currentTimeSec,
        totalDurationSec,
        animationMode,
        lineDelay,
        effectiveSyncMode
      ),
    [codeLines, segments, currentTimeSec, totalDurationSec, animationMode, lineDelay, effectiveSyncMode]
  );

  const lyricCount = useMemo(
    () => codeLines.filter((l) => !l.isStructural).length,
    [codeLines]
  );

  // Auto-save to localStorage
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        const canPersistImage =
          background.type === 'image' &&
          background.mediaUrl.startsWith('data:') &&
          background.mediaUrl.length < 1_500_000;

        const payload: ProjectConfig = {
          version: 2,
          savedAt: nowStr,
          lyricsText,
          theme: themeKey,
          codeStyle,
          filename,
          watermark,
          aspectRatio,
          animationMode,
          displayMode,
          syncMode,
          wordSpeed,
          lineDelay,
          fontSize,
          indentRainbow,
          showLineNumbers,
          githubUrl,
          background: {
            type: background.type === 'video' ? 'theme' : background.type,
            gradientColor1: background.gradientColor1,
            gradientColor2: background.gradientColor2,
            gradientAngle: background.gradientAngle,
            mediaName: background.mediaName,
            blurPx: background.blurPx,
            overlayOpacity: background.overlayOpacity,
            mediaDataUrl: canPersistImage ? background.mediaUrl : undefined,
          },
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        setLastSavedAt(nowStr);
      } catch {
        // ignore storage quota overflow
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [
    lyricsText,
    themeKey,
    codeStyle,
    filename,
    watermark,
    aspectRatio,
    animationMode,
    displayMode,
    syncMode,
    wordSpeed,
    lineDelay,
    fontSize,
    indentRainbow,
    showLineNumbers,
    githubUrl,
    background,
  ]);

  // Idle visualizer draw
  const drawIdleVisualizer = useCallback(() => {
    const canvas = visualizerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const bars = 16;
    const gap = 2;
    const barW = (w - (bars + 1) * gap) / bars;
    for (let i = 0; i < bars; i++) {
      const barH = 3 + (i % 4) * 2;
      const x = gap + i * (barW + gap);
      const y = h - barH - 2;
      ctx.fillStyle = 'rgba(129, 140, 248, 0.32)';
      ctx.fillRect(x, y, barW, barH);
    }
  }, []);

  const initAudioVisualizer = useCallback(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (audioGraphReadyRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      const src = ctx.createMediaElementSource(audioEl);
      src.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      audioGraphReadyRef.current = true;
    } catch {
      // ignore if already connected
    }
  }, []);

  // Visualizer loop
  useEffect(() => {
    let vizId = 0;
    const renderViz = () => {
      const canvas = visualizerCanvasRef.current;
      const analyser = analyserRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          const bars = 16;
          const gap = 2;
          const barW = (w - (bars + 1) * gap) / bars;

          if (analyser && (isPlaying || audioOnlyPlaying)) {
            const data = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteFrequencyData(data);
            for (let i = 0; i < bars; i++) {
              const v = data[i + 1] || 0;
              const norm = v / 255;
              const barH = Math.max(3, Math.floor(norm * (h - 4)));
              const x = gap + i * (barW + gap);
              const y = h - barH - 2;
              const grad = ctx.createLinearGradient(0, y, 0, h);
              grad.addColorStop(0, '#f472b6');
              grad.addColorStop(1, '#818cf8');
              ctx.fillStyle = grad;
              ctx.fillRect(x, y, barW, barH);
            }
          } else if (isPlaying) {
            const now = performance.now() / 1000;
            for (let i = 0; i < bars; i++) {
              const norm = 0.22 + 0.55 * Math.abs(Math.sin(now * 4.8 + i * 0.65));
              const barH = Math.max(3, Math.floor(norm * (h - 4)));
              const x = gap + i * (barW + gap);
              const y = h - barH - 2;
              const grad = ctx.createLinearGradient(0, y, 0, h);
              grad.addColorStop(0, '#f472b6');
              grad.addColorStop(1, '#818cf8');
              ctx.fillStyle = grad;
              ctx.fillRect(x, y, barW, barH);
            }
          } else {
            drawIdleVisualizer();
          }
        }
      }
      if (isPlaying || audioOnlyPlaying) {
        vizId = requestAnimationFrame(renderViz);
      }
    };

    if (isPlaying || audioOnlyPlaying) {
      vizId = requestAnimationFrame(renderViz);
    } else {
      drawIdleVisualizer();
    }
    return () => cancelAnimationFrame(vizId);
  }, [isPlaying, audioOnlyPlaying, drawIdleVisualizer]);

  // Master Playback Loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastFrameMsRef.current = performance.now();
    let subTick = 0;

    const tick = (nowMs: number) => {
      const dt = (nowMs - lastFrameMsRef.current) / 1000;
      lastFrameMsRef.current = nowMs;

      subTick++;
      if (subTick % 4 === 0) {
        setClockTick((c) => c + 1);
      }

      const audioEl = audioRef.current;
      if (audioUrl && audioEl && !audioEl.paused) {
        const t = audioEl.currentTime;
        setCurrentTimeSec(t);
        if (t >= totalDurationSec && !audioEl.duration) {
          setIsPlaying(false);
          return;
        }
      } else {
        setCurrentTimeSec((prev) => {
          const next = prev + dt;
          if (next >= totalDurationSec) {
            setIsPlaying(false);
            if (audioEl && !audioEl.paused) audioEl.pause();
            notify('Animasi selesai.', 'success');
            return totalDurationSec;
          }
          return next;
        });
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, audioUrl, totalDurationSec, notify]);

  const startPlayback = useCallback(() => {
    if (lyricCount === 0) {
      notify('Masukkan lirik terlebih dahulu.', 'error');
      return;
    }

    setIsStaticPreview(false);
    let startAt = currentTimeSec;
    if (currentTimeSec >= totalDurationSec - 0.1 || isStaticPreview) {
      startAt = 0;
      setCurrentTimeSec(0);
    }

    const audioEl = audioRef.current;
    if (audioUrl && audioEl) {
      audioEl.currentTime = startAt;
      initAudioVisualizer();
      audioEl.play().catch(() => {});
      setAudioOnlyPlaying(true);
    }
    setIsPlaying(true);
  }, [lyricCount, currentTimeSec, totalDurationSec, isStaticPreview, audioUrl, initAudioVisualizer, notify]);

  const pausePlayback = useCallback(() => {
    setIsPlaying(false);
    const audioEl = audioRef.current;
    if (audioEl && !audioEl.paused) {
      audioEl.pause();
    }
    setAudioOnlyPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) pausePlayback();
    else startPlayback();
  }, [isPlaying, pausePlayback, startPlayback]);

  const resetPlayback = useCallback(() => {
    pausePlayback();
    setCurrentTimeSec(0);
    setIsStaticPreview(true);
    if (audioRef.current && audioUrl) {
      audioRef.current.currentTime = 0;
    }
    notify('Animasi direset ke awal.', 'info');
  }, [pausePlayback, audioUrl, notify]);

  // Global keyboard shortcut (Space = play/pause when not typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTapSyncOpen || isExportModalOpen) return;
      const tag = (document.activeElement?.tagName || '').toUpperCase();
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isTapSyncOpen, isExportModalOpen, togglePlay]);

  // Audio upload & events
  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const nextUrl = URL.createObjectURL(file);
    setAudioUrl(nextUrl);
    setAudioTrackName(file.name);
    setCurrentTimeSec(0);
    notify('Audio berhasil dimuat.', 'success');
  };

  const toggleAudioOnly = () => {
    const el = audioRef.current;
    if (!el || !audioUrl) return;
    if (el.paused) {
      initAudioVisualizer();
      el.play().catch(() => {});
      setAudioOnlyPlaying(true);
    } else {
      el.pause();
      setAudioOnlyPlaying(false);
      if (isPlaying) setIsPlaying(false);
    }
  };

  // LRC Import / Export
  const handleImportLrcFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setLyricsText(text);
    setSyncMode('lrc');
    resetPlayback();
    notify(`File ${file.name} dimuat & mode LRC aktif.`, 'success');
    e.target.value = '';
  };

  const handleExportLrcFile = () => {
    const content = hasLrc ? lyricsText : generateAutoTimestamps(lyricsText, wordSpeed, lineDelay);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename.replace(/\.[^.]+$/, '') || 'lyrics'}.lrc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify('File .LRC berhasil diunduh.', 'success');
  };

  // Custom Background Upload
  const handleBackgroundMediaUpload = (e: React.ChangeEvent<HTMLInputElement>, mediaType: 'image' | 'video') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (mediaType === 'image') {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        setBackground((prev) => ({
          ...prev,
          type: 'image',
          mediaUrl: result,
          mediaName: file.name,
        }));
        notify(`Gambar background "${file.name}" dipasang.`, 'success');
      };
      reader.readAsDataURL(file);
    } else {
      const url = URL.createObjectURL(file);
      setBackground((prev) => ({
        ...prev,
        type: 'video',
        mediaUrl: url,
        mediaName: file.name,
      }));
      notify(`Video loop "${file.name}" dipasang.`, 'success');
    }
    e.target.value = '';
  };

  // Project JSON Export / Import
  const handleExportProjectJson = () => {
    const canEmbedImage =
      background.type === 'image' &&
      background.mediaUrl.startsWith('data:') &&
      background.mediaUrl.length < 3_500_000;

    const project: ProjectConfig = {
      version: 2,
      savedAt: new Date().toISOString(),
      lyricsText,
      theme: themeKey,
      codeStyle,
      filename,
      watermark,
      aspectRatio,
      animationMode,
      displayMode,
      syncMode,
      wordSpeed,
      lineDelay,
      fontSize,
      indentRainbow,
      showLineNumbers,
      githubUrl,
      background: {
        type: background.type === 'video' ? 'theme' : background.type,
        gradientColor1: background.gradientColor1,
        gradientColor2: background.gradientColor2,
        gradientAngle: background.gradientAngle,
        mediaName: background.mediaName,
        blurPx: background.blurPx,
        overlayOpacity: background.overlayOpacity,
        mediaDataUrl: canEmbedImage ? background.mediaUrl : undefined,
      },
    };
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename.replace(/\.[^.]+$/, '') || 'codelyric'}-project.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify('Proyek JSON berhasil diekspor.', 'success');
  };

  const handleImportProjectJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const data = JSON.parse(raw) as Partial<ProjectConfig>;
      if (typeof data.lyricsText !== 'string') throw new Error('Format JSON tidak valid.');

      setLyricsText(data.lyricsText);
      if (data.theme && THEMES[data.theme]) setThemeKey(data.theme);
      if (data.codeStyle) setCodeStyle(data.codeStyle);
      if (data.filename) setFilename(data.filename);
      if (typeof data.watermark === 'string') setWatermark(data.watermark);
      if (data.aspectRatio) setAspectRatio(data.aspectRatio);
      if (data.animationMode) setAnimationMode(data.animationMode);
      if (data.displayMode) setDisplayMode(data.displayMode);
      if (data.syncMode) setSyncMode(data.syncMode);
      if (typeof data.wordSpeed === 'number') setWordSpeed(data.wordSpeed);
      if (typeof data.lineDelay === 'number') setLineDelay(data.lineDelay);
      if (typeof data.fontSize === 'number') setFontSize(data.fontSize);
      if (typeof data.indentRainbow === 'boolean') setIndentRainbow(data.indentRainbow);
      if (typeof data.showLineNumbers === 'boolean') setShowLineNumbers(data.showLineNumbers);
      if (typeof data.githubUrl === 'string' && data.githubUrl.trim()) setGithubUrl(data.githubUrl);
      if (data.background) {
        setBackground({
          type: data.background.type ?? 'theme',
          gradientColor1: data.background.gradientColor1 ?? DEFAULT_BACKGROUND.gradientColor1,
          gradientColor2: data.background.gradientColor2 ?? DEFAULT_BACKGROUND.gradientColor2,
          gradientAngle: data.background.gradientAngle ?? DEFAULT_BACKGROUND.gradientAngle,
          mediaUrl: data.background.mediaDataUrl ?? '',
          mediaName: data.background.mediaName ?? '',
          blurPx: data.background.blurPx ?? 4,
          overlayOpacity: data.background.overlayOpacity ?? 0.45,
        });
      }
      resetPlayback();
      notify(`Proyek "${file.name}" berhasil dimuat.`, 'success');
    } catch {
      notify('File JSON proyek tidak valid.', 'error');
    }
    e.target.value = '';
  };

  const handleResetProjectDefaults = () => {
    localStorage.removeItem(STORAGE_KEY);
    setLyricsText(SAMPLE_LYRICS_PRESETS[0]);
    setThemeKey('dracula');
    setCodeStyle('python');
    setFilename('perasaan.py');
    setWatermark('@codelyric.studio');
    setAspectRatio('9:16');
    setAnimationMode('karaoke');
    setDisplayMode('scroll');
    setSyncMode('lrc');
    setWordSpeed(320);
    setLineDelay(900);
    setFontSize(14);
    setIndentRainbow(true);
    setShowLineNumbers(true);
    setBackground(DEFAULT_BACKGROUND);
    resetPlayback();
    notify('Pengaturan proyek dikembalikan ke default.', 'info');
  };

  // Fallback Screen Recorder
  const handleToggleScreenRecord = async () => {
    if (isScreenRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      notify('Browser tidak mendukung rekam layar langsung.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 60, max: 60 } },
        audio: true,
      });
      recordStreamRef.current = stream;
      const chunks: Blob[] = [];
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      mediaRecorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `codelyric-screen-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        stream.getTracks().forEach((t) => t.stop());
        setIsScreenRecording(false);
        notify('Rekaman layar berhasil disimpan.', 'success');
      };
      stream.getVideoTracks().forEach((t) =>
        t.addEventListener('ended', () => {
          if (rec.state !== 'inactive') rec.stop();
        })
      );
      rec.start(250);
      setIsScreenRecording(true);
      notify('Perekaman layar aktif. Pilih tab ini.', 'info');
    } catch {
      notify('Perekaman layar dibatalkan.', 'info');
    }
  };

  const sceneForExport: RenderSceneParams = useMemo(
    () => ({
      aspectRatio,
      theme,
      codeStyle,
      filename,
      watermark,
      animationMode,
      displayMode,
      syncMode: effectiveSyncMode,
      lineDelayMs: lineDelay,
      fontSize,
      indentRainbow,
      showLineNumbers,
      background,
      lines: codeLines,
      segments,
      totalDurationSec,
      audioTrackName,
    }),
    [
      aspectRatio,
      theme,
      codeStyle,
      filename,
      watermark,
      animationMode,
      displayMode,
      effectiveSyncMode,
      lineDelay,
      fontSize,
      indentRainbow,
      showLineNumbers,
      background,
      codeLines,
      segments,
      totalDurationSec,
      audioTrackName,
    ]
  );

  const progressPercent = Math.min(100, Math.round((currentTimeSec / Math.max(0.1, totalDurationSec)) * 100));
  const activeModeMeta = ANIMATION_MODES.find((m) => m.key === animationMode);

  const handleTimelineScrub = (val: number) => {
    const targetSec = (val / 1000) * totalDurationSec;
    setIsStaticPreview(false);
    setCurrentTimeSec(targetSec);
    if (audioRef.current && audioUrl) {
      audioRef.current.currentTime = targetSec;
    }
  };

  const handleCodeStyleChange = (nextStyle: CodeStyle) => {
    setCodeStyle(nextStyle);
    setFilename(CODE_STYLE_DEFAULTS[nextStyle].file);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090d16] text-slate-100">
      {/* Toasts */}
      <div className="fixed top-4 right-4 z-[80] flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto px-4 py-2.5 rounded-xl border text-xs font-medium shadow-xl ${
              t.type === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
                : t.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/40 text-rose-100'
                : 'bg-slate-900/95 border-slate-700 text-slate-100'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>

      {/* Hidden Audio Element */}
      <audio
        ref={audioRef}
        src={audioUrl ?? undefined}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          setAudioDuration(isFinite(d) ? d : null);
        }}
        onEnded={() => {
          setAudioOnlyPlaying(false);
          if (isPlaying) setIsPlaying(false);
        }}
      />

      {/* Top Header (Clean 3-Zone Contract) */}
      {!isCleanView && (
        <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#090d16]/90 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
            <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-mono text-sm font-bold">
                {'</>'}
              </div>
              <span className="text-base font-bold tracking-tight text-white">CodeLyric Studio</span>
            </div>

            <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
              <button
                type="button"
                onClick={() => setActiveTab('lyrics')}
                className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${activeTab === 'lyrics' ? 'text-white' : ''}`}
              >
                Lirik & LRC
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('animation')}
                className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${activeTab === 'animation' ? 'text-white' : ''}`}
              >
                Efek Teks
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('appearance')}
                className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${activeTab === 'appearance' ? 'text-white' : ''}`}
              >
                Tampilan & Latar
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('project')}
                className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${activeTab === 'project' ? 'text-white' : ''}`}
              >
                Audio & Proyek
              </button>
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsCleanView(true)}
                className="px-3 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clean View</span>
              </button>
              {isScreenRecording ? (
                <button
                  type="button"
                  onClick={handleToggleScreenRecord}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  Stop Rekam
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsExportModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Film className="w-3.5 h-3.5" />
                  Export MP4
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* Main Workspace */}
      <main
        className={
          isCleanView
            ? 'min-h-screen w-full flex flex-col items-center justify-center p-4 bg-[#05070d]'
            : 'flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
        }
      >
        {/* LEFT: Preview Stage */}
        <section
          className={
            isCleanView
              ? 'w-full flex flex-col items-center justify-center'
              : 'lg:col-span-7 xl:col-span-8 flex flex-col items-center w-full lg:sticky lg:top-[76px]'
          }
        >
          {!isCleanView && (
            <div className="w-full max-w-[920px] mb-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className={isPlaying ? 'text-emerald-400 font-semibold' : 'text-slate-300 font-medium'}>
                  {isPlaying ? 'Memutar' : 'Siap'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeModeMeta?.label}</span>
                <span aria-hidden="true">·</span>
                <span>{effectiveSyncMode === 'lrc' ? 'LRC Sync' : 'Kecepatan Manual'}</span>
                {lastSavedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500">Tersimpan {lastSavedAt}</span>
                  </>
                )}
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
                {(['9:16', '16:9', '1:1'] as AspectRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      aspectRatio === ratio
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>
          )}

          <StagePreview
            theme={theme}
            aspectRatio={aspectRatio}
            codeStyle={codeStyle}
            filename={filename}
            watermark={watermark}
            fontSize={fontSize}
            indentRainbow={indentRainbow}
            showLineNumbers={showLineNumbers}
            animationMode={animationMode}
            displayMode={displayMode}
            background={background}
            lines={codeLines}
            evalFrame={evalFrame}
            isPlaying={isPlaying}
            isStaticPreview={isStaticPreview}
            audioTrackName={audioTrackName}
            audioStatusText={
              audioUrl
                ? effectiveSyncMode === 'lrc'
                  ? 'Tersinkron dengan LRC Timestamp'
                  : 'Audio siap diputar bersama animasi'
                : 'Animasi dapat diputar tanpa audio'
            }
            visualizerCanvasRef={visualizerCanvasRef}
            clockTick={clockTick}
          />

          {/* Playback Controls */}
          {!isCleanView && (
            <div className="mt-4 w-full max-w-[920px] rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                  <span>{isPlaying ? 'Jeda' : currentTimeSec >= totalDurationSec - 0.1 && !isStaticPreview ? 'Putar Ulang' : 'Mulai'}</span>
                </button>
                <button
                  type="button"
                  onClick={resetPlayback}
                  className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors shrink-0"
                  title="Ulangi dari awal"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1.5 tabular-nums">
                    <span>
                      {formatClockTime(currentTimeSec)} / {formatClockTime(totalDurationSec)}
                    </span>
                    <span className="text-indigo-300">{isStaticPreview ? '0%' : `${progressPercent}%`}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1000}
                    value={isStaticPreview ? 0 : Math.round((currentTimeSec / Math.max(0.1, totalDurationSec)) * 1000)}
                    onChange={(e) => handleTimelineScrub(Number(e.target.value))}
                    className="range w-full cursor-pointer"
                    aria-label="Timeline playback"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Studio Controls */}
        {!isCleanView && (
          <section className="lg:col-span-5 xl:col-span-4 flex flex-col gap-4 pb-10">
            {/* Segmented Tab Bar */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-900 border border-slate-800">
              {([
                { id: 'lyrics', label: 'Lirik', Icon: Music2 },
                { id: 'animation', label: 'Animasi', Icon: Wand2 },
                { id: 'appearance', label: 'Tampilan', Icon: Palette },
                { id: 'project', label: 'Proyek', Icon: FolderOpen },
              ] as const).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`py-2 px-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    activeTab === id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {/* TAB 1: LIRIK & LRC TIMESTAMP SYNC */}
            {activeTab === 'lyrics' && (
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-white">Lirik & Timestamp LRC</h2>
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = (sampleIdx + 1) % SAMPLE_LYRICS_PRESETS.length;
                      setSampleIdx(nextIdx);
                      setLyricsText(SAMPLE_LYRICS_PRESETS[nextIdx]);
                      resetPlayback();
                    }}
                    className="text-xs font-semibold text-indigo-300 hover:text-indigo-200 flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Contoh LRC
                  </button>
                </div>

                <textarea
                  rows={8}
                  spellCheck={false}
                  value={lyricsText}
                  onChange={(e) => setLyricsText(e.target.value)}
                  placeholder="Tulis lirik atau format [00:12.50]Baris lirik..."
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl p-3.5 text-xs sm:text-sm font-mono text-slate-200 placeholder-slate-600 focus:outline-none resize-y leading-relaxed"
                />

                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{lyricCount} baris · {hasLrc ? 'Memiliki timestamp LRC' : 'Tanpa timestamp'}</span>
                  {hasLrc && (
                    <button
                      type="button"
                      onClick={() => setLyricsText(stripLrcTimestamps(lyricsText))}
                      className="text-slate-400 hover:text-rose-300 transition-colors"
                    >
                      Hapus tag waktu
                    </button>
                  )}
                </div>

                {/* Playback Sync Mode Selector */}
                <div className="pt-2 border-t border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200">Mode Sinkronisasi Playback</span>
                    <span className="text-[11px] font-mono text-indigo-300">
                      {effectiveSyncMode === 'lrc' ? 'Aktif: LRC' : 'Aktif: Manual'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSyncMode('lrc')}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        syncMode === 'lrc'
                          ? 'border-indigo-500 bg-indigo-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300'
                      }`}
                    >
                      <p className="text-xs font-bold">Ikuti Timestamp .LRC</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Ganti baris tepat di detik lagu</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSyncMode('manual')}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        syncMode === 'manual'
                          ? 'border-indigo-500 bg-indigo-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300'
                      }`}
                    >
                      <p className="text-xs font-bold">Kecepatan Manual</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Atur jeda & kecepatan sendiri</p>
                    </button>
                  </div>
                </div>

                {/* LRC Tools */}
                <div className="pt-2 border-t border-slate-800 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsTapSyncOpen(true)}
                    className="col-span-2 py-2.5 px-3 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Clock className="w-4 h-4" />
                    Buka Tap Sync Studio (Rekam Detik LRC)
                  </button>

                  <label className="cursor-pointer py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors">
                    <FileUp className="w-3.5 h-3.5" />
                    Import .LRC
                    <input type="file" accept=".lrc,.txt" className="hidden" onChange={handleImportLrcFile} />
                  </label>
                  <button
                    type="button"
                    onClick={handleExportLrcFile}
                    className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Export .LRC
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: ANIMASI & TRANSISI TEKS */}
            {activeTab === 'animation' && (
              <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-5">
                {/* Display Mode */}
                <div>
                  <h2 className="text-sm font-bold text-white mb-2">Mode Tampilan Baris</h2>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDisplayMode('scroll')}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        displayMode === 'scroll'
                          ? 'border-indigo-500 bg-indigo-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300'
                      }`}
                    >
                      <p className="text-xs font-bold">Kode Scroll (IDE)</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Baris bertambah ke bawah</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisplayMode('single-line')}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        displayMode === 'single-line'
                          ? 'border-indigo-500 bg-indigo-500/15 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300'
                      }`}
                    >
                      <p className="text-xs font-bold">Tampil Per Baris</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">Fokus satu baris di tengah</p>
                    </button>
                  </div>
                </div>

                {/* 7 Text Transition Effects */}
                <div>
                  <h2 className="text-sm font-bold text-white mb-2">Efek Transisi Teks</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ANIMATION_MODES.map((m) => {
                      const active = animationMode === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setAnimationMode(m.key)}
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            active
                              ? 'border-indigo-500 bg-indigo-500/15 text-white'
                              : 'border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold">{m.label}</span>
                            {active && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 leading-snug">{m.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Timing Sliders */}
                <div className="pt-2 border-t border-slate-800 space-y-4">
                  {effectiveSyncMode === 'lrc' && (
                    <p className="text-[11px] text-indigo-300">
                      Mode LRC aktif: durasi tiap baris otomatis mengikuti timestamp .LRC.
                    </p>
                  )}
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-slate-400">
                        {animationMode === 'typewriter' ? 'Kecepatan Ketik' : 'Kecepatan Kata'}
                      </span>
                      <span className="font-mono text-indigo-300 tabular-nums">
                        {animationMode === 'typewriter' ? `${Math.min(180, wordSpeed)} ms/char` : `${wordSpeed} ms/kata`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={animationMode === 'typewriter' ? 15 : 80}
                      max={animationMode === 'typewriter' ? 180 : 900}
                      step={animationMode === 'typewriter' ? 5 : 10}
                      value={animationMode === 'typewriter' ? Math.min(180, wordSpeed) : Math.max(80, wordSpeed)}
                      onChange={(e) => setWordSpeed(Number(e.target.value))}
                      className="range w-full cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-slate-400">Jeda Antar Baris (Mode Manual)</span>
                      <span className="font-mono text-indigo-300 tabular-nums">{lineDelay} ms</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={4000}
                      step={50}
                      value={lineDelay}
                      onChange={(e) => setLineDelay(Number(e.target.value))}
                      className="range w-full cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: TAMPILAN EDITOR & CUSTOM BACKGROUND */}
            {activeTab === 'appearance' && (
              <div className="space-y-4">
                {/* Editor Appearance */}
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-4">
                  <h2 className="text-sm font-bold text-white">Tampilan Editor</h2>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Tema Warna</label>
                      <select
                        value={themeKey}
                        onChange={(e) => setThemeKey(e.target.value as ThemeKey)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                      >
                        {Object.values(THEMES).map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Gaya Sintaks</label>
                      <select
                        value={codeStyle}
                        onChange={(e) => handleCodeStyleChange(e.target.value as CodeStyle)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                      >
                        {(Object.keys(CODE_STYLE_DEFAULTS) as CodeStyle[]).map((k) => (
                          <option key={k} value={k}>
                            {CODE_STYLE_DEFAULTS[k].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Nama File</label>
                      <input
                        type="text"
                        value={filename}
                        onChange={(e) => setFilename(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1.5">Watermark</label>
                      <input
                        type="text"
                        value={watermark}
                        onChange={(e) => setWatermark(e.target.value)}
                        placeholder="@username"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-slate-400">Ukuran Font Kode</span>
                      <span className="font-mono text-slate-200 tabular-nums">{fontSize} px</span>
                    </div>
                    <input
                      type="range"
                      min={12}
                      max={20}
                      step={1}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="range w-full cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-xs font-medium text-slate-200">Indent Rainbow (VS Code)</span>
                      <input
                        type="checkbox"
                        checked={indentRainbow}
                        onChange={(e) => setIndentRainbow(e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-xs font-medium text-slate-200">Tampilkan Nomor Baris</span>
                      <input
                        type="checkbox"
                        checked={showLineNumbers}
                        onChange={(e) => setShowLineNumbers(e.target.checked)}
                        className="w-4 h-4 accent-indigo-600 rounded"
                      />
                    </label>
                  </div>
                </div>

                {/* Custom Background */}
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-white">Custom Background Stage</h2>
                    {background.type !== 'theme' && (
                      <button
                        type="button"
                        onClick={() => setBackground(DEFAULT_BACKGROUND)}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Reset Tema
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
                    {([
                      { key: 'theme', label: 'Tema', Icon: Layers },
                      { key: 'gradient', label: 'Gradasi', Icon: Palette },
                      { key: 'image', label: 'Gambar', Icon: ImageIcon },
                      { key: 'video', label: 'Video', Icon: Video },
                    ] as const).map(({ key, label, Icon }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setBackground((prev) => ({ ...prev, type: key }))}
                        className={`py-2 px-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                          background.type === key
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {background.type === 'gradient' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        {GRADIENT_PRESETS.map((preset) => (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() =>
                              setBackground((prev) => ({
                                ...prev,
                                type: 'gradient',
                                gradientColor1: preset.c1,
                                gradientColor2: preset.c2,
                                gradientAngle: preset.angle,
                              }))
                            }
                            className="p-2 rounded-xl border border-slate-800 hover:border-slate-600 text-left transition-colors"
                          >
                            <div
                              className="h-6 rounded-lg mb-1.5 border border-white/10"
                              style={{
                                backgroundImage: `linear-gradient(${preset.angle}deg, ${preset.c1}, ${preset.c2})`,
                              }}
                            />
                            <p className="text-[10px] text-slate-300 truncate">{preset.name}</p>
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                          <span className="text-slate-300">Warna 1</span>
                          <input
                            type="color"
                            value={background.gradientColor1}
                            onChange={(e) =>
                              setBackground((prev) => ({ ...prev, gradientColor1: e.target.value }))
                            }
                            className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                          />
                        </label>
                        <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                          <span className="text-slate-300">Warna 2</span>
                          <input
                            type="color"
                            value={background.gradientColor2}
                            onChange={(e) =>
                              setBackground((prev) => ({ ...prev, gradientColor2: e.target.value }))
                            }
                            className="w-7 h-7 rounded cursor-pointer bg-transparent border-0"
                          />
                        </label>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-400">Sudut Gradasi</span>
                          <span className="font-mono text-slate-200 tabular-nums">{background.gradientAngle}°</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          step={5}
                          value={background.gradientAngle}
                          onChange={(e) =>
                            setBackground((prev) => ({ ...prev, gradientAngle: Number(e.target.value) }))
                          }
                          className="range w-full cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {(background.type === 'image' || background.type === 'video') && (
                    <div className="space-y-3">
                      <label className="cursor-pointer w-full py-3 px-4 rounded-xl border border-dashed border-slate-700 hover:border-indigo-500 bg-slate-950/70 flex items-center justify-center gap-2 text-xs text-slate-300 transition-colors">
                        <UploadCloud className="w-4 h-4 text-indigo-400" />
                        <span className="truncate">
                          {background.mediaName
                            ? background.mediaName
                            : background.type === 'image'
                            ? 'Upload Wallpaper / Foto (JPG, PNG, WebP)'
                            : 'Upload Video Loop (MP4, WebM)'}
                        </span>
                        <input
                          type="file"
                          accept={background.type === 'image' ? 'image/*' : 'video/*'}
                          className="hidden"
                          onChange={(e) =>
                            handleBackgroundMediaUpload(
                              e,
                              background.type === 'image' ? 'image' : 'video'
                            )
                          }
                        />
                      </label>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-400">Blur Latar</span>
                          <span className="font-mono text-slate-200 tabular-nums">{background.blurPx} px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={20}
                          step={1}
                          value={background.blurPx}
                          onChange={(e) =>
                            setBackground((prev) => ({ ...prev, blurPx: Number(e.target.value) }))
                          }
                          className="range w-full cursor-pointer"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-400">Gelapkan Latar (Kontras)</span>
                          <span className="font-mono text-slate-200 tabular-nums">
                            {Math.round(background.overlayOpacity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={0.85}
                          step={0.05}
                          value={background.overlayOpacity}
                          onChange={(e) =>
                            setBackground((prev) => ({
                              ...prev,
                              overlayOpacity: Number(e.target.value),
                            }))
                          }
                          className="range w-full cursor-pointer"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: AUDIO & SIMPAN/MUAT PROYEK */}
            {activeTab === 'project' && (
              <div className="space-y-4">
                {/* Audio Upload Card */}
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <Headphones className="w-4 h-4 text-indigo-400" />
                      Audio Lagu (MP3 / WAV)
                    </h2>
                    {audioDuration && (
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        {formatClockTime(audioDuration)}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <label className="flex-1 cursor-pointer bg-slate-950 hover:bg-slate-900 border border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-3 flex items-center justify-center gap-2 text-xs text-slate-300 transition-colors min-w-0">
                      <UploadCloud className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span className="truncate">{audioUrl ? audioTrackName : 'Pilih file audio...'}</span>
                      <input type="file" accept="audio/*" className="hidden" onChange={handleAudioUpload} />
                    </label>
                    <button
                      type="button"
                      disabled={!audioUrl}
                      onClick={toggleAudioOnly}
                      className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-colors shrink-0"
                    >
                      {audioOnlyPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {audioOnlyPlaying ? 'Jeda' : 'Tes Audio'}
                    </button>
                  </div>
                </div>

                {/* Project Save / Load JSON + LocalStorage */}
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-4">
                  <div>
                    <h2 className="text-sm font-bold text-white flex items-center gap-2">
                      <Save className="w-4 h-4 text-emerald-400" />
                      Simpan & Muat Proyek
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Lirik, timestamp LRC, tema, animasi, dan custom gradient tersimpan otomatis di browser.
                      {lastSavedAt ? ` Terakhir disimpan pukul ${lastSavedAt}.` : ''}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportProjectJson}
                      className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export JSON
                    </button>
                    <label className="cursor-pointer py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors">
                      <FolderOpen className="w-3.5 h-3.5" />
                      Muat JSON
                      <input type="file" accept=".json" className="hidden" onChange={handleImportProjectJson} />
                    </label>
                  </div>

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                    <span className="text-xs text-slate-400">Kembalikan pengaturan awal</span>
                    <button
                      type="button"
                      onClick={handleResetProjectDefaults}
                      className="px-3 py-1.5 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Reset Default
                    </button>
                  </div>
                </div>

                {/* Developer & GitHub Link Card */}
                <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-white">Developer · Kalltyz</h2>
                      <p className="text-xs text-slate-400 mt-0.5">Hubungi dev atau lihat repositori di GitHub</p>
                    </div>
                    <a
                      href={githubUrl.trim() || DEFAULT_GITHUB_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                    >
                      <GitHubIcon className="w-4 h-4" />
                      <span>Hubungi Dev</span>
                    </a>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">URL Profil GitHub</label>
                    <input
                      type="url"
                      value={githubUrl}
                      onChange={(e) => setGithubUrl(e.target.value)}
                      placeholder="https://github.com/username-anda"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Clean Footer with Dev Attribution & GitHub Link */}
      {!isCleanView && (
        <footer className="border-t border-slate-800/80 bg-[#090d16]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span>CodeLyric Studio</span>
              <span aria-hidden="true">·</span>
              <span>
                Dev: <strong className="font-semibold text-slate-200">Kalltyz</strong>
              </span>
            </div>
            <a
              href={githubUrl.trim() || DEFAULT_GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-slate-300 hover:text-white transition-colors font-medium"
            >
              <GitHubIcon className="w-4 h-4" />
              <span>Hubungi Dev di GitHub</span>
            </a>
          </div>
        </footer>
      )}

      {/* Clean View Floating Bar */}
      {isCleanView && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-slate-950/90 backdrop-blur-xl border border-white/15 px-3 py-2 rounded-full shadow-2xl">
          <button
            type="button"
            onClick={togglePlay}
            className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? 'Jeda' : 'Mulai'}</span>
          </button>
          <button
            type="button"
            onClick={resetPlayback}
            className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            title="Reset"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsCleanView(false)}
            className="px-3.5 py-2 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      )}

      {/* Modals */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        scene={sceneForExport}
        audioUrl={audioUrl}
        onNotify={notify}
        onFallbackScreenRecord={handleToggleScreenRecord}
      />

      <TapSyncModal
        isOpen={isTapSyncOpen}
        onClose={() => setIsTapSyncOpen(false)}
        lyricsText={lyricsText}
        onUpdateLyrics={setLyricsText}
        audioRef={audioRef}
        audioLoaded={Boolean(audioUrl)}
        onNotify={notify}
      />
    </div>
  );
}
