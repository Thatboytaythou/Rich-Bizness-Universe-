type Format = { ext: string; mime: string; aliases: readonly string[]; check: (bytes: Uint8Array) => boolean };
const ascii = (b: Uint8Array, i: number, text: string) => [...text].every((c,n) => b[i+n] === c.charCodeAt(0));
const iso = (b: Uint8Array) => ascii(b,4,'ftyp');
const isM4a = (b: Uint8Array) => iso(b) && (ascii(b,8,'M4A ') || ascii(b,8,'M4B '));
const qt = (b: Uint8Array) => iso(b) && ascii(b,8,'qt  ');
const mp3 = (b: Uint8Array) => ascii(b,0,'ID3') || (b[0] === 255 && ((b[1] ?? 0) & 0xe0) === 0xe0 && ((b[1] ?? 0) & 0x06) !== 0);
const videoWebm = (b: Uint8Array) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 &&
  b.some((_,i) => ascii(b,i,'webm'));
const formats: Readonly<Record<string,Format>> = {
 mp3:{ext:'mp3',mime:'audio/mpeg',aliases:['audio/mp3','audio/x-mpeg','audio/mpeg3'],check:mp3},
 m4a:{ext:'m4a',mime:'audio/mp4',aliases:['audio/x-m4a','audio/m4a','audio/x-mp4'],check:i=>iso(i)&&!qt(i)},
 wav:{ext:'wav',mime:'audio/wav',aliases:['audio/x-wav','audio/wave','audio/vnd.wave'],check:b=>(ascii(b,0,'RIFF')||ascii(b,0,'RF64'))&&ascii(b,8,'WAVE')},
 ogg:{ext:'ogg',mime:'audio/ogg',aliases:['application/ogg','audio/opus','audio/x-ogg'],check:b=>ascii(b,0,'OggS')&&(b.some((_,i)=>ascii(b,i,'OpusHead')||ascii(b,i,'vorbis')||ascii(b,i,'FLAC')))},
 flac:{ext:'flac',mime:'audio/flac',aliases:['audio/x-flac'],check:b=>ascii(b,0,'fLaC')},
 mp4:{ext:'mp4',mime:'video/mp4',aliases:['video/x-mp4','video/m4v','video/x-m4v'],check:b=>iso(b)&&!qt(b)&&!isM4a(b)},
 mov:{ext:'mov',mime:'video/quicktime',aliases:['video/x-quicktime'],check:b=>qt(b)||(!iso(b)&&(ascii(b,4,'moov')||ascii(b,4,'mdat')||ascii(b,4,'wide')))},
 webm:{ext:'webm',mime:'video/webm',aliases:['application/webm'],check:videoWebm},
 jpg:{ext:'jpg',mime:'image/jpeg',aliases:['image/jpg','image/pjpeg'],check:b=>b[0]===255&&b[1]===216&&b[2]===255},
 png:{ext:'png',mime:'image/png',aliases:['image/x-png'],check:b=>b[0]===137&&ascii(b,1,'PNG')&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10},
 gif:{ext:'gif',mime:'image/gif',aliases:[],check:b=>ascii(b,0,'GIF87a')||ascii(b,0,'GIF89a')},
 webp:{ext:'webp',mime:'image/webp',aliases:[],check:b=>ascii(b,0,'RIFF')&&ascii(b,8,'WEBP')},
 avif:{ext:'avif',mime:'image/avif',aliases:[],check:b=>iso(b)&&(ascii(b,8,'avif')||ascii(b,8,'avis'))}
};
const extAliases: Readonly<Record<string,string>> = { jpeg:'jpg', oga:'ogg', opus:'ogg', qt:'mov', m4v:'mp4', wave:'wav' };
export const extensionOf = (file: File) => file.name.includes('.') ? file.name.split('.').at(-1)!.toLowerCase() : '';
export const publicImageVideo = Object.values(formats).map(f=>f.mime).filter(mime=>!mime.startsWith('audio/'));
export const knownMediaExtensions = (mimes: readonly string[]) =>
  Object.entries(formats).filter(([,f])=>mimes.includes(f.mime)).flatMap(([ext])=>[ext,...Object.keys(extAliases).filter(key=>extAliases[key]===ext)]);
export const knownFormatNames = (mimes: readonly string[]) => Object.values(formats).filter(f=>mimes.includes(f.mime))
  .map(f=>f.ext==='ogg' ? 'OGG / Opus' : f.ext==='jpg' ? 'JPG / JPEG' : f.ext.toUpperCase());

export async function normalizeMediaUpload(file: File): Promise<File> {
 const extension=extensionOf(file), mime=file.type.toLowerCase().split(';')[0]?.trim()??'';
 const key=Object.hasOwn(extAliases,extension)?extAliases[extension]!:extension;
 const format = extension==='mp4' && mime.startsWith('audio/') ? formats.m4a : Object.hasOwn(formats,key)?formats[key]:undefined;
 if (!format) return file;
 const generic = !mime || mime==='application/octet-stream' || mime==='binary/octet-stream';
 const renamed = extension!==format.ext && extension!=='jpeg';
 if (mime===format.mime && !renamed && mime===file.type) return file;
 if (!generic && mime!==format.mime && !format.aliases.includes(mime)) return file;
 const header=new Uint8Array(await file.slice(0,512).arrayBuffer());
 if (!format.check(header)) return file;
 const name = renamed ? file.name.slice(0,-extension.length)+format.ext : file.name;
 return new File([file],name,{type:format.mime,lastModified:file.lastModified});
}
