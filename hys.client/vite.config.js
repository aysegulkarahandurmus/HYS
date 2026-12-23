import { defineConfig, loadEnv } from 'vite';
import plugin from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');

    return {
        plugins: [plugin()],
        server: {
            port: 57383,
            proxy: {
                '/api': {
                    target: env.VITE_API_PROXY_TARGET || 'https://localhost:7027',
                    changeOrigin: true,
                    secure: false,
                },
            },
        },
    };
})