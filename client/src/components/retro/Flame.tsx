/** A riso-print flame for streaks: orange outer, mustard core, ink outline. */
export default function Flame({ size = 96, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" aria-hidden style={{ overflow: 'visible' }}>
      <ellipse cx="50" cy="112" rx="30" ry="6" fill="#1E1E1C" opacity={0.15} />
      <g className={lit ? 'ff-flame' : undefined} style={{ transformOrigin: '50px 110px' }}>
        <path
          d="M50 6 C 58 26, 82 38, 84 66 C 86 92, 70 110, 50 110 C 30 110, 14 94, 16 70 C 18 52, 30 44, 34 30 C 40 40, 42 48, 46 50 C 48 36, 46 20, 50 6 Z"
          fill={lit ? '#EE7B4E' : '#E4DAC6'}
          stroke="#1E1E1C"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
        <path
          d="M52 46 C 58 60, 70 66, 70 82 C 70 98, 60 106, 50 106 C 38 106, 30 98, 31 86 C 32 74, 40 70, 43 60 C 46 66, 48 70, 50 70 C 52 62, 50 54, 52 46 Z"
          fill={lit ? '#EAB43E' : '#EFE7D6'}
          stroke="#1E1E1C"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path d="M50 78 C 56 86, 60 90, 58 97 C 56 103, 44 103, 42 97 C 40 90, 46 86, 50 78 Z" fill={lit ? '#FCF8F0' : '#F7F0E3'} stroke="#1E1E1C" strokeWidth="2" />
      </g>
    </svg>
  );
}
