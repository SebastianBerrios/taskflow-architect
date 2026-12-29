// Applies the theme before the first paint, so dark mode never flashes light.
// It is a separate file because the Content-Security-Policy forbids inline scripts.
(() => {
  const saved = localStorage.getItem('taskflow.theme');
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = saved ?? system;
})();
