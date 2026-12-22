import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
export default defineConfig({
  plugins: [tailwindcss(), react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-server-vendor', test: /node_modules\/react-dom\/server/ },
            { name: 'react-vendor', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'tanstack-vendor', test: /node_modules\/@tanstack\// },
            { name: 'radix-vendor', test: /node_modules\/@radix-ui\// },
            { name: 'icons-vendor', test: /node_modules\/lucide-react\// },
            { name: 'router-vendor', test: /node_modules\/react-router(-dom)?\// },
          ],
        },
      },
    },
  },
});
