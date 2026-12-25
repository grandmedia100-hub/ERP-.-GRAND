import apiService from '../services/api.ts';

const CREATORS_STORAGE_KEY = 'docCreatorsMap_v1';
const CREATORS_KV_KEY = 'docCreatorsMap';

export function getCurrentUserStamp(): { userId: string; userName: string } {
  try {
    const raw = localStorage.getItem('currentUser');
    if (raw) {
      const u = JSON.parse(raw);
      return {
        userId: String(u?.id || ''),
        userName: String(u?.fullName || u?.username || 'مستخدم'),
      };
    }
  } catch {}
  return { userId: '', userName: 'مستخدم' };
}

function readCreatorsMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CREATORS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {}
  return {};
}

export function recordDocumentCreator(docId: string, explicitName?: string): string {
  const cleanId = (docId || '').trim();
  const userName = (explicitName || getCurrentUserStamp().userName).trim();
  if (!cleanId || !userName) return userName;

  const map = readCreatorsMap();
  map[cleanId] = userName;
  try {
    localStorage.setItem(CREATORS_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new CustomEvent('erp:doc-creators-updated'));
  } catch {}

  apiService.request('/api/kv/' + CREATORS_KV_KEY, {
    method: 'POST',
    body: JSON.stringify(map),
  }).catch(() => {});

  return userName;
}

export function getDocumentCreator(docId?: string, inlineCreator?: string): string {
  if (inlineCreator && inlineCreator.trim()) return inlineCreator.trim();
  if (!docId) return '';
  const map = readCreatorsMap();
  return map[docId] || '';
}

export function syncDocCreatorsFromCloud(): void {
  apiService.request('/api/kv/' + CREATORS_KV_KEY).then((cloudMap: any) => {
    if (cloudMap && typeof cloudMap === 'object' && !Array.isArray(cloudMap)) {
      const localMap = readCreatorsMap();
      const merged = { ...cloudMap, ...localMap };
      try {
        localStorage.setItem(CREATORS_STORAGE_KEY, JSON.stringify(merged));
        window.dispatchEvent(new CustomEvent('erp:doc-creators-updated'));
      } catch {}
    }
  }).catch(() => {});
}
