import React from 'react';

/* Screenshot this line on a phone where the layout looks wrong. */
const DisplayInfo = () => (
  <p className="pt-2 text-center text-[10px] tabular-nums text-muted-foreground">
    Display {window.screen.width}×{window.screen.height} · layout {window.innerWidth} · text {parseFloat(getComputedStyle(document.documentElement).fontSize).toFixed(1)} · ×{window.devicePixelRatio?.toFixed(2)}
  </p>
);

export default DisplayInfo;
