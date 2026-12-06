import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const proxy = { '/api': env.HR_API_TARGET || 'http://127.0.0.1:3000' };
    return {
        server: { host: '127.0.0.1', strictPort: true, proxy },
        preview: { host: '127.0.0.1', proxy }
    };
});