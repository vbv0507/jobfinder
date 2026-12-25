/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        background: '#09090b',
        surface: '#18181b',
        surfaceHover: '#27272a',
        border: '#27272a',
        primary: '#3b82f6',
        primaryHover: '#2563eb',
        textMain: '#fafafa',
        textMuted: '#a1a1aa',
        success: '#22c55e',
        error: '#ef4444',
        warning: '#f59e0b',
      },
    },
  },
  plugins: [],
};
