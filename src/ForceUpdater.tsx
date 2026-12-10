import { useEffect } from 'react';
import type { ReactNode } from 'react';

/**
 * Автообновление для PWA: новая сборка → новый service worker → страница
 * сама перезагружается, ничего нажимать не нужно.
 */
export default function ForceUpdater({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;

    const hadController = !!navigator.serviceWorker.controller;
    let reloading = false;
    const onChange = () => {
      if (!hadController || reloading) return; // первая установка — перезагрузка не нужна
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onChange);

    let timer: number | undefined;
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => {
        const check = () => reg.update().catch(() => {});
        timer = window.setInterval(check, 5 * 60 * 1000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      })
      .catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', onChange);
      if (timer) window.clearInterval(timer);
    };
  }, []);

  return <>{children}</>;
}
