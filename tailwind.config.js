/** Build the stylesheet with:  npm run build:css   (output: public/css/tailwind.css, commit it) */
module.exports = {
  content: ['./app.html', './public/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#fff1f2', 100: '#ffe4e6', 200: '#fecdd3', 500: '#f43f5e', 600: '#e11d48', 700: '#be123c' },
        gold: { 100: '#fef3c7', 200: '#fde68a', 500: '#d97706', 600: '#b45309', 700: '#92400e' }
      },
      fontFamily: { khmer: ['"Kantumruy Pro"', 'sans-serif'], moul: ['"Moul"', 'serif'] }
    }
  }
};
