/** The loading screen is plain HTML in index.html, so it shows before any script has loaded. */
export function hideSplash() {
  const splash = document.getElementById('splash');
  if (!splash) return;
  splash.classList.add('done');
  window.setTimeout(() => splash.remove(), 400);
}

export function failSplash() {
  const note = document.querySelector('#splash p');
  if (!note) return;
  note.textContent = 'This browser could not draw the 3D stadium.';
  document.getElementById('splash')!.classList.add('failed');
}
