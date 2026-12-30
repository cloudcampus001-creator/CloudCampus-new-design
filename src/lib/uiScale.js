/*
 * Keeps the interface the same relative size on every phone.
 *
 * Two phones with the same physical screen can report different widths (the
 * "Display size" setting) or enlarge all text (the "Font size" setting), which
 * made some of them look zoomed in. On phones the base size now follows the
 * screen width, and any forced text enlargement is measured and undone.
 * Pinch-to-zoom still works for anyone who needs it.
 */
const BASE_WIDTH = 390;

function apply() {
  const root = document.documentElement;
  const width = Math.min(window.innerWidth, window.screen?.width || window.innerWidth);
  if (width >= 768) { root.style.fontSize = ''; return; }
  const target = Math.max(13, Math.min(16, (width * 16) / BASE_WIDTH));
  root.style.fontSize = `${target}px`;
  const actual = parseFloat(getComputedStyle(root).fontSize);
  if (actual > target * 1.03) root.style.fontSize = `${(target * target) / actual}px`;
}

export default function startUiScale() {
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', apply);
}
