/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Retro-desktop × riso-print palette. See :root in index.css.
        ink:     '#1E1E1C',
        paper:   '#F1E9D8',
        cream:   '#F7F0E3',
        panel:   '#FCF8F0',
        teal:    { DEFAULT: '#A8D5D3', deep: '#5FA9A3', soft: '#D6ECEA' },
        sky:     { DEFAULT: '#6FA3DA', deep: '#3F79BE' },
        orange:  { DEFAULT: '#EE7B4E', soft: '#F9D3C0' },
        sage:    { DEFAULT: '#9DB36E', soft: '#DCE6C4' },
        leaf:    { DEFAULT: '#4E7F3E', dark: '#35602A' },
        mustard: { DEFAULT: '#EAB43E', soft: '#F8E4AE' },
        peach:   '#F4BFA2',

        // Legacy aliases so any older class still lands on the new palette.
        'forest-green':      '#4E7F3E',
        'forest-lightgreen': '#DCE6C4',
        'forest-blue':       '#6FA3DA',
        'forest-black':      '#1E1E1C',
        'forest-white':      '#F1E9D8',
        'forest-superwhite': '#FCF8F0',
      },
      fontFamily: {
        display: ['"Space Mono"', 'ui-monospace', 'monospace'],
        body:    ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
        mono:    ['"Space Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        win: '14px',
        box: '10px',
      },
      boxShadow: {
        win:      '6px 6px 0 0 #1E1E1C',
        neo:      '4px 4px 0 0 #1E1E1C',
        'neo-sm': '2px 2px 0 0 #1E1E1C',
      },
    },
  },
  plugins: [],
};
