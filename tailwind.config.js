/** VisaChecker BD — বিল্ড-টাইম Tailwind (CDN বাদ) */
export default {
  content: [
    './index.html',
    './index.tsx',
    './App.tsx',
    './components/**/*.{ts,tsx}',
    './services/**/*.{ts,tsx}',
    './styles/**/*.css',
  ],
  theme: { extend: {} },
  plugins: [],
};
