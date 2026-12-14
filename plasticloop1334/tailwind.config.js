/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#111A20',
        sidebar: '#17232A',
        card: '#1D292E',
        raised: '#25343A',
        line: '#34434A',
        sage: '#A6D99A',
        mint: '#80C9A5',
        ocean: '#83BDEB',
        lavender: '#B7A8EF',
        amber: '#E9B978',
        coral: '#D99191',
        ink: '#F1F5EF',
        ink2: '#B1C1BD',
        ink3: '#81938F',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 10px 30px -12px rgba(0,0,0,0.45)',
      },
      borderRadius: { xl2: '18px' },
    },
  },
  plugins: [],
};
