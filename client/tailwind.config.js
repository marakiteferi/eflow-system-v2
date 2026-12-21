/** @type {import('tailwindcss').Config} */

// Every colour is a CSS variable (see src/index.css), so light and dark share the same class names.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (name, steps) => Object.fromEntries(steps.map((s) => [s, v(`${name}-${s}`)]));

module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Hanken Grotesk Variable"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      fontWeight: { semibold: '560', bold: '620' },
      colors: {
        canvas: v('canvas'),     // behind everything
        surface: v('surface'),   // cards, tables, dialogs
        sidebar: v('sidebar'),
        line: v('line'),         // hairlines
        gray: scale('gray', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
        brand: scale('brand', [50, 100, 200, 300, 400, 500, 600, 700, 800]),
        green: scale('green', [50, 100, 200, 500, 600, 700, 800]),
        amber: scale('amber', [50, 100, 200, 500, 600, 700, 800]),
        red: scale('red', [50, 100, 200, 500, 600, 700, 800]),
        // Solid fills that carry white text in both themes
        accent: { DEFAULT: v('accent'), hover: v('accent-hover') },
        danger: { DEFAULT: v('danger'), hover: v('danger-hover') },
      },
      borderRadius: { md: '5px', lg: '7px', xl: '10px', '2xl': '14px' },
      boxShadow: {
        sm: '0 1px 2px rgb(16 24 28 / 0.05)',
        card: '0 1px 2px rgb(16 24 28 / 0.04)',
        pop: '0 1px 2px rgb(16 24 28 / 0.06), 0 8px 24px -6px rgb(16 24 28 / 0.14)',
        dialog: '0 2px 6px rgb(16 24 28 / 0.08), 0 24px 64px -12px rgb(16 24 28 / 0.28)',
      },
    },
  },
  plugins: [],
};
