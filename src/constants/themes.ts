import { AnimationMode, CodeStyle, ThemeConfig, ThemeKey } from '../types';

export const THEMES: Record<ThemeKey, ThemeConfig> = {
  dracula: {
    key: 'dracula',
    name: 'Dracula',
    windowBg: '#282a36',
    stageGradientCss: 'linear-gradient(135deg, #141523 0%, #282a36 50%, #3b2d52 100%)',
    stageColors: ['#141523', '#282a36', '#3b2d52'],
    glow1Color: 'rgba(168, 85, 247, 0.28)',
    glow2Color: 'rgba(236, 72, 153, 0.22)',
    lineNum: '#6272a4',
    keyword: '#ff79c6',
    func: '#50fa7b',
    type: '#8be9fd',
    string: '#f1fa8c',
    punctuation: '#f8f8f2',
    comment: '#6272a4',
    cursor: '#ff79c6',
    activeWord: '#ffffff',
    activeGlow: 'rgba(241, 250, 140, 0.95)',
    lineAccent: 'rgba(255, 121, 198, 0.85)',
  },
  onedark: {
    key: 'onedark',
    name: 'One Dark Pro',
    windowBg: '#282c34',
    stageGradientCss: 'linear-gradient(135deg, #171a1f 0%, #282c34 50%, #2f263d 100%)',
    stageColors: ['#171a1f', '#282c34', '#2f263d'],
    glow1Color: 'rgba(59, 130, 246, 0.22)',
    glow2Color: 'rgba(168, 85, 247, 0.22)',
    lineNum: '#4b5263',
    keyword: '#c678dd',
    func: '#61afef',
    type: '#e5c07b',
    string: '#98c379',
    punctuation: '#abb2bf',
    comment: '#5c6370',
    cursor: '#528bff',
    activeWord: '#ffffff',
    activeGlow: 'rgba(152, 195, 121, 0.95)',
    lineAccent: 'rgba(97, 175, 239, 0.85)',
  },
  monokai: {
    key: 'monokai',
    name: 'Monokai Pro',
    windowBg: '#272822',
    stageGradientCss: 'linear-gradient(135deg, #1a1a15 0%, #272822 50%, #3a2a1a 100%)',
    stageColors: ['#1a1a15', '#272822', '#3a2a1a'],
    glow1Color: 'rgba(132, 204, 22, 0.18)',
    glow2Color: 'rgba(249, 115, 22, 0.18)',
    lineNum: '#75715e',
    keyword: '#f92672',
    func: '#a6e22e',
    type: '#66d9ef',
    string: '#e6db74',
    punctuation: '#f8f8f2',
    comment: '#75715e',
    cursor: '#f8f8f2',
    activeWord: '#ffffff',
    activeGlow: 'rgba(230, 219, 116, 0.95)',
    lineAccent: 'rgba(249, 38, 114, 0.85)',
  },
  nord: {
    key: 'nord',
    name: 'Nord',
    windowBg: '#2e3440',
    stageGradientCss: 'linear-gradient(135deg, #1f2530 0%, #2e3440 50%, #243447 100%)',
    stageColors: ['#1f2530', '#2e3440', '#243447'],
    glow1Color: 'rgba(6, 182, 212, 0.18)',
    glow2Color: 'rgba(59, 130, 246, 0.18)',
    lineNum: '#616e88',
    keyword: '#81a1c1',
    func: '#88c0d0',
    type: '#8fbcbb',
    string: '#a3be8c',
    punctuation: '#d8dee9',
    comment: '#616e88',
    cursor: '#d8dee9',
    activeWord: '#eceff4',
    activeGlow: 'rgba(136, 192, 208, 0.95)',
    lineAccent: 'rgba(136, 192, 208, 0.9)',
  },
  github: {
    key: 'github',
    name: 'GitHub Dark',
    windowBg: '#0d1117',
    stageGradientCss: 'linear-gradient(135deg, #080b10 0%, #0d1117 50%, #111b2a 100%)',
    stageColors: ['#080b10', '#0d1117', '#111b2a'],
    glow1Color: 'rgba(59, 130, 246, 0.18)',
    glow2Color: 'rgba(16, 185, 129, 0.14)',
    lineNum: '#6e7681',
    keyword: '#ff7b72',
    func: '#d2a8ff',
    type: '#79c0ff',
    string: '#a5d6ff',
    punctuation: '#c9d1d9',
    comment: '#8b949e',
    cursor: '#58a6ff',
    activeWord: '#ffffff',
    activeGlow: 'rgba(121, 192, 255, 0.95)',
    lineAccent: 'rgba(88, 166, 255, 0.9)',
  },
  cyberpunk: {
    key: 'cyberpunk',
    name: 'Cyberpunk Neon',
    windowBg: '#0a0b14',
    stageGradientCss: 'linear-gradient(135deg, #05050b 0%, #120a1f 50%, #051a24 100%)',
    stageColors: ['#05050b', '#120a1f', '#051a24'],
    glow1Color: 'rgba(217, 70, 239, 0.28)',
    glow2Color: 'rgba(34, 211, 238, 0.22)',
    lineNum: '#4a4f72',
    keyword: '#ff2ea6',
    func: '#00f0ff',
    type: '#a78bfa',
    string: '#ffe66d',
    punctuation: '#e6f7ff',
    comment: '#636b8a',
    cursor: '#00f0ff',
    activeWord: '#ffffff',
    activeGlow: 'rgba(0, 240, 255, 1)',
    lineAccent: 'rgba(255, 46, 166, 0.9)',
  },
};

export const ANIMATION_MODES: Array<{
  key: AnimationMode;
  label: string;
  description: string;
}> = [
  { key: 'karaoke', label: 'Karaoke Glow', description: 'Sorot kata aktif dengan glow ala Spotify' },
  { key: 'fade', label: 'Fade In', description: 'Kata muncul halus bertahap per kata' },
  { key: 'bounce', label: 'Bounce Pop', description: 'Kata aktif memantul dengan energi tinggi' },
  { key: 'blur-sharp', label: 'Blur to Sharp', description: 'Muncul dari blur sinematik menjadi fokus tajam' },
  { key: 'glitch', label: 'Cyber Glitch', description: 'Efek RGB chromatic split & decode karakter acak' },
  { key: 'matrix', label: 'Matrix Rain', description: 'Karakter hijau jatuh dan terkunci ala Matrix' },
  { key: 'typewriter', label: 'Typewriter', description: 'Ketik klasik per karakter ala terminal' },
];

export const CODE_STYLE_DEFAULTS: Record<CodeStyle, { file: string; badge: string; label: string }> = {
  python: { file: 'perasaan.py', badge: 'PYTHON', label: 'Python (def / if / while)' },
  javascript: { file: 'kenangan.js', badge: 'JAVASCRIPT', label: 'JavaScript (async / try)' },
  cpp: { file: 'rindu.cpp', badge: 'C++', label: 'C++ (main / cout)' },
  rust: { file: 'harapan.rs', badge: 'RUST', label: 'Rust (fn / match)' },
};

export const GRADIENT_PRESETS: Array<{ name: string; c1: string; c2: string; angle: number }> = [
  { name: 'Midnight Indigo', c1: '#0f172a', c2: '#312e81', angle: 135 },
  { name: 'Velvet Rose', c1: '#1f0b18', c2: '#500724', angle: 145 },
  { name: 'Aurora Emerald', c1: '#042f2e', c2: '#0f172a', angle: 160 },
  { name: 'Sunset Ember', c1: '#1e1b4b', c2: '#7c2d12', angle: 125 },
  { name: 'Deep Ocean', c1: '#082f49', c2: '#020617', angle: 180 },
  { name: 'Obsidian Slate', c1: '#09090b', c2: '#1e293b', angle: 135 },
];

export const SAMPLE_LYRICS_PRESETS = [
  `[00:00.50]Aku tidak tahu sampai kapan...
[00:03.20]Hati ini akan terus menunggu
[00:06.10]Di antara ribuan baris kode yang kutulis
[00:09.40]Hanya namamu yang selalu ter-compile
[00:12.60]Mungkin kita memang berbeda server
[00:15.80]Tapi perasaanku tetap terhubung padamu...`,
  `[00:00.50]Kalau rindu itu error
[00:03.00]Maka kamu adalah bug terindah
[00:05.80]Yang tak pernah ingin ku-fix
[00:08.50]Setiap malam aku men-debug sunyi
[00:11.40]Dan menemukan namamu di setiap baris`,
  `[00:00.40]Kita seperti dua variabel
[00:02.90]Yang tak pernah ada di scope yang sama
[00:05.60]Tapi entah kenapa
[00:08.10]Setiap kali programku berjalan
[00:10.90]Aku selalu mencarimu dulu`,
];
