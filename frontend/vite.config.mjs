import { defineConfig, loadEnv } from 'vite';

function apiProxy(target) {
    return {
        target,
        proxyTimeout: 9000,
        configure(proxy) {
            proxy.on('error', (error, _request, response) => {
                if (typeof response?.writeHead !== 'function' || response.headersSent ||
                    response.writableEnded || response.destroyed) return;

                const reset = error.code === 'ECONNRESET';
                response.writeHead(503, {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'no-store'
                });
                response.end(JSON.stringify({
                    code: reset ? 'HR_PROXY_RESET' : 'HR_API_UNAVAILABLE',
                    message: reset
                        ? 'The connection to the HR API was interrupted. Try again.'
                        : 'The HR API is unavailable. Check that the backend is running and try again.'
                }));
            });
        }
    };
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    const proxy = { '/api': apiProxy(env.HR_API_TARGET || 'http://127.0.0.1:3000') };
    return {
        server: { host: '127.0.0.1', strictPort: true, proxy },
        preview: { host: '127.0.0.1', proxy }
    };
});
