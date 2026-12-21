// The project badge of the clean layout (Dec 21, 2026; DESIGN.md "The clean layout"): two letters of the project
// folder's name in a 16 px square, its colour picked from the name, so one project looks the same in the chat list
// and in the header (the idea of T3 Code's project monogram; our own code). Pure parts tested in test/monogram.test.cjs.
//   window.TMMonogram.el('tasmeer-multi', 16)  -> <span class="mono mono-3" aria-hidden="true" title="tasmeer-multi">TM</span>
// The colours are in src/ui/clean-shared.css (.mono-0 .. .mono-7, dark and light).
(function (root) {
  const HUES = 8;
  // the words of a name: split at anything that is not a letter or a digit, and where a capital follows a small letter
  const wordsOf = (name) => String(name || '').replace(/([a-zß-ÿ])([A-ZÀ-Þ])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  function initialsOf(name) {
    const w = wordsOf(name);
    if (!w.length) return '?';
    const two = w.length > 1 ? [...w[0]][0] + [...w[1]][0] : [...w[0]].slice(0, 2).join('');
    return two.toLocaleUpperCase();
  }
  // a small, stable hash of the name (FNV-1a), into one of the hues
  function hueOf(name) {
    let h = 0x811c9dc5;
    for (const ch of String(name || '').toLowerCase()) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h % HUES;
  }
  function el(name, size = 16) {
    const s = document.createElement('span');
    s.className = 'mono mono-' + hueOf(name);
    s.textContent = initialsOf(name);
    s.setAttribute('aria-hidden', 'true');
    s.title = String(name || '');
    if (size !== 16) { s.style.width = s.style.height = size + 'px'; s.style.fontSize = Math.round(size * 0.5) + 'px'; }
    return s;
  }
  const api = { initialsOf, hueOf, el, HUES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMMonogram = api;
})(typeof window !== 'undefined' ? window : globalThis);
