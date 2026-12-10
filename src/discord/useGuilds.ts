import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabase';
import type {
  Category,
  Channel,
  ChannelMessage,
  ChannelType,
  Guild,
  GuildMember,
  GuildModal,
  GuildSound,
  Profile,
  VoicePeer,
} from './types';

export const SOUND_BUCKET = 'guild-sounds';
export const MAX_SOUNDS = 8;
export const MAX_SOUND_BYTES = 512 * 1024;
export const MAX_SOUND_SECONDS = 5;

export const soundUrl = (path: string): string =>
  supabase.storage.from(SOUND_BUCKET).getPublicUrl(path).data.publicUrl;

const readStored = (key: string, fallback: number): number => {
  try {
    const v = localStorage.getItem(key);
    if (v === null) return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
};
const writeStored = (key: string, value: number) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* хранилище недоступно — настройка просто не запомнится */
  }
};

const readStoredStr = (key: string, fallback: string): string => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};
const writeStoredStr = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* хранилище недоступно — выбор просто не запомнится */
  }
};

export interface AudioDevice {
  id: string;
  label: string;
}

/** Можно ли выбирать устройство вывода (в WebView2/Chromium — да, в Safari/WebKit — нет) */
export const CAN_PICK_OUTPUT =
  typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;

const humanize = (msg: string): string => {
  const normalized = msg.toLowerCase();
  if (normalized.includes('not authenticated') || normalized.includes('jwt')) return 'Сессия входа истекла. Выйдите из аккаунта и войдите снова.';
  if (normalized.includes('empty name')) return 'Введите название сервера.';
  if (msg.includes('invite not found')) return 'Приглашение недействительно или истекло.';
  if (msg.includes('row-level security')) return 'Недостаточно прав для этого действия.';
  if (msg.includes('Bucket not found')) {
    return 'Нет хранилища звуков — выполните SQL-миграцию stage2_sounds.sql в Supabase.';
  }
  if (msg.includes('schema cache')) {
    return 'В базе не хватает таблиц — выполните SQL-миграции stage1_servers.sql и stage2_sounds.sql в Supabase.';
  }
  return msg;
};

const errOf = (e: { message: string } | null): string | null => (e ? humanize(e.message) : null);

export function useGuilds(me: Profile | null, onOpened?: () => void) {
  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [activeGuildId, setActiveGuildId] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [members, setMembers] = useState<GuildMember[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChannelMessage[]>([]);
  const [modal, setModal] = useState<GuildModal>(null);
  const [showMembers, setShowMembers] = useState(true);
  const [sounds, setSounds] = useState<GuildSound[]>([]);
  // ---------- голосовые каналы ----------
  const [viewVoiceId, setViewVoiceId] = useState<string | null>(null); // какой голосовой канал открыт в центре
  const [voiceChannelId, setVoiceChannelId] = useState<string | null>(null); // к какому я подключён
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceDeafened, setVoiceDeafened] = useState(false);
  const [voicePresence, setVoicePresence] = useState<Record<string, VoicePeer>>({});
  const [voiceReady, setVoiceReady] = useState(false);
  const voiceTrackRef = useRef<{ channel: ReturnType<typeof supabase.channel>; ready: boolean } | null>(null);
  const [audioInputs, setAudioInputs] = useState<AudioDevice[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<AudioDevice[]>([]);
  const [inputPref, setInputPref] = useState(() => readStoredStr('hook.voice.input', 'default'));
  const [outputPref, setOutputPref] = useState(() => readStoredStr('hook.voice.output', 'default'));
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [inputVolume, setInputVolumeState] = useState(() => readStored('hook.voice.inVol', 100));
  const [outputVolume, setOutputVolumeState] = useState(() => readStored('hook.voice.outVol', 100));
  const [videoInputs, setVideoInputs] = useState<AudioDevice[]>([]);
  const [cameraPref, setCameraPref] = useState(() => readStoredStr('hook.voice.camera', 'default'));
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const screenRef = useRef<MediaStream | null>(null);
  const [voicePing, setVoicePing] = useState<number | null>(null);
  const [micTest, setMicTest] = useState(false); // идёт проверка микрофона (открыто меню выбора)
  const [micLevel, setMicLevel] = useState(0);
  // если выбранное устройство отключили — временно используем системное
  const cameraId =
    videoInputs.length === 0 || videoInputs.some((d) => d.id === cameraPref) ? cameraPref : 'default';
  const inputId = audioInputs.length === 0 || audioInputs.some((d) => d.id === inputPref) ? inputPref : 'default';
  const outputId =
    audioOutputs.length === 0 || audioOutputs.some((d) => d.id === outputPref) ? outputPref : 'default';
  const [soundsMuted, setSoundsMutedState] = useState(() => readStored('hook.sfx.muted', 0) === 1);
  const [soundVolume, setSoundVolumeState] = useState(() => readStored('hook.sfx.volume', 0.6));

  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;
  const activeChannelRef = useRef(activeChannelId);
  activeChannelRef.current = activeChannelId;
  const onOpenedRef = useRef(onOpened);
  onOpenedRef.current = onOpened;
  const lastChannelRef = useRef<Record<string, string>>({});
  const soundsRef = useRef(sounds);
  soundsRef.current = sounds;
  const mutedRef = useRef(soundsMuted);
  mutedRef.current = soundsMuted;
  const volumeRef = useRef(soundVolume);
  volumeRef.current = soundVolume;
  const outputPrefRef = useRef(outputPref);
  outputPrefRef.current = outputPref;
  const outputVolRef = useRef(outputVolume);
  outputVolRef.current = outputVolume;
  const inputVolRef = useRef(inputVolume);
  inputVolRef.current = inputVolume;
  const micOpen = !voiceChannelId || !(voiceMuted || voiceDeafened);
  const micOpenRef = useRef(micOpen);
  micOpenRef.current = micOpen;
  const micGainRef = useRef<GainNode | null>(null);
  const micTrackRef = useRef<MediaStreamTrack | null>(null);
  const sfxChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const lastPlayRef = useRef<Record<string, number>>({});
  const lastSentRef = useRef(0);

  // ---------- профили (кэш для авторов сообщений и участников) ----------
  const ensureProfiles = useCallback(async (ids: string[]) => {
    const missing = Array.from(new Set(ids)).filter((id) => !profilesRef.current[id]);
    if (missing.length === 0) return;
    const { data } = await supabase.from('profiles').select('*').in('id', missing);
    if (data && data.length > 0) {
      setProfiles((prev) => {
        const next = { ...prev };
        (data as Profile[]).forEach((p) => {
          next[p.id] = p;
        });
        return next;
      });
    }
  }, []);

  useEffect(() => {
    if (me) setProfiles((prev) => ({ ...prev, [me.id]: me }));
  }, [me]);

  useEffect(() => {
    const ch = supabase
      .channel('guild-profiles-live')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        const u = payload.new as Profile;
        setProfiles((prev) => (prev[u.id] ? { ...prev, [u.id]: u } : prev));
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  // ---------- список моих серверов ----------
  const loadGuilds = useCallback(async (): Promise<Guild[]> => {
    try {
      // 1) пробуем RPC; 2) если API её не видит (кэш схемы) — читаем таблицу напрямую
      let rows: Guild[] | null = null;
      const rpc = await supabase.rpc('get_my_guilds');
      if (!rpc.error) {
        rows = (rpc.data ?? []) as Guild[];
      } else {
        console.warn('[HOOK] get_my_guilds недоступна, читаю guilds напрямую:', rpc.error.message);
        const direct = await supabase.from('guilds').select('*').order('created_at', { ascending: true });
        if (direct.error) {
          console.error('[HOOK] Не удалось загрузить серверы:', direct.error);
          return [];
        }
        rows = (direct.data ?? []) as Guild[];
      }
      setGuilds(rows);
      return rows;
    } catch (error) {
      console.error('[HOOK] Ошибка загрузки серверов:', error);
      return [];
    }
  }, []);

  const myId = me?.id ?? null;
  useEffect(() => {
    if (!myId) {
      setGuilds([]);
      setActiveGuildId(null);
      return;
    }
    loadGuilds();
    const ch = supabase
      .channel(`my-guilds-${myId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guild_members' }, () => loadGuilds())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guilds' }, () => loadGuilds())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [myId, loadGuilds]);

  // если сервер пропал (удалён / нас выгнали) — закрываем его
  useEffect(() => {
    if (activeGuildId && guilds.length > 0 && !guilds.some((g) => g.id === activeGuildId)) {
      setActiveGuildId(null);
    }
  }, [guilds, activeGuildId]);

  // ---------- данные открытого сервера ----------
  useEffect(() => {
    setCategories([]);
    setChannels([]);
    setMembers([]);
    setSounds([]);
    setActiveChannelId(null);
    setMessages([]);
    setViewVoiceId(null);
    setVoiceChannelId(null);
    setVoicePresence({});
    if (!activeGuildId) return;

    let cancelled = false;
    const gid = activeGuildId;

    const load = async () => {
      const [c, ch, m] = await Promise.all([
        supabase
          .from('channel_categories')
          .select('*')
          .eq('guild_id', gid)
          .order('position', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('guild_channels')
          .select('*')
          .eq('guild_id', gid)
          .order('position', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase.from('guild_members').select('*').eq('guild_id', gid),
      ]);
      if (cancelled) return;
      setCategories((c.data ?? []) as Category[]);
      setChannels((ch.data ?? []) as Channel[]);
      const mem = (m.data ?? []) as GuildMember[];
      setMembers(mem);
      ensureProfiles(mem.map((x) => x.user_id));
    };
    load();

    const loadSounds = async () => {
      const { data } = await supabase
        .from('guild_sounds')
        .select('*')
        .eq('guild_id', gid)
        .order('created_at', { ascending: true });
      if (!cancelled) setSounds((data ?? []) as GuildSound[]);
    };
    loadSounds();

    // отдельный канал: если таблицы звуков ещё нет, остальные подписки не пострадают
    const soundsSub = supabase
      .channel(`guild-sounds-${gid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guild_sounds' }, () => loadSounds())
      .subscribe();

    const sub = supabase
      .channel(`guild-data-${gid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guild_channels' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'channel_categories' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'guild_members' }, () => load())
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(sub);
      supabase.removeChannel(soundsSub);
    };
  }, [activeGuildId, ensureProfiles]);

  // ---------- звуковая панель: воспроизведение и рассылка ----------
  // запускаем аудио на выбранных наушниках и с выбранной громкостью вывода
  const startOnOutput = useCallback((audio: HTMLAudioElement, volume: number) => {
    audio.volume = Math.min(1, Math.max(0, volume * (outputVolRef.current / 100)));
    const start = () => {
      audio.play().catch(() => {
        /* автовоспроизведение могло быть заблокировано — молча пропускаем */
      });
    };
    const sink = outputPrefRef.current;
    const withSink = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
    if (sink && sink !== 'default' && withSink.setSinkId) {
      withSink.setSinkId(sink).catch(() => undefined).finally(start);
    } else {
      start();
    }
  }, []);

  const playLocal = useCallback(
    (sound: GuildSound) => {
      if (mutedRef.current) return;
      startOnOutput(new Audio(soundUrl(sound.file_path)), volumeRef.current);
    },
    [startOnOutput]
  );

  // короткий сигнал, чтобы проверить наушники
  const testOutput = useCallback(() => {
    const rate = 22050;
    const n = Math.floor(rate * 0.5);
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const w = (o: number, str: string) => str.split('').forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    w(0, 'RIFF');
    v.setUint32(4, 36 + n * 2, true);
    w(8, 'WAVE');
    w(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    w(36, 'data');
    v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / 800, (n - i) / 2000);
      const f = i < n / 2 ? 523 : 659;
      v.setInt16(44 + i * 2, Math.sin((2 * Math.PI * f * i) / rate) * 0.35 * env * 32767, true);
    }
    const url = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    startOnOutput(audio, 1);
  }, [startOnOutput]);

  // ---------- устройства: микрофоны и наушники ----------
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const pick = (kind: MediaDeviceKind, fallbackName: string): AudioDevice[] =>
        list
          .filter((d) => d.kind === kind)
          .map((d, i) => ({ id: d.deviceId, label: d.label || `${fallbackName} ${i + 1}` }));
      setAudioInputs(pick('audioinput', 'Микрофон'));
      setAudioOutputs(pick('audiooutput', 'Наушники'));
      setVideoInputs(pick('videoinput', 'Камера'));
    } catch (error) {
      console.warn('[HOOK] Не удалось получить список устройств:', error);
    }
  }, []);

  // без разрешения на микрофон браузер скрывает названия устройств — запрашиваем и сразу отпускаем
  const loadDevices = useCallback(async () => {
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        setDeviceError(null);
      } catch {
        setDeviceError('Нет доступа к микрофону. Разрешите его в настройках системы или браузера.');
      }
    }
    await refreshDevices();
  }, [refreshDevices]);

  useEffect(() => {
    refreshDevices();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    md.addEventListener('devicechange', refreshDevices);
    return () => md.removeEventListener('devicechange', refreshDevices);
  }, [refreshDevices]);

  // ---------- живой микрофон: выбранное устройство, громкость, уровень ----------
  const wantMic = !!voiceChannelId || micTest;
  useEffect(() => {
    if (!wantMic) {
      setMicLevel(0);
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let raf = 0;

    (async () => {
      const base = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: inputId && inputId !== 'default' ? { ...base, deviceId: { exact: inputId } } : base,
        });
      } catch (e) {
        const name = (e as DOMException | undefined)?.name;
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          if (!cancelled) setDeviceError('Нет доступа к микрофону. Разрешите его в настройках системы или браузера.');
          return;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: base }); // выбранное устройство недоступно
        } catch {
          if (!cancelled) setDeviceError('Не удалось включить микрофон — проверьте, что он подключён.');
          return;
        }
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      setDeviceError(null);
      refreshDevices();

      const track = stream.getAudioTracks()[0];
      track.enabled = micOpenRef.current;
      micTrackRef.current = track;

      ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const gain = ctx.createGain();
      gain.gain.value = inputVolRef.current / 100;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(gain);
      gain.connect(analyser);
      micGainRef.current = gain;

      const data = new Uint8Array(analyser.fftSize);
      let last = 0;
      let lastAt = 0;
      const tick = (t: number) => {
        raf = requestAnimationFrame(tick);
        if (t - lastAt < 50) return;
        lastAt = t;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const x = (data[i] - 128) / 128;
          sum += x * x;
        }
        const level = Math.min(100, Math.round(Math.sqrt(sum / data.length) * 350));
        if (Math.abs(level - last) >= 2 || (level === 0) !== (last === 0)) {
          last = level;
          setMicLevel(level);
        }
      };
      raf = requestAnimationFrame(tick);
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => undefined);
      micGainRef.current = null;
      micTrackRef.current = null;
      setMicLevel(0);
    };
  }, [wantMic, inputId, refreshDevices]);

  // ---------- камера и демонстрация экрана (пока только показываем у себя) ----------
  useEffect(() => {
    if (!cameraOn || !voiceChannelId) {
      setCameraStream(null);
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    (async () => {
      const size = { width: { ideal: 1280 }, height: { ideal: 720 } };
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: cameraId && cameraId !== 'default' ? { ...size, deviceId: { exact: cameraId } } : size,
        });
      } catch (e) {
        const name = (e as DOMException | undefined)?.name;
        if (name !== 'NotAllowedError' && name !== 'SecurityError') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: size }); // выбранная камера недоступна
          } catch {
            /* упадём ниже */
          }
        }
        if (!stream) {
          if (!cancelled) {
            setVideoError(
              name === 'NotAllowedError' || name === 'SecurityError'
                ? 'Нет доступа к камере. Разрешите её в настройках системы или браузера.'
                : 'Не удалось включить камеру — проверьте, что она подключена.'
            );
            setCameraOn(false);
          }
          return;
        }
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      setVideoError(null);
      refreshDevices();
      setCameraStream(stream);
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
    };
  }, [cameraOn, cameraId, voiceChannelId, refreshDevices]);

  const stopScreen = useCallback(() => {
    screenRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current = null;
    setScreenStream(null);
  }, []);

  const toggleScreen = async () => {
    if (screenRef.current) {
      stopScreen();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setVideoError('Это окно не поддерживает демонстрацию экрана.');
      return;
    }
    try {
      // системное окно выбора: весь экран, отдельное окно или вкладка браузера
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: true,
      });
      screenRef.current = stream;
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (screenRef.current === stream) stopScreen();
      });
      setVideoError(null);
      setScreenStream(stream);
    } catch (e) {
      const name = (e as DOMException | undefined)?.name;
      if (name === 'NotAllowedError' || name === 'AbortError') {
        // человек просто закрыл окно выбора — это не ошибка
        if ((e as Error).message?.toLowerCase().includes('system')) {
          setVideoError('Системе запрещён захват экрана. Разрешите его в настройках конфиденциальности.');
        }
        return;
      }
      setVideoError('Не удалось начать демонстрацию экрана.');
    }
  };

  // вышли из канала — выключаем камеру и экран
  useEffect(() => {
    if (!voiceChannelId) {
      setCameraOn(false);
      stopScreen();
    }
  }, [voiceChannelId, stopScreen]);
  useEffect(() => stopScreen, [stopScreen]);

  // ---------- пинг: круговая задержка до сервера Realtime, пока мы в голосовом канале ----------
  useEffect(() => {
    if (!voiceChannelId || !myId) {
      setVoicePing(null);
      return;
    }
    // личный канал: пинги слышим только мы сами, остальным трафик не создаём
    const ch = supabase.channel(`voice-ping-${myId}`, { config: { broadcast: { self: true } } });
    let alive = true;
    let lastReply = Date.now();
    let timer: ReturnType<typeof setInterval> | undefined;
    ch.on('broadcast', { event: 'ping' }, ({ payload }) => {
      const t = (payload as { t?: number }).t;
      if (!alive || typeof t !== 'number') return;
      lastReply = Date.now();
      setVoicePing(Math.max(1, Math.round(performance.now() - t)));
    }).subscribe((status) => {
      if (status !== 'SUBSCRIBED' || !alive) return;
      const send = () => {
        ch.send({ type: 'broadcast', event: 'ping', payload: { t: performance.now() } });
        if (Date.now() - lastReply > 6000) setVoicePing(null);
      };
      send();
      timer = setInterval(send, 2000);
    });
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
      supabase.removeChannel(ch);
      setVoicePing(null);
    };
  }, [voiceChannelId, myId]);

  // mute / deafen реально отключают дорожку микрофона
  useEffect(() => {
    if (micTrackRef.current) micTrackRef.current.enabled = micOpen;
  }, [micOpen]);

  // громкость микрофона
  useEffect(() => {
    if (micGainRef.current) micGainRef.current.gain.value = inputVolume / 100;
  }, [inputVolume]);

  useEffect(() => {
    sfxChannelRef.current = null;
    if (!activeGuildId || !myId) return;
    const ch = supabase
      .channel(`guild-sfx-${activeGuildId}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'sound' }, ({ payload }) => {
        const p = payload as { soundId?: string; by?: string };
        if (!p.soundId || !p.by || p.by === myId) return;
        const now = Date.now();
        if (now - (lastPlayRef.current[p.by] ?? 0) < 1500) return; // защита от спама
        lastPlayRef.current[p.by] = now;
        // играем только звуки из списка сервера, а не произвольные ссылки из сообщения
        const sound = soundsRef.current.find((s) => s.id === p.soundId);
        if (sound) playLocal(sound);
      })
      .subscribe();
    sfxChannelRef.current = ch;
    return () => {
      sfxChannelRef.current = null;
      supabase.removeChannel(ch);
    };
  }, [activeGuildId, myId, playLocal]);

  // ---------- голосовые каналы: кто где сидит (Realtime Presence) ----------
  useEffect(() => {
    voiceTrackRef.current = null;
    setVoiceReady(false);
    if (!activeGuildId || !myId) return;
    const ch = supabase.channel(`guild-voice-${activeGuildId}`, { config: { presence: { key: myId } } });
    const state = { channel: ch, ready: false };
    voiceTrackRef.current = state;
    ch.on('presence', { event: 'sync' }, () => {
      const raw = ch.presenceState() as Record<string, Array<{ channelId?: string; muted?: boolean; deafened?: boolean }>>;
      const next: Record<string, VoicePeer> = {};
      Object.entries(raw).forEach(([userId, metas]) => {
        const meta = metas[metas.length - 1];
        if (meta?.channelId) {
          next[userId] = { userId, channelId: meta.channelId, muted: !!meta.muted, deafened: !!meta.deafened };
        }
      });
      setVoicePresence(next);
      ensureProfiles(Object.keys(next));
    });
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        state.ready = true;
        setVoiceReady(true);
      }
    });
    return () => {
      state.ready = false;
      voiceTrackRef.current = null;
      supabase.removeChannel(ch);
    };
  }, [activeGuildId, myId, ensureProfiles]);

  // отправляем своё состояние в presence при входе/выходе/mute/deafen
  useEffect(() => {
    const st = voiceTrackRef.current;
    if (!st || !st.ready) return;
    if (voiceChannelId) {
      st.channel.track({ channelId: voiceChannelId, muted: voiceMuted || voiceDeafened, deafened: voiceDeafened });
    } else {
      st.channel.untrack();
    }
  }, [voiceReady, voiceChannelId, voiceMuted, voiceDeafened]);

  // если канал удалили — выходим из него и закрываем его вкладку
  useEffect(() => {
    if (channels.length === 0) return;
    if (voiceChannelId && !channels.some((c) => c.id === voiceChannelId)) setVoiceChannelId(null);
    if (viewVoiceId && !channels.some((c) => c.id === viewVoiceId)) setViewVoiceId(null);
  }, [channels, voiceChannelId, viewVoiceId]);

  // выбор канала по умолчанию
  useEffect(() => {
    if (!activeGuildId) return;
    const own = channels.filter((c) => c.guild_id === activeGuildId && c.type === 'text');
    if (activeChannelId && own.some((c) => c.id === activeChannelId)) return;
    const remembered = lastChannelRef.current[activeGuildId];
    const pick = own.find((c) => c.id === remembered) ?? own[0] ?? null;
    setActiveChannelId(pick ? pick.id : null);
  }, [channels, activeChannelId, activeGuildId]);

  // ---------- сообщения открытого канала ----------
  useEffect(() => {
    setMessages([]);
    if (!activeChannelId) return;
    let cancelled = false;
    const cid = activeChannelId;

    (async () => {
      const { data } = await supabase
        .from('channel_messages')
        .select('*')
        .eq('channel_id', cid)
        .order('created_at', { ascending: false })
        .limit(100);
      if (cancelled) return;
      const list = ((data ?? []) as ChannelMessage[]).reverse();
      setMessages(list);
      ensureProfiles(list.map((m) => m.author_id));
    })();

    const sub = supabase
      .channel(`channel-msgs-${cid}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'channel_messages', filter: `channel_id=eq.${cid}` },
        (payload) => {
          const msg = payload.new as ChannelMessage;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          ensureProfiles([msg.author_id]);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'channel_messages', filter: `channel_id=eq.${cid}` },
        (payload) => {
          const msg = payload.new as ChannelMessage;
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
        }
      )
      // для DELETE Supabase не поддерживает фильтры — удаляем по id, чужие id просто не совпадут
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'channel_messages' }, (payload) => {
        const old = payload.old as { id?: string };
        if (old.id) setMessages((prev) => prev.filter((m) => m.id !== old.id));
      })
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(sub);
    };
  }, [activeChannelId, ensureProfiles]);

  // ---------- производные значения ----------
  const activeGuild = useMemo(() => guilds.find((g) => g.id === activeGuildId) ?? null, [guilds, activeGuildId]);
  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId && c.type === 'text') ?? null,
    [channels, activeChannelId]
  );
  const isOwner = !!me && !!activeGuild && activeGuild.owner_id === me.id;

  const selectChannel = (id: string) => {
    if (activeGuildId) lastChannelRef.current[activeGuildId] = id;
    setViewVoiceId(null);
    setActiveChannelId(id);
  };

  // ---------- голос: открыть канал, подключиться, выйти ----------
  const selectVoiceChannel = (id: string) => setViewVoiceId(id);
  const joinVoice = (id: string) => {
    setViewVoiceId(id);
    setVoiceChannelId(id);
  };
  const leaveVoice = () => {
    setVoiceChannelId(null);
    setVoiceDeafened(false);
  };
  const toggleVoiceMute = () => {
    if (voiceDeafened) {
      setVoiceDeafened(false);
      setVoiceMuted(false);
    } else {
      setVoiceMuted((v) => !v);
    }
  };
  const toggleVoiceDeafen = () => setVoiceDeafened((v) => !v);

  const setInputId = (id: string) => {
    setInputPref(id);
    writeStoredStr('hook.voice.input', id);
  };
  const setInputVolume = (v: number) => {
    setInputVolumeState(v);
    writeStored('hook.voice.inVol', v);
  };
  const setOutputVolume = (v: number) => {
    setOutputVolumeState(v);
    writeStored('hook.voice.outVol', v);
  };
  const speaking = !!voiceChannelId && micOpen && micLevel > 8;
  const setCameraId = (id: string) => {
    setCameraPref(id);
    writeStoredStr('hook.voice.camera', id);
  };
  const toggleCamera = () => setCameraOn((v) => !v);
  const setOutputId = (id: string) => {
    setOutputPref(id);
    writeStoredStr('hook.voice.output', id);
  };

  const voiceByChannel = useMemo(() => {
    const map: Record<string, VoicePeer[]> = {};
    Object.values(voicePresence).forEach((p) => {
      (map[p.channelId] ??= []).push(p);
    });
    return map;
  }, [voicePresence]);

  // ---------- действия: серверы ----------
  const createGuild = async (name: string): Promise<string | null> => {
    const cleanName = name.trim();
    if (!cleanName) return 'Введите название сервера.';

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        return 'Вы не авторизованы. Перезайдите в аккаунт и попробуйте снова.';
      }

      const { data, error } = await supabase.rpc('create_guild', { p_name: cleanName });
      if (error) {
        console.error('[HOOK] Supabase create_guild:', error);
        return humanize(error.message);
      }
      if (typeof data !== 'string' || !data) {
        console.error('[HOOK] create_guild вернул некорректный ID:', data);
        return 'База данных не вернула ID созданного сервера. Проверьте RPC-функцию create_guild.';
      }

      // Не делаем прямой SELECT из guilds: список приходит через get_my_guilds.
      const rows = await loadGuilds();
      if (!rows.some((guild) => guild.id === data)) {
        // список не содержит новый сервер — берём его напрямую и кладём в состояние,
        // иначе он «пропадёт» и приложение вернёт на главный экран
        const one = await supabase.from('guilds').select('*').eq('id', data).maybeSingle();
        const row: Guild =
          (one.data as Guild | null) ??
          ({
            id: data,
            name: cleanName,
            icon_url: null,
            owner_id: userData.user.id,
            invite_code: '',
            created_at: new Date().toISOString(),
          } as Guild);
        if (one.error) console.warn('[HOOK] Прямое чтение нового сервера не удалось:', one.error.message);
        setGuilds((prev) => (prev.some((g) => g.id === data) ? prev : [...prev, row]));
      }
      setActiveGuildId(data);
      onOpenedRef.current?.();
      return null;
    } catch (error) {
      console.error('[HOOK] Исключение при создании сервера:', error);
      return error instanceof Error
        ? `Не удалось создать сервер: ${humanize(error.message)}`
        : 'Не удалось создать сервер из-за неизвестной ошибки.';
    }
  };

  const joinGuild = async (codeOrLink: string): Promise<string | null> => {
    const code = codeOrLink.trim().split('/').pop() ?? '';
    if (!code) return 'Введите код приглашения.';
    const { data, error } = await supabase.rpc('join_guild_by_code', { p_code: code });
    if (error) return humanize(error.message);
    await loadGuilds();
    setActiveGuildId(data as string);
    onOpenedRef.current?.();
    return null;
  };

  const leaveGuild = async (): Promise<string | null> => {
    if (!me || !activeGuildId) return null;
    const { error } = await supabase
      .from('guild_members')
      .delete()
      .eq('guild_id', activeGuildId)
      .eq('user_id', me.id);
    if (error) return humanize(error.message);
    setActiveGuildId(null);
    await loadGuilds();
    return null;
  };

  const updateGuild = async (patch: { name?: string; icon_url?: string | null }): Promise<string | null> => {
    if (!activeGuildId) return null;
    const { error } = await supabase.from('guilds').update(patch).eq('id', activeGuildId);
    if (error) return humanize(error.message);
    await loadGuilds();
    return null;
  };

  const deleteGuild = async (): Promise<string | null> => {
    if (!activeGuildId) return null;
    const { error } = await supabase.from('guilds').delete().eq('id', activeGuildId);
    if (error) return humanize(error.message);
    setActiveGuildId(null);
    await loadGuilds();
    return null;
  };

  // ---------- действия: каналы ----------
  const createChannel = async (input: {
    name: string;
    type: ChannelType;
    categoryId: string | null;
  }): Promise<string | null> => {
    if (!activeGuildId) return null;
    const name = input.type === 'text' ? input.name.trim().toLowerCase().replace(/\s+/g, '-') : input.name.trim();
    if (!name) return 'Введите название канала.';
    const siblings = channels.filter((c) => c.category_id === input.categoryId && c.type === input.type);
    const position = siblings.length > 0 ? Math.max(...siblings.map((c) => c.position)) + 1 : 0;
    const { data, error } = await supabase
      .from('guild_channels')
      .insert({ guild_id: activeGuildId, category_id: input.categoryId, name, type: input.type, position })
      .select()
      .single();
    if (error) return humanize(error.message);
    const created = data as Channel;
    setChannels((prev) => (prev.some((c) => c.id === created.id) ? prev : [...prev, created]));
    if (created.type === 'text') selectChannel(created.id);
    return null;
  };

  const createCategory = async (name: string): Promise<string | null> => {
    if (!activeGuildId) return null;
    const clean = name.trim();
    if (!clean) return 'Введите название категории.';
    const position = categories.length > 0 ? Math.max(...categories.map((c) => c.position)) + 1 : 0;
    const { data, error } = await supabase
      .from('channel_categories')
      .insert({ guild_id: activeGuildId, name: clean, position })
      .select()
      .single();
    if (error) return humanize(error.message);
    const created = data as Category;
    setCategories((prev) => (prev.some((c) => c.id === created.id) ? prev : [...prev, created]));
    return null;
  };

  const updateChannel = async (
    id: string,
    patch: { name?: string; topic?: string | null }
  ): Promise<string | null> => {
    const { data, error } = await supabase.from('guild_channels').update(patch).eq('id', id).select().single();
    if (error) return humanize(error.message);
    const updated = data as Channel;
    setChannels((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    return null;
  };

  const deleteChannel = async (id: string): Promise<string | null> => {
    const { error } = await supabase.from('guild_channels').delete().eq('id', id);
    if (error) return humanize(error.message);
    setChannels((prev) => prev.filter((c) => c.id !== id));
    return null;
  };

  // ---------- действия: сообщения ----------
  const sendMessage = async (text: string): Promise<string | null> => {
    const cid = activeChannelRef.current;
    if (!me || !cid) return 'Канал не выбран.';
    const { data, error } = await supabase
      .from('channel_messages')
      .insert({ channel_id: cid, author_id: me.id, content: text })
      .select()
      .single();
    if (error) return humanize(error.message);
    const msg = data as ChannelMessage;
    if (activeChannelRef.current === msg.channel_id) {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    }
    return null;
  };

  const editMessage = async (id: string, text: string): Promise<string | null> => {
    const { data, error } = await supabase
      .from('channel_messages')
      .update({ content: text, edited_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) return humanize(error.message);
    const msg = data as ChannelMessage;
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
    return null;
  };

  const deleteMessage = async (id: string): Promise<string | null> => {
    const { error } = await supabase.from('channel_messages').delete().eq('id', id);
    const message = errOf(error);
    if (!message) setMessages((prev) => prev.filter((m) => m.id !== id));
    return message;
  };

  // ---------- действия: звуки ----------
  const playSound = (sound: GuildSound) => {
    if (!myId) return;
    const now = Date.now();
    if (now - lastSentRef.current < 1500) return;
    lastSentRef.current = now;
    playLocal(sound);
    sfxChannelRef.current?.send({
      type: 'broadcast',
      event: 'sound',
      payload: { soundId: sound.id, by: myId },
    });
  };

  const addSound = async (input: {
    file: File;
    name: string;
    emoji: string;
    durationMs: number;
  }): Promise<string | null> => {
    if (!me || !activeGuildId) return null;
    if (sounds.length >= MAX_SOUNDS) return `На сервере может быть не больше ${MAX_SOUNDS} звуков.`;
    const name = input.name.trim().slice(0, 32);
    if (!name) return 'Введите название звука.';
    const ext = (input.file.name.split('.').pop() ?? 'mp3').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'mp3';
    const unique = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const path = `${activeGuildId}/${unique}.${ext}`;
    const up = await supabase.storage
      .from(SOUND_BUCKET)
      .upload(path, input.file, { contentType: input.file.type || 'audio/mpeg', upsert: false });
    if (up.error) return humanize(up.error.message);
    const { data, error } = await supabase
      .from('guild_sounds')
      .insert({
        guild_id: activeGuildId,
        name,
        emoji: input.emoji.trim() || null,
        file_path: path,
        duration_ms: Math.round(input.durationMs),
        created_by: me.id,
      })
      .select()
      .single();
    if (error) {
      await supabase.storage.from(SOUND_BUCKET).remove([path]);
      return humanize(error.message);
    }
    const created = data as GuildSound;
    setSounds((prev) => (prev.some((s) => s.id === created.id) ? prev : [...prev, created]));
    return null;
  };

  const deleteSound = async (sound: GuildSound): Promise<string | null> => {
    const { error } = await supabase.from('guild_sounds').delete().eq('id', sound.id);
    if (error) return humanize(error.message);
    await supabase.storage.from(SOUND_BUCKET).remove([sound.file_path]);
    setSounds((prev) => prev.filter((s) => s.id !== sound.id));
    return null;
  };

  const setSoundsMuted = (muted: boolean) => {
    setSoundsMutedState(muted);
    writeStored('hook.sfx.muted', muted ? 1 : 0);
  };

  const setSoundVolume = (v: number) => {
    setSoundVolumeState(v);
    writeStored('hook.sfx.volume', v);
  };

  return {
    meId: myId,
    guilds,
    activeGuildId,
    setActiveGuildId,
    activeGuild,
    categories,
    channels,
    members,
    profiles,
    activeChannelId,
    activeChannel,
    selectChannel,
    messages,
    isOwner,
    modal,
    setModal,
    showMembers,
    setShowMembers,
    createGuild,
    joinGuild,
    leaveGuild,
    updateGuild,
    deleteGuild,
    createChannel,
    createCategory,
    updateChannel,
    deleteChannel,
    sendMessage,
    editMessage,
    deleteMessage,
    viewVoiceId,
    voiceChannelId,
    voiceMuted,
    voiceDeafened,
    voiceByChannel,
    selectVoiceChannel,
    joinVoice,
    leaveVoice,
    toggleVoiceMute,
    toggleVoiceDeafen,
    audioInputs,
    audioOutputs,
    inputId,
    outputId,
    setInputId,
    setOutputId,
    loadDevices,
    voicePing,
    deviceError,
    videoInputs,
    cameraId,
    setCameraId,
    cameraOn,
    toggleCamera,
    cameraStream,
    screenStream,
    toggleScreen,
    videoError,
    inputVolume,
    setInputVolume,
    outputVolume,
    setOutputVolume,
    setMicTest,
    micLevel,
    speaking,
    testOutput,
    sounds,
    soundsMuted,
    setSoundsMuted,
    soundVolume,
    setSoundVolume,
    playSound,
    addSound,
    deleteSound,
  };
}

export type GuildState = ReturnType<typeof useGuilds>;
