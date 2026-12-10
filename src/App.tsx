import React, { useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { uploadProfileImage, removeProfileImage, bannerStyle, MAX_PROFILE_IMAGE_MB } from './profileMedia';
import {
  Users, MessageSquare, Phone, PhoneOff, Mic, MicOff, Headphones,
  Monitor, MonitorOff, Settings, Plus, Check, X, Send, UserPlus,
  Volume2, Sparkles, UserCircle, LogOut, ImagePlus, Trash2
} from 'lucide-react';
import './App.css';
import './discord/guild.css';
import { useGuilds } from './discord/useGuilds';
import { GuildRail, GuildChannelList, GuildMain, GuildModals } from './discord/GuildUI';
import type { Profile } from './discord/types';

const playDiscordSound = (type: 'join' | 'leave' | 'mute' | 'unmute' | 'ring', enabled = true) => {
  if (!enabled) return;
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;

    if (type === 'join') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.14);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (type === 'leave') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.16);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'mute') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.setValueAtTime(310, now + 0.06);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'unmute') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.setValueAtTime(460, now + 0.06);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'ring') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(783.99, now + 0.14);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  } catch {}
};

interface DirectMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  created_at: string;
}

export default function App() {
  const [bootLoading, setBootLoading] = useState(true);
  const [splashHiding, setSplashHiding] = useState(false);

  const [session, setSession] = useState<any>(null);
  const [me, setMe] = useState<Profile | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [authError, setAuthError] = useState('');
  const [verifyStep, setVerifyStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [activeView, setActiveView] = useState<'friends' | 'dm' | 'guild'>('friends');
  const guilds = useGuilds(me, () => setActiveView('guild'));
  useEffect(() => {
    if (activeView === 'guild' && !guilds.activeGuildId) setActiveView('friends');
  }, [activeView, guilds.activeGuildId]);
  const [friendTab, setFriendTab] = useState<'online' | 'all' | 'pending' | 'add'>('online');
  const [friends, setFriends] = useState<Profile[]>([]);
  const [pendingIncoming, setPendingIncoming] = useState<any[]>([]);
  const [addTagInput, setAddTagInput] = useState('');
  const [addFeedback, setAddFeedback] = useState('');

  const [selectedFriend, setSelectedFriend] = useState<Profile | null>(null);
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [dmInput, setDmInput] = useState('');
  const [showProfileDrawer, setShowProfileDrawer] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [inCall, setInCall] = useState(false);
  const [callRoomId, setCallRoomId] = useState<string | null>(null);
  const [callParticipants, setCallParticipants] = useState<Profile[]>([]);
  const [incomingCall, setIncomingCall] = useState<{ from: Profile; roomId: string } | null>(null);
  const [showAddToCallModal, setShowAddToCallModal] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [speakingUsers, setSpeakingUsers] = useState<Record<string, boolean>>({});

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Record<string, RTCPeerConnection>>({});
  const remoteAudiosRef = useRef<Record<string, HTMLAudioElement>>({});
  const callChannelRef = useRef<any>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'account' | 'profiles' | 'voice' | 'appearance'>('account');
  const [revealEmail, setRevealEmail] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editBanner, setEditBanner] = useState('#5865f2');
  const [editAvatar, setEditAvatar] = useState('');
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null);
  const [pendingBanner, setPendingBanner] = useState<File | null>(null);
  const [profileError, setProfileError] = useState('');
  const bannerFileRef = useRef<HTMLInputElement | null>(null);
  const [editStatus, setEditStatus] = useState<'online' | 'idle' | 'dnd' | 'offline'>('online');
  const [amoledTheme, setAmoledTheme] = useState(false);
  const [soundsEnabled, setSoundsEnabled] = useState(true);
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [micTestActive, setMicTestActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const micTestStreamRef = useRef<MediaStream | null>(null);
  useEffect(() => {
    const t1 = setTimeout(() => setSplashHiding(true), 1750);
    const t2 = setTimeout(() => setBootLoading(false), 2300);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && showSettings) setShowSettings(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSettings]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session?.user) loadMyProfile(data.session.user.id);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_ev, sess) => {
      setSession(sess);
      if (sess?.user) loadMyProfile(sess.user.id);
      else setMe(null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const loadMyProfile = async (uid: string) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).single();
    if (data) {
      setMe(data);
      setEditDisplayName(data.display_name || '');
      setEditBio(data.bio || '');
      setEditBanner(data.banner_color || '#5865f2');
      setEditAvatar(data.avatar_url || '');
      setEditBannerUrl(data.banner_url || '');
      setEditStatus(data.status || 'online');
    }
  };

  const loadFriendsData = async (uid: string) => {
    const { data: rows } = await supabase.from('friendships').select('*').or(`user_id.eq.${uid},friend_id.eq.${uid}`);
    if (!rows) return;
    const acceptedIds: string[] = [];
    const incomingRows: any[] = [];
    for (const r of rows) {
      if (r.status === 'accepted') acceptedIds.push(r.user_id === uid ? r.friend_id : r.user_id);
      else if (r.status === 'pending' && r.friend_id === uid) incomingRows.push(r);
    }
    if (acceptedIds.length > 0) {
      const { data: profs } = await supabase.from('profiles').select('*').in('id', acceptedIds);
      setFriends(profs || []);
    } else setFriends([]);

    if (incomingRows.length > 0) {
      const senderIds = incomingRows.map((x) => x.user_id);
      const { data: sProfs } = await supabase.from('profiles').select('*').in('id', senderIds);
      setPendingIncoming(incomingRows.map((row) => ({ ...row, profile: sProfs?.find((p) => p.id === row.user_id) })));
    } else setPendingIncoming([]);
  };

  useEffect(() => {
    if (!me) return;
    loadFriendsData(me.id);
    const fSub = supabase.channel('friendships-live').on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => loadFriendsData(me.id)).subscribe();
    const pSub = supabase.channel('profiles-live').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
      const updated = payload.new as Profile;
      setFriends((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setSelectedFriend((prev) => (prev?.id === updated.id ? updated : prev));
    }).subscribe();
    const personalCallChan = supabase.channel(`user-ring-${me.id}`).on('broadcast', { event: 'incoming-call' }, ({ payload }) => {
      if (!inCall && payload?.from && payload?.roomId) {
        setIncomingCall({ from: payload.from, roomId: payload.roomId });
        playDiscordSound('ring', soundsEnabled);
      }
    }).subscribe();
    return () => { supabase.removeChannel(fSub); supabase.removeChannel(pSub); supabase.removeChannel(personalCallChan); };
  }, [me?.id, inCall, soundsEnabled]);

  useEffect(() => {
    if (!me || !selectedFriend) return;
    const loadDMs = async () => {
      const { data } = await supabase.from('direct_messages').select('*').or(`and(sender_id.eq.${me.id},receiver_id.eq.${selectedFriend.id}),and(sender_id.eq.${selectedFriend.id},receiver_id.eq.${me.id})`).order('created_at', { ascending: true });
      setDmMessages(data || []);
    };
    loadDMs();
    const dmChan = supabase.channel(`dm-${me.id}-${selectedFriend.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages' }, (payload) => {
      const msg = payload.new as DirectMessage;
      if ((msg.sender_id === me.id && msg.receiver_id === selectedFriend.id) || (msg.sender_id === selectedFriend.id && msg.receiver_id === me.id)) {
        setDmMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    }).subscribe();
    return () => { supabase.removeChannel(dmChan); };
  }, [me?.id, selectedFriend?.id]);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [dmMessages]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (authMode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) setAuthError(error.message);
      } else {
        const cleanTag = regUsername.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
        if (!cleanTag) return setAuthError('Введите корректный юзернейм (латиница/цифры)');
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { username: cleanTag, display_name: regDisplayName.trim() || cleanTag },
          },
        });
        if (error) return setAuthError(error.message);
        if (data.user) {
          await supabase.from('profiles').upsert({
            id: data.user.id,
            username: cleanTag,
            display_name: regDisplayName.trim() || cleanTag,
            status: 'online',
            banner_color: '#5865f2',
          });
          await loadMyProfile(data.user.id);
        }
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otpCode.trim(),
        type: 'email',
      });
      if (error) return setAuthError('Неверный или просроченный код: ' + error.message);

      if (data.user) {
        if (password) await supabase.auth.updateUser({ password });
        const cleanTag = regUsername.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '') || `user_${data.user.id.slice(0, 6)}`;
        await supabase.from('profiles').upsert({
          id: data.user.id,
          username: cleanTag,
          display_name: regDisplayName.trim() || cleanTag,
          status: 'online',
          banner_color: '#5865f2',
        });
        await loadMyProfile(data.user.id);
        setVerifyStep(false);
        setOtpCode('');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResendOtp = async () => {
    setAuthError('');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    if (error) setAuthError(error.message);
    else alert('Новый код отправлен на ' + email);
  };
  const handleSendFriendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me || !addTagInput.trim()) return;
    setAddFeedback('');
    const targetTag = addTagInput.trim().toLowerCase();
    if (targetTag === me.username.toLowerCase()) return setAddFeedback('Нельзя добавить самого себя.');
    const { data: targetUser } = await supabase.from('profiles').select('*').ilike('username', targetTag).single();
    if (!targetUser) return setAddFeedback(`Пользователь «${addTagInput}» не найден.`);
    const { error } = await supabase.from('friendships').insert({ user_id: me.id, friend_id: targetUser.id, status: 'pending' });
    if (error) setAddFeedback('Заявка уже отправлена или вы уже друзья.');
    else { setAddFeedback(`Запрос дружбы отправлен пользователю ${targetUser.display_name}!`); setAddTagInput(''); }
  };

  const handleAcceptFriend = async (rowId: string) => {
    await supabase.from('friendships').update({ status: 'accepted' }).eq('id', rowId);
    if (me) loadFriendsData(me.id);
  };

  const handleSendDM = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me || !selectedFriend || !dmInput.trim()) return;
    const text = dmInput.trim();
    setDmInput('');
    await supabase.from('direct_messages').insert({ sender_id: me.id, receiver_id: selectedFriend.id, content: text });
  };

  const createPeerConnection = (peerId: string, roomChan: any) => {
    const pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] });
    localStreamRef.current?.getTracks().forEach((track) => pc.addTrack(track, localStreamRef.current!));
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        roomChan.send({ type: 'broadcast', event: 'webrtc-signal', payload: { to: peerId, from: me!.id, candidate: ev.candidate } });
      }
    };
    pc.ontrack = (ev) => {
      const [remoteStream] = ev.streams;
      let audioEl = remoteAudiosRef.current[peerId];
      if (!audioEl) {
        audioEl = new Audio();
        audioEl.autoplay = true;
        remoteAudiosRef.current[peerId] = audioEl;
      }
      audioEl.srcObject = remoteStream;
      audioEl.muted = deafened;
    };
    peersRef.current[peerId] = pc;
    return pc;
  };

  const joinCallRoom = async (roomId: string, initialPeers: Profile[]) => {
    if (!me) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression }, video: false });
      localStreamRef.current = stream;
      const audioCtx = new AudioContext();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      const checkSpeaking = () => {
        if (!localStreamRef.current) return;
        analyser.getByteFrequencyData(dataArr);
        const avg = dataArr.reduce((a, b) => a + b, 0) / dataArr.length;
        const isTalking = avg > 18 && !micMuted;
        setSpeakingUsers((prev) => (prev[me.id] === isTalking ? prev : { ...prev, [me.id]: isTalking }));
        requestAnimationFrame(checkSpeaking);
      };
      checkSpeaking();
    } catch {
      alert('Нет доступа к микрофону! Проверьте разрешения Windows.');
      return;
    }

    setInCall(true);
    setCallRoomId(roomId);
    setCallParticipants([me, ...initialPeers]);
    playDiscordSound('join', soundsEnabled);

    const roomChan = supabase.channel(`voice-room-${roomId}`);
    callChannelRef.current = roomChan;

    roomChan
      .on('broadcast', { event: 'peer-joined' }, async ({ payload }) => {
        if (!payload?.user || payload.user.id === me.id) return;
        setCallParticipants((prev) => (prev.some((p) => p.id === payload.user.id) ? prev : [...prev, payload.user]));
        const pc = createPeerConnection(payload.user.id, roomChan);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        roomChan.send({ type: 'broadcast', event: 'webrtc-signal', payload: { to: payload.user.id, from: me.id, offer, senderProfile: me } });
      })
      .on('broadcast', { event: 'webrtc-signal' }, async ({ payload }) => {
        if (payload.to !== me.id) return;
        let pc = peersRef.current[payload.from];
        if (!pc) {
          pc = createPeerConnection(payload.from, roomChan);
          if (payload.senderProfile) {
            setCallParticipants((prev) => (prev.some((p) => p.id === payload.senderProfile.id) ? prev : [...prev, payload.senderProfile]));
          }
        }
        if (payload.offer) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          roomChan.send({ type: 'broadcast', event: 'webrtc-signal', payload: { to: payload.from, from: me.id, answer } });
        } else if (payload.answer) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
        } else if (payload.candidate) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        }
      })
      .on('broadcast', { event: 'peer-left' }, ({ payload }) => {
        if (payload?.userId) {
          setCallParticipants((prev) => prev.filter((p) => p.id !== payload.userId));
          peersRef.current[payload.userId]?.close();
          delete peersRef.current[payload.userId];
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') roomChan.send({ type: 'broadcast', event: 'peer-joined', payload: { user: me } });
      });
  };

  const startCallWithFriend = async (target: Profile) => {
    if (!me) return;
    const roomId = `room_${[me.id, target.id].sort().join('_')}`;
    await joinCallRoom(roomId, [target]);
    const ringChan = supabase.channel(`user-ring-${target.id}`);
    ringChan.subscribe((status) => {
      if (status === 'SUBSCRIBED') ringChan.send({ type: 'broadcast', event: 'incoming-call', payload: { from: me, roomId } });
    });
  };

  const inviteFriendToCurrentCall = async (friend: Profile) => {
    if (!me || !callRoomId) return;
    setCallParticipants((prev) => (prev.some((p) => p.id === friend.id) ? prev : [...prev, friend]));
    const ringChan = supabase.channel(`user-ring-${friend.id}`);
    ringChan.subscribe((status) => {
      if (status === 'SUBSCRIBED') ringChan.send({ type: 'broadcast', event: 'incoming-call', payload: { from: me, roomId: callRoomId } });
    });
    setShowAddToCallModal(false);
  };

  const leaveCall = () => {
    playDiscordSound('leave', soundsEnabled);
    if (callChannelRef.current && me) {
      callChannelRef.current.send({ type: 'broadcast', event: 'peer-left', payload: { userId: me.id } });
      supabase.removeChannel(callChannelRef.current);
      callChannelRef.current = null;
    }
    Object.values(peersRef.current).forEach((pc) => pc.close());
    peersRef.current = {};
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setIsScreenSharing(false);
    setInCall(false);
    setCallRoomId(null);
    setCallParticipants([]);
  };

  const toggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    playDiscordSound(next ? 'mute' : 'unmute', soundsEnabled);
  };

  const toggleDeafen = () => {
    const next = !deafened;
    setDeafened(next);
    Object.values(remoteAudiosRef.current).forEach((a) => (a.muted = next));
    if (next && !micMuted) {
      setMicMuted(true);
      localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = false));
    }
    playDiscordSound(next ? 'mute' : 'unmute', soundsEnabled);
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setIsScreenSharing(false);
    } else {
      try {
        const sStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        screenStreamRef.current = sStream;
        setIsScreenSharing(true);
        sStream.getVideoTracks()[0].onended = () => setIsScreenSharing(false);
      } catch {}
    }
  };
  const pickProfileImage = (file: File | null, kind: 'avatar' | 'banner') => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setProfileError('Выберите файл изображения.'); return; }
    if (file.size > MAX_PROFILE_IMAGE_MB * 1024 * 1024) { setProfileError(`Файл больше ${MAX_PROFILE_IMAGE_MB} МБ.`); return; }
    setProfileError('');
    const preview = URL.createObjectURL(file);
    if (kind === 'avatar') { setPendingAvatar(file); setEditAvatar(preview); }
    else { setPendingBanner(file); setEditBannerUrl(preview); }
  };

  const hasProfileChanges =
    !!me &&
    ((editDisplayName.trim() || me.username) !== me.display_name ||
      (editBio || '') !== (me.bio || '') ||
      (editBanner || '#5865f2') !== (me.banner_color || '#5865f2') ||
      (editAvatar.trim() || '') !== (me.avatar_url || '') ||
      (editBannerUrl || '') !== (me.banner_url || '') ||
      editStatus !== (me.status || 'online'));

  const resetProfileEdits = () => {
    if (!me) return;
    setEditDisplayName(me.display_name || '');
    setEditBio(me.bio || '');
    setEditBanner(me.banner_color || '#5865f2');
    setEditAvatar(me.avatar_url || '');
    setEditBannerUrl(me.banner_url || '');
    setPendingAvatar(null);
    setPendingBanner(null);
    setProfileError('');
    setEditStatus(me.status || 'online');
  };

  const handleSaveProfile = async () => {
    if (!me) return;
    setProfileSaving(true);
    setProfileError('');
    try {
      let avatarUrl = editAvatar.trim();
      let bannerUrl = editBannerUrl;
      if (pendingAvatar) avatarUrl = await uploadProfileImage(me.id, pendingAvatar, 'avatar');
      if (pendingBanner) bannerUrl = await uploadProfileImage(me.id, pendingBanner, 'banner');
      const updates = {
        display_name: editDisplayName.trim() || me.username,
        bio: editBio,
        banner_color: editBanner,
        banner_url: bannerUrl,
        avatar_url: avatarUrl,
        status: editStatus,
      };
      const { data, error } = await supabase.from('profiles').update(updates).eq('id', me.id).select().single();
      if (error) throw error;
      if (data) {
        // удаляем прежние файлы из хранилища, если их заменили
        if (me.avatar_url && me.avatar_url !== data.avatar_url) removeProfileImage(me.avatar_url);
        if (me.banner_url && me.banner_url !== data.banner_url) removeProfileImage(me.banner_url);
        setMe(data);
        setEditAvatar(data.avatar_url || '');
        setEditBannerUrl(data.banner_url || '');
        setPendingAvatar(null);
        setPendingBanner(null);
      }
    } catch (e: any) {
      const msg = String(e?.message || e);
      setProfileError(/banner_url/.test(msg) ? 'В базе нет колонки banner_url — выполните SQL из supabase/profile_media.sql.' : `Не удалось сохранить: ${msg}`);
    }
    setProfileSaving(false);
  };

  const toggleMicTest = async () => {
    if (micTestActive) {
      micTestStreamRef.current?.getTracks().forEach((t) => t.stop());
      micTestStreamRef.current = null;
      setMicTestActive(false);
      setMicLevel(0);
    } else {
      try {
        const st = await navigator.mediaDevices.getUserMedia({ audio: true });
        micTestStreamRef.current = st;
        setMicTestActive(true);
        const ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(st);
        const an = ctx.createAnalyser();
        an.fftSize = 128;
        src.connect(an);
        const buf = new Uint8Array(an.frequencyBinCount);
        const loop = () => {
          if (!micTestStreamRef.current) return;
          an.getByteFrequencyData(buf);
          const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
          setMicLevel(Math.min(100, Math.round(avg * 1.8)));
          requestAnimationFrame(loop);
        };
        loop();
      } catch {
        alert('Разрешите доступ к микрофону для проверки.');
      }
    }
  };

  const renderTitlebar = () => null;

  const renderAvatar = (user: Partial<Profile> | null | undefined, size = 36, showStatus = true) => {
    const letter = (user?.display_name || user?.username || '?')[0].toUpperCase();
    const st = user?.status || 'online';
    return (
      <div className="avatar-wrap" style={{ width: size, height: size }}>
        {user?.avatar_url ? (
          <img src={user.avatar_url} alt="" className="avatar-img" style={{ width: size, height: size }} />
        ) : (
          <div className="avatar-img" style={{ width: size, height: size, fontSize: size * 0.42 }}>{letter}</div>
        )}
        {showStatus && <span className={`status-dot status-${st}`} style={{ width: size * 0.34, height: size * 0.34 }} />}
      </div>
    );
  };

  if (bootLoading) {
    return (
      <div className="app-wrapper">
        {renderTitlebar()}
        <div className={'discord-splash ' + (splashHiding ? 'hiding' : '')}>
          <div className={'mascot-stage ' + (splashHiding ? 'run-away' : '')}>
            <img src={`${import.meta.env.BASE_URL}mascot.png`} className="mascot-body-img" />
            <div className="mascot-paws">
              <div className="mascot-paw left" />
              <div className="mascot-paw right" />
            </div>
          </div>
          <div className="splash-tip">ПОДКЛЮЧЕНИЕ К HOOK...</div>
        </div>
      </div>
    );
  }
  if (!session || !me) {
    return (
      <div className="app-wrapper">
        {renderTitlebar()}
        <div className="modal-backdrop" style={{ position: 'relative', flex: 1, background: '#1e1f22' }}>
          {verifyStep ? (
            <form className="modal-box" onSubmit={handleVerifyOtp} style={{ width: 420 }}>
              <h2 style={{ color: '#fff', textAlign: 'center', marginBottom: 6 }}>Подтвердите почту</h2>
              <p style={{ color: '#949ba4', textAlign: 'center', fontSize: 13, marginBottom: 18 }}>
                Мы отправили код подтверждения на <strong style={{ color: '#fff' }}>{email}</strong>
              </p>
              <div style={{ marginBottom: 16 }}>
                <label className="profile-field-title">Код из письма</label>
                <input
                  className="input-dark"
                  autoFocus
                  maxLength={8}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  style={{ fontSize: 22, letterSpacing: 6, textAlign: 'center', fontWeight: 800 }}
                  required
                />
              </div>
              {authError && <div style={{ color: '#f23f43', fontSize: 13, marginBottom: 12 }}>{authError}</div>}
              <button type="submit" className="btn-brand" disabled={authBusy || otpCode.length < 6} style={{ width: '100%', padding: 11 }}>
                {authBusy ? 'Проверка...' : 'Подтвердить и войти'}
              </button>
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#949ba4' }}>
                <span style={{ color: '#00a8fc', cursor: 'pointer' }} onClick={handleResendOtp}>Отправить код повторно</span>
                <span style={{ cursor: 'pointer' }} onClick={() => { setVerifyStep(false); setAuthError(''); }}>Назад</span>
              </div>
            </form>
          ) : (
            <form className="modal-box" onSubmit={handleAuthSubmit} style={{ width: 420 }}>
              <h2 style={{ color: '#fff', textAlign: 'center', marginBottom: 6 }}>
                {authMode === 'login' ? 'С возвращением в Hook!' : 'Создать учётную запись'}
              </h2>
              <p style={{ color: '#949ba4', textAlign: 'center', fontSize: 13, marginBottom: 18 }}>
                Голосовые звонки, демонстрация экрана и личные сообщения
              </p>
              {authMode === 'register' && (
                <>
                  <div style={{ marginBottom: 12 }}>
                    <label className="profile-field-title">Отображаемое имя</label>
                    <input className="input-dark" value={regDisplayName} onChange={(e) => setRegDisplayName(e.target.value)} placeholder="Например: Дима" required />
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <label className="profile-field-title">Юзернейм (уникальный тег)</label>
                    <input className="input-dark" value={regUsername} onChange={(e) => setRegUsername(e.target.value)} placeholder="dima_pro" required />
                  </div>
                </>
              )}
              <div style={{ marginBottom: 12 }}>
                <label className="profile-field-title">Электронная почта</label>
                <input type="email" className="input-dark" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div style={{ marginBottom: 16 }}>
                <label className="profile-field-title">Пароль</label>
                <input type="password" className="input-dark" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              {authError && <div style={{ color: '#f23f43', fontSize: 13, marginBottom: 12 }}>{authError}</div>}
              <button type="submit" className="btn-brand" disabled={authBusy} style={{ width: '100%', padding: 11 }}>
                {authBusy ? 'Создание аккаунта...' : authMode === 'login' ? 'Вход' : 'Зарегистрироваться'}
              </button>
              <div style={{ marginTop: 14, fontSize: 13, color: '#949ba4' }}>
                {authMode === 'login' ? 'Нужна учётная запись? ' : 'Уже зарегистрированы? '}
                <span style={{ color: '#00a8fc', cursor: 'pointer' }} onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(''); }}>
                  {authMode === 'login' ? 'Зарегистрироваться' : 'Войти'}
                </span>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className={`app-wrapper ${amoledTheme ? 'theme-amoled' : ''}`}>
      {renderTitlebar()}
      <div className="app-shell">
        <div className="guild-rail">
          <div className={`guild-item-wrap ${activeView === 'friends' ? 'active' : ''}`}>
            <div className="guild-pill" />
            <button className="guild-btn" title="Личные сообщения" onClick={() => setActiveView('friends')}>
              <Sparkles size={24} />
            </button>
          </div>
          <div className="guild-sep" />
          <GuildRail g={guilds} viewIsGuild={activeView === 'guild'} onOpen={() => setActiveView('guild')} />
        </div>

        <div className="sidebar-col">
          {activeView === 'guild' && guilds.activeGuild ? (
            <GuildChannelList g={guilds} />
          ) : (
            <>
              <div className="sidebar-header"><span>Hook Messenger</span></div>
              <div className="sidebar-scroll">
                <div className={`nav-row ${activeView === 'friends' ? 'active' : ''}`} onClick={() => setActiveView('friends')}>
                  <Users size={20} />
                  <span>Друзья</span>
                  {pendingIncoming.length > 0 && (
                    <span style={{ marginLeft: 'auto', background: '#f23f43', color: '#fff', borderRadius: 10, padding: '1px 7px', fontSize: 11, fontWeight: 700 }}>
                      {pendingIncoming.length}
                    </span>
                  )}
                </div>
                <div className="section-label">
                  <span>Личные сообщения</span>
                  <Plus size={15} style={{ cursor: 'pointer' }} onClick={() => { setActiveView('friends'); setFriendTab('add'); }} />
                </div>
                {friends.map((fr) => (
                  <div
                    key={fr.id}
                    className={`nav-row ${activeView === 'dm' && selectedFriend?.id === fr.id ? 'active' : ''}`}
                    onClick={() => { setSelectedFriend(fr); setActiveView('dm'); }}
                  >
                    {renderAvatar(fr, 32)}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{fr.display_name}</div>
                      <div style={{ fontSize: 11, color: '#949ba4' }}>@{fr.username}</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {inCall && (
            <div className="voice-status-box">
              <div className="voice-status-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Volume2 size={16} />
                  <span>Голосовая связь</span>
                </div>
                <button className="icon-btn danger" title="Отключиться" onClick={leaveCall}><PhoneOff size={17} /></button>
              </div>
              <div style={{ fontSize: 11, color: '#949ba4', marginTop: 2 }}>Участников в звонке: {callParticipants.length}</div>
            </div>
          )}

          <div className="user-dock">
            <div className="user-dock-profile" onClick={() => setShowSettings(true)}>
              {renderAvatar(me, 32)}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {me.display_name}
                </div>
                <div style={{ fontSize: 11, color: '#949ba4' }}>@{me.username}</div>
              </div>
            </div>
            <div className="dock-actions">
              <button className={`icon-btn ${micMuted ? 'danger' : ''}`} title={micMuted ? 'Включить микрофон' : 'Выключить микрофон'} onClick={toggleMic}>
                {micMuted ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
              <button className={`icon-btn ${deafened ? 'danger' : ''}`} title={deafened ? 'Включить звук' : 'Отключить звук'} onClick={toggleDeafen}>
                <Headphones size={18} />
              </button>
              <button className="icon-btn" title="Настройки пользователя" onClick={() => setShowSettings(true)}>
                <Settings size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="main-col">
          {inCall && (
            <div className="call-stage">
              <div className="call-grid">
                {callParticipants.map((p) => (
                  <div key={p.id} className={`call-tile ${speakingUsers[p.id] ? 'speaking' : ''}`}>
                    {renderAvatar(p, 64, false)}
                    <div className="call-tile-name">
                      <span>{p.display_name}</span>
                      {p.id === me.id && micMuted && <MicOff size={13} color="#f23f43" />}
                    </div>
                  </div>
                ))}
              </div>
              <div className="call-controls">
                <button className={`call-circle-btn ${micMuted ? 'active-white' : ''}`} onClick={toggleMic} title="Микрофон">
                  {micMuted ? <MicOff size={20} /> : <Mic size={20} />}
                </button>
                <button className={`call-circle-btn ${isScreenSharing ? 'active-white' : ''}`} onClick={toggleScreenShare} title="Демонстрация экрана">
                  {isScreenSharing ? <MonitorOff size={20} /> : <Monitor size={20} />}
                </button>
                <button className="call-circle-btn" onClick={() => setShowAddToCallModal(true)} title="Добавить друга в звонок">
                  <UserPlus size={20} />
                </button>
                <button className="call-circle-btn hangup" onClick={leaveCall} title="Завершить звонок">
                  <PhoneOff size={20} />
                </button>
              </div>
            </div>
          )}

          {activeView === 'friends' && (
            <>
              <div className="topbar">
                <div className="topbar-left">
                  <Users size={20} color="#949ba4" />
                  <span style={{ fontWeight: 700, color: '#fff' }}>Друзья</span>
                  <div style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.1)' }} />
                  <button className={`tab-pill ${friendTab === 'online' ? 'active' : ''}`} onClick={() => setFriendTab('online')}>В сети</button>
                  <button className={`tab-pill ${friendTab === 'all' ? 'active' : ''}`} onClick={() => setFriendTab('all')}>Все ({friends.length})</button>
                  <button className={`tab-pill ${friendTab === 'pending' ? 'active' : ''}`} onClick={() => setFriendTab('pending')}>Ожидание ({pendingIncoming.length})</button>
                  <button className="tab-pill green-pill" onClick={() => setFriendTab('add')}>Добавить в друзья</button>
                </div>
              </div>
              <div style={{ padding: 24, overflowY: 'auto', flex: 1 }}>
                {friendTab === 'add' && (
                  <form onSubmit={handleSendFriendRequest} style={{ maxWidth: 520 }}>
                    <h3 style={{ color: '#fff', marginBottom: 6 }}>ДОБАВИТЬ В ДРУЗЬЯ</h3>
                    <p style={{ color: '#949ba4', fontSize: 13, marginBottom: 14 }}>Вы можете добавить друга по его имени пользователя в Hook.</p>
                    <div className="chat-input-box" style={{ justifyContent: 'space-between' }}>
                      <input placeholder="Введите юзернейм друга (например: alex)" value={addTagInput} onChange={(e) => setAddTagInput(e.target.value)} />
                      <button type="submit" className="btn-brand">Отправить запрос дружбы</button>
                    </div>
                    {addFeedback && <div style={{ marginTop: 10, fontSize: 13, color: '#57f287' }}>{addFeedback}</div>}
                  </form>
                )}
                {friendTab === 'pending' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="section-label">Входящие запросы — {pendingIncoming.length}</div>
                    {pendingIncoming.map((req) => (
                      <div key={req.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 8, background: 'rgba(0,0,0,0.16)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          {renderAvatar(req.profile, 40)}
                          <div>
                            <div style={{ fontWeight: 700, color: '#fff' }}>{req.profile?.display_name}</div>
                            <div style={{ fontSize: 12, color: '#949ba4' }}>@{req.profile?.username}</div>
                          </div>
                        </div>
                        <button className="btn-green" onClick={() => handleAcceptFriend(req.id)}><Check size={16} /> Принять</button>
                      </div>
                    ))}
                  </div>
                )}
                {(friendTab === 'online' || friendTab === 'all') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {friends.filter((f) => (friendTab === 'online' ? f.status !== 'offline' : true)).map((fr) => (
                      <div key={fr.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderRadius: 8, background: 'rgba(0,0,0,0.14)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }} onClick={() => { setSelectedFriend(fr); setActiveView('dm'); }}>
                          {renderAvatar(fr, 40)}
                          <div>
                            <div style={{ fontWeight: 700, color: '#fff' }}>{fr.display_name}</div>
                            <div style={{ fontSize: 12, color: '#949ba4' }}>@{fr.username}</div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button className="icon-btn" title="Написать сообщение" onClick={() => { setSelectedFriend(fr); setActiveView('dm'); }}><MessageSquare size={18} /></button>
                          <button className="icon-btn" title="Позвонить" onClick={() => startCallWithFriend(fr)}><Phone size={18} /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          {activeView === 'dm' && selectedFriend && (
            <>
              <div className="topbar">
                <div className="topbar-left">
                  {renderAvatar(selectedFriend, 28)}
                  <span style={{ fontWeight: 700, color: '#fff' }}>{selectedFriend.display_name}</span>
                  <span style={{ fontSize: 12, color: '#949ba4' }}>@{selectedFriend.username}</span>
                </div>
                <div className="topbar-right">
                  <button className="icon-btn" title="Начать голосовой звонок" onClick={() => startCallWithFriend(selectedFriend)}><Phone size={20} /></button>
                  <button className="icon-btn" title="Показать/скрыть профиль" onClick={() => setShowProfileDrawer(!showProfileDrawer)}><UserCircle size={20} /></button>
                </div>
              </div>
              <div className="chat-body">
                <div className="messages-col">
                  <div className="messages-list">
                    {dmMessages.map((m) => {
                      const author = m.sender_id === me.id ? me : selectedFriend;
                      return (
                        <div key={m.id} className="msg-row">
                          {renderAvatar(author, 40, false)}
                          <div className="msg-content-wrap">
                            <div className="msg-header">
                              <span className="msg-author">{author.display_name}</span>
                              <span className="msg-time">{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <div className="msg-text">{m.content}</div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                  <form className="chat-input-area" onSubmit={handleSendDM}>
                    <div className="chat-input-box">
                      <input placeholder={`Написать @${selectedFriend.display_name}`} value={dmInput} onChange={(e) => setDmInput(e.target.value)} />
                      <button type="submit" className="icon-btn"><Send size={18} /></button>
                    </div>
                  </form>
                </div>
                {showProfileDrawer && (
                  <div className="profile-drawer">
                    <div className="profile-banner" style={bannerStyle(selectedFriend.banner_color, selectedFriend.banner_url)} />
                    <div className="profile-avatar-holder">
                      <div className="profile-avatar-ring">{renderAvatar(selectedFriend, 76)}</div>
                    </div>
                    <div className="profile-card-box">
                      <div>
                        <div style={{ fontSize: 19, fontWeight: 800, color: '#fff' }}>{selectedFriend.display_name}</div>
                        <div style={{ fontSize: 13, color: '#949ba4' }}>@{selectedFriend.username}</div>
                      </div>
                      {selectedFriend.bio && (
                        <div>
                          <div className="profile-field-title">О себе</div>
                          <div style={{ fontSize: 13, color: '#dbdee1' }}>{selectedFriend.bio}</div>
                        </div>
                      )}
                      <div>
                        <div className="profile-field-title">В числе участников Hook с</div>
                        <div style={{ fontSize: 13, color: '#949ba4' }}>{selectedFriend.created_at ? new Date(selectedFriend.created_at).toLocaleDateString() : '2026 г.'}</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {activeView === 'guild' && guilds.activeGuild && (
            <GuildMain key={guilds.activeChannelId ?? 'none'} g={guilds} me={me} renderAvatar={renderAvatar} />
          )}
        </div>

        {incomingCall && !inCall && (
          <div className="incoming-toast">
            <div className="pulse-avatar">{renderAvatar(incomingCall.from, 64, false)}</div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontWeight: 800, color: '#fff', fontSize: 16 }}>{incomingCall.from.display_name}</div>
              <div style={{ fontSize: 12, color: '#949ba4' }}>Входящий голосовой вызов...</div>
            </div>
            <div style={{ display: 'flex', gap: 16 }}>
              <button className="call-circle-btn" style={{ background: '#23a559' }} onClick={() => { const { from, roomId } = incomingCall; setIncomingCall(null); joinCallRoom(roomId, [from]); }}>
                <Phone size={20} />
              </button>
              <button className="call-circle-btn hangup" onClick={() => setIncomingCall(null)}>
                <PhoneOff size={20} />
              </button>
            </div>
          </div>
        )}

        {showAddToCallModal && (
          <div className="modal-backdrop" onClick={() => setShowAddToCallModal(false)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <h3 style={{ color: '#fff', marginBottom: 12 }}>Добавить друзей в звонок</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                {friends.filter((f) => !callParticipants.some((cp) => cp.id === f.id)).map((f) => (
                  <div key={f.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 8, borderRadius: 6, background: '#2b2d31' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {renderAvatar(f, 32)}
                      <span>{f.display_name}</span>
                    </div>
                    <button className="btn-green" onClick={() => inviteFriendToCurrentCall(f)}>Позвать</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <GuildModals g={guilds} me={me} />
        {showSettings && (
          <div className="settings-overlay" style={{ top: 24 }}>
            <input ref={avatarFileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { pickProfileImage(e.target.files?.[0] ?? null, 'avatar'); e.target.value = ''; }} />
            <input ref={bannerFileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => { pickProfileImage(e.target.files?.[0] ?? null, 'banner'); e.target.value = ''; }} />
            <div className="settings-nav">
              <div className="section-label">Настройки пользователя</div>
              <div className={`nav-row ${settingsTab === 'account' ? 'active' : ''}`} onClick={() => setSettingsTab('account')}>Моя учётная запись</div>
              <div className={`nav-row ${settingsTab === 'profiles' ? 'active' : ''}`} onClick={() => setSettingsTab('profiles')}>Профили</div>
              <div className="section-label">Настройки приложения</div>
              <div className={`nav-row ${settingsTab === 'voice' ? 'active' : ''}`} onClick={() => setSettingsTab('voice')}>Голос и видео</div>
              <div className={`nav-row ${settingsTab === 'appearance' ? 'active' : ''}`} onClick={() => setSettingsTab('appearance')}>Внешний вид и звуки</div>
              <div className="guild-sep" style={{ width: '100%', margin: '10px 0' }} />
              <div className="nav-row" style={{ color: '#f23f43' }} onClick={async () => { await supabase.auth.signOut(); setShowSettings(false); }}>
                <LogOut size={18} />
                <span>Выйти</span>
              </div>
            </div>

            <div className="settings-content">
              {settingsTab === 'account' && (
                <div>
                  <h2 style={{ color: '#fff', marginBottom: 18 }}>Моя учётная запись</h2>
                  <div className="acct-card">
                    <div className="acct-banner" style={bannerStyle(editBanner, editBannerUrl)} />
                    <div className="acct-top-row">
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14 }}>
                        <div className="acct-avatar-ring" onClick={() => avatarFileRef.current?.click()} title="Сменить аватар">
                          {renderAvatar({ ...me, avatar_url: editAvatar, status: editStatus, display_name: editDisplayName || me.display_name }, 80, true)}
                          <span className="acct-avatar-hover">Сменить аватар</span>
                        </div>
                        <div style={{ paddingBottom: 6 }}>
                          <div style={{ fontSize: 20, fontWeight: 800, color: '#fff' }}>{editDisplayName || me.display_name}</div>
                          <div style={{ fontSize: 13, color: '#949ba4' }}>@{me.username}</div>
                        </div>
                      </div>
                      <button type="button" className="btn-brand" onClick={() => setSettingsTab('profiles')}>Редактировать профиль</button>
                    </div>
                    <div className="acct-info-box">
                      <div className="acct-field-row">
                        <div>
                          <div className="acct-field-label">Отображаемое имя</div>
                          <div className="acct-field-val">{me.display_name}</div>
                        </div>
                        <button type="button" className="btn-brand" style={{ background: '#4e5058' }} onClick={() => setSettingsTab('profiles')}>Изменить</button>
                      </div>
                      <div className="acct-field-row">
                        <div>
                          <div className="acct-field-label">Имя пользователя</div>
                          <div className="acct-field-val">@{me.username}</div>
                        </div>
                      </div>
                      <div className="acct-field-row">
                        <div>
                          <div className="acct-field-label">Электронная почта</div>
                          <div className="acct-field-val">
                            {revealEmail ? session?.user?.email : (session?.user?.email || 'user@hook.app').replace(/^(.{2})(.*)(@.*)$/, '$1••••••$3')}
                          </div>
                        </div>
                        <button type="button" className="btn-brand" style={{ background: '#4e5058' }} onClick={() => setRevealEmail(!revealEmail)}>
                          {revealEmail ? 'Скрыть' : 'Показать'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {settingsTab === 'profiles' && (
                <div>
                  <h2 style={{ color: '#fff', marginBottom: 18 }}>Профили</h2>
                  <div className="profiles-split">
                    <div className="profiles-form-col">
                      <div>
                        <label className="profile-field-title">Отображаемое имя</label>
                        <input className="input-dark" value={editDisplayName} onChange={(e) => setEditDisplayName(e.target.value)} />
                      </div>
                      <div>
                        <label className="profile-field-title">Аватар</label>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <button type="button" className="btn-brand" onClick={() => avatarFileRef.current?.click()}>Сменить аватар</button>
                          {editAvatar && <button type="button" className="btn-ghost" onClick={() => { setEditAvatar(''); setPendingAvatar(null); }}>Удалить аватар</button>}
                        </div>
                        <div className="profile-hint">Оригинал без сжатия, анимированные GIF и WebP тоже работают.</div>
                      </div>
                      <div>
                        <label className="profile-field-title">Баннер</label>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                          <button type="button" className="btn-brand" onClick={() => bannerFileRef.current?.click()}><ImagePlus size={15} style={{ marginRight: 6, verticalAlign: -3 }} />Загрузить баннер</button>
                          {editBannerUrl && <button type="button" className="btn-ghost" onClick={() => { setEditBannerUrl(''); setPendingBanner(null); }}><Trash2 size={15} style={{ marginRight: 6, verticalAlign: -3 }} />Убрать</button>}
                        </div>
                        <div className="profile-hint">Картинка сохраняется как есть, без сжатия (PNG, JPG, WebP, GIF до {MAX_PROFILE_IMAGE_MB} МБ). Лучше от 960×360.</div>
                      </div>
                      <div>
                        <label className="profile-field-title">Цвет баннера</label>
                        <div className="banner-swatches">
                          {['#5865f2', '#23a559', '#f0b232', '#f23f43', '#eb459e', '#111214'].map((col) => (
                            <button key={col} type="button" className={`banner-swatch ${editBanner.toLowerCase() === col ? 'active' : ''}`} style={{ background: col }} onClick={() => setEditBanner(col)} />
                          ))}
                          <input type="color" value={editBanner} onChange={(e) => setEditBanner(e.target.value)} style={{ width: 34, height: 34, border: 'none', background: 'transparent', cursor: 'pointer' }} />
                        </div>
                        <div className="profile-hint">Цвет виден, если баннер не выбран.</div>
                      </div>
                      <div>
                        <label className="profile-field-title">Статус в сети</label>
                        <div className="status-grid">
                          {[
                            { id: 'online', label: 'В сети', dot: 'status-online' },
                            { id: 'idle', label: 'Не активен', dot: 'status-idle' },
                            { id: 'dnd', label: 'Не беспокоить', dot: 'status-dnd' },
                            { id: 'offline', label: 'Невидимый', dot: 'status-offline' },
                          ].map((st) => (
                            <button key={st.id} type="button" className={`status-opt ${editStatus === st.id ? 'active' : ''}`} onClick={() => setEditStatus(st.id as any)}>
                              <span className={`status-dot ${st.dot}`} style={{ position: 'static', width: 10, height: 10, border: 'none' }} />
                              <span>{st.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="profile-field-title">О себе ({editBio.length}/190)</label>
                        <textarea className="input-dark" rows={3} maxLength={190} value={editBio} onChange={(e) => setEditBio(e.target.value)} />
                      </div>
                    </div>

                    <div className="profiles-preview-col">
                      <div className="profile-field-title">Предпросмотр</div>
                      <div className="acct-card" style={{ marginTop: 6 }}>
                        <div className="acct-banner" style={{ height: 80, ...bannerStyle(editBanner, editBannerUrl) }} />
                        <div className="acct-top-row" style={{ marginTop: -36 }}>
                          <div className="acct-avatar-ring" style={{ cursor: 'default' }}>
                            {renderAvatar({ ...me, avatar_url: editAvatar, status: editStatus, display_name: editDisplayName || me.display_name }, 68, true)}
                          </div>
                        </div>
                        <div className="acct-info-box" style={{ gap: 10 }}>
                          <div>
                            <div style={{ fontSize: 17, fontWeight: 800, color: '#fff' }}>{editDisplayName || me.display_name}</div>
                            <div style={{ fontSize: 12, color: '#949ba4' }}>@{me.username}</div>
                          </div>
                          {editBio && (
                            <div>
                              <div className="acct-field-label">О себе</div>
                              <div style={{ fontSize: 13, color: '#dbdee1', whiteSpace: 'pre-wrap' }}>{editBio}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {settingsTab === 'voice' && (
                <div>
                  <h2 style={{ color: '#fff', marginBottom: 18 }}>Голос и видео</h2>
                  <div style={{ marginBottom: 20 }}>
                    <label className="profile-field-title">Проверка микрофона</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8 }}>
                      <button className="btn-brand" onClick={toggleMicTest}>{micTestActive ? 'Остановить проверку' : 'Проверить микрофон'}</button>
                      <div className="mic-meter-bar"><div className="mic-meter-fill" style={{ width: `${micLevel}%` }} /></div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0' }}>
                    <div>
                      <div style={{ fontWeight: 600, color: '#fff' }}>Шумоподавление Krisp / WebRTC</div>
                      <div style={{ fontSize: 12, color: '#949ba4' }}>Убирает фоновый шум клавиатуры и вентиляторов</div>
                    </div>
                    <button className={`discord-switch ${noiseSuppression ? 'on' : ''}`} onClick={() => setNoiseSuppression(!noiseSuppression)} />
                  </div>
                </div>
              )}

              {settingsTab === 'appearance' && (
                <div>
                  <h2 style={{ color: '#fff', marginBottom: 18 }}>Внешний вид и звуки</h2>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0' }}>
                    <div>
                      <div style={{ fontWeight: 600, color: '#fff' }}>Полуночная тема (AMOLED)</div>
                      <div style={{ fontSize: 12, color: '#949ba4' }}>Глубокий чёрный фон как в Discord Nitro</div>
                    </div>
                    <button className={`discord-switch ${amoledTheme ? 'on' : ''}`} onClick={() => setAmoledTheme(!amoledTheme)} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0' }}>
                    <div>
                      <div style={{ fontWeight: 600, color: '#fff' }}>Фирменные звуки звонка и мута</div>
                      <div style={{ fontSize: 12, color: '#949ba4' }}>Звуковые сигналы при входе, выходе и выключении микрофона</div>
                    </div>
                    <button className={`discord-switch ${soundsEnabled ? 'on' : ''}`} onClick={() => setSoundsEnabled(!soundsEnabled)} />
                  </div>
                </div>
              )}
            </div>

            <div className="settings-esc-col">
              <button className="esc-circle" onClick={() => setShowSettings(false)}><X size={18} /></button>
              <div style={{ textAlign: 'center', fontSize: 11, color: '#949ba4', marginTop: 4, fontWeight: 700 }}>ESC</div>
            </div>

            {(hasProfileChanges || !!profileError) && (
              <div className={`fs-save-bar ${profileError ? 'has-error' : ''}`}>
                <span className="fs-save-text">{profileError || 'Аккуратно — вы не сохранили изменения!'}</span>
                <div className="fs-save-actions">
                  <button type="button" className="btn-ghost" onClick={resetProfileEdits} disabled={profileSaving}>Сбросить</button>
                  <button type="button" className="btn-green" onClick={handleSaveProfile} disabled={profileSaving}>
                    {profileSaving ? 'Сохранение...' : 'Сохранить изменения'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

