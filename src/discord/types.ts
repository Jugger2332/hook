export type UserStatus = 'online' | 'idle' | 'dnd' | 'offline';

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string;
  banner_color?: string;
  banner_url?: string;
  bio?: string;
  status?: UserStatus;
  created_at?: string;
}

export interface Guild {
  id: string;
  name: string;
  icon_url: string | null;
  owner_id: string;
  invite_code: string;
  created_at: string;
}

export interface Category {
  id: string;
  guild_id: string;
  name: string;
  position: number;
}

export type ChannelType = 'text' | 'voice';

export interface Channel {
  id: string;
  guild_id: string;
  category_id: string | null;
  name: string;
  type: ChannelType;
  topic: string | null;
  position: number;
}

export interface ChannelMessage {
  id: string;
  channel_id: string;
  author_id: string;
  content: string;
  created_at: string;
  edited_at: string | null;
}

export interface GuildMember {
  guild_id: string;
  user_id: string;
  nickname: string | null;
  joined_at: string;
}

export interface GuildSound {
  id: string;
  guild_id: string;
  name: string;
  emoji: string | null;
  file_path: string;
  duration_ms: number | null;
  created_by: string | null;
  created_at: string;
}

export type GuildModal =
  | { type: 'create-server' }
  | { type: 'invite' }
  | { type: 'create-channel'; categoryId: string | null; kind: ChannelType }
  | { type: 'create-category' }
  | { type: 'edit-channel'; channelId: string }
  | { type: 'edit-server' }
  | { type: 'leave' }
  | { type: 'add-sound' }
  | null;

export interface VoicePeer {
  userId: string;
  channelId: string;
  muted: boolean;
  deafened: boolean;
}
