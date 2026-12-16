/** @type {import('tailwindcss').Config} */
// FocusForest — risograph poster. Paper, ink, cobalt and lime: the same
// palette the world art is drawn in (src/world/art.ts), so UI and art match.
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: {
          DEFAULT: '#EEEDE3', // page & panels
          2: '#E3E2D6', // recessed
          3: '#CFCEC1', // borders on paper, shade
          4: '#9F9E90', // deep shade, disabled
        },
        ink: {
          DEFAULT: '#0D0D14',
          soft: '#34343F',
          muted: '#5C5C68',
        },
        cobalt: {
          DEFAULT: '#2244F2',
          deep: '#1529B0',
          night: '#0B1666',
          light: '#8096FF',
          pale: '#DCE2FF',
        },
        lime: {
          DEFAULT: '#84EE3E',
          deep: '#36B537',
          // lime as text on paper: the fill colour is only 2.3:1, this is 5:1
          ink: '#1E7A24',
          light: '#D7FBA3',
          teal: '#11795C',
        },
      },
      fontFamily: {
        // DotGothic16: a 16px bitmap-grid pixel face
        dot: ['"DotGothic16"', 'ui-monospace', 'monospace'],
        mono: ['"Space Mono"', 'ui-monospace', 'monospace'],
        sans: ['"DotGothic16"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        // hard, unblurred offsets — print never has soft shadows
        hard: '4px 4px 0 0 #0D0D14',
        'hard-sm': '2px 2px 0 0 #0D0D14',
        'hard-lg': '6px 6px 0 0 #0D0D14',
        'hard-cobalt': '4px 4px 0 0 #1529B0',
      },
    },
  },
  plugins: [],
};
