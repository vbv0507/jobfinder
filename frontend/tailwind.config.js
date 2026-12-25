/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      colors: {
        background: 'var(--rn-canvas)',
        surface: 'var(--rn-surface)',
        surfaceHover: 'var(--rn-subtle)',
        border: 'var(--rn-border)',
        primary: 'var(--rn-accent)',
        primaryHover: 'var(--rn-accent-hover)',
        textMain: 'var(--rn-ink)',
        textMuted: 'var(--rn-muted)',
        success: 'var(--rn-success)',
        error: 'var(--rn-error)',
        warning: 'var(--rn-warning)',
        info: 'var(--rn-info)',
      },
    },
  },
  plugins: [],
};
