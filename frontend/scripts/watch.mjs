import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const publisher = fileURLToPath(new URL('./publish.mjs', import.meta.url));

const watcher = await build({
  root,
  build: { watch: { buildDelay: 250, chokidar: { usePolling: true, interval: 450 } }, emptyOutDir: false },
  plugins: [{
    name: 'omanilab-publish-local',
    writeBundle: {
      order: 'post',
      handler() {
        const result = spawnSync(process.execPath, [publisher], { stdio: 'inherit' });
        if (result.error) throw result.error;
        if (result.status !== 0) throw new Error('Publishing the local frontend failed.');
      },
    },
  }],
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await watcher.close();
    process.exit(0);
  });
}
