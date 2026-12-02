const revision = document.querySelector('script[data-revision]')?.dataset.revision;
if (revision) {
  let checking = false;
  async function checkBuild() {
    if (checking || document.hidden) return;
    checking = true;
    try {
      const response = await fetch('/omanilab-build-version.txt', { cache: 'no-store' });
      const latest = response.ok ? (await response.text()).trim() : '';
      if (/^[a-f0-9]{64}$/.test(latest) && latest !== revision) window.location.reload();
    } catch {
      // Leave the current page usable while the local server is restarting.
    } finally {
      checking = false;
    }
  }

  window.setInterval(checkBuild, 2500);
  document.addEventListener('visibilitychange', checkBuild);
}
