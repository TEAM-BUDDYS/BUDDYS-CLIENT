export const NAVIGATION_ENVIRONMENT_SCRIPT = `
(() => {
  const displayMode = window.matchMedia('(display-mode: standalone)');
  const updateEnvironment = () => {
    const isStandalone = displayMode.matches || navigator.standalone === true;
    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

    document.documentElement.dataset.navigationEnvironment = !isStandalone
      ? 'web'
      : isIos
        ? 'ios'
        : /Android/i.test(navigator.userAgent)
          ? 'android'
          : 'web';
  };

  updateEnvironment();
  displayMode.addEventListener('change', updateEnvironment);
})();
`;
