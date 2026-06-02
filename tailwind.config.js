/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#E8F7EF',
          100: '#CDEEDD',
          600: '#0B8F4D',
          700: '#066B3A',
        },
        ink: {
          900: '#0F172A',
          700: '#334155',
          500: '#64748B',
        },
      },
      boxShadow: {
        soft: '0 16px 45px rgba(15, 23, 42, 0.08)',
      },
    },
  },
  plugins: [],
}
