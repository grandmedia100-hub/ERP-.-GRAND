import { useEffect, useState } from 'react';
import apiService from '../services/api.ts';
import type { LogEntry } from '../types.ts';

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

/**
 * Extracts document creators from existing Audit Log entries so historical
 * invoices, quotations, and orders also display their creator user name.
 */
export function backfillCreatorsFromLogs(logs: LogEntry[]): void {
  if (!Array.isArray(logs) || logs.length === 0) return;
  const map = readCreatorsMap();
  let changed = false;
  const idRegex = /\b((?:INV|RET-SAL|PUR|RET-PUR|QT|MFG|PLN|BOM|PR|PO|JO)-\d{2,}(?:-\d+)*(?:-V\d+)?)\b/i;

  for (const log of logs) {
    const userName = (log?.userName || '').trim();
    if (!userName) continue;
    const text = `${log.action || ''} ${log.details || ''}`;
    const match = text.match(idRegex);
    if (match && match[1] && !map[match[1]]) {
      map[match[1]] = userName;
      changed = true;
    }
  }

  if (changed) {
    try {
      localStorage.setItem(CREATORS_STORAGE_KEY, JSON.stringify(map));
      window.dispatchEvent(new CustomEvent('erp:doc-creators-updated'));
    } catch {}
  }
}

export function useDocCreatorsVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const onUpdate = () => setVersion((v) => v + 1);
    window.addEventListener('erp:doc-creators-updated', onUpdate);
    return () => window.removeEventListener('erp:doc-creators-updated', onUpdate);
  }, []);
  return version;
}
