/* Смахивание модальных шторок вниз — для всех .modal-sheet внутри .modal-backdrop и окон с data-swipe-sheet.
   Тянуть можно, когда содержимое шторки прокручено до верха. Отпустили ниже порога или
   быстрым движением — шторка уезжает и закрывается так же, как по тапу на затемнение.
   Заодно шторки не дают сдвинуть себя вбок (iOS при фокусе поля любит прокрутить их по горизонтали). */

const CLOSE_DIST = 110; // в единицах холста
const CLOSE_SPEED = 0.6; // px/мс экрана

function zoomOf(el: Element): number {
  const phone = el.closest('.phone') as HTMLElement | null;
  return parseFloat(phone?.style.zoom || '1') || 1;
}

export function installSheetSwipe(): () => void {
  let sheet: HTMLElement | null = null;
  let y0 = 0, x0 = 0, t0 = 0, lastY = 0, lastT = 0;
  let dragging = false;
  let canDrag = false;

  const reset = (el: HTMLElement) => {
    el.classList.remove('dragging');
    el.classList.add('settling');
    el.style.transform = '';
    window.setTimeout(() => el.classList.remove('settling'), 240);
  };

  const onStart = (e: TouchEvent) => {
    const t = e.target as Element | null;
    const s = t?.closest?.('.modal-backdrop > .modal-sheet, [data-swipe-sheet]') as HTMLElement | null;
    sheet = s;
    dragging = false;
    if (!s || e.touches.length !== 1) return;
    // не перехватываем горизонтальные карусели и карту внутри шторки
    if (t?.closest('.row-scroll, [data-no-sheet-swipe]')) { sheet = null; return; }
    y0 = lastY = e.touches[0].clientY;
    x0 = e.touches[0].clientX;
    t0 = lastT = performance.now();
    canDrag = s.scrollTop <= 0;
  };

  const onMove = (e: TouchEvent) => {
    if (!sheet) return;
    const y = e.touches[0].clientY, x = e.touches[0].clientX;
    const dy = y - y0, dx = x - x0;
    if (!dragging) {
      if (!canDrag && sheet.scrollTop <= 0 && dy > 0) { canDrag = true; y0 = y; return; }
      if (canDrag && dy > 8 && Math.abs(dy) > Math.abs(dx)) {
        dragging = true;
        sheet.classList.add('dragging');
        (document.activeElement as HTMLElement | null)?.blur?.(); // убираем клавиатуру
      } else return;
    }
    e.preventDefault();
    const d = Math.max(0, dy) / zoomOf(sheet);
    sheet.style.transform = `translateY(${d}px)`;
    lastY = y; lastT = performance.now();
  };

  const onEnd = () => {
    const s = sheet;
    sheet = null;
    if (!s || !dragging) return;
    dragging = false;
    const z = zoomOf(s);
    const dist = (lastY - y0) / z;
    const speed = (lastY - y0) / Math.max(1, lastT - t0);
    if (dist > CLOSE_DIST || (speed > CLOSE_SPEED && dist > 30)) {
      s.classList.remove('dragging');
      s.classList.add('settling');
      s.style.transform = `translateY(${s.offsetHeight + 40}px)`;
      const backdrop = s.parentElement as HTMLElement | null;
      window.setTimeout(() => {
        // Своя кнопка закрытия у окна (обучение) — жмём её; иначе закрываем как тапом по затемнению
        const closer = s.querySelector('[data-swipe-close]') as HTMLElement | null;
        if (closer) closer.click();
        else if (backdrop?.classList.contains('modal-backdrop')) backdrop.click();
        // если у шторки нет закрытия по тапу на фон — возвращаем на место
        window.setTimeout(() => { if (s.isConnected) reset(s); }, 60);
      }, 200);
    } else {
      reset(s);
    }
  };

  // Горизонтальный сдвиг шторок и страницы не допускаем
  const onScroll = (e: Event) => {
    const t = e.target as HTMLElement | Document;
    if (t instanceof HTMLElement && (t.classList.contains('modal-sheet') || t.hasAttribute('data-swipe-sheet')) && t.scrollLeft !== 0) t.scrollLeft = 0;
    if (t === document && window.scrollX !== 0) window.scrollTo(0, window.scrollY);
  };

  document.addEventListener('touchstart', onStart, { passive: true });
  document.addEventListener('touchmove', onMove, { passive: false });
  document.addEventListener('touchend', onEnd);
  document.addEventListener('touchcancel', onEnd);
  document.addEventListener('scroll', onScroll, true);
  return () => {
    document.removeEventListener('touchstart', onStart);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend', onEnd);
    document.removeEventListener('touchcancel', onEnd);
    document.removeEventListener('scroll', onScroll, true);
  };
}
