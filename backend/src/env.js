import { fileURLToPath } from 'node:url';
try {
  process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;   // no .env file: use the real environment
}
