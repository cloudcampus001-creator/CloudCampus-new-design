import React from 'react';

/* Isometric line drawings: thin strokes, dashed construction lines, no fills beyond a faint face tint. */
const C = Math.cos(Math.PI / 6);
const pt = (x, y, z = 0) => `${((x - y) * C).toFixed(1)},${((x + y) / 2 - z).toFixed(1)}`;

const Box = ({ x, y, z = 0, w, d, h, tint = 0.06 }) => (
  <g>
    <polygon points={[pt(x, y + d, z), pt(x + w, y + d, z), pt(x + w, y + d, z + h), pt(x, y + d, z + h)].join(' ')} fill="currentColor" fillOpacity={tint} />
    <polygon points={[pt(x + w, y, z), pt(x + w, y + d, z), pt(x + w, y + d, z + h), pt(x + w, y, z + h)].join(' ')} fill="currentColor" fillOpacity={tint * 2} />
    <polygon points={[pt(x, y, z + h), pt(x + w, y, z + h), pt(x + w, y + d, z + h), pt(x, y + d, z + h)].join(' ')} fill="currentColor" fillOpacity={tint / 2} />
    {/* hidden edges, drafted dashed */}
    <path d={`M${pt(x, y, z)} L${pt(x + w, y, z)} M${pt(x, y, z)} L${pt(x, y + d, z)} M${pt(x, y, z)} L${pt(x, y, z + h)}`} strokeDasharray="2 3" opacity="0.45" />
  </g>
);

const Floor = ({ size = 120, step = 20 }) => (
  <g strokeWidth="0.6" opacity="0.28">
    {Array.from({ length: size / step + 1 }, (_, i) => i * step).map((v) => (
      <path key={v} d={`M${pt(v, 0)} L${pt(v, size)} M${pt(0, v)} L${pt(size, v)}`} />
    ))}
  </g>
);

const Frame = ({ viewBox, className, children }) => (
  <svg viewBox={viewBox} className={className} fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/* Results rising like towers from the drawing board. */
export const MarksArt = ({ className }) => (
  <Frame viewBox="-108 -62 216 188" className={className}>
    <Floor />
    <Box x={14} y={66} w={26} d={26} h={28} />
    <Box x={50} y={50} w={26} d={26} h={56} />
    <Box x={86} y={34} w={26} d={26} h={88} tint={0.09} />
    {/* dimension line beside the tallest tower */}
    <path d={`M${pt(124, 34, 0)} L${pt(124, 34, 88)} M${pt(119, 34, 0)} L${pt(129, 34, 0)} M${pt(119, 34, 88)} L${pt(129, 34, 88)}`} strokeWidth="0.7" opacity="0.6" />
    <path d={`M${pt(27, 79, 28)} L${pt(63, 63, 56)} L${pt(99, 47, 88)}`} strokeDasharray="3 3" />
    {[pt(27, 79, 28), pt(63, 63, 56), pt(99, 47, 88)].map((p) => {
      const [cx, cy] = p.split(',');
      return <circle key={p} cx={cx} cy={cy} r="3" fill="currentColor" stroke="none" />;
    })}
  </Frame>
);

/* A sheet lifting off a stack and taking flight. */
export const PublishArt = ({ className }) => (
  <Frame viewBox="-92 -66 194 172" className={className}>
    <Floor size={100} />
    <Box x={22} y={26} w={56} d={48} h={8} />
    <Box x={22} y={26} z={14} w={56} d={48} h={5} />
    <Box x={22} y={26} z={25} w={56} d={48} h={3} tint={0.1} />
    <path d={[[36, 60], [46, 66], [56, 52]].map(([a, l]) => `M${pt(32, a, 28)} L${pt(l, a, 28)}`).join(' ')} opacity="0.6" />
    <path d={`M${pt(50, 50, 28)} C 8,-20 24,-44 52,-42`} strokeDasharray="3 4" />
    {/* paper plane */}
    <g transform="translate(50 -46)">
      <path d="M0 4 L44 -14 L24 26 L17 12 Z" fill="currentColor" fillOpacity="0.1" />
      <path d="M17 12 L44 -14 M17 12 L16 24 L24 18" />
    </g>
  </Frame>
);
