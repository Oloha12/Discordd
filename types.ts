
export enum UserStatus {
  ONLINE = 'online',
  IDLE = 'idle',
  DND = 'dnd',
  OFFLINE = 'offline'
}

export interface User {
  id: string;
  username: string;
  discriminator: string;
  avatar: string;
  status: UserStatus;
  isBot?: boolean;
}

export interface Message {
  id: string;
  content: string;
  authorId: string;
  timestamp: number;
  attachments?: string[];
  systemMessage?: boolean; // For "User added to group" etc.
}

export interface Channel {
  id: string;
  name: string;
  type: 'text' | 'voice';
  unreadCount?: number;
}

export interface Server {
  id: string;
  name: string;
  icon: string;
  channels: Channel[];
}

export interface DMChannel {
  id: string;
  type: 'dm' | 'group';
  recipients: string[]; // List of User IDs
  name?: string; // Custom group name
  ownerId?: string; // Who created the group
  lastMessage?: string;
  unreadCount?: number;
  icon?: string; // For group icon
}
