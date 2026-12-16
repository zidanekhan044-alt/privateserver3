(() => {
  const mount = document.getElementById('royalPassPhoenix');
  if (!mount) return;

  let spriteReady = false;
  let inView = false;

  const replayEntrance = () => {
    if (!spriteReady || !inView) return;
    mount.classList.remove('is-active');
    void mount.offsetWidth;
    mount.classList.add('is-active');
  };

  const sprite = new Image();
  sprite.onload = () => {
    spriteReady = true;
    mount.classList.add('is-ready');
    replayEntrance();
  };
  sprite.onerror = () => {
    mount.dataset.phoenixError = 'Could not load the phoenix sprite sheet.';
  };
  sprite.src = 'public/image/RoyalPassPhoenixSprite.png';

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.target !== mount) continue;
      inView = entry.isIntersecting;
      if (inView) replayEntrance();
      else mount.classList.remove('is-active');
    }
  }, { threshold: 0.15 });
  observer.observe(mount);
})();
