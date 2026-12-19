const sources: Record<string,string> = {discover:'Discover Creators',following:'Following',feed:'Feed',share:'Shared profile link',profile:'Profile',direct:'Direct / unknown'};
const areas: Record<string,string> = {
  'us-south':'US South', 'us-northeast':'US Northeast','us-midwest':'US Midwest','us-west':'US West',
  atlanta:'Atlanta metro',charlotte:'Charlotte metro','new-york':'New York metro',chicago:'Chicago metro','los-angeles':'Los Angeles metro',
  toronto:'Toronto metro',london:'London metro',canada:'Canada',uk:'United Kingdom','other-region':'Other region',
};
const niches: Record<string,string>={music:'Music',podcast:'Podcast',radio:'Recorded Radio',gaming:'Gaming clips',mixed:'Mixed content'};
const goals: Record<string,string>={followers:'Grow followers',listeners:'Get more play-link opens',repeat:'Bring people back'};
const count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:0;
const rows=(v:unknown)=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object'&&!Array.isArray(x)) as Record<string,unknown>[]:[];
const label=(a:Record<string,string>,v:unknown)=>typeof v==='string'&&Object.hasOwn(a,v)?a[v]:'';
const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)?v:'';
const opt=(map:Record<string,string>,value:unknown)=>Object.entries(map).map(([k,l])=>`<option value="${k}" ${k===value?'selected':''}>${l}</option>`).join('');
const fmt=(v:unknown)=>count(v).toLocaleString();

const escape=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));
const releaseLabels:Record<string,string>={music_tracks:'Music',podcast_episodes:'Podcast',radio_stations:'Recorded radio',game_clips:'Gameplay clip'};
const playbackSources={...sources,share:'Shared link'};
export function playbackStatsMarkup(value:unknown) {
 const releases=rows(value).slice(0,20).flatMap(r=>{
  const release=r.release as Record<string,unknown>|null;
  const kind=label(releaseLabels,release?.table);
  if(!kind||typeof release?.title!=='string')return [];
  const bySource=rows(r.sources).slice(0,5).filter(x=>label(playbackSources,x.source));
  return [`<details><summary><strong>${escape(release.title.slice(0,120))}</strong> · ${kind}<br><span>${fmt(r.opens)} link openers · ${fmt(r.plays)} 10-second viewers or listeners</span></summary>
   <ul class="creator-audience-list">${bySource.map(x=>`<li><strong>${label(playbackSources,x.source)}</strong><span>${fmt(x.opens)} link openers · ${fmt(x.plays)} 10-second viewers or listeners</span></li>`).join('')}</ul></details>`];
 });
 return `<section aria-labelledby="creator-playback-title"><h3 id="creator-playback-title">Release playback</h3><p>Last 30 days, signed-in people only. Link opens count tagged links that reached the player. A qualified play requires 10 seconds of playback, not a seek or a tap. Shorter clips won’t qualify. Each person counts once per release in each total; source counts can overlap.</p>
 ${value===null?'<p>Playback stats couldn’t load. The rest of your audience chart is still available.</p>':releases.length?releases.join(''):'<p>No playback activity yet. Stats begin when this feature goes live.</p>'}
 <p>These numbers don’t affect XP or payouts.</p></section>`;
}
export function audienceGrowthMarkup(value:Record<string,unknown>) {
 const timeline=rows(value.timeline).filter(x=>date(x.day)).slice(-30), totals=timeline.reduce<{view:number;play:number}>((a,r)=>({view:a.view+count(r.profile_opens),play:a.play+count(r.play_links)}),{view:0,play:0});
 const max=Math.max(1,...timeline.flatMap(r=>[count(r.profile_opens),count(r.play_links)]));
 const traffic=rows(value.sources).filter(x=>label(sources,x.source));
 const places=rows(value.areas).filter(x=>label(areas,x.area)&&count(x.audience)>=10);
 const pref=(value.preferences&&typeof value.preferences==='object'&&!Array.isArray(value.preferences)?value.preferences:{}) as Record<string,unknown>;
 const niche=label(niches,pref.niche)||'your niche';
 const top=[...traffic].sort((a,b)=>count(b.profile_opens)-count(a.profile_opens))[0];
 const goal=pref.focus==='listeners'?'Pick one release and share its exact Play link. Compare play-link opens before and after.':pref.focus==='repeat'?'Create a recurring series and tell people when the next one drops. Watch repeat visitors over time.':'Tell visitors what they’ll get by following you, and track new followers who still follow you.';
 const cadence=Math.min(7,Math.max(1,count(pref.cadence)||1));
 const next=top&&count(top.profile_opens)>0?`Most tracked profile opens came from ${label(sources,top.source)}. Try another ${niche} release and compare the next 30 days.`:`Publish or share one ${niche} release to start collecting data. There isn’t enough activity to rank sources yet.`;
 return `<section class="creator-section creator-audience"><header><div><p>CREATOR STUDIO</p><h2>Audience Growth</h2><p>Last 30 days. Profile activity starts when this feature goes live.</p></div></header>
 <div class="creator-metrics"><article><small>PROFILE OPENS</small><strong>${fmt(totals.view)}</strong></article><article><small>PLAY LINK OPENS</small><strong>${fmt(totals.play)}</strong></article><article><small>REPEAT VISITORS</small><strong>${fmt(value.repeat_viewers)}</strong></article><article><small>NEW, STILL FOLLOWING</small><strong>${fmt(value.new_active_follows)}</strong></article></div>
 <p>Signed-in profile activity only, counted once per person per day for each action. Play-link opens aren’t confirmed plays. Follow counts include new followers who still follow you.</p>
 <h3>Reach over time</h3>
 ${totals.view+totals.play?`<p class="creator-chart-legend">Mint: profile opens · Gold: play-link opens</p><div class="creator-reach-chart" aria-hidden="true">${timeline.map(r=>`<span><i style="--bar:${count(r.profile_opens)*100/max}%"></i><i style="--bar:${count(r.play_links)*100/max}%"></i></span>`).join('')}</div><details><summary>Daily numbers</summary><ul>${timeline.map(r=>`<li>${date(r.day)}: ${fmt(r.profile_opens)} profile opens · ${fmt(r.play_links)} play-link opens</li>`).join('')}</ul></details>`:'<p>No tracked profile activity yet.</p>'}
 <h3>Where people found you</h3>${traffic.length?`<ul class="creator-audience-list">${traffic.map(r=>`<li><strong>${label(sources,r.source)}</strong><span>${fmt(r.profile_opens)} profile opens · ${fmt(r.play_links)} play-link opens</span></li>`).join('')}</ul>`:'<p>No tracked referral sources yet.</p>'}
 ${value.playbackStats!==undefined?playbackStatsMarkup(value.playbackStats):''}
 <h3>Cities & regions</h3><p>Broad areas members choose to share. No GPS or IP lookup. An area appears only after at least 10 signed-in visitors opted in and visited your public profile.</p>
 ${places.length?`<ul class="creator-audience-list">${places.map(r=>`<li><strong>${label(areas,r.area)}</strong><span>${fmt(r.audience)} visitors</span></li>`).join('')}</ul>`:'<p>Not enough opted-in visitors to show an area yet.</p>'}
 <h3>Your growth rules</h3><p>${next}</p><p>${goal}</p><p>Try your chosen pace of ${cadence} ${cadence===1?'release':'releases'} per week, then compare results before changing it.</p><p>These suggestions help you plan what to share. They don’t change other people’s feeds.</p>
 <form id="audienceGrowthForm" class="creator-form">
 <label>Growth goal<select name="focus">${opt(goals,pref.focus??'followers')}</select></label>
 <label>Content focus<select name="niche">${opt(niches,pref.niche??'music')}</select></label>
 <label>Releases per week<input name="cadence" type="number" min="1" max="7" required value="${Math.min(7,Math.max(1,count(pref.cadence)||1))}"></label>
 <label>Share my general area (optional)<select name="area"><option value="">Don’t share</option>${opt(areas,pref.area)}</select></label>
 <p>Your area contributes to group counts only on public profiles you visit after opting in. You can turn sharing off here.</p>
 <button class="creator-btn primary" type="submit">Save growth rules</button><p data-audience-status role="status"></p>
 </form></section>`;
}
