import '../styles/audio-room.css';
const rooms = {
 music:['Music','vinyl','The listening room','Find your sound.','Play tracks from Rich Bizness artists and save your favorites to My Rotation.'],
 podcast:['Podcast','air-studio','Inside the studio','Pull up a chair.','Explore shows, pick an episode and join the conversation.'],
 radio:['Radio','frequency','City frequencies','Catch the signal.','Browse stations and tune in when a creator goes live.']
} as const;
export function audioRoom(root:HTMLElement,key:keyof typeof rooms){
 const [title,image,label,line,copy]=rooms[key];
 const next=encodeURIComponent(location.pathname+location.search+location.hash);
 root.innerHTML=`<main class="rb-listen" data-room="${key}">
 <header><a href="/portal.html" aria-label="Back to Portal">←</a>RICH BIZNESS · SOUND</header>
 <nav aria-label="Audio sections">${Object.entries(rooms).map(([slug,[name]])=>`<a href="/${slug}.html" ${key===slug?'aria-current="page"':''}>${name}</a>`).join('')}</nav>
 <article><img fetchpriority="high" alt="" src="/images/districts/${image}.webp">
 <section><small>${label}</small><h1>${title}</h1><h2>${line}</h2><p>${copy}</p>
 <a class="rb-listen-in" href="/tap-in.html?next=${next}">Tap In to listen <span aria-hidden="true">↗</span></a></section></article></main>`;
}
