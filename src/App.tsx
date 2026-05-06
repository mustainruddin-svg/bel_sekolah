/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Clock, 
  Bell, 
  Moon, 
  Settings as SettingsIcon, 
  Plus, 
  Trash2, 
  Volume2, 
  Play, 
  MapPin, 
  AlertCircle,
  CheckCircle2,
  BellRing
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Schedule, AppConfig, City, BellType } from './types.ts';

const KOTAS: City[] = [
  { n: 'Makassar', lat: -5.1477, lon: 119.4327 },
  { n: 'Jakarta', lat: -6.2088, lon: 106.8456 },
  { n: 'Surabaya', lat: -7.2575, lon: 112.7521 },
  { n: 'Bandung', lat: -6.9175, lon: 107.6191 },
  { n: 'Medan', lat: 3.5952, lon: 98.6722 },
  { n: 'Yogyakarta', lat: -7.7956, lon: 110.3695 },
  { n: 'Semarang', lat: -6.9932, lon: 110.4203 },
  { n: 'Palembang', lat: -2.9761, lon: 104.7754 },
  { n: 'Balikpapan', lat: -1.2654, lon: 116.8312 },
  { n: 'Pontianak', lat: -0.0263, lon: 109.3425 },
  { n: 'Banjarmasin', lat: -3.3186, lon: 114.5944 },
  { n: 'Pekanbaru', lat: 0.5335, lon: 101.4474 },
  { n: 'Malang', lat: -7.9666, lon: 112.6326 },
  { n: 'Bogor', lat: -6.5950, lon: 106.8160 },
  { n: 'Denpasar', lat: -8.6705, lon: 115.2126 },
  { n: 'Manado', lat: 1.4748, lon: 124.8421 },
];

export default function App() {
  // --- States ---
  const [schedules, setSchedules] = useState<Schedule[]>(() => {
    const saved = localStorage.getItem('ar_schedules');
    return saved ? JSON.parse(saved) : [];
  });

  const [config, setConfig] = useState<AppConfig>(() => {
    const saved = localStorage.getItem('ar_cfg');
    return saved ? JSON.parse(saved) : {
      volBel: 80,
      volSholat: 90,
      volCd: 60,
      cdEnabled: true,
      cdSound: true,
      cdUrgent: true,
    };
  });

  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const [currentTime, setCurrentTime] = useState(new Date());
  const [activeTab, setActiveTab] = useState<'bel' | 'sholat' | 'pengaturan'>('bel');
  const [notification, setNotification] = useState<{ title: string; body: string; type: 'info' | 'urgent' } | null>(null);

  // Form States
  const [newTime, setNewTime] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [sndType, setSndType] = useState<'default' | 'custom'>('default');
  const [sndUrl, setSndUrl] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [sholatSource, setSholatSource] = useState<any>(null);
  const [fetchStatus, setFetchStatus] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // --- Refs & Internal Logic ---
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const notifiedEvents = useRef<Set<string>>(new Set());

  useEffect(() => {
    localStorage.setItem('ar_schedules', JSON.stringify(schedules));
  }, [schedules]);

  useEffect(() => {
    localStorage.setItem('ar_cfg', JSON.stringify(config));
  }, [config]);

  // Tick Timer
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now);
      checkSchedules(now);
      
      // Cleanup notifiedEvents at midnight
      if (now.getHours() === 0 && now.getMinutes() === 0 && now.getSeconds() < 1) {
        notifiedEvents.current.clear();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [schedules, config]);

  // --- Logic Helpers ---
  const playBeep = (freq: number, dur: number, vol: number) => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol / 100, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + dur);
    } catch (e) {
      console.error('AudioContext error:', e);
    }
  };

  const ringBell = (vol: number) => {
    // School bell from a reliable GitHub repo via JSDelivr
    const url = 'https://cdn.jsdelivr.net/gh/Anis-Muzakki/bell-sekolah/Audio/suara_bel_sekolah_otomatis_MP3_1.mp3';
    if (audioRef.current) {
      audioRef.current.src = url;
      audioRef.current.volume = vol / 100;
      audioRef.current.load();
      audioRef.current.play().catch((err) => {
        console.error('Bell playback error:', err);
        playBeep(880, 1.2, vol);
      });
    } else {
      playBeep(880, 1.2, vol);
    }
  };

  const ringSholat = (vol: number) => {
    const url = 'https://www.islamcan.com/audio/adhan/azan2.mp3';
    if (audioRef.current) {
      audioRef.current.src = url;
      audioRef.current.volume = vol / 100;
      audioRef.current.load();
      audioRef.current.play().catch(() => {
        [0, 350, 700, 1050].forEach((d, i) => {
          setTimeout(() => playBeep(528 + i * 50, 0.5, vol), d);
        });
      });
    } else {
      [0, 350, 700, 1050].forEach((d, i) => {
        setTimeout(() => playBeep(528 + i * 50, 0.5, vol), d);
      });
    }
  };

  const ringCountdown = (vol: number) => {
    playBeep(440, 0.4, vol);
  };

  const handleSound = (s: Schedule) => {
    const vol = s.type === 'sholat' ? config.volSholat : config.volBel;
    
    // Default URLs for "Real" sounds
    const DEFAULT_SHOLAT_URL = 'https://www.islamcan.com/audio/adhan/azan2.mp3';
    const DEFAULT_BELL_URL = 'https://cdn.jsdelivr.net/gh/Anis-Muzakki/bell-sekolah/Audio/suara_bel_sekolah_otomatis_MP3_1.mp3';

    const finalUrl = s.soundUrl || (s.type === 'sholat' ? DEFAULT_SHOLAT_URL : DEFAULT_BELL_URL);

    if (audioRef.current) {
      audioRef.current.src = finalUrl;
      audioRef.current.volume = vol / 100;
      audioRef.current.load();
      audioRef.current.play().catch((err) => {
        console.error('Playback error:', err);
        // Fallback to beep only if sound fails completely
        if (s.type === 'sholat') ringSholat(vol);
        else ringBell(vol);
      });
    }
  };

  const showNotif = (title: string, body: string, type: 'info' | 'urgent' = 'info') => {
    setNotification({ title, body, type });
    setTimeout(() => setNotification(null), 8000);
  };

  const checkSchedules = (now: Date) => {
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = now.getSeconds();
    const keyStr = `${hh}:${mm}`;
    const nowInMinutes = now.getHours() * 60 + now.getMinutes();

    schedules.forEach(s => {
      const [sh, sm] = s.time.split(':').map(Number);
      const sTotalMin = sh * 60 + sm;
      const diff = sTotalMin - nowInMinutes;

      // 1. Exact Time Trigger
      if (s.time === keyStr && ss < 2) {
        const eventId = `exec_${s.id}_${keyStr}`;
        if (!notifiedEvents.current.has(eventId)) {
          notifiedEvents.current.add(eventId);
          handleSound(s);
          showNotif(
            s.type === 'sholat' ? `🕌 Waktu ${s.description}` : `🔔 ${s.description}`,
            s.type === 'sholat' ? 'Allahu Akbar — saatnya melaksanakan sholat' : `Bel sekolah berbunyi pukul ${s.time}`,
            'info'
          );
        }
      }

      // 2. Countdown Trigger
      if (s.type === 'sholat' && config.cdEnabled && s.cdMin && diff === s.cdMin && ss < 2) {
        const cdEventId = `cd_${s.id}_${keyStr}`;
        if (!notifiedEvents.current.has(cdEventId)) {
          notifiedEvents.current.add(cdEventId);
          if (config.cdSound) ringCountdown(config.volCd);
          showNotif(
            `⏰ ${s.description} dalam ${s.cdMin} menit`,
            `Waktu: ${s.time} — Segera bersiap untuk sholat`,
            'info'
          );
        }
      }
    });
  };

  // --- Handlers ---
  const addSchedule = (type: BellType, time: string, desc: string, audioUrl?: string, cd?: number) => {
    if (!time || !desc) return;
    const newSched: Schedule = {
      id: Math.random().toString(36).substr(2, 9),
      time,
      description: desc,
      type,
      soundUrl: audioUrl || null,
      cdMin: cd || 0
    };
    const updated = [...schedules, newSched].sort((a, b) => a.time.localeCompare(b.time));
    setSchedules(updated);
  };

  const removeSchedule = (id: string) => {
    setSchedules(schedules.filter(s => s.id !== id));
  };

  const fetchSholatApi = async (cityName: string) => {
    const city = KOTAS.find(c => c.n === cityName);
    if (!city) return;
    setFetchStatus('Memuat data...');
    try {
      const today = new Date();
      const y = today.getFullYear(), m = today.getMonth() + 1, d = today.getDate();
      const url = `https://api.aladhan.com/v1/timings/${d}-${m}-${y}?latitude=${city.lat}&longitude=${city.lon}&method=11`;
      const res = await fetch(url);
      const json = await res.json();
      if (json.data?.timings) {
        setSholatSource(json.data.timings);
        setFetchStatus(`Data sholat ${cityName} berhasil dimuat.`);
      }
    } catch (e) {
      setFetchStatus('Gagal memuat data. Periksa koneksi.');
    }
  };

  const addPrayerTimes = () => {
    if (!sholatSource) return;
    const city = KOTAS.find(c => c.n === selectedCity)?.n || 'Kota';
    
    // Core prayer times to add
    const targets = [
      { key: 'Dhuhr', label: 'Dzuhur' },
      { key: 'Asr', label: 'Ashar' }
    ];

    targets.forEach(t => {
      const rawTime = sholatSource[t.key];
      if (rawTime) {
        addSchedule('sholat', rawTime.substring(0, 5), `Sholat ${t.label} — ${city}`, undefined, 10);
      }
    });
  };

  // --- Computed ---
  const timeStr = currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  
  const nextEvent = useMemo(() => {
    const nowMin = currentTime.getHours() * 60 + currentTime.getMinutes();
    const sorted = [...schedules].sort((a, b) => {
      const [ah, am] = a.time.split(':').map(Number);
      const [bh, bm] = b.time.split(':').map(Number);
      return (ah * 60 + am) - (bh * 60 + bm);
    });

    return sorted.find(s => {
      const [sh, sm] = s.time.split(':').map(Number);
      return (sh * 60 + sm) > nowMin;
    });
  }, [schedules, currentTime]);

  const activeCountdown = useMemo(() => {
    if (!config.cdEnabled) return null;
    const nowMin = currentTime.getHours() * 60 + currentTime.getMinutes();
    
    return schedules.find(s => {
      if (s.type !== 'sholat' || !s.cdMin) return false;
      const [sh, sm] = s.time.split(':').map(Number);
      const diff = (sh * 60 + sm) - nowMin;
      return diff > 0 && diff <= s.cdMin;
    });
  }, [schedules, currentTime, config.cdEnabled]);

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans">
      <audio ref={audioRef} style={{ display: 'none' }} />

      {/* Sidebar Navigation */}
      <aside className="w-72 bg-[#121926] text-white flex flex-col border-r border-slate-800">
        <div className="p-8">
          <div className="flex items-center gap-4 mb-10">
            <div className="w-11 h-11 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-900/20">
              <BellRing className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold leading-none tracking-tight">
                BEL SEKOLAH
              </h1>
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1 block">
                AUTOMATIS V2.0
              </span>
            </div>
          </div>

          <nav className="space-y-3">
            <button
              onClick={() => setActiveTab('bel')}
              className={`w-full flex items-center gap-4 px-5 py-3.5 rounded-xl transition-all text-sm font-bold ${activeTab === 'bel' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
            >
              <Bell className="w-4 h-4" />
              Jadwal Bel
            </button>
            <button
              onClick={() => setActiveTab('sholat')}
              className={`w-full flex items-center gap-4 px-5 py-3.5 rounded-xl transition-all text-sm font-bold ${activeTab === 'sholat' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
            >
              <Moon className="w-4 h-4" />
              Jadwal Sholat
            </button>
            <button
              onClick={() => setActiveTab('pengaturan')}
              className={`w-full flex items-center gap-4 px-5 py-3.5 rounded-xl transition-all text-sm font-bold ${activeTab === 'pengaturan' ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'text-slate-400 hover:text-white hover:bg-slate-800/50'}`}
            >
              <SettingsIcon className="w-4 h-4" />
              Pengaturan
            </button>
          </nav>
        </div>

        <div className="mt-auto p-6">
          <div className="p-5 bg-[#1a2333] rounded-2xl border border-slate-800/50">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Status Koneksi</p>
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-red-500'}`}></span>
              <span className={`text-xs font-semibold ${isOnline ? 'text-green-500' : 'text-red-500'}`}>
                {isOnline ? 'Sistem Online' : 'Koneksi Terputus'}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header with Clock */}
        <header className="h-40 bg-white border-b border-slate-200 flex items-center justify-between px-10 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex flex-col">
            <span className="text-[11px] text-slate-400 font-bold uppercase tracking-[0.2em] mb-2">WAKTU LOKAL</span>
            <div className="text-6xl font-mono font-bold text-slate-800 tracking-tight tabular-nums flex items-center">
              {currentTime.getHours().toString().padStart(2, '0')}
              <span className="mx-1">.</span>
              {currentTime.getMinutes().toString().padStart(2, '0')}
              <span className="mx-1">.</span>
              {currentTime.getSeconds().toString().padStart(2, '0')}
            </div>
          </div>

          <div className="flex items-center gap-12">
            <div className="text-right">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-widest block mb-1">BERIKUTNYA</span>
              <div className="text-xl font-bold text-blue-600 leading-tight">
                {nextEvent ? nextEvent.description : 'Selesai'}
              </div>
              <div className="text-sm font-mono text-slate-400 font-medium">
                {nextEvent ? nextEvent.time : '--:--'}
              </div>
            </div>
            
            <div className="w-px h-16 bg-slate-100"></div>

            <div className="flex flex-col items-end">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-widest block mb-2">VOLUME BEL</span>
              <div className="flex gap-1.5 items-end h-8">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div 
                    key={i} 
                    className={`w-2 rounded-full transition-all duration-500 ${config.volBel >= (i * 20) ? 'bg-blue-500' : 'bg-slate-100'}`}
                    style={{ height: `${20 + i * 15}%` }}
                  ></div>
                ))}
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-8 bg-slate-50">
          <div className="grid grid-cols-12 gap-8 max-w-7xl mx-auto">
            {/* List Column */}
            <div className="col-span-7 flex flex-col space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#1e293b] uppercase tracking-wide">JADWAL AKTIF TERDAFTAR</h2>
                <span className="px-3 py-1 bg-blue-100/80 text-blue-700 text-[10px] font-bold rounded-full uppercase tracking-wider backdrop-blur-sm">
                  {schedules.length} JADWAL TOTAL
                </span>
              </div>

              <AnimatePresence mode="popLayout">
                {activeCountdown && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-center shadow-md mb-4"
                  >
                    <div className="w-10 h-10 bg-amber-500 rounded-full flex items-center justify-center mr-4 text-white">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-amber-900 uppercase text-xs">Peringatan Bersiap</h3>
                      <p className="text-sm text-amber-700 font-medium">
                        {activeCountdown.description} dalam {
                          (parseInt(activeCountdown.time.split(':')[0]) * 60 + parseInt(activeCountdown.time.split(':')[1])) - 
                          (currentTime.getHours() * 60 + currentTime.getMinutes())
                        } menit bersiaplah.
                      </p>
                    </div>
                    <div className="font-mono text-xs font-bold text-amber-600 px-3 py-1 bg-white border border-amber-100 rounded-lg">
                      {activeCountdown.time}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-4">
                {schedules.filter(s => {
                  if (activeTab === 'bel') return s.type === 'bel';
                  if (activeTab === 'sholat') return s.type === 'sholat';
                  return true;
                }).length > 0 ? (
                  schedules.filter(s => {
                    if (activeTab === 'bel') return s.type === 'bel';
                    if (activeTab === 'sholat') return s.type === 'sholat';
                    return true;
                  }).map((s) => (
                    <motion.div
                      layout
                      key={s.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`p-5 rounded-2xl border flex items-center shadow-sm transition-all group ${
                        s.time === currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) 
                        ? 'bg-blue-600 border-blue-700 text-white shadow-blue-200' 
                        : 'bg-white border-slate-100 hover:border-blue-200 hover:shadow-md'
                      }`}
                    >
                      <div className={`w-24 text-3xl font-mono font-bold border-r pr-6 mr-6 ${
                        s.time === currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) 
                        ? 'text-white border-blue-500/50' 
                        : 'text-slate-300 border-slate-100'
                      }`}>
                        {s.time}
                      </div>
                      <div className="flex-1">
                        <h3 className={`text-lg font-bold ${s.time === currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) ? 'text-white' : 'text-slate-700'}`}>
                          {s.description}
                        </h3>
                        <div className="flex items-center gap-3 mt-1.5">
                          <p className={`text-[11px] font-bold uppercase tracking-wider ${s.time === currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) ? 'text-blue-100' : 'text-slate-400'}`}>
                            {s.soundUrl ? 'Custom Audio' : 'Default Tone'}
                          </p>
                          {s.type === 'sholat' && <span className="px-2 py-0.5 bg-indigo-50 text-indigo-500 text-[9px] font-bold rounded-md uppercase tracking-widest border border-indigo-100/50">WAKTU SHOLAT</span>}
                        </div>
                      </div>
                      <div className="flex gap-2 ml-4">
                        <button 
                          onClick={() => handleSound(s)}
                          className={`p-2.5 rounded-xl transition-all ${s.time === currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-slate-50 text-slate-400 hover:text-blue-600 hover:bg-blue-50'}`}
                        >
                          <Play className="w-5 h-5 fill-current" />
                        </button>
                        <button 
                          onClick={() => removeSchedule(s.id)}
                          className={`p-2.5 rounded-xl transition-all ${s.time === currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-slate-50 text-slate-300 hover:text-red-500 hover:bg-red-50'}`}
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </motion.div>
                  ))
                ) : (
                  <div className="py-24 text-center border-2 border-dashed border-slate-200 rounded-[2.5rem] bg-white/50">
                    <p className="text-slate-400 text-sm font-bold uppercase tracking-widest opacity-60">Belum ada jadwal tersimpan untuk kategori ini.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Form/Control Column */}
            <div className="col-span-5 space-y-8">
              {activeTab === 'bel' && (
                <section className="bg-white rounded-[2rem] border border-slate-200 p-8 shadow-2xl shadow-slate-200/50">
                  <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-8 text-center">TAMBAH JADWAL BARU</h3>
                  <div className="space-y-6">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-2 tracking-widest">WAKTU</label>
                      <input 
                        type="time" 
                        value={newTime}
                        onChange={(e) => setNewTime(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all font-mono font-bold" 
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-2 tracking-widest">KETERANGAN</label>
                      <input 
                        type="text" 
                        placeholder="Contoh: Bel Masuk Kelas"
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all font-medium" 
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase mb-3 tracking-widest">SUARA PEMBELAJARAN</label>
                      <div className="flex gap-6">
                        <label className="flex items-center gap-3 cursor-pointer group">
                          <input type="radio" checked={sndType === 'default'} onChange={() => setSndType('default')} className="w-5 h-5 text-blue-600 border-slate-200 focus:ring-blue-500" />
                          <span className="text-xs font-bold text-slate-600 group-hover:text-blue-600 transition-colors">Default (Tone)</span>
                        </label>
                        <label className="flex items-center gap-3 cursor-pointer group">
                          <input type="radio" checked={sndType === 'custom'} onChange={() => setSndType('custom')} className="w-5 h-5 text-blue-600 border-slate-200 focus:ring-blue-500" />
                          <span className="text-xs font-bold text-slate-600 group-hover:text-blue-600 transition-colors">Custom Audio</span>
                        </label>
                      </div>
                      {sndType === 'custom' && (
                        <div className="mt-5 space-y-5 animate-in fade-in slide-in-from-top-2 duration-300">
                          <div className="p-5 bg-slate-50 border border-slate-100 rounded-[1.5rem]">
                            <label className="block text-[10px] font-bold text-slate-400 uppercase mb-3 text-center">UPLOAD AUDIO FILE</label>
                            <input 
                              type="file" 
                              accept="audio/*"
                              ref={fileInputRef}
                              onChange={(e) => setSelectedFile(e.target.files ? e.target.files[0] : null)}
                              className="w-full text-xs text-slate-400 file:mr-4 file:py-2.5 file:px-6 file:rounded-full file:border-0 file:text-[10px] file:font-bold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"
                            />
                          </div>
                          
                          <div className="flex items-center gap-4">
                            <div className="h-px bg-slate-100 flex-1"></div>
                            <span className="text-[9px] font-bold text-slate-300 uppercase tracking-[0.2em]">Atau URL</span>
                            <div className="h-px bg-slate-100 flex-1"></div>
                          </div>

                          <input 
                            type="text" 
                            placeholder="https://example.com/sound.mp3"
                            value={sndUrl}
                            onChange={(e) => setSndUrl(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 text-xs focus:ring-2 focus:ring-blue-500 outline-none transition-all font-medium" 
                          />
                        </div>
                      )}
                    </div>
                    <button 
                      onClick={() => {
                        if (!newTime || !newDesc) return alert('Waktu dan keterangan wajib diisi');
                        
                        if (sndType === 'custom' && selectedFile) {
                          const reader = new FileReader();
                          reader.onload = (e) => {
                            addSchedule('bel', newTime, newDesc, e.target?.result as string);
                            setNewTime(''); setNewDesc(''); setSndUrl(''); setSelectedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          };
                          reader.readAsDataURL(selectedFile);
                        } else {
                          addSchedule('bel', newTime, newDesc, sndType === 'custom' ? sndUrl : undefined);
                          setNewTime(''); setNewDesc(''); setSndUrl(''); setSelectedFile(null);
                        }
                      }}
                      className="w-full py-5 bg-[#0f172a] text-white rounded-2xl font-bold text-xs uppercase tracking-[0.2em] hover:bg-slate-800 transition-all active:scale-[0.98] shadow-xl shadow-slate-900/20"
                    >
                      SIMPAN JADWAL BEL
                    </button>
                  </div>
                </section>
              )}

              {activeTab === 'sholat' && (
                <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6 px-1">Sync Waktu Sholat</h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1.5 ml-1">Lokasi Wilayah</label>
                      <select 
                        value={selectedCity}
                        onChange={(e) => {
                          setSelectedCity(e.target.value);
                          fetchSholatApi(e.target.value);
                        }}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none appearance-none"
                      >
                        <option value="">-- Pilih Kota --</option>
                        {KOTAS.map(k => <option key={k.n} value={k.n}>{k.n}</option>)}
                      </select>
                    </div>

                    {fetchStatus && (
                      <div className={`p-4 rounded-xl text-xs flex gap-3 ${fetchStatus.includes('Gagal') ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-blue-50 text-blue-700 border border-blue-100'}`}>
                        <MapPin className="w-4 h-4 shrink-0" />
                        <p className="font-bold uppercase tracking-tight">{fetchStatus}</p>
                      </div>
                    )}

                    {sholatSource && (
                      <div className="bg-slate-900 text-white p-6 rounded-2xl space-y-4 shadow-xl">
                        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Dzuhur</span>
                          <span className="font-mono text-xl font-bold text-blue-400 tabular-nums">{sholatSource.Dhuhr?.substring(0, 5)}</span>
                        </div>
                        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                          <span className="text-[10px] font-bold text-slate-400 uppercase">Ashar</span>
                          <span className="font-mono text-xl font-bold text-blue-400 tabular-nums">{sholatSource.Asr?.substring(0, 5)}</span>
                        </div>
                        <button 
                          onClick={addPrayerTimes}
                          className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold text-xs uppercase hover:bg-blue-700 transition-all font-sans"
                        >
                          IMPOT KE JADWAL
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {activeTab === 'pengaturan' && (
                <div className="space-y-6">
                  <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6 px-1">Test Audio Sistem</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <button 
                        onClick={() => ringBell(config.volBel)}
                        className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-100 hover:bg-blue-50 hover:border-blue-200 group transition-all"
                      >
                        <Bell className="w-6 h-6 text-slate-400 group-hover:text-blue-600 mb-2" />
                        <span className="text-[10px] font-bold text-slate-500 uppercase">Test Bel</span>
                      </button>
                      <button 
                        onClick={() => ringSholat(config.volSholat)}
                        className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-100 hover:bg-indigo-50 hover:border-indigo-200 group transition-all"
                      >
                        <Moon className="w-6 h-6 text-slate-400 group-hover:text-indigo-600 mb-2" />
                        <span className="text-[10px] font-bold text-slate-500 uppercase">Test Adzan</span>
                      </button>
                    </div>
                  </section>

                  <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6">Device Monitoring</h3>
                    <div className="space-y-5">
                      {[
                        { label: 'System Vol', val: config.volBel, q: 4 },
                        { label: 'Ram Status', val: 30, text: '2.4 GB / 8 GB' },
                        { label: 'CPU Load', val: 12, text: '12%' },
                      ].map((s, i) => (
                        <div key={i} className="space-y-2">
                           <div className="flex justify-between items-end">
                              <span className="text-[10px] font-bold text-slate-500 uppercase">{s.label}</span>
                              <span className="text-xs font-mono font-bold text-slate-800">{s.text || `${s.val}%`}</span>
                           </div>
                           <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-blue-600 h-full transition-all duration-1000" style={{ width: `${s.val}%` }}></div>
                           </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Notification Control</h3>
                    {['config.cdEnabled', 'config.cdSound', 'config.cdUrgent'].map((key) => {
                      const prop = key.split('.')[1] as keyof AppConfig;
                      return (
                        <label key={key} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl cursor-pointer hover:bg-slate-100 transition-all border border-slate-100">
                          <span className="text-xs font-bold text-slate-600 uppercase tracking-tight">{prop.replace('cd', 'Notify ')}</span>
                          <input 
                            type="checkbox" 
                            checked={config[prop] as boolean} 
                            onChange={(e) => setConfig({ ...config, [prop]: e.target.checked })} 
                            className="w-4 h-4 text-blue-600 rounded" 
                          />
                        </label>
                      );
                    })}
                  </section>

                  <button 
                    onClick={() => { if(confirm('Reset semua data?')) { setSchedules([]); localStorage.clear(); window.location.reload(); } }}
                    className="w-full py-3 border-2 border-red-100 text-red-500 rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-red-50 transition-all"
                  >
                    RESET SYSTEM DATA
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Notification Toast */}
      <AnimatePresence>
        {notification && (
          <motion.div 
            initial={{ opacity: 0, x: 100 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 100 }}
            className={`fixed top-8 right-8 z-[100] p-5 rounded-2xl shadow-2xl flex gap-4 border-l-4 max-w-xs ${
              notification.type === 'urgent' ? 'bg-red-900 border-red-500 text-white' : 'bg-white border-blue-500 text-slate-800'
            }`}
          >
            <div className={`p-2 rounded-lg ${notification.type === 'urgent' ? 'bg-red-800' : 'bg-blue-50'}`}>
              <Bell className={`w-5 h-5 ${notification.type === 'urgent' ? 'text-white' : 'text-blue-600'}`} />
            </div>
            <div>
              <h4 className="font-bold text-xs uppercase tracking-wider mb-1">{notification.title}</h4>
              <p className="text-[11px] opacity-80 leading-relaxed font-medium">{notification.body}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

}
