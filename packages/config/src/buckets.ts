export const BUCKETS = Object.freeze({
  profileAvatars: 'avatars',
  profileBanners: 'profile-banners',
  galleryMedia: 'gallery-media',
  generalUploads: 'general-uploads',
  liveRecordings: 'live-recordings',
  liveThumbnails: 'live-thumbnails',
  metaAvatars: 'meta-avatars',
  metaWorlds: 'meta-worlds',
  gameAssets: 'game-assets',
  gameClips: 'game-clips',
  gameCovers: 'game-covers',
  musicAudio: 'music-audio',
  musicCovers: 'music-covers',
  podcastAudio: 'podcast-audio',
  podcastCovers: 'podcast-covers',
  podcastVideo: 'podcast-video',
  radioCovers: 'radio-covers',
  radioAudio: 'radio-audio',
  sportsMedia: 'sports-media',
  sportsClips: 'sports-clips',
  sportsCovers: 'sports-covers',
  storeProducts: 'store-products',
  storeDigital: 'store-digital',
  storeSellerMedia: 'store-seller-media'
} as const);

export type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

// Canonical upload access: unknown and legacy bucket names are not admitted.
const publicBuckets:ReadonlySet<string>=new Set(Object.values(BUCKETS).filter(bucket=>bucket!==BUCKETS.storeDigital));
export function uploadBucketMode(bucket:unknown,isPublic:unknown):'public'|'private'|null{
 if(bucket===BUCKETS.storeDigital&&isPublic===false)return 'private';
 return typeof bucket==='string'&&publicBuckets.has(bucket)&&isPublic===true?'public':null;
}
