import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';

import { ROUTES } from './packages/config/src/routes.ts';
import { GAMES } from './packages/config/src/games.ts';

const webRoot = resolve(__dirname, 'apps/web');
// Publish existing original brand artwork before Vite resolves CSS. Explicit aliases
// for legacy names whose original files are absent; do not mutate tracked source art.
const brandImages = [
 ['3D-logo.png.jpeg','3D-logo.png.jpeg'],
 ['GTA-STUDIO.png.jpeg','GTA-STUDIO.png.jpeg'],
 ['acarde-city.png.jpeg','acarde-city.png.jpeg'],
 ['avatar-city-banner.png.jpeg','avatar-city-banner.png.jpeg'],
 ['background-v2.png.jpeg','background-v2.png.jpeg'],
 ['emoji-sign1.png','emoji-sign1.png'],
 ['father-son-elite.png.jpeg','father-son-elite.png.jpeg'],
 ['gaming-hero.png.jpeg','gaming-hero.png.jpeg'],
 ['gaming-logo.png.jpeg','gaming-logo.png.jpeg'],
 ['hero-logo.png.jpeg','hero-logo.png.jpeg'],
 ['meta-verse-elite.png.jpeg','meta-verse-elite.png.jpeg'],
 ['sports-logo.png.jpeg','sports-logo.png.jpeg'],
 ['travel-city.png.jpeg','travel-city.png.jpeg'],
 ['0E886281-8F03-4288-B3CA-C45369B7B58E.png','0E886281-8F03-4288-B3CA-C45369B7B58E.png'],
 ['gta-style-elite.png.jpeg','gta-style-elite.png.jpeg'],
 ['Avatar-hero-Banner.png.jpeg','brand/Avatar-hero-Banner.png.jpeg'],
 ['music-log.png.jpeg','music-logo.png.jpeg'],
 ['hero-banner.png','brand/IMG_5997.png'],
 ['hero-banner.png','brand/C54535CD-E2B2-481B-81C8-4CFA81CC2ACD.png']
] as const;
function publishBrandImages(){for(const [source,target] of brandImages){const output=resolve(webRoot,'public/images',target);mkdirSync(dirname(output),{recursive:true});copyFileSync(resolve(__dirname,'images',source),output);}}

const vendorChunk = (id: string): string | undefined => {
  // Caption paint is shared by Upload preview and lazy export, without pulling Upload into the export chunk.
  if (id.endsWith('/upload/clip-caption-paint.ts')) return 'upload-caption-paint';
  if (!id.includes('node_modules')) return undefined;
  if (id.includes('/node_modules/chess.js/')) return 'vendor-chess-rules';
  if (id.includes('/@livekit/protocol/')) return 'vendor-livekit-protocol';
  if (id.includes('/@livekit/mutex/')) return 'vendor-livekit-mutex';
  if (id.includes('/@livekit/typed-emitter/')) return 'vendor-livekit-events';
  if (id.includes('/webrtc-adapter/')) return 'vendor-webrtc-adapter';
  if (id.includes('/livekit-client/')) {
    if (id.includes('/room/')) return 'vendor-livekit-room';
    if (id.includes('/track/')) return 'vendor-livekit-track';
    if (id.includes('/participant/')) return 'vendor-livekit-participant';
    return 'vendor-livekit-core';
  }
  if (id.includes('/@livekit/')) return 'vendor-livekit-shared';
  if (id.includes('/ara3d/')) return 'vendor-character-hd';
  if (id.includes('/mediabunny/')) return 'vendor-clip-editor';
  if (id.includes('/three/')) {if(id.includes('/examples/jsm/'))return 'vendor-three-addons';if(id.includes('/build/three.core.js'))return 'vendor-three-core';return 'vendor-three';}
  if (id.includes('/@supabase/realtime-js/')) return 'vendor-supabase-realtime';
  if (id.includes('/@supabase/postgrest-js/')) return 'vendor-supabase-postgrest';
  if (id.includes('/@supabase/auth-js/')) return 'vendor-supabase-auth';
  if (id.includes('/@supabase/storage-js/')) return 'vendor-supabase-storage';
  if (id.includes('/@supabase/functions-js/')) return 'vendor-supabase-functions';
  if (id.includes('/@supabase/supabase-js/')) return 'vendor-supabase-core';
  if (id.includes('/ws/')) return 'vendor-websocket';
  if (id.includes('/tslib/')) return 'vendor-tslib';
  return 'vendor-shared';
};

export default defineConfig(({ mode }) => {
  publishBrandImages();
  const env = loadEnv(mode, __dirname, '');
  const runtimeEnv = {
    NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    LIVEKIT_URL: env.LIVEKIT_URL ?? '',
    APP_URL: env.APP_URL ?? env.VERCEL_PROJECT_PRODUCTION_URL ?? '',
    APP_NAME: env.APP_NAME ?? 'Rich Bizness Universe',
    APP_ENVIRONMENT: env.VERCEL_ENV ?? mode
  };
  const gameSlugs = new Set<string>(GAMES.map(game => game.slug));
  const inputs: Record<string, string> = {};
  for (const [key, route] of Object.entries(ROUTES)) {
    if (key === 'portalPage') continue; // Alias of portal.
    inputs[key === 'home' ? 'index' : key] = resolve(webRoot, route === '/' ? 'index.html' : route.slice(1));
  }
  for (const game of GAMES) {
    const key = game.slug.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
    inputs[key] = resolve(webRoot, game.slug + '.html');
  }
  // Companion solo course. The canonical Portal Dash arcade and its game ID stay intact.
  inputs.portalDashSwitchback = resolve(webRoot, 'arcade/portal-dash-switchback.html');
  inputs.onTheGoDash = resolve(webRoot, 'on-the-go-dash.html');
  inputs.secretDoor = resolve(webRoot, 'rb-secret-door.html');
  return {
    root: webRoot,
    publicDir: resolve(webRoot, 'public'),
    envDir: __dirname,
    define: {
      __RB_PUBLIC_ENV__: JSON.stringify(runtimeEnv),
      __RB_DIMENSION_SANDBOX__: JSON.stringify(env.RB_DIMENSION_SANDBOX==='1' &&
        env.VERCEL_ENV!=='production' && env.VERCEL_TARGET_ENV!=='production' &&
        !!runtimeEnv.NEXT_PUBLIC_SUPABASE_URL && runtimeEnv.NEXT_PUBLIC_SUPABASE_URL===env.RB_DIMENSION_TEST_DATABASE_ORIGIN &&
        !runtimeEnv.NEXT_PUBLIC_SUPABASE_URL.includes('xfsrqomsiulswbalgknx'))
    },
    plugins: [{
      name: 'rb-beyond-cinematic-surfaces',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          const page = html.match(/data-page="([^"]+)"/)?.[1];
          if (!page || page === 'tap-in') return html; // Access owns its presentation; never inject the global cinematic layer.
          const surface = gameSlugs.has(page) ? 'game' : 'universe';
          const compatibility=page==='home'||page==='portal'?'':'<link rel="stylesheet" href="/src/styles/device-compatibility.css">\n';
          const unlocked=page!=='home'&&page!=='portal';
          const transition=unlocked?' data-rb-section-transition="v1"':'';
          let result=html.replace(/<body\b/, '<body data-rb-visual="' + surface + '"'+transition).replace('</head>', '<link rel="stylesheet" href="/src/styles/beyond-cinematic.css">\n'+compatibility+'</head>');
          // Standalone game controllers execute at import time. Run the existing
          // Rich ID verification first, instead of racing it in a second script.
          // Avatar Free Roam already uses main.ts; never wrap that bootstrap.
          if(gameSlugs.has(page)&&page!=='avatar-free-roam'){
            const entry=/<script\s+type="module"\s+src="(\/src\/[^"]+\.ts)"\s*><\/script>/;
            const match=result.match(entry);
            if(!match||match[1]==='/src/main.ts')throw Error('Unexpected standalone game entry: '+page);
            result=result.replace(entry,()=>'<script type="module">import {bootStandaloneGame} from "/src/pages/games/standalone-entry.ts"; void bootStandaloneGame('+JSON.stringify(page)+',()=>import('+JSON.stringify(match[1])+'));</script>');
          }
          return unlocked?result.replace('</body>','<script type="module" src="/src/core/navigation/section-transition.ts"></script></body>'):result;
        }
      }
    }],
    build: {
      outDir: resolve(__dirname, 'apps/web/dist'),
      emptyOutDir: true,
      sourcemap: process.env.VERCEL !== '1',
      manifest: true,
      target: 'es2022',
      rollupOptions: {
        input: inputs,
        output: { manualChunks: vendorChunk }
      }
    },
    resolve: { alias: { '@web': resolve(webRoot, 'src'), '@rb/config': resolve(__dirname, 'packages/config/src'), '@rb/database': resolve(__dirname, 'packages/database/src'), '@rb/ui': resolve(__dirname, 'packages/ui/src'), '@rb/avatar': resolve(__dirname, 'engines/avatar/src'), '@rb/game-runtime': resolve(__dirname, 'engines/game-runtime/src') } }
  };
});