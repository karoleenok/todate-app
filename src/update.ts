/* Автообновление: GitHub Pages и Telegram держат старую страницу в кэше, и после деплоя
   пользователь может ещё долго видеть прошлую версию. При запуске (и при возврате после долгого перерыва)
   скачиваем свежий index.html в обход кэша и сравниваем имя основного скрипта. Изменилось — один раз
   перезагружаемся по адресу с меткой времени, чтобы и CDN, и Telegram отдали новую страницу. */

const SCRIPT_RE = /assets\/(index-[A-Za-z0-9_-]+\.js)/;

function currentScript(): string | null {
  for (const s of Array.from(document.scripts)) {
    const m = SCRIPT_RE.exec(s.src);
    if (m) return m[1];
  }
  return null;
}

async function check(cur: string) {
  try {
    const url = new URL('./', window.location.href);
    url.search = `v=${Date.now()}`;
    url.hash = '';
    const r = await fetch(url.toString(), { cache: 'no-store' });
    if (!r.ok) return;
    const m = SCRIPT_RE.exec(await r.text());
    if (!m || m[1] === cur) return;
    // защита от бесконечной перезагрузки: под одну и ту же новую версию перезагружаемся один раз
    const key = 'td_reloaded_for';
    try { if (sessionStorage.getItem(key) === m[1]) return; sessionStorage.setItem(key, m[1]); } catch { return; }
    const next = new URL(window.location.href);
    next.searchParams.set('v', m[1].replace(/^index-|\.js$/g, ''));
    window.location.replace(next.toString());
  } catch { /* нет сети — ничего страшного, работаем на текущей версии */ }
}

export function checkForUpdate() {
  const cur = currentScript();
  if (!cur) return; // режим разработки: скрипт не из assets
  void check(cur);
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 10 * 60 * 1000) void check(cur);
  });
}
