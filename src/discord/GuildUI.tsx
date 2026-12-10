import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, FormEvent, KeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crown,
  FolderPlus,
  Hash,
  Headphones,
  HeadphoneOff,
  LogOut,
  Maximize,
  Mic,
  MicOff,
  Minimize,
  MonitorOff,
  MonitorUp,
  Music,
  Pencil,
  PhoneOff,
  Play,
  Plus,
  Settings,
  Signal,
  Trash2,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CAN_PICK_OUTPUT, MAX_SOUNDS, MAX_SOUND_BYTES, MAX_SOUND_SECONDS } from './useGuilds';
import type { GuildState } from './useGuilds';
import type { Channel, ChannelMessage, ChannelType, GuildSound, Profile, VoicePeer } from './types';
type RenderAvatar = (
  user: Partial<Profile> | null | undefined,
  size?: number,
  showStatus?: boolean
) => ReactNode;

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase();

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

const formatStamp = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return `Сегодня, в ${formatTime(iso)}`;
  if (d.toDateString() === yesterday.toDateString()) return `Вчера, в ${formatTime(iso)}`;
  return d.toLocaleDateString('ru-RU');
};

function MiniAvatar({ user, size = 24 }: { user: Partial<Profile> | null | undefined; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.46) };
  if (user?.avatar_url) return <img className="mini-avatar" style={style} src={user.avatar_url} alt="" />;
  return (
    <span className="mini-avatar" style={style}>
      {(user?.display_name ?? '?').trim().slice(0, 1).toUpperCase()}
    </span>
  );
}

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* буфер обмена недоступен */
  }
};
interface MenuItem {
  label: string;
  icon?: ReactNode;
  tone?: 'accent' | 'danger';
  separatorBefore?: boolean;
  onClick: () => void;
}

interface MenuState {
  x: number;
  y: number;
  items: MenuItem[];
}

function useContextMenu() {
  const [menu, setMenu] = useState<MenuState | null>(null);

  const open = (e: ReactMouseEvent, items: MenuItem[]) => {
    e.preventDefault();
    e.stopPropagation();
    if (items.length === 0) return;
    const height = items.length * 34 + 16;
    setMenu({
      x: Math.min(e.clientX, window.innerWidth - 230),
      y: Math.min(e.clientY, window.innerHeight - height - 8),
      items,
    });
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', close);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', close);
      window.removeEventListener('resize', close);
    };
  }, [menu]);

  const element = menu
    ? createPortal(
        <>
          <div
            className="ctx-overlay"
            onMouseDown={() => setMenu(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu(null);
            }}
          />
          <div className="ctx-menu" style={{ left: menu.x, top: menu.y }}>
            {menu.items.map((item, i) => (
              <div key={i}>
                {item.separatorBefore && <div className="guild-menu-sep" />}
                <div
                  className={`guild-menu-item ${item.tone ?? ''}`}
                  onClick={() => {
                    setMenu(null);
                    item.onClick();
                  }}
                >
                  <span>{item.label}</span>
                  {item.icon}
                </div>
              </div>
            ))}
          </div>
        </>,
        document.body
      )
    : null;

  return { open, element };
}
export function GuildRail({
  g,
  viewIsGuild,
  onOpen,
}: {
  g: GuildState;
  viewIsGuild: boolean;
  onOpen: () => void;
}) {
  const [tip, setTip] = useState<{ text: string; y: number } | null>(null);
  const ctx = useContextMenu();

  const showTip = (e: ReactMouseEvent<HTMLElement>, text: string) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ text, y: r.top + r.height / 2 });
  };

  return (
    <>
      {g.guilds.map((gd) => (
        <div
          key={gd.id}
          className={`guild-item-wrap ${viewIsGuild && g.activeGuildId === gd.id ? 'active' : ''}`}
          onMouseEnter={(e) => showTip(e, gd.name)}
          onMouseLeave={() => setTip(null)}
          onContextMenu={(e) => {
            setTip(null);
            g.setActiveGuildId(gd.id);
            onOpen();
            const owner = gd.owner_id === g.meId;
            ctx.open(e, [
              {
                label: 'Пригласить людей',
                tone: 'accent',
                icon: <UserPlus size={16} />,
                onClick: () => g.setModal({ type: 'invite' }),
              },
              ...(owner
                ? [
                    {
                      label: 'Настройки сервера',
                      icon: <Settings size={16} />,
                      onClick: () => g.setModal({ type: 'edit-server' }),
                    },
                  ]
                : [
                    {
                      label: 'Покинуть сервер',
                      tone: 'danger' as const,
                      separatorBefore: true,
                      icon: <LogOut size={16} />,
                      onClick: () => g.setModal({ type: 'leave' }),
                    },
                  ]),
            ]);
          }}
        >
          <div className="guild-pill" />
          <button
            className="guild-btn"
            onClick={() => {
              g.setActiveGuildId(gd.id);
              onOpen();
            }}
          >
            {gd.icon_url ? (
              <img src={gd.icon_url} alt="" className="guild-icon-img" />
            ) : (
              <span className="guild-initials">{initials(gd.name)}</span>
            )}
          </button>
        </div>
      ))}
      <div
        className="guild-item-wrap"
        onMouseEnter={(e) => showTip(e, 'Добавить сервер')}
        onMouseLeave={() => setTip(null)}
      >
        <div className="guild-pill" />
        <button className="guild-btn green-btn" onClick={() => g.setModal({ type: 'create-server' })}>
          <Plus size={22} />
        </button>
      </div>
      {tip &&
        createPortal(
          <div className="rail-tip" style={{ top: tip.y }}>
            {tip.text}
          </div>,
          document.body
        )}
      {ctx.element}
    </>
  );
}
export function GuildChannelList({ g }: { g: GuildState }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const ctx = useContextMenu();
  const guild = g.activeGuild;
  if (!guild) return null;

  const channelsOf = (categoryId: string | null) =>
    g.channels
      .filter((c) => c.category_id === categoryId)
      .sort((a, b) => (a.type === b.type ? a.position - b.position : a.type === 'text' ? -1 : 1));

  const openModal = (m: Parameters<GuildState['setModal']>[0]) => {
    setMenuOpen(false);
    g.setModal(m);
  };

  const renderChannelRow = (c: Channel) => (
    <div
      key={c.id}
      className={`channel-row ${
        c.type === 'text' ? (!g.viewVoiceId && g.activeChannelId === c.id ? 'active' : '') : g.viewVoiceId === c.id ? 'active' : ''
      } ${c.type === 'voice' ? 'voice' : ''}`}
      onClick={() => {
        if (c.type === 'text') g.selectChannel(c.id);
        else g.selectVoiceChannel(c.id);
      }}
      onContextMenu={(e) =>
        ctx.open(e, [
          {
            label: 'Пригласить людей',
            tone: 'accent',
            icon: <UserPlus size={16} />,
            onClick: () => g.setModal({ type: 'invite' }),
          },
          ...(g.isOwner
            ? [
                {
                  label: 'Редактировать канал',
                  icon: <Settings size={16} />,
                  onClick: () => g.setModal({ type: 'edit-channel', channelId: c.id }),
                },
              ]
            : []),
          {
            label: 'Копировать название',
            separatorBefore: true,
            icon: <Copy size={16} />,
            onClick: () => copyText(c.name),
          },
        ])
      }
    >
      {c.type === 'text' ? (
        <Hash size={18} />
      ) : (
        <Volume2 size={18} color={g.voiceChannelId === c.id ? '#23a559' : undefined} />
      )}
      <span className="channel-name">{c.name}</span>
      <span className="channel-actions">
        <button
          className="channel-action"
          title="Пригласить людей"
          onClick={(e) => {
            e.stopPropagation();
            g.setModal({ type: 'invite' });
          }}
        >
          <UserPlus size={15} />
        </button>
        {g.isOwner && (
          <button
            className="channel-action"
            title="Настроить канал"
            onClick={(e) => {
              e.stopPropagation();
              g.setModal({ type: 'edit-channel', channelId: c.id });
            }}
          >
            <Settings size={15} />
          </button>
        )}
      </span>
    </div>
  );

  const renderChannel = (c: Channel) => (
    <div key={c.id}>
      {renderChannelRow(c)}
      {c.type === 'voice' &&
        (g.voiceByChannel[c.id] ?? []).map((p) => {
          const prof = g.profiles[p.userId];
          return (
            <div className="voice-user" key={p.userId}>
              <MiniAvatar user={prof} size={24} />
              <span className="voice-user-name">{prof?.display_name ?? '…'}</span>
              {p.muted && <MicOff size={14} />}
              {p.deafened && <HeadphoneOff size={14} />}
            </div>
          );
        })}
      {c.type === 'voice' && g.voiceChannelId === c.id && (
        <div className="voice-user voice-invite-row" onClick={() => g.setModal({ type: 'invite' })}>
          <span className="voice-invite-ico">
            <UserPlus size={14} />
          </span>
          <span className="voice-user-name">Пригласить в голосовой чат</span>
          <ChevronRight size={14} />
        </div>
      )}
    </div>
  );
  const joinedChannel = g.channels.find((c) => c.id === g.voiceChannelId) ?? null;

  return (
    <>
      <div className="sidebar-header guild-header" onClick={() => setMenuOpen((v) => !v)}>
        <span className="guild-header-name">{guild.name}</span>
        {menuOpen ? <X size={18} /> : <ChevronDown size={18} />}
      </div>

      {menuOpen && (
        <>
          <div className="guild-menu-overlay" onClick={() => setMenuOpen(false)} />
          <div className="guild-menu">
            <div className="guild-menu-item accent" onClick={() => openModal({ type: 'invite' })}>
              <span>Пригласить людей</span>
              <UserPlus size={16} />
            </div>
            {g.isOwner && (
              <>
                <div className="guild-menu-item" onClick={() => openModal({ type: 'edit-server' })}>
                  <span>Настройки сервера</span>
                  <Settings size={16} />
                </div>
                <div
                  className="guild-menu-item"
                  onClick={() => openModal({ type: 'create-channel', categoryId: null, kind: 'text' })}
                >
                  <span>Создать канал</span>
                  <Plus size={16} />
                </div>
                <div className="guild-menu-item" onClick={() => openModal({ type: 'create-category' })}>
                  <span>Создать категорию</span>
                  <FolderPlus size={16} />
                </div>
              </>
            )}
            {!g.isOwner && (
              <>
                <div className="guild-menu-sep" />
                <div className="guild-menu-item danger" onClick={() => openModal({ type: 'leave' })}>
                  <span>Покинуть сервер</span>
                  <LogOut size={16} />
                </div>
              </>
            )}
          </div>
        </>
      )}

      <div className="sidebar-scroll">
        {channelsOf(null).map(renderChannel)}

        {g.categories.map((cat) => {
          const isCollapsed = !!collapsed[cat.id];
          const list = channelsOf(cat.id).filter((c) => !isCollapsed || c.id === g.activeChannelId);
          return (
            <div key={cat.id}>
              <div
                className="category-label"
                onClick={() => setCollapsed((p) => ({ ...p, [cat.id]: !p[cat.id] }))}
              >
                {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                <span>{cat.name}</span>
                {g.isOwner && (
                  <button
                    className="channel-action cat-plus"
                    title="Создать канал"
                    onClick={(e) => {
                      e.stopPropagation();
                      g.setModal({ type: 'create-channel', categoryId: cat.id, kind: 'text' });
                    }}
                  >
                    <Plus size={16} />
                  </button>
                )}
              </div>
              {list.map(renderChannel)}
            </div>
          );
        })}

        {g.channels.length === 0 && g.categories.length === 0 && (
          <div className="channel-empty">Здесь пока нет каналов</div>
        )}
      </div>
      {joinedChannel && (
        <div className="voice-bar">
          <div className="voice-bar-top">
            <div className="voice-bar-info" onClick={() => g.selectVoiceChannel(joinedChannel.id)}>
              <div className="voice-bar-status">Голосовая связь подключена</div>
              <div className="voice-bar-channel">
                {joinedChannel.name} / {guild.name}
              </div>
              <PingBadge ping={g.voicePing} />
            </div>
            <button className="icon-btn leave" title="Отключиться" onClick={g.leaveVoice}>
              <PhoneOff size={18} />
            </button>
          </div>
          <div className="voice-bar-devices">
            <DeviceSplit
              g={g}
              kind="input"
              size="sm"
              off={g.voiceMuted || g.voiceDeafened}
              title={g.voiceMuted || g.voiceDeafened ? 'Включить микрофон' : 'Выключить микрофон'}
              onToggle={g.toggleVoiceMute}
            />
            <DeviceSplit
              g={g}
              kind="output"
              size="sm"
              off={g.voiceDeafened}
              title={g.voiceDeafened ? 'Включить звук' : 'Выключить звук'}
              onToggle={g.toggleVoiceDeafen}
            />
          </div>
        </div>
      )}
      {ctx.element}
    </>
  );
}
export function GuildMain({
  g,
  me,
  renderAvatar,
}: {
  g: GuildState;
  me: Profile;
  renderAvatar: RenderAvatar;
}) {
  const channel = g.activeChannel;
  const [input, setInput] = useState('');
  const [sendError, setSendError] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [deleting, setDeleting] = useState<ChannelMessage | null>(null);
  const [soundsOpen, setSoundsOpen] = useState(false);
  const ctx = useContextMenu();

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef(true);
  const firstScrollRef = useRef(true);

  const rows = useMemo(
    () =>
      g.messages.map((m, i) => {
        const prev = g.messages[i - 1];
        const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
        const grouped =
          !newDay &&
          !!prev &&
          prev.author_id === m.author_id &&
          new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 7 * 60 * 1000;
        return { m, newDay, grouped };
      }),
    [g.messages]
  );

  useEffect(() => {
    const last = g.messages[g.messages.length - 1];
    if (!last) return;
    if (stickRef.current || last.author_id === me.id) {
      endRef.current?.scrollIntoView({ behavior: firstScrollRef.current ? 'auto' : 'smooth' });
      firstScrollRef.current = false;
    }
  }, [g.messages, me.id]);

  const submit = async () => {
    const text = input.trim();
    if (!text) return;
    setInput('');
    setSendError('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    stickRef.current = true;
    const err = await g.sendMessage(text);
    if (err) {
      setInput(text);
      setSendError(err);
    }
  };

  const onInputKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const startEdit = (m: ChannelMessage) => {
    setEditingId(m.id);
    setEditText(m.content);
  };

  const saveEdit = async () => {
    if (!editingId) return;
    const text = editText.trim();
    const original = g.messages.find((m) => m.id === editingId);
    setEditingId(null);
    if (!text || !original || text === original.content) return;
    await g.editMessage(original.id, text);
  };

  const memberProfiles = g.members
    .map((mb) => g.profiles[mb.user_id])
    .filter((p): p is Profile => Boolean(p))
    .sort((a, b) => a.display_name.localeCompare(b.display_name, 'ru'));
  const online = memberProfiles.filter((p) => (p.status || 'online') !== 'offline');
  const offline = memberProfiles.filter((p) => (p.status || 'online') === 'offline');

  const renderMember = (p: Profile, isOffline: boolean) => (
    <div
      key={p.id}
      className={`member-row ${isOffline ? 'offline' : ''}`}
      onContextMenu={(e) =>
        ctx.open(e, [
          { label: 'Копировать имя', icon: <Copy size={16} />, onClick: () => copyText(p.display_name) },
          { label: 'Копировать ID', icon: <Copy size={16} />, onClick: () => copyText(p.id) },
        ])
      }
    >
      {renderAvatar(p, 32)}
      <span className="member-name">{p.display_name}</span>
      {g.activeGuild?.owner_id === p.id && <Crown size={14} color="#f0b232" />}
    </div>
  );

  const voiceChannel = g.viewVoiceId ? g.channels.find((c) => c.id === g.viewVoiceId && c.type === 'voice') : null;
  if (voiceChannel) {
    return (
      <>
        <div className="topbar">
          <div className="topbar-left">
            <Volume2 size={22} color="#80848e" />
            <span className="channel-title">{voiceChannel.name}</span>
          </div>
          <div className="topbar-right">
            <button
              className={`icon-btn ${g.showMembers ? 'toggled' : ''}`}
              title={g.showMembers ? 'Скрыть список участников' : 'Показать список участников'}
              onClick={() => g.setShowMembers(!g.showMembers)}
            >
              <Users size={22} />
            </button>
          </div>
        </div>
        <div className="chat-body">
          <VoiceStage g={g} me={me} channel={voiceChannel} renderAvatar={renderAvatar} />
          {g.showMembers && (
            <div className="members-panel">
              {online.length > 0 && (
                <>
                  <div className="members-section-label">В сети — {online.length}</div>
                  {online.map((p) => renderMember(p, false))}
                </>
              )}
              {offline.length > 0 && (
                <>
                  <div className="members-section-label">Не в сети — {offline.length}</div>
                  {offline.map((p) => renderMember(p, true))}
                </>
              )}
            </div>
          )}
        </div>
        {ctx.element}
      </>
    );
  }
  if (!channel) {
    return (
      <>
        <div className="topbar">
          <div className="topbar-left">
            <Hash size={22} color="#80848e" />
            <span className="channel-title">{g.activeGuild?.name}</span>
          </div>
        </div>
        <div className="guild-empty">
          <Hash size={48} />
          <div style={{ fontWeight: 700, color: '#fff', fontSize: 18 }}>Нет текстовых каналов</div>
          <div style={{ fontSize: 14 }}>
            {g.isOwner
              ? 'Создайте канал через меню сервера — нажмите на его название слева сверху.'
              : 'Владелец сервера ещё не создал текстовых каналов.'}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="topbar">
        <div className="topbar-left">
          <Hash size={22} color="#80848e" />
          <span className="channel-title">{channel.name}</span>
          {channel.topic && (
            <>
              <div className="topbar-divider" />
              <span className="channel-topic" title={channel.topic}>
                {channel.topic}
              </span>
            </>
          )}
        </div>
        <div className="topbar-right">
          <div className="soundboard-wrap">
            <button
              className={`icon-btn ${soundsOpen ? 'toggled' : ''}`}
              title="Звуковая панель"
              onClick={() => setSoundsOpen((v) => !v)}
            >
              <Music size={22} />
            </button>
            {soundsOpen && (
              <>
                <div className="soundboard-overlay" onMouseDown={() => setSoundsOpen(false)} />
                <SoundboardPopup g={g} onClose={() => setSoundsOpen(false)} />
              </>
            )}
          </div>
          <button
            className={`icon-btn ${g.showMembers ? 'toggled' : ''}`}
            title={g.showMembers ? 'Скрыть список участников' : 'Показать список участников'}
            onClick={() => g.setShowMembers(!g.showMembers)}
          >
            <Users size={22} />
          </button>
        </div>
      </div>
      <div className="chat-body">
        <div className="messages-col">
          <div
            className="messages-list guild-messages"
            onScroll={(e) => {
              const el = e.currentTarget;
              stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
            }}
          >
            {g.messages.length < 100 && (
              <div className="channel-welcome">
                <div className="channel-welcome-icon">
                  <Hash size={42} />
                </div>
                <h1>Добро пожаловать в #{channel.name}!</h1>
                <p>Это начало канала #{channel.name}.</p>
              </div>
            )}

            {rows.map(({ m, newDay, grouped }) => {
              const author = g.profiles[m.author_id];
              const mine = m.author_id === me.id;
              const canDelete = mine || g.isOwner;
              const editing = editingId === m.id;
              return (
                <div key={m.id}>
                  {newDay && (
                    <div className="msg-day-divider">
                      <span>{formatDay(m.created_at)}</span>
                    </div>
                  )}
                  <div
                    className={`msg-row guild-msg ${grouped ? 'grouped' : ''}`}
                    onContextMenu={(e) =>
                      ctx.open(e, [
                        ...(mine
                          ? [{ label: 'Изменить сообщение', icon: <Pencil size={16} />, onClick: () => startEdit(m) }]
                          : []),
                        { label: 'Копировать текст', icon: <Copy size={16} />, onClick: () => copyText(m.content) },
                        ...(canDelete
                          ? [
                              {
                                label: 'Удалить сообщение',
                                tone: 'danger' as const,
                                separatorBefore: true,
                                icon: <Trash2 size={16} />,
                                onClick: () => setDeleting(m),
                              },
                            ]
                          : []),
                      ])
                    }
                  >
                    <div className="msg-gutter">
                      {grouped ? (
                        <span className="msg-gutter-time">{formatTime(m.created_at)}</span>
                      ) : (
                        renderAvatar(author ?? { display_name: '?' }, 40, false)
                      )}
                    </div>
                    <div className="msg-content-wrap">
                      {!grouped && (
                        <div className="msg-header">
                          <span className="msg-author">{author?.display_name ?? 'Неизвестный'}</span>
                          <span className="msg-time">{formatStamp(m.created_at)}</span>
                        </div>
                      )}
                      {editing ? (
                        <div className="msg-edit">
                          <textarea
                            className="msg-edit-input"
                            autoFocus
                            maxLength={4000}
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                saveEdit();
                              }
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                          />
                          <div className="msg-edit-hint">
                            escape —{' '}
                            <button type="button" onClick={() => setEditingId(null)}>
                              отмена
                            </button>{' '}
                            • enter —{' '}
                            <button type="button" onClick={saveEdit}>
                              сохранить
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="msg-text guild-msg-text">
                          {m.content}
                          {m.edited_at && <span className="msg-edited">(изменено)</span>}
                        </div>
                      )}
                    </div>
                    {!editing && (mine || canDelete) && (
                      <div className="msg-toolbar">
                        {mine && (
                          <button className="icon-btn" title="Изменить" onClick={() => startEdit(m)}>
                            <Pencil size={16} />
                          </button>
                        )}
                        {canDelete && (
                          <button className="icon-btn del" title="Удалить" onClick={() => setDeleting(m)}>
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          {sendError && <div className="input-error">{sendError}</div>}
          <form
            className="chat-input-area"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="chat-input-box guild-input-box">
              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={4000}
                placeholder={`Написать в #${channel.name}`}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onInputKey}
                onInput={(e) => {
                  const t = e.currentTarget;
                  t.style.height = 'auto';
                  t.style.height = `${Math.min(t.scrollHeight, 200)}px`;
                }}
              />
            </div>
          </form>
        </div>

        {g.showMembers && (
          <div className="members-panel">
            {online.length > 0 && (
              <>
                <div className="members-section-label">В сети — {online.length}</div>
                {online.map((p) => renderMember(p, false))}
              </>
            )}
            {offline.length > 0 && (
              <>
                <div className="members-section-label">Не в сети — {offline.length}</div>
                {offline.map((p) => renderMember(p, true))}
              </>
            )}
          </div>
        )}
      </div>

      {deleting && (
        <ModalShell
          title="Удалить сообщение"
          subtitle="Вы уверены, что хотите удалить это сообщение?"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <button className="btn-ghost" onClick={() => setDeleting(null)}>
                Отмена
              </button>
              <button
                className="btn-danger"
                onClick={async () => {
                  const target = deleting;
                  setDeleting(null);
                  await g.deleteMessage(target.id);
                }}
              >
                Удалить
              </button>
            </>
          }
        >
          <div className="delete-preview">
            <div className="msg-author">{g.profiles[deleting.author_id]?.display_name ?? 'Неизвестный'}</div>
            <div className="msg-text guild-msg-text">{deleting.content}</div>
          </div>
        </ModalShell>
      )}
      {ctx.element}
    </>
  );
}
function DeviceMenu({
  g,
  kind,
  anchor,
  onClose,
}: {
  g: GuildState;
  kind: DeviceKind;
  anchor: DOMRect;
  onClose: () => void;
}) {
  const isInput = kind === 'input';
  const isCamera = kind === 'camera';
  const raw = isCamera ? g.videoInputs : isInput ? g.audioInputs : g.audioOutputs;
  const choose = isCamera ? g.setCameraId : isInput ? g.setInputId : g.setOutputId;
  const list =
    isCamera || raw.some((d) => d.id === 'default')
      ? raw
      : [{ id: 'default', label: 'Устройство по умолчанию' }, ...raw];
  const stored = isCamera ? g.cameraId : isInput ? g.inputId : g.outputId;
  const current = isCamera && !list.some((d) => d.id === stored) ? list[0]?.id : stored;
  const unsupported = kind === 'output' && !CAN_PICK_OUTPUT;

  const setMicTest = g.setMicTest;
  useEffect(() => {
    if (!isInput) return;
    setMicTest(true);
    return () => setMicTest(false);
  }, [isInput, setMicTest]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const width = 300;
  const left = Math.max(8, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - 8));
  const bottom = window.innerHeight - anchor.top + 8;

  return createPortal(
    <>
      <div className="dev-overlay" onMouseDown={onClose} />
      <div className="dev-menu" style={{ left, bottom, width }} role="menu">
        <div className="dev-menu-title">
          {isCamera ? 'Камера' : isInput ? 'Устройство ввода' : 'Устройство вывода'}
        </div>
        {isCamera && list.length === 0 && <div className="dev-menu-note">Камеры не найдены.</div>}
        {unsupported ? (
          <div className="dev-menu-note">
            Это окно не умеет переключать устройство вывода — используются наушники, выбранные в системе.
          </div>
        ) : (
          list.map((d) => (
            <button
              key={d.id}
              className={`dev-item ${d.id === current ? 'active' : ''}`}
              role="menuitemradio"
              aria-checked={d.id === current}
              onClick={() => {
                choose(d.id);
                onClose();
              }}
            >
              <span className="dev-item-label">{d.label}</span>
              {d.id === current && <Check size={16} />}
            </button>
          ))
        )}
        {isCamera ? null : isInput ? (
          <div className="dev-section">
            <div className="dev-section-title">Громкость микрофона</div>
            <input
              type="range"
              className="sound-range"
              min={0}
              max={100}
              value={g.inputVolume}
              onChange={(e) => g.setInputVolume(Number(e.target.value))}
            />
            <div className="dev-section-title">Проверка микрофона</div>
            <div className="dev-meter">
              <div className="dev-meter-fill" style={{ width: `${g.micLevel}%` }} />
            </div>
            <div className="dev-menu-note">
              {g.voiceMuted || g.voiceDeafened
                ? 'Микрофон выключен — включите его, чтобы увидеть уровень.'
                : 'Скажите что-нибудь — полоска должна двигаться.'}
            </div>
          </div>
        ) : (
          <div className="dev-section">
            <div className="dev-section-title">Громкость звука</div>
            <input
              type="range"
              className="sound-range"
              min={0}
              max={100}
              value={g.outputVolume}
              onChange={(e) => g.setOutputVolume(Number(e.target.value))}
            />
            <button className="dev-test-btn" onClick={g.testOutput}>
              <Volume2 size={16} />
              <span>Проверить звук</span>
            </button>
          </div>
        )}
        {g.deviceError && !isCamera && <div className="dev-menu-note error">{g.deviceError}</div>}
        {g.videoError && isCamera && <div className="dev-menu-note error">{g.videoError}</div>}
      </div>
    </>,
    document.body
  );
}

type DeviceKind = 'input' | 'output' | 'camera';

function DeviceSplit({
  g,
  kind,
  size,
  off,
  on,
  title,
  onToggle,
}: {
  g: GuildState;
  kind: DeviceKind;
  size: 'sm' | 'lg';
  off?: boolean;
  on?: boolean;
  title: string;
  onToggle: () => void;
}) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const isInput = kind === 'input';
  const Icon =
    kind === 'camera' ? (on ? Video : VideoOff) : isInput ? (off ? MicOff : Mic) : off ? HeadphoneOff : Headphones;
  const iconSize = size === 'lg' ? 22 : 18;

  return (
    <>
      <div ref={ref} className={`dev-split ${size} ${off ? 'off' : ''} ${on ? 'on' : ''} ${anchor ? 'open' : ''}`}>
        <button className="dev-main" title={title} onClick={onToggle}>
          <Icon size={iconSize} />
        </button>
        <button
          className="dev-chev"
          title={kind === 'camera' ? 'Выбрать камеру' : isInput ? 'Выбрать микрофон' : 'Выбрать наушники'}
          onClick={() => {
            if (anchor) {
              setAnchor(null);
              return;
            }
            g.loadDevices();
            setAnchor(ref.current?.getBoundingClientRect() ?? null);
          }}
        >
          <ChevronDown size={size === 'lg' ? 16 : 14} />
        </button>
      </div>
      {anchor && <DeviceMenu g={g} kind={kind} anchor={anchor} onClose={() => setAnchor(null)} />}
    </>
  );
}
function PingBadge({ ping }: { ping: number | null }) {
  const tone = ping === null ? 'bad' : ping < 80 ? 'good' : ping < 160 ? 'mid' : 'bad';
  return (
    <span className={`ping ${tone}`} title="Задержка до сервера (пинг)">
      <Signal size={13} />
      {ping === null ? 'нет связи' : `${ping} мс`}
    </span>
  );
}

function useElementSize(ref: { current: HTMLElement | null }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setSize({ w: Math.floor(r.width), h: Math.floor(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

const TILE_GAP = 10;
const TILE_RATIO = 16 / 9;
const STRIP_H = 104;
type TileSize = { w: number; h: number };

function gridSize(n: number, w: number, h: number): TileSize {
  if (n < 1 || w <= 0 || h <= 0) return { w: 0, h: 0 };
  let best: TileSize = { w: 0, h: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    let tw = (w - TILE_GAP * (cols - 1)) / cols;
    let th = tw / TILE_RATIO;
    const totalH = th * rows + TILE_GAP * (rows - 1);
    if (totalH > h) {
      th = (h - TILE_GAP * (rows - 1)) / rows;
      tw = th * TILE_RATIO;
    }
    if (tw > best.w) best = { w: tw, h: th };
  }
  const cap = 1100;
  if (best.w > cap) best = { w: cap, h: cap / TILE_RATIO };
  return { w: Math.floor(best.w), h: Math.floor(best.h) };
}

function focusSize(w: number, h: number): TileSize {
  const availH = Math.max(80, h - STRIP_H - TILE_GAP);
  let tw = w;
  let th = tw / TILE_RATIO;
  if (th > availH) {
    th = availH;
    tw = th * TILE_RATIO;
  }
  return { w: Math.floor(tw), h: Math.floor(th) };
}

function StreamVideo({ stream, mirror }: { stream: MediaStream; mirror?: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    el.play().catch(() => undefined);
    return () => {
      el.srcObject = null;
    };
  }, [stream]);
  return <video ref={ref} className={mirror ? 'mirror' : ''} autoPlay muted playsInline />;
}

const TILE_COLORS = ['#6b4a3a', '#3b5a7d', '#5a3f86', '#2f6b5b', '#86405b', '#76692f'];
const tileColor = (userId: string, banner?: string): string => {
  if (banner && /^#[0-9a-f]{3,8}$/i.test(banner)) return banner;
  let h = 0;
  for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) >>> 0;
  return TILE_COLORS[h % TILE_COLORS.length];
};
type StreamFps = 30 | 60 | 120;
type StreamRes = 720 | 1080 | 1440;

function VoiceStage({
  g,
  me,
  channel,
  renderAvatar,
}: {
  g: GuildState;
  me: Profile;
  channel: Channel;
  renderAvatar: RenderAvatar;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [soundsOpen, setSoundsOpen] = useState(false);
  const [full, setFull] = useState(false);

  const [streamFps, setStreamFps] = useState<StreamFps>(60);
  const [streamRes, setStreamRes] = useState<StreamRes>(1080);
  const [streamPickerOpen, setStreamPickerOpen] = useState(false);
  const [screenMenuAnchor, setScreenMenuAnchor] = useState<DOMRect | null>(null);

  const joined = g.voiceChannelId === channel.id;
  const peers: VoicePeer[] = g.voiceByChannel[channel.id] ?? [];
  const selfMuted = g.voiceMuted || g.voiceDeafened;
  const list: VoicePeer[] = joined
    ? [
        { userId: me.id, channelId: channel.id, muted: selfMuted, deafened: g.voiceDeafened },
        ...peers.filter((p) => p.userId !== me.id),
      ]
    : peers;

  const areaRef = useRef<HTMLDivElement | null>(null);
  const area = useElementSize(areaRef);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  type TileItem = { key: string; peer?: VoicePeer };
  const items: TileItem[] = [
    ...(joined && g.screenStream ? [{ key: 'screen' }] : []),
    ...list.map((p) => ({ key: p.userId, peer: p })),
  ];
  const focus = items.length > 1 ? (items.find((i) => i.key === focusKey) ?? null) : null;

  const applyStreamConstraints = async (stream: MediaStream | null, fps: StreamFps, res: StreamRes) => {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({
        frameRate: { ideal: fps, max: fps },
        height: { ideal: res },
      });
    } catch {
      /* некоторые окна в WebView ограничивают изменение разрешения на лету */
    }
  };

  const changeLiveFps = async (nextFps: StreamFps) => {
    setStreamFps(nextFps);
    await applyStreamConstraints(g.screenStream, nextFps, streamRes);
  };

  const startStreamWithSettings = async () => {
    setStreamPickerOpen(false);
    if (!g.screenStream) {
      await g.toggleScreen();
    }
  };

  useEffect(() => {
    if (g.screenStream) {
      applyStreamConstraints(g.screenStream, streamFps, streamRes);
    }
  }, [g.screenStream]); // eslint-disable-line react-hooks/exhaustive-deps

  const renderTile = (item: TileItem, size: TileSize) => {
    const style = { width: size.w, height: size.h } as CSSProperties;
    const toggle = () => items.length > 1 && setFocusKey(focusKey === item.key ? null : item.key);
    const hint = items.length > 1 ? (focus?.key === item.key ? 'Свернуть' : 'Развернуть') : undefined;
    if (!item.peer) {
      return (
        <div
          className="voice-tile screen"
          key={item.key}
          style={style}
          onClick={(e) => setScreenMenuAnchor(e.currentTarget.getBoundingClientRect())}
          title="Нажмите, чтобы изменить FPS или качество стрима"
        >
          {g.screenStream && <StreamVideo stream={g.screenStream} />}
          <div className="voice-tile-badge">
            <span className="live-dot" />
            <span>
              {streamRes}p • {streamFps} FPS
            </span>
          </div>
          <div className="voice-tile-name">
            <MonitorUp size={14} />
            <span>Ваш экран (нажмите для выбора FPS)</span>
          </div>
        </div>
      );
    }
    const p = item.peer;
    const prof = g.profiles[p.userId];
    const isMe = p.userId === me.id;
    return (
      <div
        className={`voice-tile ${p.muted ? 'muted' : ''} ${isMe && g.speaking ? 'speaking' : ''}`}
        key={item.key}
        style={{ ...style, '--tile': tileColor(p.userId, prof?.banner_color) } as CSSProperties}
        onClick={toggle}
        title={hint}
      >
        {isMe && g.cameraStream ? (
          <StreamVideo stream={g.cameraStream} mirror />
        ) : (
          <div className="voice-tile-avatar">
            {renderAvatar(prof, Math.round(Math.max(36, Math.min(120, size.h * 0.32))), false)}
          </div>
        )}
        <div className="voice-tile-name">
          {p.muted && <MicOff size={14} />}
          {p.deafened && <HeadphoneOff size={14} />}
          <span>{prof?.display_name ?? '…'}</span>
        </div>
      </div>
    );
  };
  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else stageRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <div className={`voice-stage ${full ? 'full' : ''}`} ref={stageRef}>
      <div className="voice-main">
        <div className="voice-tiles-area" ref={areaRef}>
          {items.length === 0 ? (
            <div className="voice-empty">
              <div className="voice-hero-icon">
                <Volume2 size={44} />
              </div>
              <h1 className="voice-title">{channel.name}</h1>
              <p className="voice-sub">Здесь пока никого нет. Присоединяйтесь первым!</p>
            </div>
          ) : focus ? (
            <div className="voice-focus">
              <div className="voice-focus-main">{renderTile(focus, focusSize(area.w, area.h))}</div>
              <div className="voice-strip" style={{ height: STRIP_H }}>
                {items
                  .filter((i) => i.key !== focus.key)
                  .map((i) => renderTile(i, { w: Math.round(STRIP_H * TILE_RATIO), h: STRIP_H }))}
              </div>
            </div>
          ) : (
            <div className="voice-tiles">{items.map((i) => renderTile(i, gridSize(items.length, area.w, area.h)))}</div>
          )}
        </div>

        {joined && (
          <>
            <button className="voice-invite-btn" onClick={() => g.setModal({ type: 'invite' })}>
              <UserPlus size={20} />
              <span>Пригласить в голосовой чат</span>
            </button>
            {g.videoError && <div className="voice-error">{g.videoError}</div>}
          </>
        )}
      </div>

      <div className="voice-dock">
        <div className="voice-dock-side">
          {joined && (
            <button className="voice-dock-icon" title="Пригласить в голосовой чат" onClick={() => g.setModal({ type: 'invite' })}>
              <UserPlus size={22} />
            </button>
          )}
        </div>

        <div className="voice-dock-center">
          {joined ? (
            <>
              <div className="voice-group">
                <DeviceSplit
                  g={g}
                  kind="input"
                  size="lg"
                  off={selfMuted}
                  title={selfMuted ? 'Включить микрофон' : 'Выключить микрофон'}
                  onToggle={g.toggleVoiceMute}
                />
                <DeviceSplit
                  g={g}
                  kind="output"
                  size="lg"
                  off={g.voiceDeafened}
                  title={g.voiceDeafened ? 'Включить звук' : 'Выключить звук'}
                  onToggle={g.toggleVoiceDeafen}
                />
              </div>
              <div className="voice-group">
                <DeviceSplit
                  g={g}
                  kind="camera"
                  size="lg"
                  on={g.cameraOn}
                  title={g.cameraOn ? 'Выключить камеру' : 'Включить камеру'}
                  onToggle={g.toggleCamera}
                />
                <button
                  className={`voice-ctl ${g.screenStream ? 'on' : ''}`}
                  title={g.screenStream ? 'Остановить демонстрацию экрана' : 'Демонстрация экрана'}
                  onClick={() => {
                    if (g.screenStream) {
                      g.toggleScreen();
                    } else {
                      setStreamPickerOpen(true);
                    }
                  }}
                >
                  {g.screenStream ? <MonitorOff size={22} /> : <MonitorUp size={22} />}
                </button>
                <div className="soundboard-wrap">
                  <button
                    className={`voice-ctl ${soundsOpen ? 'active' : ''}`}
                    title="Звуковая панель"
                    onClick={() => setSoundsOpen((v) => !v)}
                  >
                    <Music size={22} />
                  </button>
                  {soundsOpen && (
                    <>
                      <div className="soundboard-overlay" onMouseDown={() => setSoundsOpen(false)} />
                      <SoundboardPopup g={g} onClose={() => setSoundsOpen(false)} />
                    </>
                  )}
                </div>
              </div>
              <button className="voice-hangup" title="Отключиться" onClick={g.leaveVoice}>
                <PhoneOff size={26} />
              </button>
            </>
          ) : (
            <button className="voice-join-btn" onClick={() => g.joinVoice(channel.id)}>
              Присоединиться
            </button>
          )}
        </div>

        <div className="voice-dock-side right">
          {joined && <PingBadge ping={g.voicePing} />}
          <button className="voice-dock-icon" title={full ? 'Выйти из полного экрана' : 'На весь экран'} onClick={toggleFull}>
            {full ? <Minimize size={22} /> : <Maximize size={22} />}
          </button>
        </div>
      </div>

      {streamPickerOpen && (
        <ModalShell
          title="Демонстрация экрана"
          subtitle="Выберите разрешение и частоту кадров трансляции"
          onClose={() => setStreamPickerOpen(false)}
          footer={
            <>
              <button type="button" className="btn-ghost" onClick={() => setStreamPickerOpen(false)}>
                Отмена
              </button>
              <button type="button" className="btn-brand" onClick={startStreamWithSettings}>
                Прямой эфир
              </button>
            </>
          }
        >
          <div>
            <div className="profile-field-title">Разрешение</div>
            <div className="stream-grid">
              {([720, 1080, 1440] as StreamRes[]).map((res) => (
                <button
                  key={res}
                  type="button"
                  className={`stream-opt ${streamRes === res ? 'active' : ''}`}
                  onClick={() => setStreamRes(res)}
                >
                  {res === 1440 ? '2K (1440p)' : `${res}p`}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="profile-field-title">Частота кадров</div>
            <div className="stream-grid">
              {([30, 60, 120] as StreamFps[]).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  className={`stream-opt ${streamFps === fps ? 'active' : ''}`}
                  onClick={() => setStreamFps(fps)}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
          </div>
        </ModalShell>
      )}

      {screenMenuAnchor &&
        g.screenStream &&
        createPortal(
          <>
            <div className="dev-overlay" onMouseDown={() => setScreenMenuAnchor(null)} />
            <div
              className="dev-menu"
              style={{
                left: Math.min(
                  Math.max(12, screenMenuAnchor.left + screenMenuAnchor.width / 2 - 140),
                  window.innerWidth - 292
                ),
                top: Math.max(12, screenMenuAnchor.top + 16),
                width: 280,
              }}
            >
              <div className="dev-menu-title">Частота кадров стрима</div>
              <div className="stream-grid" style={{ padding: '4px 4px 8px' }}>
                {([30, 60, 120] as StreamFps[]).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    className={`stream-opt ${streamFps === fps ? 'active' : ''}`}
                    onClick={() => {
                      changeLiveFps(fps);
                      setScreenMenuAnchor(null);
                    }}
                  >
                    {fps} FPS
                  </button>
                ))}
              </div>

              {items.length > 1 && (
                <button
                  type="button"
                  className="dev-item"
                  onClick={() => {
                    setFocusKey(focusKey === 'screen' ? null : 'screen');
                    setScreenMenuAnchor(null);
                  }}
                >
                  <Maximize size={16} />
                  <span className="dev-item-label">
                    {focus?.key === 'screen' ? 'Свернуть плитку' : 'Развернуть на весь экран'}
                  </span>
                </button>
              )}

              <div className="guild-menu-sep" />
              <button
                type="button"
                className="dev-item"
                style={{ color: '#fa777c' }}
                onClick={() => {
                  setScreenMenuAnchor(null);
                  g.toggleScreen();
                }}
              >
                <MonitorOff size={16} />
                <span className="dev-item-label">Прекратить стрим</span>
              </button>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
function SoundboardPopup({ g, onClose }: { g: GuildState; onClose: () => void }) {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const canAdd = g.isOwner && g.sounds.length < MAX_SOUNDS;

  const play = (s: GuildSound) => {
    g.playSound(s);
    setPlayingId(s.id);
    setTimeout(() => setPlayingId((cur) => (cur === s.id ? null : cur)), 700);
  };

  return (
    <div className="soundboard-popup">
      <div className="soundboard-head">
        <span>Звуковая панель</span>
        <span className="soundboard-count">
          {g.sounds.length}/{MAX_SOUNDS}
        </span>
      </div>

      <div className="soundboard-grid">
        {g.sounds.map((s) => (
          <div
            key={s.id}
            className={`sound-tile ${playingId === s.id ? 'playing' : ''}`}
            onClick={() => play(s)}
          >
            <span className="sound-emoji">{s.emoji || '🔊'}</span>
            <span className="sound-name">{s.name}</span>
            <Play size={13} className="sound-play" />
            {g.isOwner &&
              (confirmId === s.id ? (
                <span className="sound-confirm" onClick={(e) => e.stopPropagation()}>
                  <button
                    title="Удалить"
                    onClick={async () => {
                      const err = await g.deleteSound(s);
                      setConfirmId(null);
                      if (err) setError(err);
                    }}
                  >
                    <Check size={14} />
                  </button>
                  <button title="Отмена" onClick={() => setConfirmId(null)}>
                    <X size={14} />
                  </button>
                </span>
              ) : (
                <button
                  className="sound-del"
                  title="Удалить звук"
                  onClick={(e) => {
                    e.stopPropagation();
                    setConfirmId(s.id);
                  }}
                >
                  <Trash2 size={13} />
                </button>
              ))}
          </div>
        ))}

        {canAdd && (
          <button
            className="sound-tile sound-add"
            onClick={() => {
              g.setModal({ type: 'add-sound' });
              onClose();
            }}
          >
            <Plus size={18} />
            <span className="sound-name">Добавить звук</span>
          </button>
        )}
      </div>

      {g.sounds.length === 0 && (
        <div className="soundboard-empty">
          {g.isOwner ? 'Добавьте первый звук — до 5 секунд, до 512 КБ.' : 'На этом сервере пока нет звуков.'}
        </div>
      )}
      {error && <div className="modal-error" style={{ padding: '0 12px 8px' }}>{error}</div>}

      <div className="soundboard-foot">
        <button
          className="icon-btn"
          title={g.soundsMuted ? 'Включить звуки сервера' : 'Выключить звуки сервера'}
          onClick={() => g.setSoundsMuted(!g.soundsMuted)}
        >
          {g.soundsMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <input
          type="range"
          className="sound-range"
          min={0}
          max={100}
          value={Math.round(g.soundVolume * 100)}
          onChange={(e) => g.setSoundVolume(Number(e.target.value) / 100)}
        />
      </div>
      <div className="soundboard-note">Звук услышат участники, у которых сейчас открыт этот сервер.</div>
    </div>
  );
}
function AddSoundModal({ g }: { g: GuildState }) {
  const [file, setFile] = useState<File | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl]
  );

  const pick = async (f: File | null) => {
    setError('');
    setFile(null);
    setPreviewUrl(null);
    if (!f) return;
    if (!f.type.startsWith('audio/')) return setError('Выберите аудиофайл (mp3, ogg или wav).');
    if (f.size > MAX_SOUND_BYTES) return setError(`Файл больше ${MAX_SOUND_BYTES / 1024} КБ.`);
    const url = URL.createObjectURL(f);
    const duration = await new Promise<number>((resolve) => {
      const a = new Audio();
      a.preload = 'metadata';
      a.onloadedmetadata = () => resolve(a.duration);
      a.onerror = () => resolve(NaN);
      a.src = url;
    });
    if (!Number.isFinite(duration)) {
      URL.revokeObjectURL(url);
      return setError('Не удалось прочитать файл.');
    }
    if (duration > MAX_SOUND_SECONDS + 0.05) {
      URL.revokeObjectURL(url);
      return setError(`Звук длиннее ${MAX_SOUND_SECONDS} секунд.`);
    }
    setFile(f);
    setDurationMs(duration * 1000);
    setPreviewUrl(url);
    setName((prev) => prev || f.name.replace(/\.[^.]+$/, '').slice(0, 32));
  };

  const preview = () => {
    if (!previewUrl) return;
    const a = new Audio(previewUrl);
    a.volume = 0.6;
    a.play().catch(() => {});
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setError('Выберите файл.');
    setBusy(true);
    setError('');
    const err = await g.addSound({ file, name, emoji, durationMs });
    setBusy(false);
    if (err) setError(err);
    else g.setModal(null);
  };

  return (
    <ModalShell
      title="Загрузить звук"
      subtitle={`Короткий звук до ${MAX_SOUND_SECONDS} секунд и до ${MAX_SOUND_BYTES / 1024} КБ (mp3, ogg, wav).`}
      onClose={() => g.setModal(null)}
      footer={
        <>
          <button className="btn-ghost" type="button" onClick={() => g.setModal(null)}>
            Отмена
          </button>
          <button className="btn-brand" type="submit" form="add-sound-form" disabled={busy || !file || !name.trim()}>
            Загрузить
          </button>
        </>
      }
    >
      <form id="add-sound-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label className="profile-field-title">Файл</label>
          <input
            className="input-dark file-input"
            type="file"
            accept="audio/*"
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
          />
          {file && (
            <button type="button" className="btn-ghost" style={{ paddingLeft: 0 }} onClick={preview}>
              <Play size={13} style={{ marginRight: 6, verticalAlign: -2 }} />
              Прослушать ({(durationMs / 1000).toFixed(1)} с)
            </button>
          )}
        </div>
        <div>
          <label className="profile-field-title">Название</label>
          <input
            className="input-dark"
            maxLength={32}
            placeholder="Например, аплодисменты"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div>
          <label className="profile-field-title">Эмодзи (необязательно)</label>
          <input
            className="input-dark"
            maxLength={8}
            placeholder="👏"
            value={emoji}
            onChange={(e) => setEmoji(e.target.value)}
          />
        </div>
      </form>
      {error && <div className="modal-error">{error}</div>}
    </ModalShell>
  );
}

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal-box guild-modal" onMouseDown={(e) => e.stopPropagation()}>
        <button className="icon-btn modal-close" onClick={onClose} title="Закрыть">
          <X size={20} />
        </button>
        <h2 className="modal-title">{title}</h2>
        {subtitle && <p className="modal-sub">{subtitle}</p>}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}
function CreateServerModal({ g, me }: { g: GuildState; me: Profile }) {
  const [step, setStep] = useState<'choose' | 'create' | 'join'>('choose');
  const [name, setName] = useState(`Сервер ${me.display_name}`);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const close = () => g.setModal(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const err = step === 'create' ? await g.createGuild(name) : await g.joinGuild(code);
      if (err) setError(err);
      else close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось выполнить действие. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  };

  if (step === 'choose') {
    return (
      <ModalShell
        title="Создайте сервер"
        subtitle="Сервер — это место, где вы и ваши друзья общаетесь. Создайте свой или присоединитесь к существующему."
        onClose={close}
      >
        <button className="choice-card" onClick={() => setStep('create')}>
          <span>Создать мой собственный</span>
          <ChevronRight size={18} />
        </button>
        <div className="modal-sub" style={{ margin: '4px 0 0', fontWeight: 700, color: '#fff' }}>
          Уже есть приглашение?
        </div>
        <button className="btn-brand" style={{ width: '100%', padding: 11 }} onClick={() => setStep('join')}>
          Присоединиться к серверу
        </button>
      </ModalShell>
    );
  }

  return (
    <ModalShell
      title={step === 'create' ? 'Настройте свой сервер' : 'Присоединиться к серверу'}
      subtitle={
        step === 'create'
          ? 'Дайте серверу название. Его можно будет изменить позже.'
          : 'Введите код приглашения, чтобы присоединиться к существующему серверу.'
      }
      onClose={close}
      footer={
        <>
          <button className="btn-ghost" type="button" onClick={() => setStep('choose')}>
            Назад
          </button>
          <button
            className="btn-brand"
            type="submit"
            form="create-server-form"
            disabled={busy || (step === 'create' ? !name.trim() : !code.trim())}
          >
            {step === 'create' ? 'Создать' : 'Присоединиться'}
          </button>
        </>
      }
    >
      <form id="create-server-form" onSubmit={submit}>
        {step === 'create' ? (
          <>
            <label className="profile-field-title">Название сервера</label>
            <input
              className="input-dark"
              autoFocus
              maxLength={100}
              required
              name="serverName"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </>
        ) : (
          <>
            <label className="profile-field-title">Код приглашения</label>
            <input
              className="input-dark"
              autoFocus
              required
              name="inviteCode"
              placeholder="например, a1b2c3d4"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </>
        )}
      </form>
      {error && <div className="modal-error">{error}</div>}
    </ModalShell>
  );
}

function InviteModal({ g }: { g: GuildState }) {
  const [copied, setCopied] = useState(false);
  const guild = g.activeGuild;
  if (!guild) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(guild.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* буфер обмена недоступен */
    }
  };
  return (
    <ModalShell
      title={`Пригласить друзей на ${guild.name}`}
      subtitle="Отправьте этот код другу: он вводит его в «Добавить сервер» → «Присоединиться к серверу»."
      onClose={() => g.setModal(null)}
    >
      <div className="invite-box">
        <code>{guild.invite_code}</code>
        <button className="btn-brand" onClick={copy}>
          <Copy size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
          {copied ? 'Скопировано' : 'Копировать'}
        </button>
      </div>
    </ModalShell>
  );
}
function CreateChannelModal({
  g,
  categoryId,
  kind,
}: {
  g: GuildState;
  categoryId: string | null;
  kind: ChannelType;
}) {
  const [type, setType] = useState<ChannelType>(kind);
  const [name, setName] = useState('');
  const [catId, setCatId] = useState<string>(categoryId ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const err = await g.createChannel({ name, type, categoryId: catId || null });
    setBusy(false);
    if (err) setError(err);
    else g.setModal(null);
  };

  return (
    <ModalShell
      title="Создать канал"
      onClose={() => g.setModal(null)}
      footer={
        <>
          <button className="btn-ghost" type="button" onClick={() => g.setModal(null)}>
            Отмена
          </button>
          <button className="btn-brand" type="submit" form="create-channel-form" disabled={busy || !name.trim()}>
            Создать канал
          </button>
        </>
      }
    >
      <div className="profile-field-title">Тип канала</div>
      <button
        type="button"
        className={`choice-card ${type === 'text' ? 'selected' : ''}`}
        onClick={() => setType('text')}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Hash size={22} />
          <span>
            Текстовый
            <small>Отправляйте сообщения и обсуждайте</small>
          </span>
        </span>
      </button>
      <button
        type="button"
        className={`choice-card ${type === 'voice' ? 'selected' : ''}`}
        onClick={() => setType('voice')}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Volume2 size={22} />
          <span>
            Голосовой
            <small>Общайтесь голосом и демонстрируйте экран</small>
          </span>
        </span>
      </button>

      <form id="create-channel-form" onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label className="profile-field-title">Название канала</label>
          <div className="name-field">
            {type === 'text' ? <Hash size={16} /> : <Volume2 size={16} />}
            <input
              className="input-dark"
              autoFocus
              maxLength={100}
              placeholder="новый-канал"
              value={name}
              onChange={(e) => setName(type === 'text' ? e.target.value.toLowerCase().replace(/\s+/g, '-') : e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="profile-field-title">Категория</label>
          <select className="input-dark" value={catId} onChange={(e) => setCatId(e.target.value)}>
            <option value="">Без категории</option>
            {g.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </form>
      {error && <div className="modal-error">{error}</div>}
    </ModalShell>
  );
}

function CreateCategoryModal({ g }: { g: GuildState }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const err = await g.createCategory(name);
    setBusy(false);
    if (err) setError(err);
    else g.setModal(null);
  };

  return (
    <ModalShell
      title="Создать категорию"
      onClose={() => g.setModal(null)}
      footer={
        <>
          <button className="btn-ghost" type="button" onClick={() => g.setModal(null)}>
            Отмена
          </button>
          <button className="btn-brand" type="submit" form="create-category-form" disabled={busy || !name.trim()}>
            Создать категорию
          </button>
        </>
      }
    >
      <form id="create-category-form" onSubmit={submit}>
        <label className="profile-field-title">Название категории</label>
        <input
          className="input-dark"
          autoFocus
          maxLength={100}
          placeholder="Новая категория"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </form>
      {error && <div className="modal-error">{error}</div>}
    </ModalShell>
  );
}

function EditChannelModal({ g, channelId }: { g: GuildState; channelId: string }) {
  const channel = g.channels.find((c) => c.id === channelId);
  const [name, setName] = useState(channel?.name ?? '');
  const [topic, setTopic] = useState(channel?.topic ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!channel) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const clean = channel.type === 'text' ? name.trim().toLowerCase().replace(/\s+/g, '-') : name.trim();
    if (!clean) return setError('Введите название канала.');
    setBusy(true);
    setError('');
    const err = await g.updateChannel(channel.id, {
      name: clean,
      ...(channel.type === 'text' ? { topic: topic.trim() || null } : {}),
    });
    setBusy(false);
    if (err) setError(err);
    else g.setModal(null);
  };

  const remove = async () => {
    setBusy(true);
    const err = await g.deleteChannel(channel.id);
    setBusy(false);
    if (err) setError(err);
    else g.setModal(null);
  };

  return (
    <ModalShell
      title={`Настройки канала — ${channel.name}`}
      onClose={() => g.setModal(null)}
      footer={
        <>
          <button className="btn-ghost" type="button" onClick={() => g.setModal(null)}>
            Отмена
          </button>
          <button className="btn-brand" type="submit" form="edit-channel-form" disabled={busy}>
            Сохранить
          </button>
        </>
      }
    >
      <form id="edit-channel-form" onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label className="profile-field-title">Название канала</label>
          <input
            className="input-dark"
            maxLength={100}
            value={name}
            onChange={(e) => setName(channel.type === 'text' ? e.target.value.toLowerCase().replace(/\s+/g, '-') : e.target.value)}
          />
        </div>
        {channel.type === 'text' && (
          <div>
            <label className="profile-field-title">Тема канала</label>
            <textarea
              className="input-dark"
              rows={3}
              maxLength={1024}
              placeholder="О чём этот канал?"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              style={{ resize: 'none' }}
            />
          </div>
        )}
      </form>
      <div className="danger-zone">
        {confirmDelete ? (
          <>
            <span>Удалить канал вместе со всеми сообщениями?</span>
            <button className="btn-danger" onClick={remove} disabled={busy}>
              Да, удалить
            </button>
            <button className="btn-ghost" onClick={() => setConfirmDelete(false)}>
              Отмена
            </button>
          </>
        ) : (
          <button className="btn-danger" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
            Удалить канал
          </button>
        )}
      </div>
      {error && <div className="modal-error">{error}</div>}
    </ModalShell>
  );
}
type ServerTab = 'overview' | 'roles' | 'sounds' | 'members' | 'invites';

function compressImageToDataUrl(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas недоступен'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/webp', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось прочитать изображение'));
    };
    img.src = url;
  });
}

function EditServerModal({ g }: { g: GuildState }) {
  const guild = g.activeGuild;
  const [tab, setTab] = useState<ServerTab>('overview');
  const [name, setName] = useState(guild?.name ?? '');
  const [icon, setIcon] = useState(guild?.icon_url ?? '');
  const [memberSearch, setMemberSearch] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!guild) return null;

  const hasChanges = name.trim() !== guild.name || (icon.trim() || null) !== (guild.icon_url || null);

  const reset = () => {
    setName(guild.name);
    setIcon(guild.icon_url ?? '');
    setError('');
  };

  const handlePickIcon = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Выберите файл изображения (PNG, JPG, WebP или GIF).');
      return;
    }
    try {
      setError('');
      const dataUrl = await compressImageToDataUrl(file, 256);
      setIcon(dataUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки картинки');
    }
  };

  const save = async () => {
    if (!name.trim()) return setError('Введите название сервера.');
    setBusy(true);
    setError('');
    const err = await g.updateGuild({ name: name.trim(), icon_url: icon.trim() || null });
    setBusy(false);
    if (err) setError(err);
  };

  const remove = async () => {
    setBusy(true);
    const err = await g.deleteGuild();
    setBusy(false);
    if (err) setError(err);
    else g.setModal(null);
  };

  const filteredMembers = g.members.filter((mb) => {
    const prof = g.profiles[mb.user_id];
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (prof?.display_name ?? mb.user_id).toLowerCase().includes(q);
  });

  return createPortal(
    <div className="fs-settings">
      <div className="fs-sidebar">
        <div className="fs-nav">
          <div className="fs-nav-header">{guild.name}</div>
          <button
            type="button"
            className={`fs-nav-item ${tab === 'overview' ? 'active' : ''}`}
            onClick={() => setTab('overview')}
          >
            <span>Обзор</span>
          </button>
          <button
            type="button"
            className={`fs-nav-item ${tab === 'roles' ? 'active' : ''}`}
            onClick={() => setTab('roles')}
          >
            <span>Роли</span>
          </button>
          <button
            type="button"
            className={`fs-nav-item ${tab === 'sounds' ? 'active' : ''}`}
            onClick={() => setTab('sounds')}
          >
            <span>Звуковая панель</span>
            <span style={{ fontSize: 12, opacity: 0.7 }}>{g.sounds.length}</span>
          </button>

          <div className="fs-nav-sep" />
          <div className="fs-nav-header">Управление пользователями</div>
          <button
            type="button"
            className={`fs-nav-item ${tab === 'members' ? 'active' : ''}`}
            onClick={() => setTab('members')}
          >
            <span>Участники</span>
            <span style={{ fontSize: 12, opacity: 0.7 }}>{g.members.length}</span>
          </button>
          <button
            type="button"
            className={`fs-nav-item ${tab === 'invites' ? 'active' : ''}`}
            onClick={() => setTab('invites')}
          >
            <span>Приглашения</span>
          </button>

          <div className="fs-nav-sep" />
          <button
            type="button"
            className="fs-nav-item danger"
            onClick={() => setConfirmDelete(true)}
          >
            <span>Удалить сервер</span>
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="fs-content-wrap">
        <div className="fs-content">
          {tab === 'overview' && (
            <>
              <h2 className="fs-title">Обзор сервера</h2>
              <div className="fs-overview-grid">
                <div className="fs-avatar-col">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      handlePickIcon(e.target.files?.[0] ?? null);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    className="fs-guild-avatar-btn"
                    onClick={() => fileInputRef.current?.click()}
                    title="Загрузить значок сервера"
                  >
                    {icon.trim() ? <img src={icon.trim()} alt="" /> : initials(name || guild.name)}
                    <span className="fs-guild-avatar-hover">Сменить значок</span>
                  </button>
                  <span style={{ fontSize: 11, color: '#949ba4', textAlign: 'center' }}>
                    Мин. размер: 128×128
                  </span>
                </div>

                <div className="fs-fields-col">
                  <div className="fs-upload-box">
                    <div className="fs-upload-hint">
                      Мы рекомендуем использовать изображение размером не менее 512×512 для вашего сервера.
                    </div>
                    <div className="fs-upload-actions">
                      <button
                        type="button"
                        className="btn-brand"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Загрузить изображение
                      </button>
                      {icon.trim() && (
                        <button type="button" className="btn-ghost" onClick={() => setIcon('')}>
                          Удалить
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="profile-field-title">Название сервера</label>
                    <input
                      className="input-dark"
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="profile-field-title">Или прямая ссылка на значок (URL)</label>
                    <input
                      className="input-dark"
                      placeholder="https://..."
                      value={icon.startsWith('data:') ? '' : icon}
                      onChange={(e) => setIcon(e.target.value)}
                    />
                  </div>

                  {error && <div className="modal-error">{error}</div>}
                </div>
              </div>

              <div className="fs-divider" />

              <h3 className="fs-title" style={{ fontSize: 16 }}>
                Код приглашения на сервер
              </h3>
              <div className="invite-box">
                <code>{guild.invite_code}</code>
                <button
                  type="button"
                  className="btn-brand"
                  onClick={async () => {
                    await copyText(guild.invite_code);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 1800);
                  }}
                >
                  <Copy size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
                  {copiedInvite ? 'Скопировано' : 'Копировать'}
                </button>
              </div>
            </>
          )}
          {tab === 'roles' && (
            <>
              <h2 className="fs-title">Роли</h2>
              <p style={{ color: '#b5bac1', fontSize: 14, marginBottom: 16 }}>
                Используйте роли для распределения прав доступа между участниками сервера.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="fs-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className="fs-role-dot" style={{ background: '#f0b232' }} />
                    <div>
                      <div style={{ fontWeight: 700, color: '#fff', fontSize: 15 }}>Владелец сервера</div>
                      <div style={{ fontSize: 12, color: '#949ba4' }}>
                        Полный доступ: управление каналами, звуками, настройками и удаление сервера
                      </div>
                    </div>
                  </div>
                  <span style={{ fontSize: 13, color: '#b5bac1', fontWeight: 600 }}>1 участник</span>
                </div>

                <div className="fs-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className="fs-role-dot" style={{ background: '#99aab5' }} />
                    <div>
                      <div style={{ fontWeight: 700, color: '#fff', fontSize: 15 }}>@everyone</div>
                      <div style={{ fontSize: 12, color: '#949ba4' }}>
                        Общение в текстовых и голосовых каналах, демонстрация экрана и камера
                      </div>
                    </div>
                  </div>
                  <span style={{ fontSize: 13, color: '#b5bac1', fontWeight: 600 }}>
                    {g.members.length} уч.
                  </span>
                </div>
              </div>
            </>
          )}

          {tab === 'sounds' && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h2 className="fs-title" style={{ margin: 0 }}>
                  Звуковая панель ({g.sounds.length}/{MAX_SOUNDS})
                </h2>
                {g.sounds.length < MAX_SOUNDS && (
                  <button
                    type="button"
                    className="btn-brand"
                    onClick={() => g.setModal({ type: 'add-sound' })}
                  >
                    Загрузить звук
                  </button>
                )}
              </div>
              {g.sounds.length === 0 ? (
                <p style={{ color: '#b5bac1', fontSize: 14 }}>
                  На сервере пока нет загруженных звуков. Нажмите «Загрузить звук», чтобы добавить первый.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {g.sounds.map((s) => (
                    <div key={s.id} className="fs-card">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ fontSize: 20 }}>{s.emoji || '🔊'}</span>
                        <span style={{ fontWeight: 600, color: '#fff' }}>{s.name}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button type="button" className="btn-ghost" onClick={() => g.playSound(s)}>
                          Прослушать
                        </button>
                        <button
                          type="button"
                          className="btn-danger"
                          onClick={() => g.deleteSound(s)}
                        >
                          Удалить
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'members' && (
            <>
              <h2 className="fs-title">Участники сервера — {g.members.length}</h2>
              <input
                className="input-dark fs-search"
                placeholder="Поиск участников по имени..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {filteredMembers.map((mb) => {
                  const prof = g.profiles[mb.user_id];
                  const isOwner = guild.owner_id === mb.user_id;
                  return (
                    <div key={mb.user_id} className="member-row" style={{ height: 48 }}>
                      <MiniAvatar user={prof} size={32} />
                      <span className="member-name">{prof?.display_name ?? mb.user_id}</span>
                      {isOwner && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: '#f0b232' }}>
                          <Crown size={14} /> Владелец
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'invites' && (
            <>
              <h2 className="fs-title">Приглашения</h2>
              <p style={{ color: '#b5bac1', fontSize: 14, marginBottom: 16 }}>
                Поделитесь этим кодом, чтобы пригласить друзей на сервер «{guild.name}».
              </p>
              <div className="invite-box">
                <code>{guild.invite_code}</code>
                <button
                  type="button"
                  className="btn-brand"
                  onClick={async () => {
                    await copyText(guild.invite_code);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 1800);
                  }}
                >
                  <Copy size={14} style={{ marginRight: 6, verticalAlign: -2 }} />
                  {copiedInvite ? 'Скопировано' : 'Копировать'}
                </button>
              </div>
            </>
          )}
        </div>
        <div className="fs-close-col">
          <button type="button" className="fs-esc-btn" onClick={() => g.setModal(null)}>
            <span className="fs-esc-circle">
              <X size={18} />
            </span>
            <span className="fs-esc-label">ESC</span>
          </button>
        </div>
      </div>

      {hasChanges && (
        <div className="fs-save-bar">
          <span className="fs-save-text">Аккуратно — вы не сохранили изменения!</span>
          <div className="fs-save-actions">
            <button type="button" className="btn-ghost" onClick={reset} disabled={busy}>
              Сбросить
            </button>
            <button type="button" className="btn-green" onClick={save} disabled={busy}>
              Сохранить изменения
            </button>
          </div>
        </div>
      )}

      {confirmDelete && (
        <ModalShell
          title={`Удалить «${guild.name}»`}
          subtitle="Вы уверены? Сервер и все его каналы будут удалены навсегда."
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <button className="btn-ghost" onClick={() => setConfirmDelete(false)}>
                Отмена
              </button>
              <button className="btn-danger" onClick={remove} disabled={busy}>
                Удалить сервер
              </button>
            </>
          }
        >
          {error && <div className="modal-error">{error}</div>}
        </ModalShell>
      )}
    </div>,
    document.body
  );
}
function LeaveModal({ g }: { g: GuildState }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const guild = g.activeGuild;
  if (!guild) return null;
  return (
    <ModalShell
      title={`Покинуть «${guild.name}»`}
      subtitle="Вы уверены? Вернуться можно будет только по новому приглашению."
      onClose={() => g.setModal(null)}
      footer={
        <>
          <button className="btn-ghost" onClick={() => g.setModal(null)}>
            Отмена
          </button>
          <button
            className="btn-danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const err = await g.leaveGuild();
              setBusy(false);
              if (err) setError(err);
              else g.setModal(null);
            }}
          >
            Покинуть сервер
          </button>
        </>
      }
    >
      {error && <div className="modal-error">{error}</div>}
    </ModalShell>
  );
}

export function GuildModals({ g, me }: { g: GuildState; me: Profile }) {
  const modal = g.modal;
  const { setModal } = g;

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, setModal]);

  if (!modal) return null;
  switch (modal.type) {
    case 'create-server':
      return <CreateServerModal g={g} me={me} />;
    case 'invite':
      return <InviteModal g={g} />;
    case 'create-channel':
      return <CreateChannelModal g={g} categoryId={modal.categoryId} kind={modal.kind} />;
    case 'create-category':
      return <CreateCategoryModal g={g} />;
    case 'edit-channel':
      return <EditChannelModal key={modal.channelId} g={g} channelId={modal.channelId} />;
    case 'edit-server':
      return <EditServerModal g={g} />;
    case 'leave':
      return <LeaveModal g={g} />;
    case 'add-sound':
      return <AddSoundModal g={g} />;
  }
}
