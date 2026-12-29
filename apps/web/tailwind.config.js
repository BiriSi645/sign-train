/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#252b23',
        cream: '#f7f5ee',
        teal: '#3b523e',
        coral: '#a6513b',
      },
    },
  },
  plugins: [],
};
