import type { CaptionCue, ClipTimeline } from './clip-editor';

type FileInfo = { name: string; lastModified: number };
export type DraftMedia = {
  blobs: Blob[]; files: FileInfo[]; original: number; captionSource: number;
};
export type SavedUpload = {
  version: string; title: string; description: string; timeline?: ClipTimeline | undefined;
  captions?: { cues: CaptionCue[]; baked: boolean; timeline?: ClipTimeline | undefined } | undefined;
};

const storeName = 'drafts', mediaStore = 'media';
export const draftLimit = 100 * 1024 ** 2;

export function packMedia(file: File, original: File | null, captionSource?: File): DraftMedia {
  const all = [...new Set([file, original, captionSource].filter((item): item is File => !!item))];
  return {
    blobs: all.map(item => item.slice(0, item.size, item.type)),
    files: all.map(({name, lastModified}) => ({name, lastModified})),
    original: original ? all.indexOf(original) : -1,
    captionSource: captionSource ? all.indexOf(captionSource) : -1,
  };
}

export function unpackMedia(media: DraftMedia) {
  const files = media.blobs.map((blob, index) => new File([blob], media.files[index]?.name ?? "draft-media", {
    type: blob.type, lastModified: media.files[index]?.lastModified ?? 0,
  }));
  return { file: files[0], original: files[media.original] ?? null, captionSource: files[media.captionSource] };
}

export async function openUploadDrafts() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('rich-bizness-upload-drafts', 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName);
      request.result.createObjectStore(mediaStore);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => { blocked = true; reject(new Error('Draft storage is blocked')); };
    request.onsuccess = () => { if (blocked) request.result.close(); else resolve(request.result); };
  });
  db.onversionchange = () => db.close();

  function read(key: string, withMedia: boolean): Promise<{ draft?: SavedUpload; media?: DraftMedia }> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(withMedia ? [storeName, mediaStore] : storeName);
      const draft = tx.objectStore(storeName).get(key);
      const media = withMedia ? tx.objectStore(mediaStore).get(key) : undefined;
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve({draft: draft.result, media: media?.result});
    });
  }

  // Compare and write in one transaction so another tab's edits cannot be overwritten.
  function write(key: string, expected: string | undefined, value: SavedUpload | null, media?: DraftMedia): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction([storeName, mediaStore], 'readwrite');
      const state = tx.objectStore(storeName), blobs = tx.objectStore(mediaStore);
      const get = state.get(key);
      let matched = false;
      get.onsuccess = () => {
        if (get.result?.version !== expected) return;
        matched = true;
        if (value) {
          state.put(value, key);
          if (media) blobs.put(media, key);
        } else {
          state.delete(key);
          blobs.delete(key);
        }
      };
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => resolve(matched);
    });
  }
  return {read, write, close: () => db.close()};
}
