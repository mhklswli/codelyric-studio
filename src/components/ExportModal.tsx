import React, { useRef, useState } from 'react';
import { Download, Film, Loader2, MonitorPlay, X } from 'lucide-react';
import { AspectRatio, ExportFormat, ExportOptions, ExportResolution } from '../types';
import { exportVideoFile, getExportDimensions, RenderSceneParams } from '../utils/videoExporter';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  scene: RenderSceneParams;
  audioUrl: string | null;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
  onFallbackScreenRecord: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  scene,
  audioUrl,
  onNotify,
  onFallbackScreenRecord,
}) => {
  const [resolution, setResolution] = useState<ExportResolution>('1080p');
  const [fps, setFps] = useState<30 | 60>(60);
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  if (!isOpen) return null;

  const dims = getExportDimensions(scene.aspectRatio as AspectRatio, resolution);

  const handleStartExport = async () => {
    setIsExporting(true);
    setProgress(0);
    setStatusLabel('Memulai renderer video...');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const options: ExportOptions = { resolution, fps, format };
      const result = await exportVideoFile(
        scene,
        options,
        audioUrl,
        (pct, label) => {
          setProgress(pct);
          setStatusLabel(label);
        },
        controller.signal
      );

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      onNotify(
        `Video ${result.usedFormat.toUpperCase()} (${resolution}, ${fps} FPS) berhasil diunduh.`,
        'success'
      );
      setIsExporting(false);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengekspor video.';
      if (msg.includes('dibatal')) {
        onNotify('Export video dibatalkan.', 'info');
      } else {
        onNotify(msg, 'error');
      }
      setIsExporting(false);
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    if (isExporting && abortRef.current) {
      abortRef.current.abort();
      setIsExporting(false);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Film className="w-5 h-5 text-indigo-400" />
            <div>
              <h3 className="text-sm font-bold text-white">Export Video Langsung</h3>
              <p className="text-xs text-slate-400">Render otomatis ke MP4 / WebM siap upload ke TikTok & Reels</p>
            </div>
          </div>
          <button
            onClick={handleCancel}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Tutup modal export"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Format */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-2">Format Output</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setFormat('mp4')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  format === 'mp4'
                    ? 'border-indigo-500 bg-indigo-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-xs font-bold">MP4 (H.264)</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Langsung cocok untuk TikTok, IG, CapCut</p>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setFormat('webm')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  format === 'webm'
                    ? 'border-indigo-500 bg-indigo-500/15 text-white'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-xs font-bold">WebM (VP9)</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Ringan, kompatibel di semua browser</p>
              </button>
            </div>
          </div>

          {/* Resolution */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-slate-400">Resolusi Video</label>
              <span className="text-xs font-mono text-indigo-300 tabular-nums">
                {dims.width} × {dims.height} px ({scene.aspectRatio})
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {([
                { key: '720p', title: '720p HD', desc: 'Cepat' },
                { key: '1080p', title: '1080p FHD', desc: 'Rekomendasi' },
                { key: '4k', title: '4K UHD', desc: 'Ultra Tajam' },
              ] as const).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setResolution(item.key)}
                  className={`py-2.5 px-3 rounded-xl border text-center transition-all ${
                    resolution === item.key
                      ? 'border-indigo-500 bg-indigo-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <p className="text-xs font-bold">{item.title}</p>
                  <p className="text-[10px] text-slate-400">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Frame Rate */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-2">Frame Rate</label>
            <div className="grid grid-cols-2 gap-2.5">
              {([30, 60] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setFps(val)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all ${
                    fps === val
                      ? 'border-indigo-500 bg-indigo-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {val} FPS {val === 60 ? '(Halus Sinematik)' : '(Hemat Memori)'}
                </button>
              ))}
            </div>
          </div>

          {/* Info Summary */}
          <div className="text-xs text-slate-400 flex items-center justify-between border-t border-slate-800 pt-3">
            <span>Durasi estimasi</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {scene.totalDurationSec.toFixed(1)} detik {audioUrl ? '· Dengan Audio' : '· Tanpa Audio'}
            </span>
          </div>

          {/* Progress */}
          {isExporting && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-indigo-300 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {statusLabel}
                </span>
                <span className="font-mono text-slate-200 tabular-nums">{progress}%</span>
              </div>
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={isExporting}
              onClick={() => {
                onClose();
                onFallbackScreenRecord();
              }}
              className="px-3.5 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-300 flex items-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              <MonitorPlay className="w-3.5 h-3.5" />
              Rekam Layar
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancel}
                className="px-4 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-300 transition-colors"
              >
                {isExporting ? 'Batalkan' : 'Tutup'}
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={handleStartExport}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {isExporting ? 'Merender...' : `Render ${format.toUpperCase()}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
