import React, { useEffect, useState } from 'react';
import { Clock, Pause, Play, RotateCcw, Stamp, X } from 'lucide-react';
import { applyTimestampToLine, formatLrcTime, parseLrcText } from '../utils/lrc';

interface TapSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  lyricsText: string;
  onUpdateLyrics: (nextText: string) => void;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  audioLoaded: boolean;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const TapSyncModal: React.FC<TapSyncModalProps> = ({
  isOpen,
  onClose,
  lyricsText,
  onUpdateLyrics,
  audioRef,
  audioLoaded,
  onNotify,
}) => {
  const [cursorIdx, setCursorIdx] = useState(0);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const parsedLines = parseLrcText(lyricsText);

  useEffect(() => {
    if (!isOpen) return;
    setCursorIdx(0);
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => setCurrentSec(el.currentTime);
    const onPlay = () => setIsAudioPlaying(true);
    const onPause = () => setIsAudioPlaying(false);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
    };
  }, [isOpen, audioRef]);

  const handleTapLine = () => {
    if (cursorIdx >= parsedLines.length) {
      onNotify('Semua baris sudah diberi timestamp.', 'info');
      return;
    }
    const nowSec = audioRef.current ? audioRef.current.currentTime : currentSec;
    const updated = applyTimestampToLine(lyricsText, cursorIdx, nowSec);
    onUpdateLyrics(updated);
    if (cursorIdx + 1 < parsedLines.length) {
      setCursorIdx(cursorIdx + 1);
    } else {
      onNotify('Semua baris selesai disinkronkan!', 'success');
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        handleTapLine();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!isOpen) return null;

  const toggleAudio = () => {
    const el = audioRef.current;
    if (!el || !audioLoaded) {
      onNotify('Upload audio dulu untuk sinkronisasi tepat dengan lagu.', 'info');
      return;
    }
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const restartAudioAndTap = () => {
    setCursorIdx(0);
    if (audioRef.current && audioLoaded) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold text-white">Tap Sync Timestamp LRC</h3>
              <p className="text-xs text-slate-400">Putar lagu lalu tekan Spasi atau klik tombol Tap tepat saat baris dinyanyikan</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Tutup Tap Sync"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAudio}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
            >
              {isAudioPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isAudioPlaying ? 'Jeda Lagu' : 'Putar Lagu'}
            </button>
            <button
              type="button"
              onClick={restartAudioAndTap}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
              title="Ulangi dari 0:00"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <span className="font-mono text-sm font-semibold text-indigo-300 ml-2 tabular-nums">
              [{formatLrcTime(currentSec)}]
            </span>
          </div>

          <button
            type="button"
            onClick={handleTapLine}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Stamp className="w-4 h-4" />
            Tap Baris #{cursorIdx + 1} (Spasi)
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-1.5">
          {parsedLines.map((item, idx) => {
            const isTarget = idx === cursorIdx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setCursorIdx(idx)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                  isTarget
                    ? 'border-indigo-500 bg-indigo-500/15 text-white'
                    : 'border-slate-800/80 bg-slate-950/40 text-slate-300 hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-mono text-slate-500 w-6 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="text-xs font-mono truncate">
                    {item.text.trim() ? item.text : '(baris jeda kosong)'}
                  </span>
                </div>
                <span
                  className={`text-xs font-mono shrink-0 tabular-nums ${
                    item.timeSec !== null ? 'text-emerald-400' : 'text-slate-600'
                  }`}
                >
                  {item.timeSec !== null ? `[${formatLrcTime(item.timeSec)}]` : '[--:--.--]'}
                </span>
              </button>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>Klik baris mana saja untuk memperbaiki timestamp-nya.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold transition-colors"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
