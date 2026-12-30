/*
 * The layout width is fixed in index.html. This only undoes a forced text
 * enlargement (the phone's "Font size" setting inside some browsers and app
 * wrappers), which would otherwise make the interface look zoomed in.
 */
function apply() {
  const root = document.documentElement;
  root.style.fontSize = '';
  if (window.screen.width >= 768) return;
  const actual = parseFloat(getComputedStyle(root).fontSize);
  if (actual > 16.5) root.style.fontSize = `${(16 * 16) / actual}px`;
}

export default function startUiScale() {
  apply();
  window.addEventListener('resize', apply);
}
