// Serves the evaluation runner (eval/index.html) with read access to the dataset folder.
// Usage: FISHY_EVAL_DATA=D:/fishy-eval-data npx vite --config eval/vite.config.ts --port 4324
import { defineConfig } from 'vite';

export default defineConfig({
  root: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
  server: { fs: { allow: ['.', process.env.FISHY_EVAL_DATA ?? '../../fishy-eval-data'] } },
});
