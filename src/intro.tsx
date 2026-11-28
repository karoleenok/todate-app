/* Вводные экраны при первом запуске: что это за приложение и как им пользоваться.
   Иллюстрации собраны из настоящих элементов интерфейса (карточки колоды, плашка намёка, стикеры, фото мест),
   поэтому всегда в стиле приложения и обновляются вместе с ним. */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { AppCtx } from './App';
import { IDEAS, placeSrc, type Idea } from './data';
import { CARD_RATIO, CardFace, cardCls } from './screens';
import { IconHeart, IconLock, Logo, catClass } from './ui';

const pick = (cat: Idea['category'], n = 0) => IDEAS.filter((i) => i.category === cat)[n] ?? IDEAS[0];

/** Карточка колоды для иллюстрации: ширина w, поворот и сдвиг от центра сцены */
function ArtCard({ idea, w, x, y, rot, z = 1, under = false }: { idea: Idea; w: number; x: number; y: number; rot: number; z?: number; under?: boolean }) {
  const h = Math.round(w / CARD_RATIO);
  return (
    <div
      className={under ? `deck-card ${catClass(idea.category)} card-under` : cardCls(idea)}
      style={{ position: 'absolute', width: w, height: h, left: '50%', top: '50%', marginLeft: -w / 2 + x, marginTop: -h / 2 + y, transform: `rotate(${rot}deg)`, zIndex: z }}
    >
      {!under && <CardFace idea={idea} w={w} inset={w < 200 ? 12 : 18} />}
    </div>
  );
}

/* 1. Веер из трёх карточек разных категорий */
const ArtFan = () => (
  <>
    <ArtCard idea={pick('отдых')} w={190} x={-92} y={22} rot={-14} />
    <ArtCard idea={pick('релакс')} w={190} x={92} y={22} rot={14} />
    <ArtCard idea={pick('еда')} w={210} x={0} y={0} rot={-2} z={2} />
  </>
);

/* 2. Колода: верхняя карточка улетает вправо, рядом сердечко и плашка «новые по понедельникам» */
const ArtWeekly = () => (
  <>
    <ArtCard idea={pick('дома')} w={200} x={-30} y={18} rot={-6} under />
    <ArtCard idea={pick('дома')} w={200} x={-22} y={10} rot={-3} />
    <ArtCard idea={pick('еда', 1)} w={200} x={88} y={-14} rot={16} z={2} />
    <div className="intro-heart" style={{ left: 40, top: 300 }}><IconHeart filled /></div>
    <div className="intro-pill" style={{ right: 26, top: 362 }}>Новые карточки · пн</div>
  </>
);

/* 3. Намёк: мини-версия экрана «Тебе намекнули!» с секретом */
const ArtHint = () => {
  const idea = pick('еда');
  return (
    <>
      <div className="intro-hint">
        <div className="intro-hint-title">Тебе намекнули!</div>
        <div className="intro-hint-plate">
          <div className="intro-hint-idea">{idea.title}</div>
          <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
            <span className="intro-param">{idea.duration}</span>
            <span className="intro-param">{idea.price}</span>
          </div>
          <div style={{ position: 'relative', height: 120, marginTop: 6 }}>
            <ArtCard idea={idea} w={120} x={-6} y={34} rot={-6} />
          </div>
        </div>
      </div>
      <div className="intro-secret">
        <span style={{ color: 'var(--primary)' }}><IconLock /></span>
        <div><b>Секретное задание</b><br />видит только партнёр</div>
      </div>
      <div className="intro-cta">Намекнуть о свидании</div>
    </>
  );
};

/* 4. Город: карта со стартовыми точками, событие афиши и стикер заметки */
const ArtCity = () => (
  <>
    <div className="intro-map">
      <svg viewBox="0 0 300 250" preserveAspectRatio="none" aria-hidden="true">
        <path d="M-10 70 C 60 40, 110 110, 170 80 S 270 30, 320 60 L 320 95 C 260 75, 230 120, 170 120 S 70 85, -10 110 Z" fill="#C9D9EE" />
        <path d="M120 250 C 130 200, 160 170, 150 120" stroke="#C9D9EE" strokeWidth="14" fill="none" />
        <path d="M0 160 H300 M0 205 H300 M60 0 V250 M230 0 V250 M20 30 L280 230" stroke="#fff" strokeWidth="5" fill="none" />
        <circle cx="250" cy="185" r="22" fill="#DCE7D8" />
      </svg>
      {[['schastye-1', 70, 140], ['street', 190, 150], ['interior', 120, 200], ['bridge', 230, 60]].map(([n, x, y]) => (
        <div key={n as string} className="map-pin photo route-pin intro-pin" style={{ left: x as number, top: y as number, backgroundImage: `url('${placeSrc(n as string)}')` }} />
      ))}
    </div>
    <div className="intro-event">
      <img src={placeSrc('table')} alt="" />
      <div className="intro-event-t">Афиша недели</div>
    </div>
    <div className="sticker t0 intro-note">
      <div className="sticker-author">Заметки на полях</div>
      <div className="sticker-text">Друзья, места и идеи от других пар</div>
    </div>
  </>
);

/* 5. Пара: вы и партнёр, между вами сердечко */
const ArtPair = ({ ctx }: { ctx: AppCtx }) => (
  <>
    <ArtCard idea={pick('релакс')} w={150} x={0} y={-60} rot={-8} under />
    <ArtCard idea={pick('еда')} w={150} x={0} y={-66} rot={4} />
    <div className="intro-pair">
      <div className="intro-ava">
        {ctx.profile.avatar ? <img src={ctx.profile.avatar} alt="" /> : <span>{(ctx.profile.name || 'Я').charAt(0).toUpperCase()}</span>}
      </div>
      <div className="intro-pair-heart"><IconHeart filled /></div>
      <div className="intro-ava empty"><span>?</span></div>
    </div>
  </>
);

interface Slide { key: string; title: string; text: string; art: (ctx: AppCtx) => ReactElement }
const SLIDES: Slide[] = [
  { key: 'deck', title: 'Хватит спорить, куда пойти', text: 'To Date — колода идей для свиданий в Петербурге. Еда, прогулки, вечера дома и места, где вы ещё не были.', art: () => <ArtFan /> },
  { key: 'weekly', title: 'Каждый понедельник — новые идеи', text: 'Листайте карточки и сохраняйте понравившиеся сердечком. Открытые карточки остаются с вами.', art: () => <ArtWeekly /> },
  { key: 'hint', title: 'Намекни о свидании', text: 'Выберите идею — партнёру придёт намёк. Добавьте секретное задание: его увидит только он. Первые намёки бесплатные.', art: () => <ArtHint /> },
  { key: 'city', title: 'Город для двоих', text: 'Готовые маршруты по районам, афиша недели и заметки на полях — всё, чтобы выбраться из дома.', art: () => <ArtCity /> },
  { key: 'pair', title: 'Позовите половинку', text: 'Намёки и сюрпризы работают, когда вы вдвоём. Пригласите партнёра в Telegram — это займёт полминуты.', art: (ctx) => <ArtPair ctx={ctx} /> },
];

export default function Intro({ ctx, onDone, onInvite }: { ctx: AppCtx; onDone: () => void; onInvite: () => void }) {
  const [i, setI] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const last = i === SLIDES.length - 1;
  // Иллюстрация нарисована на сцене 390×420; если места по высоте меньше — уменьшаем её целиком
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => {
      const art = track.current?.querySelector('.intro-art') as HTMLElement | null;
      if (art) setScale(Math.min(1, Math.max(0.6, (art.clientHeight - 8) / 420)));
    };
    fit();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    const art = track.current?.querySelector('.intro-art');
    if (ro && art) ro.observe(art);
    return () => ro?.disconnect();
  }, []);
  const goTo = (n: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: el.clientWidth * n, behavior: 'smooth' });
  };
  const onScroll = () => {
    const el = track.current;
    if (el) setI(Math.round(el.scrollLeft / el.clientWidth));
  };
  return (
    <div className="intro" role="dialog" aria-modal="true" aria-label="Знакомство с To Date">
      <div className="intro-top">
        <Logo />
        {!last && <button className="intro-skip" onClick={onDone}>Пропустить</button>}
      </div>
      <div className="intro-track" ref={track} onScroll={onScroll} data-no-sheet-swipe>
        {SLIDES.map((s) => (
          <section key={s.key} className="intro-slide" aria-label={s.title}>
            <div className="intro-art" aria-hidden="true"><div className="intro-stage" style={{ transform: `scale(${scale})` }}>{s.art(ctx)}</div></div>
            <div className="intro-sheet">
              <h2 className="h1 intro-title">{s.title}</h2>
              <p className="intro-text">{s.text}</p>
            </div>
          </section>
        ))}
      </div>
      <div className="intro-bottom">
        <div className="intro-dots" role="tablist" aria-label="Экраны">
          {SLIDES.map((s, n) => (
            <button key={s.key} role="tab" aria-selected={n === i} aria-label={`Экран ${n + 1}`} className={n === i ? 'on' : ''} onClick={() => goTo(n)} />
          ))}
        </div>
        {last ? (
          <div className="intro-actions">
            <button className="btn-primary" onClick={onInvite}>Пригласить в Telegram</button>
            <button className="btn-ghost" onClick={onDone}>Позже</button>
          </div>
        ) : (
          <button className="btn-primary intro-next" onClick={() => goTo(i + 1)}>Дальше</button>
        )}
      </div>
    </div>
  );
}
