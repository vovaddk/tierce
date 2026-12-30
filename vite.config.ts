import { defineConfig, type Plugin } from 'vite';
import { BUILT } from './src/markup.ts';

/** Fills the <!--build:name--> marks in index.html. */
function buildMarkup(): Plugin {
  return {
    name: 'tierce-markup',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html.replace(/<!--build:(\w+)-->/g, (_, name: string) => {
          const markup = BUILT[name];
          if (markup === undefined) throw new Error(`Nothing is built under the name "${name}"`);
          return markup;
        }),
    },
  };
}

export default defineConfig({
  base: '/tierce/',
  plugins: [buildMarkup()],
  build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
});
