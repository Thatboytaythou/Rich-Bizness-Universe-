import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { serverConnection } from '../packages/config/src/server-connection.js';
import { RELEASE_ORIGIN, releasePlaybackUrl, releasePreviewSpec } from '../packages/config/src/release-preview.js';

const escape = value => String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const clean = (value,max) => typeof value==='string' ? Array.from(value.replace(/\s+/g,' ').trim()).slice(0,max).join('') : '';
const firstString = value => typeof value==='string' ? value : '';
const previewConnection = () => {
  const allowed = ['SUPABASE_URL','NEXT_PUBLIC_SUPABASE_URL','VITE_SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY',
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_SUPABASE_ANON_KEY','VITE_SUPABASE_PUBLISHABLE_KEY','VITE_SUPABASE_ANON_KEY'];
  const {url,pub} = serverConnection(Object.fromEntries(allowed.map(name=>[name,process.env[name]])));
  return {url,pub};
};

// Only an anonymous/publishable project key, never a privileged server key.
function publicHeaders(key) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return {apikey:key};
  try {
    if (key.split('.').length===3 && JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString('utf8')).role==='anon')
      return {apikey:key,authorization:'Bearer '+key};
  } catch { /* no credentials sent */ }
  return null;
}

function publicRelease(kind,row,id) {
  if (!row || typeof row.id!=='string' || row.id.toLowerCase()!==id.toLowerCase()) return false;
  if (kind==='music' || kind==='podcast') return row.visibility==='public' && row.is_published===true;
  if (kind==='radio') return row.is_public===true && row.is_live===false && row.recorded===true;
  // This table's existing anonymous RLS admits only the public clip catalog.
  return kind==='gaming';
}

export async function lookupPublicRelease(kind,id,{fetch:request=fetch,connection=previewConnection()}={}) {
  const spec = releasePreviewSpec(kind);
  if (!spec || !releasePlaybackUrl(kind,id)) return null;
  const headers = publicHeaders(connection.pub);
  if (!connection.url || !headers) return null;
  try {
    const link = new URL('/rest/v1/'+spec.table,connection.url);
    link.searchParams.set('select',['id',spec.title,spec.description,...spec.art,...spec.publicFields].join(','));
    link.searchParams.set('id','eq.'+id);
    link.searchParams.set('limit','1');
    if (kind==='music' || kind==='podcast') {
      link.searchParams.set('visibility','eq.public'); link.searchParams.set('is_published','eq.true');
    }
    if (kind==='radio') {
      link.searchParams.set('is_public','eq.true'); link.searchParams.set('is_live','eq.false');
      link.searchParams.set('metadata->>recorded_show','eq.true');
    }
    const response = await request(link,{headers,signal:AbortSignal.timeout(1400),redirect:'error',cache:'no-store'});
    if (!response.ok) return null;
    const data = await response.json();
    const entry = Array.isArray(data) && data.length===1 ? data[0] : null;
    return publicRelease(kind,entry,id) ? entry : null;
  } catch { return null; }
}

function coverArt(raw,spec,projectOrigin) {
  if (typeof raw!=='string' || raw.length>1200) return '';
  try {
    const url = new URL(raw,RELEASE_ORIGIN);
    if (url.protocol!=='https:' || url.username || url.password || url.search || url.hash
      || !/\.(?:jpe?g|png|webp)$/i.test(url.pathname) || /%(?:2f|5c|25)/i.test(url.pathname)) return '';
    if ([RELEASE_ORIGIN,'https://www.rich-bizness.com'].includes(url.origin)
      && /^\/(?:images|brand)\//.test(url.pathname)) return url.href;
    if (url.origin===projectOrigin && spec.coverBuckets.some(bucket=>
      url.pathname.startsWith('/storage/v1/object/public/'+bucket+'/'))) return url.href;
  } catch { /* a bad image never breaks playback */ }
  return '';
}

export function renderReleasePreview(template,kind,id,row,projectOrigin) {
  const spec = releasePreviewSpec(kind), url = releasePlaybackUrl(kind,id);
  if (!spec || !url || !/<\/head>/i.test(template)) return template;
  const item = publicRelease(kind,row,id) ? row : null;
  const title = clean(item?.[spec.title],124) || spec.section+' · Rich Bizness';
  const description = clean(item?.[spec.description],180) || 'Open '+spec.section+' on Rich Bizness.';
  const cover = spec.art.map(field=>coverArt(item?.[field],spec,projectOrigin)).find(Boolean);
  const image = cover || RELEASE_ORIGIN+'/images/release-preview/'+kind+'.jpg';
  const tag = (attr,name,content) => `<meta ${attr}="${name}" content="${escape(content)}">`;
  const tags = [
    tag('property','og:type','website'),tag('property','og:site_name','Rich Bizness'),
    tag('property','og:title',title),tag('property','og:description',description),
    tag('property','og:url',url.href),tag('property','og:image',image),
    tag('property','og:image:alt',cover ? title : spec.section+' on Rich Bizness'),
    ...(!cover ? [tag('property','og:image:width','1200'),tag('property','og:image:height','630')] : []),
    tag('name','twitter:card','summary_large_image'),
    `<link rel="canonical" href="${escape(url.href)}">`
  ].join('\n');
  // Keep the entire compiled player shell, including its own scripts and identity.
  return template.replace(/<\/head>/i,()=>tags+'\n</head>');
}

export async function loadPlaybackTemplate(spec,{read=readFile,request=fetch,environment=process.env.VERCEL_ENV}={}) {
  const valid = template => typeof template==='string'
    && /<\/head>/i.test(template) && template.includes('data-page="'+spec.page+'"');
  try {
    const template=await read(resolve(process.cwd(),'apps/web/dist',spec.page+'.html'),'utf8');
    if (valid(template)) return template;
  } catch { /* use same-origin public HTML below if build tracing omitted it */ }
  if (environment!=='production') throw new Error('Missing player template');
  // Queryless, fixed-origin path does not re-enter the preview handler. Never
  // use an incoming Host, cookie, authorization, or user-provided URL.
  const response=await request(new URL('/'+spec.page,RELEASE_ORIGIN),{
    headers:{accept:'text/html'},redirect:'error',signal:AbortSignal.timeout(1400)
  });
  if (response.ok && response.headers.get('content-type')?.startsWith('text/html')) {
    const template=await response.text();
    if (valid(template)) return template;
  }
  throw new Error('Missing player template');
}
export function releasePreviewHandler({loadTemplate=loadPlaybackTemplate,lookup=lookupPublicRelease,connection=previewConnection()}={}) {
  return async function handler(req,res) {
    res.setHeader('Cache-Control','no-store, max-age=0');
    if (req.method!=='GET' && req.method!=='HEAD') {
      res.statusCode=405;res.setHeader('Allow','GET, HEAD');return res.end();
    }
    const kind=firstString(req.query?.kind),id=firstString(req.query?.id),url=releasePlaybackUrl(kind,id);
    if (!url) {res.statusCode=404;return res.end();}
    const spec=releasePreviewSpec(kind);
    let template;
    try {
      template=await loadTemplate(spec);
      if (!/<\/head>/i.test(template)) throw new Error('Missing player template');
    } catch {
      // Always keep playback reachable if static content was not packaged.
      url.searchParams.set('__rb_no_preview','1');
      res.statusCode=302;res.setHeader('Location',url.href);return res.end();
    }
    const release=await lookup(kind,id,{connection}).catch(()=>null);
    const body=renderReleasePreview(template,kind,id,release,connection.url);
    res.statusCode=200;res.setHeader('Content-Type','text/html; charset=utf-8');
    return res.end(req.method==='HEAD' ? undefined : body);
  };
}
export default releasePreviewHandler();
