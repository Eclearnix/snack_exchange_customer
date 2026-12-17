/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        market: {
          bg: '#F1F5F9',
          card: '#FFFFFF',
          surface: '#FAFAFC',
          border: '#E2E8F0',
          primary: '#047857',
          primaryDark: '#047857',
          primaryLight: '#047857',
          tint: '#ECFDF5',
          ink: '#0F172A',
          green: '#047857',
          red: '#EF4444',
          blue: '#047857',
          text: '#0F172A',
          muted: '#475569',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
};
