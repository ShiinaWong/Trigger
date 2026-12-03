import type { SessionInfo, Vendor } from '../types.js';

export interface TranscriptEntry {
  role: 'user' | 'assistant' | 'other';
  text: string;
  ts?: number;
}

export interface VendorAdapter {
  vendor: Vendor;
  /** list sessions discoverable on disk, best-effort */
  listSessions(): Promise<SessionInfo[]>;
  /** read transcript tail for observation; null if unreadable */
  readTranscript?(path: string): Promise<TranscriptEntry[]>;
  /** headless spawn support */
  headless?: {
    /** resolve the CLI binary path, null if not found */
    resolveBinary(): Promise<string | null>;
  };
}
