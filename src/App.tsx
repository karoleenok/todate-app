import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { installSheetSwipe } from './sheetSwipe';
import { tgUser, tgDisplayName, tgStartParam } from './telegram';
import { parseParam, shareInvite } from './partner';
import Intro from './intro';
import Onboarding from './onboarding';
import { bindBackButton, onViewportChange, safeInsets } from './telegram';
import { Header, BottomNav, type NavKey, IconBell } from './ui';
import { weekInfo } from './links';
import { lazy, Suspense } from 'react';
import { applyAdmin, getFreeHints, loadAdmin, saveAdmin, type AdminState } from './store';
import { Auth, Invite, Accept, Home, IdeaDetail, HintForm, HintSent, HintView, MyHints, Favorites, Routes, RouteDetail, Events, Profile, Account, Paywall, Notes, LimitSheet } from './screens';

const Admin = lazy(() => import('./admin'));

export type RouteName =
  | 'auth' | 'invite' | 'accept' | 'home' | 'idea' | 'hint' | 'hint-sent' | 'hint-view' | 'hints'
  | 'favorites' | 'routes' | 'route' | 'events' | 'profile' | 'account' | 'paywall' | 'notes' | 'admin';

export interface Route { name: RouteName; id?: string }

export interface Hint { id: string; ideaId: string; from: string; to: string; date: string; status: 'отправлен' | 'услышан'; dir?: 'in'; secret?: string }

export interface Profile { name: string; email: string; partner?: string; avatar?: string;
  /** Данные из профиля Telegram */ tgId?: number; tgUsername?: string; tgLastName?: string;
  /** Имя поменяли вручную в «Аккаунте» — больше не подменяем его именем из Telegram */ nameEdited?: boolean; partnerStatus?: 'invited' | 'linked'; partnerName?: string; partnerTgId?: number; isAdmin?: boolean }

export interface AppCtx {
  go: (r: Route) => void;
  back: () => void;
  favorites: string[];
  toggleFavorite: (id: string) => void;
  hints: Hint[];
  markHeard: (id: string) => void;
  sendHint: (ideaId: string, from: string, to: string) => void;
  /** Шторка уведомлений (открывается из профиля) */
  openNotifications: () => void;
  /** Показать вводные экраны ещё раз (временная кнопка в профиле) */
  showIntro: () => void;
  /** Запустить подсказку-обучение на главной */
  startTour: () => void;
  /** Сколько непрочитанных уведомлений: новые входящие намёки */
  unread: number;
  /** Открыть форму намёка или, если бесплатные закончились, показать шторку с подпиской */
  startHint: (ideaId: string) => void;
  /** Сколько бесплатных намёков осталось (null — подписка, лимита нет) */
  freeLeft: number | null;
  subscribed: number;
  subscribe: (days: number) => void;
  profile: Profile;
  setProfile: (p: Profile) => void;
  registered: boolean;
  register: (name: string, email: string) => void;
  invitePartner: (email: string) => void;
  toast: (msg: string) => void;
  admin: AdminState;
  saveAdmin: (s: AdminState) => void;
}

/** Главные разделы: в шапке слева кнопка «Избранное». На всех остальных страницах — стрелка «назад» */
const TOP_LEVEL: RouteName[] = ['home', 'routes', 'events', 'profile'];

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch { return fallback; }
}

function routeFromHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [name, id] = h.split('/');
  const names: RouteName[] = ['auth', 'invite', 'accept', 'home', 'idea', 'hint', 'hint-sent', 'hint-view', 'hints', 'favorites', 'routes', 'route', 'events', 'profile', 'account', 'paywall', 'notes', 'admin'];
  if (names.includes(name as RouteName)) return { name: name as RouteName, id };
  return { name: 'home' };
}

/** Широкий экран (ПК): админку показываем на всю страницу, а не в телефонной колонке */
function useWide(min = 900) {
  const q = `(min-width: ${min}px)`;
  const [wide, setWide] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const h = () => setWide(m.matches);
    m.addEventListener('change', h);
    return () => m.removeEventListener('change', h);
  }, [q]);
  return wide;
}

export default function App() {
  const wide = useWide();
  const [route, setRoute] = useState<Route>(() => routeFromHash());
  const historyRef = useRef<Route[]>([]);
  const [favorites, setFavorites] = useState<string[]>(() => load('td_favs', ['ciao-kaiju', 'geocaching']));
  const [hints, setHints] = useState<Hint[]>(() =>
    load('td_hints', [
      { id: 'h-in1', ideaId: 'ciao-kaiju', from: 'Матвей', to: 'Каролина', dir: 'in', date: '16.11.2026', status: 'отправлен', secret: 'Демо-сюрприз из админки: после ужина я приготовил для тебя маленький подарок, он лежит у меня в рюкзаке.' },
      { id: 'h1', ideaId: 'naedine', from: 'Каролина', to: 'matvey@example.com', date: '10.11.2026', status: 'услышан' },
      { id: 'h2', ideaId: 'ciao-kaiju', from: 'Каролина', to: 'matvey@example.com', date: '15.11.2026', status: 'отправлен' },
    ]),
  );
  const [admin, setAdmin] = useState<AdminState>(() => { const a = loadAdmin(); applyAdmin(a); return a; });
  const [freeUsed, setFreeUsed] = useState<number>(() => load('td_free_used', 0));
  const [limitOpen, setLimitOpen] = useState(false);
  const [subscribed, setSubscribed] = useState<number>(() => load('td_sub', 0));
  const [profile, setProfile] = useState<Profile>(() => {
    const stored = load<Profile | null>('td_profile', null);
    const tu = tgUser();
    // Вне Telegram — демо-профиль, как раньше
    if (!tu) return { avatar: './avatar.webp', ...(stored ?? { name: 'Каролина', email: 'karolina@example.com' }) };
    // В Telegram имя, @username и фото берём из профиля ТГ. Демо-данные не подставляем.
    const sameUser = stored?.tgId === tu.id;
    const base: Profile = sameUser && stored ? stored : { name: '', email: '' };
    return {
      ...base,
      name: base.nameEdited && base.name ? base.name : tgDisplayName(tu),
      tgId: tu.id, tgUsername: tu.username, tgLastName: tu.last_name,
      avatar: tu.photo_url || (base.avatar && base.avatar !== './avatar.webp' ? base.avatar : undefined),
    };
  });
  // Фото из Telegram может не загрузиться (приватность, старый клиент) — тогда показываем первую букву имени
  useEffect(() => {
    if (!profile.avatar || profile.avatar === './avatar.webp') return;
    const img = new Image();
    img.onerror = () => setProfile((p) => ({ ...p, avatar: undefined }));
    img.src = profile.avatar;
  }, [profile.avatar]);
  const [registered, setRegistered] = useState<boolean>(() => load('td_registered', false));
  // Первый запуск: вводные экраны, затем короткая подсказка на главной
  const [introDone, setIntroDone] = useState<boolean>(() => load('td_intro_done', false));
  const [tourOn, setTourOn] = useState(false);
  const finishIntro = (invite = false) => {
    setIntroDone(true);
    try { localStorage.setItem('td_intro_done', 'true'); } catch { /* ignore */ }
    if (invite) {
      // сразу открываем выбор чата в Telegram; вне Telegram — экран приглашения с подсказкой
      if (shareInvite(profile)) { setProfile((p) => ({ ...p, partnerStatus: 'invited' })); go({ name: 'home' }); }
      else go({ name: 'invite' });
      return;
    }
    go({ name: 'home' });
    setTourOn(true);
  };
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const wk = useMemo(() => weekInfo(), []);
  const [weekOpen, setWeekOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Первый заход за неделю: напоминаем, что карточки обновляются раз в неделю
  useEffect(() => {
    if (route.name !== 'home') return;
    let seen = '';
    try { seen = localStorage.getItem('td_week_seen') ?? ''; } catch { /* ignore */ }
    if (seen === wk.key) return;
    const t = window.setTimeout(() => setWeekOpen(true), 500);
    return () => window.clearTimeout(t);
  }, [route.name, wk.key]);
  const closeWeek = () => { setWeekOpen(false); try { localStorage.setItem('td_week_seen', wk.key); } catch { /* ignore */ } };

  useEffect(() => { localStorage.setItem('td_favs', JSON.stringify(favorites)); }, [favorites]);
  useEffect(() => { localStorage.setItem('td_hints', JSON.stringify(hints)); }, [hints]);
  useEffect(() => { localStorage.setItem('td_free_used', JSON.stringify(freeUsed)); }, [freeUsed]);
  useEffect(() => { localStorage.setItem('td_sub', JSON.stringify(subscribed)); }, [subscribed]);
  useEffect(() => { localStorage.setItem('td_profile', JSON.stringify(profile)); }, [profile]);
  useEffect(() => { localStorage.setItem('td_registered', JSON.stringify(registered)); }, [registered]);

  // Все модальные шторки можно смахнуть вниз
  useEffect(() => installSheetSwipe(), []);

  // Масштабируем холст 390×844 под реальный экран.
  // Высоту берём из screen.height — она стабильна и не зависит от панелей мобильного браузера,
  // иначе Safari с тулбаром уменьшает innerHeight и весь макет «схлопывается» с серыми полями.
  useEffect(() => {
    const apply = () => {
      const h = Math.max(window.innerHeight, window.screen?.height || 0);
      const s = Math.min(window.innerWidth / 390, h / 844);
      const phone = document.querySelector('.phone') as HTMLElement | null;
      if (phone) {
        phone.style.zoom = String(s);
        phone.style.setProperty('--zoom', String(s));
        // Видимая высота в единицах канваса — чтобы шторки экранов ровно доходили до низа без серых полей
        phone.style.setProperty('--canvas-h', `${window.innerHeight / s}px`);
        // Отступы Telegram (кнопки «закрыть/меню» в полноэкранном режиме) тоже переводим в единицы канваса
        const ins = safeInsets();
        phone.style.setProperty('--safe-top', `${ins.top / s}px`);
        phone.style.setProperty('--safe-bottom', `${ins.bottom / s}px`);
      }
    };
    apply();
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    const off = onViewportChange(apply);
    return () => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
      off();
    };
  }, []);

  const go = useCallback((r: Route) => {
    setRoute((cur) => { historyRef.current = [...historyRef.current, cur]; return r; });
    window.location.hash = `/${r.name}${r.id ? `/${r.id}` : ''}`;
    window.scrollTo({ top: 0 });
  }, []);
  const back = useCallback(() => {
    const prev = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    const r = prev ?? { name: 'home' as RouteName };
    setRoute(r);
    // адрес тоже возвращаем, иначе при перезапуске откроется страница, с которой ушли
    window.history.replaceState(null, '', `#/${r.name}${r.id ? `/${r.id}` : ''}`);
    window.scrollTo({ top: 0 });
  }, []);

  // Ссылка партнёра при запуске: приглашение (i…) открывает экран принятия, ответ (l…) подключает пару у пригласившего.
  // Каждую ссылку обрабатываем один раз на устройстве.
  useEffect(() => {
    const sp = tgStartParam();
    const pp = parseParam(sp);
    if (!pp) return;
    let done = '';
    try { done = localStorage.getItem('td_sp_done') ?? ''; } catch { /* ignore */ }
    if (done === sp) return;
    try { localStorage.setItem('td_sp_done', sp); } catch { /* ignore */ }
    if (pp.id === profile.tgId) return; // открыли свою же ссылку
    if (pp.kind === 'invite') {
      if (profile.partnerStatus === 'linked' && profile.partnerTgId === pp.id) return;
      go({ name: 'accept', id: sp });
    } else {
      setProfile((p) => ({ ...p, partnerStatus: 'linked', partnerName: pp.name, partnerTgId: pp.id }));
      toast(`${pp.name} принял(а) приглашение — вы в паре`);
      go({ name: 'profile' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Родная кнопка «Назад» в Telegram: свайп вниз отключён, поэтому возвращаться нужно чем-то заметным
  useEffect(() => bindBackButton(route.name !== 'home' && !(route.name === 'admin' && wide), back), [route.name, back, wide]);

  const toast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const ctx: AppCtx = useMemo(() => ({
    go, back,
    favorites,
    toggleFavorite: (id) => setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])),
    hints,
    markHeard: (id) => setHints((hs) => hs.map((h) => (h.id === id ? { ...h, status: 'услышан' } : h))),
    sendHint: (ideaId, from, to) => {
      if (subscribed <= 0) setFreeUsed((n) => n + 1);
      setHints((hs) => [
        { id: `h${Date.now()}`, ideaId, from, to, date: new Date().toLocaleDateString('ru-RU'), status: 'отправлен' },
        ...hs,
      ]);
    },
    freeLeft: subscribed > 0 ? null : Math.max(0, getFreeHints() - freeUsed),
    startHint: (ideaId) => {
      if (subscribed > 0 || freeUsed < getFreeHints()) go({ name: 'hint', id: ideaId });
      else setLimitOpen(true);
    },
    subscribed,
    subscribe: (days) => setSubscribed(days),
    profile, setProfile,
    registered,
    register: (name, email) => { setProfile((p) => ({ ...p, name, email, nameEdited: p.tgId ? name !== tgDisplayName(tgUser() ?? { id: 0, first_name: '' }) : p.nameEdited })); setRegistered(true); },
    invitePartner: (email) => setProfile((p) => ({ ...p, partner: email })),
    toast,
    openNotifications: () => setNotifOpen(true),
    showIntro: () => { setTourOn(false); setIntroDone(false); try { localStorage.removeItem('td_intro_done'); } catch { /* ignore */ } },
    startTour: () => { go({ name: 'home' }); setTourOn(true); },
    unread: hints.filter((h) => h.dir === 'in' && h.status === 'отправлен').length,
    admin,
    saveAdmin: (next) => { if (!saveAdmin(next)) toast('Не хватило места в браузере: уберите лишнюю картинку'); applyAdmin(next); setAdmin(next); },
  }), [go, back, favorites, hints, subscribed, freeUsed, profile, registered, toast, admin]);

  // Внизу: Главная, Маршруты, Заметки, Афиша и профиль. Избранное и поиск — в шапке, уведомления и намёки — в профиле
  const navActive: NavKey =
    route.name === 'home' || route.name === 'idea' || route.name === 'hint' || route.name === 'hint-sent' ? 'home'
    : route.name === 'routes' || route.name === 'route' ? 'routes'
    : route.name === 'notes' ? 'none'
    : route.name === 'events' ? 'events'
    : route.name === 'favorites' ? 'none'
    : 'profile';

  const deskAdmin = route.name === 'admin' && !!profile.isAdmin && wide;
  const showNav = route.name !== 'auth' && route.name !== 'invite' && route.name !== 'accept' && !deskAdmin;
  const goNav = (k: NavKey) =>
    k === 'home' ? go({ name: 'home' })
    : k === 'routes' ? go({ name: 'routes' })
    : k === 'events' ? go({ name: 'events' })
    : k === 'notes' ? go({ name: 'notes' })
    : go({ name: 'profile' });

  return (
    <div className="stage">
    <div className="phone">
      {route.name !== 'auth' && route.name !== 'invite' && route.name !== 'accept' && !deskAdmin && <Header mini={route.name === 'routes' || route.name === 'route'} favActive={route.name === 'favorites'} onFavorites={() => go({ name: 'favorites' })} onBack={TOP_LEVEL.includes(route.name) ? undefined : back} onSearch={() => setSearchOpen(true)} />}

      {route.name === 'auth' && <Auth ctx={ctx} />}
      {route.name === 'invite' && <Invite ctx={ctx} />}
      {route.name === 'accept' && <Accept ctx={ctx} param={route.id} />}
      {route.name === 'home' && <Home ctx={ctx} />}
      {route.name === 'idea' && <IdeaDetail ctx={ctx} id={route.id!} />}
      {route.name === 'hint' && <HintForm ctx={ctx} id={route.id!} />}
      {route.name === 'hint-sent' && <HintSent ctx={ctx} id={route.id!} />}
      {route.name === 'hint-view' && <HintView ctx={ctx} id={route.id!} />}
      {route.name === 'hints' && <MyHints ctx={ctx} id={route.id} />}
      {route.name === 'favorites' && <Favorites ctx={ctx} />}
      {route.name === 'routes' && <Routes ctx={ctx} />}
      {route.name === 'route' && <RouteDetail ctx={ctx} id={route.id!} />}
      {route.name === 'events' && <Events ctx={ctx} id={route.id} />}
      {route.name === 'profile' && <Profile ctx={ctx} />}
      {route.name === 'account' && <Account ctx={ctx} />}
      {route.name === 'paywall' && <Paywall ctx={ctx} />}
      {route.name === 'notes' && <Notes ctx={ctx} />}
      {route.name === 'admin' && !profile.isAdmin && <Profile ctx={ctx} />}
      {route.name === 'admin' && profile.isAdmin && !wide && <Suspense fallback={<div className="screen" />}><Admin ctx={ctx} id={route.id} /></Suspense>}

      {showNav && (
        <>
          <div className="fade-bottom" />
          <BottomNav active={navActive} go={goNav} initial={profile.name.charAt(0).toUpperCase()} avatar={profile.avatar} unread={ctx.unread} />
        </>
      )}

      {/* Уведомления */}
      {notifOpen && (
        <div className="modal-backdrop" onClick={() => setNotifOpen(false)} role="dialog" aria-modal="true">
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="h3" style={{ margin: '0 0 16px' }}>Уведомления</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {hints.find((h) => h.dir === 'in' && h.status === 'отправлен') && (
                <button
                  className="plate notif" style={{ border: 'none', textAlign: 'left', width: '100%', cursor: 'pointer', boxShadow: 'inset 0 0 0 2px var(--primary)' }}
                  onClick={() => { const h = hints.find((x) => x.dir === 'in' && x.status === 'отправлен'); setNotifOpen(false); if (h) go({ name: 'hint-view', id: h.id }); }}
                >
                  <span style={{ color: 'var(--primary)' }}><IconBell /></span>
                  <div style={{ fontSize: 13, lineHeight: '17px' }}>
                    <b>{hints.find((x) => x.dir === 'in' && x.status === 'отправлен')!.from} намекает на свидание.</b> Откройте, чтобы увидеть идею и секрет.
                    <div style={{ fontSize: 10, color: 'var(--text-2)', marginTop: 4 }}>{hints.find((x) => x.dir === 'in' && x.status === 'отправлен')!.date}</div>
                  </div>
                </button>
              )}
              <div className="plate notif">
                <span style={{ color: 'var(--primary)' }}><IconBell /></span>
                <div style={{ fontSize: 13, lineHeight: '17px' }}>
                  <b>Обновление недели:</b> новые карточки в категориях «Еда» и «Релакс», новый маршрут по Коломне.
                  <div style={{ fontSize: 10, color: 'var(--text-2)', marginTop: 4 }}>07.11.2026</div>
                </div>
              </div>
              <div className="plate notif">
                <span style={{ color: 'var(--primary)' }}><IconBell /></span>
                <div style={{ fontSize: 13, lineHeight: '17px' }}>
                  <b>Ваш намёк услышан!</b> Партнёр открыл письмо про фотосессию в «наедине».
                  <div style={{ fontSize: 10, color: 'var(--text-2)', marginTop: 4 }}>20.10.2026</div>
                </div>
              </div>
            </div>
            <button className="btn-ghost" style={{ width: '100%', marginTop: 16 }} onClick={() => setNotifOpen(false)}>Закрыть</button>
          </div>
        </div>
      )}

      {/* Карточки недели */}
      {weekOpen && introDone && !tourOn && (
        <div className="modal-backdrop" onClick={closeWeek} role="dialog" aria-modal="true" aria-label="Карточки на неделю">
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="h3" style={{ margin: '0 0 8px' }}>Карточки на неделю</div>
            <p style={{ fontSize: 13, lineHeight: '17px', margin: 0 }}>
              Здесь четыре идеи на {wk.label}. Смахните карточку влево или вправо, чтобы увидеть следующую, или нажмите на неё, чтобы открыть подробности. Новые карточки откроем {wk.nextLabel}.
            </p>
            <button className="btn-primary" style={{ width: '100%', marginTop: 18 }} onClick={closeWeek}>Понятно</button>
          </div>
        </div>
      )}

      {/* Бесплатные намёки закончились */}
      {limitOpen && (
        <LimitSheet
          ctx={ctx}
          onClose={() => setLimitOpen(false)}
          onReset={() => { setFreeUsed(0); setLimitOpen(false); toast('Демо: бесплатные намёки вернулись'); }}
        />
      )}

      {/* Знакомство с приложением при первом запуске */}
      {!introDone && !deskAdmin && route.name !== 'admin' && route.name !== 'accept' && route.name !== 'hint-view' && (
        <Intro ctx={ctx} onDone={() => finishIntro(false)} onInvite={() => finishIntro(true)} />
      )}
      {introDone && tourOn && <Onboarding ctx={ctx} route={route} onClose={() => setTourOn(false)} />}

      {/* Поиск */}
      {searchOpen && <SearchModal onClose={() => setSearchOpen(false)} ctx={ctx} />}

      {/* Быстрый вход в события из профиля-меню нет; добавим скрытый доступ: долгое нажатие на логотип не нужно. */}
      {toastMsg && <div className="toast" role="status"><span className="toast-ic" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 10.5 3.2 3.2L15 6.8" /></svg></span><span className="toast-text">{toastMsg}</span></div>}
    </div>
    {deskAdmin && (
      <div className="adm-overlay">
        <Suspense fallback={null}><Admin ctx={ctx} id={route.id} desktop /></Suspense>
        {toastMsg && <div className="toast" role="status"><span className="toast-ic" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 10.5 3.2 3.2L15 6.8" /></svg></span><span className="toast-text">{toastMsg}</span></div>}
      </div>
    )}
    </div>
  );
}

import { useState as useStateS } from 'react';
import { EVENTS, IDEAS, NOTES, ROUTES, categoryLabel } from './data';
import { IdeaTile } from './ui';

/* Глобальный поиск: карточки, маршруты, афиша и заметки на полях */
const norm = (v: string) => v.toLowerCase().replace(/ё/g, 'е');
function SearchModal({ onClose, ctx }: { onClose: () => void; ctx: AppCtx }) {
  const [q, setQ] = useStateS('');
  // iOS при открытии клавиатуры сдвигает страницу; при закрытии поиска убираем фокус и возвращаем всё на место
  useEffect(() => {
    const y = window.scrollY;
    return () => {
      (document.activeElement as HTMLElement | null)?.blur?.();
      window.scrollTo(0, y);
      document.documentElement.scrollLeft = 0; document.body.scrollLeft = 0;
    };
  }, []);
  const t = norm(q.trim());
  const hit = (...xs: (string | undefined)[]) => !t || xs.some((x) => x && norm(x).includes(t));
  const ideas = IDEAS.filter((i) => hit(i.title, i.description, categoryLabel(i.category), i.place, i.metro));
  const routes = ROUTES.filter((r) => hit(r.title, r.short, r.description, r.district, ...r.tags, ...r.points.map((p) => p.title)));
  const events = EVENTS.filter((e) => hit(e.title, e.place, e.description, e.category));
  const notes = NOTES.filter((n) => hit(n.author, n.text));
  const total = ideas.length + routes.length + events.length + notes.length;
  const open = (fn: () => void) => { onClose(); fn(); };
  const head = (title: string, n: number) => <div className="search-head">{title} <span>{n}</span></div>;
  const rowBtn = (key: string, title: string, sub: string, onClick: () => void) => (
    <button key={key} className="plate search-row" onClick={onClick}>
      <span className="search-row-title">{title}</span>
      <span className="search-row-sub">{sub}</span>
    </button>
  );
  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Поиск">
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()} style={{ minHeight: '60%' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div className="h3" style={{ margin: 0 }}>Поиск</div>
          <button className="sheet-x" onClick={onClose} aria-label="Закрыть поиск">×</button>
        </div>
        <input className="input" type="search" autoFocus placeholder="Идеи, маршруты, афиша, заметки" value={q} onChange={(e) => setQ(e.target.value)} />
        {total === 0 && <div style={{ fontSize: 13, color: 'var(--text-2)', padding: '16px 0 4px' }}>Ничего не нашлось. Попробуйте «пицца», «Петроградка» или «концерт».</div>}
        {ideas.length > 0 && (<>
          {head('Карточки', ideas.length)}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            {ideas.map((i) => <IdeaTile key={i.id} idea={i} onClick={() => open(() => ctx.go({ name: 'idea', id: i.id }))} />)}
          </div>
        </>)}
        {routes.length > 0 && (<>
          {head('Маршруты', routes.length)}
          <div className="search-list">{routes.map((r) => rowBtn(r.id, r.title, `${r.district} · ${r.duration}`, () => open(() => ctx.go({ name: 'route', id: r.id }))))}</div>
        </>)}
        {events.length > 0 && (<>
          {head('Афиша', events.length)}
          <div className="search-list">{events.map((e) => rowBtn(e.id, e.title, `${e.place} · ${e.time}`, () => open(() => ctx.go({ name: 'events', id: e.id }))))}</div>
        </>)}
        {notes.length > 0 && (<>
          {head('Заметки на полях', notes.length)}
          <div className="search-list">{notes.map((n) => rowBtn(n.id, n.author, n.text, () => open(() => ctx.go({ name: 'notes' }))))}</div>
        </>)}
        <button className="btn-ghost" style={{ width: '100%', marginTop: 16 }} onClick={onClose}>Закрыть</button>
      </div>
    </div>
  );
}
