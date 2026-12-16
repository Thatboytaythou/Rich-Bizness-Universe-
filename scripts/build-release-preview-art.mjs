import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { RELEASE_PREVIEWS } from '../packages/config/src/release-preview.js';

const dist=resolve('apps/web/dist');
const target=resolve(dist,'images/release-preview');
await mkdir(target,{recursive:true});
await Promise.all(Object.entries(RELEASE_PREVIEWS).map(([kind,spec])=>
  sharp(resolve(dist,'images/districts',spec.defaultArt+'.webp'))
    .resize(1200,630,{fit:'cover',position:'attention'}).jpeg({quality:84,mozjpeg:true})
    .toFile(resolve(target,kind+'.jpg'))));
console.log('Generated four branded release preview covers.');
