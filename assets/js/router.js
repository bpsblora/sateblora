/** Navigasi SPA tanpa framework: satu dokumen, satu view aktif, URL hash dan riwayat browser. */
export const VIEWS = Object.freeze(['dashboard', 'katalog', 'sektor', 'rekap', 'tentang']);
const normalizeView = value => VIEWS.includes(value) ? value : value === 'visualisasi' ? 'rekap' : 'dashboard';

export function createRouter({onChange = () => {}} = {}) {
  const panels = new Map(VIEWS.map(name => [name, document.querySelector(`[data-view="${name}"]`)]));
  if ([...panels.values()].some(panel => !panel)) throw new Error('Ada panel SPA yang tidak ditemukan.');
  const navLinks = [...document.querySelectorAll('[data-nav]')];
  const contentGrid = document.getElementById('contentGrid');
  let current = null;

  function activate(name, {focus = false, scroll = true} = {}) {
    const next = normalizeView(name);
    const changed = next !== current;
    current = next;
    for (const [key, panel] of panels) panel.hidden = key !== next;
    contentGrid.classList.toggle('focus-mode', next !== 'dashboard');
    for (const link of navLinks) {
      const selected = link.dataset.nav === next;
      link.classList.toggle('active', selected);
      if (selected) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const titles = { dashboard: 'Beranda', katalog: 'Katalog Dataset', sektor: 'Sektor & Topik', rekap: 'Rekap Konten', tentang: 'Tentang Portal' };
    document.title = `${titles[next]} | Satu Data Blora`;
    document.getElementById('appShell').classList.remove('menu-open');
    const scrim = document.getElementById('mobileScrim');
    if (scrim) scrim.hidden = true;
    const mobileMenu = document.getElementById('mobileMenu');
    if (mobileMenu) mobileMenu.setAttribute('aria-expanded', 'false');
    if (scroll) window.scrollTo(0, 0);
    if (focus) {
      const heading = panels.get(next).querySelector('h1');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({preventScroll: true});
      }
    }
    if (changed) onChange(next);
    return next;
  }

  function navigate(name, {replace = false, focus = true} = {}) {
    const next = normalizeView(name);
    const target = `#${next}`;
    if (location.hash !== target) {
      if (replace) history.replaceState({view: next}, '', target);
      else history.pushState({view: next}, '', target);
    }
    return activate(next, {focus});
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (!link || link.hasAttribute('download')) return;
    const next = link.getAttribute('href').slice(1);
    if (!VIEWS.includes(next)) return; // Misalnya tautan aksesibilitas #main.
    event.preventDefault();
    navigate(next);
  });
  const syncFromURL = () => activate(location.hash.slice(1), {focus: false});
  window.addEventListener('popstate', syncFromURL);  // Tombol Back Android/browser.
  window.addEventListener('hashchange', syncFromURL); // Hash yang diubah dari luar SPA.
  activate(location.hash.slice(1), {scroll: false});

  return {navigate, get current() {return current;}};
}
