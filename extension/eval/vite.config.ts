// Serves the evaluation runner (eval/index.html) with read access to the dataset folder.
// Usage: FISHY_EVAL_DATA=D:/fishy-eval-data npx vite --config eval/vite.config.ts --port 4324
import { defineConfig } from 'vite';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const repo = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
// On Windows a path can arrive with either case of drive letter, and Vite compares them exactly:
// allow both, so the face model's WebAssembly in the root node_modules is always served.
const bothCases = (p: string) => [p, p.replace(/^([A-Za-z]):/, (_, d: string) => `${d === d.toUpperCase() ? d.toLowerCase() : d.toUpperCase()}:`)];
const data = process.env.FISHY_EVAL_DATA ?? `${repo}../fishy-eval-data`;

export default defineConfig({
  root,
  // No live reload: a long run must not restart when a source file changes.
  server: { hmr: false, watch: null, fs: { allow: [...bothCases(repo), ...bothCases(data)] } },
});
