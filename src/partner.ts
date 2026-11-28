/* Подключение партнёра без сервера — через ссылки, которые открывают мини-приложение.
   1) Вы шлёте приглашение: t.me/<бот>?startapp=i<ваш Telegram ID>_<имя>
   2) Партнёр открывает его, принимает — у него пара подключена сразу
   3) Партнёр шлёт вам ответную ссылку: …?startapp=l<его ID>_<имя> — вы открываете, и пара подключается у вас.
   Когда появится сервер, ссылки останутся теми же, а подтверждение будет приходить автоматически. */
import type { Profile } from './App';
import { appLink, botReady, openExternal, telegramShare } from './links';

const MAX = 64;

// имя в base64url (UTF-8), обрезаем по символам, чтобы параметр влез в 64 знака
function enc(name: string, room: number): string {
  const chars = [...name.trim()];
  for (let n = chars.length; n > 0; n--) {
    const bytes = new TextEncoder().encode(chars.slice(0, n).join(''));
    const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    if (b64.length <= room) return b64;
  }
  return '';
}
function dec(b64: string): string {
  try {
    const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(s, (c) => c.charCodeAt(0))).trim();
  } catch { return ''; }
}

export interface PartnerParam { kind: 'invite' | 'reply'; id: number; name: string }

export function makeParam(kind: 'invite' | 'reply', id: number, name: string): string {
  const head = `${kind === 'invite' ? 'i' : 'l'}${id}_`;
  return head + enc(name || 'Партнёр', MAX - head.length);
}

export function parseParam(p: string): PartnerParam | null {
  const m = /^([il])(\d{1,15})_([A-Za-z0-9_-]*)$/.exec(p || '');
  if (!m) return null;
  return { kind: m[1] === 'i' ? 'invite' : 'reply', id: Number(m[2]), name: dec(m[3]) || 'Партнёр' };
}

function share(param: string, text: string): boolean {
  const url = appLink(param);
  if (!botReady || !url) return false;
  openExternal(telegramShare(url, text));
  return true;
}

/** Отправить приглашение в Telegram: выбор чата откроет сам Telegram */
export function shareInvite(p: Profile): boolean {
  if (!p.tgId) return false;
  return share(makeParam('invite', p.tgId, p.name),
    `Привет! Я собираю идеи для свиданий в To Date. Открой ссылку и прими приглашение — будем видеть общие идеи и слать друг другу намёки с сюрпризами.`);
}

/** Ответная ссылка пригласившему: открыв её, он тоже увидит, что вы в паре */
export function shareReply(p: Profile, inviterName: string): boolean {
  if (!p.tgId) return false;
  return share(makeParam('reply', p.tgId, p.name),
    `${inviterName}, я принял(а) приглашение в To Date! Открой ссылку, чтобы мы стали парой и у тебя.`);
}
