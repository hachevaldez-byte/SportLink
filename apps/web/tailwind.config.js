/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: {
          DEFAULT: '#F0EDDA',
          elevated: '#FAF8EE',
          border: '#D6D1B8',
        },
        piano: {
          DEFAULT: '#17211E',
          soft: '#1F2D29',
        },
        mint: {
          DEFAULT: '#15D49D',
          hover: '#11BC8A',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Oswald"', '"Space Grotesk"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
