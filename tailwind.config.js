/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#06080c',
        base: '#0b0e14',
        panel: '#11151d',
        raised: '#171c26',
        line: '#232a37',
        ink: '#f2f5fa',
        mute: '#8b95a7',
        dim: '#5d6779',
        volt: { DEFAULT: '#2f7cf6', soft: '#1d4fa3', glow: '#6cbcff' },
        ok: '#3ccf8e',
        warn: '#f0b541',
        bad: '#f2665c',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(108,188,255,.25), 0 0 24px -4px rgba(47,124,246,.45)',
        card: '0 1px 0 rgba(255,255,255,.03) inset, 0 8px 24px -12px rgba(0,0,0,.6)',
      },
      keyframes: {
        rise: { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        pop: { '0%': { opacity: 0, transform: 'scale(.92)' }, '60%': { opacity: 1, transform: 'scale(1.02)' }, '100%': { transform: 'scale(1)' } },
        scan: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(100%)' } },
      },
      animation: { rise: 'rise .25s ease-out both', pop: 'pop .45s ease-out both', scan: 'scan 1.2s ease-in-out 1' },
    },
  },
  plugins: [],
};
