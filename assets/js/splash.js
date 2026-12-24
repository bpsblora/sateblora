/* Splash SateBlora — satu tahap saja: logo, lalu langsung ke dashboard.
   Elemen tahap kedua ("Selamat datang") dari HTML v14 dihapus saat startup.
   Berlaku saat halaman pertama dibuka; perpindahan menu SPA tidak memunculkan splash. */
(() => {
  const SPLASH_DURATION_MS = 2600;
  const FADE_OUT_MS = 1000;

  function start() {
    const splash = document.getElementById('startupSplash');
    if (!splash) return;

    const skipButton = document.getElementById('skipSplash');
    const logoPhase = splash.querySelector('.splash-phase-one');
    const welcomePhase = splash.querySelector('.splash-phase-two');
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

    // Hapus bagian "Selamat datang" tanpa perlu mengubah index.html.
    welcomePhase?.remove();

    // Nonaktifkan animasi splash versi lama (dua tahap / 8 detik).
    splash.style.animation = 'none';
    if (logoPhase) {
      logoPhase.style.animation = 'none';
      logoPhase.style.opacity = '1';
      logoPhase.style.transform = 'none';

      // Hanya logo SateBlora yang fade-in sekali.
      if (!reduceMotion && typeof logoPhase.animate === 'function') {
        logoPhase.animate(
          [
            { opacity: 0, transform: 'scale(.96)' },
            { opacity: 1, transform: 'scale(1)' }
          ],
          { duration: 1500, easing: 'ease-out' }
        );
      }
    }

    let dismissed = false;
    let timer;
    function closeSplash() {
      if (dismissed) return;
      dismissed = true;
      window.clearTimeout(timer);
      // Mengembalikan kontrol ke CSS agar class splash-dismissed memicu fade-out.
      splash.style.animation = '';
      splash.classList.add('splash-dismissed');
      splash.style.pointerEvents = 'none';
      splash.setAttribute('aria-hidden', 'true');
      window.setTimeout(() => splash.remove(), reduceMotion ? 0 : FADE_OUT_MS);
    }

    skipButton?.addEventListener('click', closeSplash);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeSplash();
    });

    timer = window.setTimeout(closeSplash, reduceMotion ? 1000 : SPLASH_DURATION_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
