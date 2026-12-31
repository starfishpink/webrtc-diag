import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';

// Project site served from GitHub Pages at https://starfishpink.github.io/webrtc-diag/.
// `base` must match the repository name; all in-app links go through `withBase`.
export default defineConfig({
  site: 'https://starfishpink.github.io',
  base: '/webrtc-diag',
  integrations: [vue()],
  build: {
    inlineStylesheets: 'auto',
  },
});
