/** @type {import('tailwindcss').Config} */
// FocusForest — night garden. Dark base, mint cards, crisp pixel art.
// Colours come from the same Resurrect 64 ramps the sprites use
// (tools/pixel/generate.mjs), so UI and art always match.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        night: {
          DEFAULT: '#0E1113', // app background
          900: '#0A0C0D', // outlines on mint, deepest
          800: '#13181A', // panels
          700: '#1A2124', // raised / hover
          600: '#242D31', // borders
          500: '#34424A', // strong borders, disabled
        },
        fog: {
          DEFAULT: '#E9F4EF', // primary text
          muted: '#93A6A1', // secondary text
          dim: '#5E716C', // tertiary text
        },
        mint: {
          DEFAULT: '#30E1B9',
          soft: '#8FF8E2',
          deep: '#0EAF9B',
          dark: '#0B5E65',
        },
        leaf: '#1EBC73',
        gold: { DEFAULT: '#F9C22B', soft: '#FBFF86', deep: '#F79617' },
        ember: { DEFAULT: '#FB6B1D', soft: '#F57D4A' },
        rose: { DEFAULT: '#F04F78', deep: '#C32454' },
        bark: '#9E4539',
      },
      fontFamily: {
        pixel: ['"Pixelify Sans"', 'ui-monospace', 'monospace'],
        // 8×8 bitmap digits: unambiguous at a glance (Pixelify's 5 reads as S)
        num: ['"Press Start 2P"', 'ui-monospace', 'monospace'],
        mono: ['"Space Mono"', 'ui-monospace', 'monospace'],
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        px: '6px',
        card: '10px',
      },
      boxShadow: {
        // hard, unblurred offsets — pixel UI never uses soft shadows
        px: '0 4px 0 0 #0A0C0D',
        'px-sm': '0 2px 0 0 #0A0C0D',
        mint: '0 5px 0 0 #0B5E65',
        'mint-sm': '0 3px 0 0 #0B5E65',
        gold: '0 4px 0 0 #9E4539',
      },
    },
  },
  plugins: [],
};
