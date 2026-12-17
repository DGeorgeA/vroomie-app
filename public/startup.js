// Independent of React/auth/model readiness: startup can never trap the user.
(() => {
  const splash = document.getElementById('vroomie-startup');
  if (!splash) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const images = [...splash.querySelectorAll('img')];
  let closing = false;
  const remove = () => splash.remove();
  const reveal = () => {
    if (closing) return;
    closing = true;
    splash.classList.add('vr-leaving');
    setTimeout(remove, reduced ? 0 : 500);
  };
  // decode() schedules image decode asynchronously; neither success nor failure gates exit.
  Promise.allSettled(images.map(image => image.decode?.())).then(() => splash.classList.add('vr-ready'));
  setTimeout(reveal, reduced ? 350 : 2300);
  setTimeout(remove, 4000);
})();
