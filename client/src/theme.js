/** Light or dark, remembered on this device. Colours are set in index.css. */
const KEY = 'eflow-theme';

export const isDark = () => document.documentElement.classList.contains('dark-theme');

export const applySavedTheme = () => {
  document.documentElement.classList.toggle('dark-theme', localStorage.getItem(KEY) === 'dark');
};

export const toggleTheme = () => {
  const dark = !isDark();
  document.documentElement.classList.toggle('dark-theme', dark);
  localStorage.setItem(KEY, dark ? 'dark' : 'light');
  return dark;
};
