/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Roboto', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        surface: {
          950: '#090b10',
          900: '#0f131a',
          850: '#141923',
          800: '#19202d',
          750: '#202938',
          700: '#283347',
        },
        accent: {
          blue: '#4f8cff',
          'blue-hover': '#669bff',
          emerald: '#2dd4bf',
          amber: '#f59e0b',
        },
      },
      boxShadow: {
        card: '0 8px 30px rgba(0, 0, 0, 0.35)',
        glow: '0 0 0 1px rgba(79, 140, 255, 0.35), 0 12px 40px rgba(79, 140, 255, 0.14)',
        'glow-teal': '0 0 0 1px rgba(45, 212, 191, 0.35), 0 12px 40px rgba(45, 212, 191, 0.14)',
      },
    },
  },
  plugins: [],
};
