import type { PrismWorkspaceState } from '../types/prism';
import { createInitialWorkspaceState } from '../data/defaults';

const STORAGE_KEY = 'prism_client_workspace_v1';

export function loadWorkspaceState(): PrismWorkspaceState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialWorkspaceState();
    const parsed = JSON.parse(raw) as PrismWorkspaceState;
    if (!parsed || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
      return createInitialWorkspaceState();
    }
    const activeExists = parsed.profiles.some((p) => p.id === parsed.activeProfileId);
    return {
      ...createInitialWorkspaceState(),
      ...parsed,
      activeProfileId: activeExists ? parsed.activeProfileId : parsed.profiles[0].id,
    };
  } catch {
    return createInitialWorkspaceState();
  }
}

export function saveWorkspaceState(state: PrismWorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota exceeded or restricted storage; fail gracefully
  }
}

export function estimateStorageUsageBytes(): { totalBytes: number; keyCount: number } {
  try {
    let totalBytes = 0;
    let keyCount = 0;
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('prism_')) {
        const value = window.localStorage.getItem(key) || '';
        totalBytes += (key.length + value.length) * 2;
        keyCount++;
      }
    }
    return { totalBytes, keyCount };
  } catch {
    return { totalBytes: 0, keyCount: 0 };
  }
}

export function resetWorkspaceStorage(): PrismWorkspaceState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return createInitialWorkspaceState();
}
