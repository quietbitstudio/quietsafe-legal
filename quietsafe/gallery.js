(() => {
  const section = document.querySelector('.qs-gallery');
  if (!section) return;
  const frame = section.querySelector('.qs-frame');
  const picture = frame.querySelector('img');
  const thumbs = [...section.querySelectorAll('.qs-thumb')];
  const modal = section.querySelector('dialog');
  const large = modal.querySelector('img');
  const expand = section.querySelector('.qs-expand');
  const pad = number => String(number).padStart(2, '0');
  let current = 0;

  function show(index, updateURL = true) {
    current = (index + thumbs.length) % thumbs.length;
    const slide = thumbs[current];
    const {title, caption} = slide.dataset;
    const number = pad(current + 1);
    thumbs.forEach((thumb, i) => {
      if (i === current) thumb.setAttribute('aria-current', 'true');
      else thumb.removeAttribute('aria-current');
    });
    frame.href = slide.href;
    if (picture.src !== slide.href) picture.src = slide.href;
    picture.alt = title;
    section.querySelector('.qs-meter span').textContent = number;
    section.querySelector('progress').value = current + 1;
    section.querySelector('.qs-story h3').textContent = title;
    section.querySelector('.qs-caption').textContent = caption;
    modal.querySelector('.qs-count').textContent = number + ' / ' + pad(thumbs.length);
    modal.querySelector('strong').textContent = title;
    if (modal.open) displayLarge();
    if (updateURL) {
      // Keep the slide shareable and preserve campaign and language parameters.
      history.replaceState(history.state, '', '#galerie-' + (current + 1));
    }
  }

  function displayLarge() {
    large.alt = picture.alt;
    large.src = picture.src;
  }

  function readHash() {
    const match = /^#galerie-(\d+)$/.exec(location.hash);
    if (match && +match[1] >= 1 && +match[1] <= thumbs.length) {
      show(+match[1] - 1, false);
    }
  }

  function open(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (typeof modal.showModal !== 'function') return;
    event.preventDefault();
    displayLarge();
    modal.showModal();
  }

  thumbs.forEach((thumb, index) => thumb.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(index);
  }));
  section.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => show(current + Number(button.dataset.step)));
  });
  frame.addEventListener('click', open);
  if (typeof modal.showModal === 'function') expand.addEventListener('click', open);
  else expand.hidden = true;
  modal.querySelector('.qs-close').addEventListener('click', () => modal.close());
  section.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    show(current + (event.key === 'ArrowLeft' ? -1 : 1));
    if (event.target.closest('.qs-thumb')) thumbs[current].focus();
  });
  // Leave vertical scrolling and pinch zoom to the browser.
  for (const surface of [frame, large]) {
    let start;
    surface.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, {passive: true});
    surface.addEventListener('touchend', event => {
      if (!start || event.touches.length) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) >= 55 && Math.abs(dx) > 2 * Math.abs(dy)) {
        if (event.cancelable) event.preventDefault();
        show(current + (dx < 0 ? 1 : -1));
      }
    }, {passive: false});
  }
  window.addEventListener('hashchange', readHash);
  readHash();
  section.querySelector('.qs-story .qs-controls').hidden = false;
})();
