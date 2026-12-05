export interface VideoItem {
  id: string;
  title: string;
  description?: string;
  thumbnail: string;
  durationText: string;
  durationSec: number;
  views: number;
  ago: string;
  channelName: string;
  channelUrl?: string;
  channelAvatar?: string;
  isShort?: boolean;
}

export interface SavedChannel {
  name: string;
  url?: string;
  avatar?: string;
  savedAt: number;
}

export interface SponsorSegment {
  category: string;
  segment: [number, number]; // [startSec, endSec]
}
