// Original rounded vector anatomy. No external images or continuous render loop.
// Each gesture is drawn once and reused for the arena and its touch button.
export function paperHand(id:string):string{
 return `<g data-hand-anatomy="open-palm">
 <defs>
  <linearGradient id="${id}palm" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#e5fffc"/><stop offset=".23" stop-color="#a6e6e4"/><stop offset=".56" stop-color="#4c9cab"/><stop offset="1" stop-color="#215368"/></linearGradient>
  <linearGradient id="${id}pf" x1="0" y1="0" x2=".95" y2="1"><stop stop-color="#effffc"/><stop offset=".22" stop-color="#c0f4f0"/><stop offset=".56" stop-color="#72c2c9"/><stop offset="1" stop-color="#3b8195"/></linearGradient>
  <radialGradient id="${id}pglow"><stop stop-color="#efffff" stop-opacity=".56"/><stop offset="1" stop-color="#e5fffc" stop-opacity="0"/></radialGradient>
 </defs>
 <!-- Main palm and wrist, naturally narrowing under the thumb mound. -->
 <path d="M49 151C51 140 47 129 39 120Q29 109 20 97Q15 90 20 84Q25 78 33 83L48 96L44 57Q42 46 49 41L61 42L65 30Q71 23 81 27L86 35L97 31Q108 32 109 45L116 47Q125 48 126 60L125 90Q123 110 112 126L108 151Q79 158 49 151Z" fill="url(#${id}palm)" stroke="#c8fffa" stroke-width="2.15" stroke-linejoin="round"/>
 <!-- Extended fingers with rounded pads and curved knuckle creases. -->
 <path data-digit="index" d="M47 92L41 38Q40 27 48 24Q57 22 61 32L68 72Q70 88 62 96" fill="url(#${id}pf)" stroke="#377f92" stroke-width="1.35" stroke-linecap="round"/>
 <path data-digit="middle" d="M64 88L62 20Q62 9 72 7Q81 6 84 18L87 76Q89 86 82 92" fill="url(#${id}pf)" stroke="#377f92" stroke-width="1.35" stroke-linecap="round"/>
 <path data-digit="ring" d="M84 89L86 28Q87 17 97 19Q106 20 107 31L104 78Q103 88 98 94" fill="url(#${id}pf)" stroke="#377f92" stroke-width="1.35" stroke-linecap="round"/>
 <path data-digit="little" d="M102 95L110 49Q112 38 121 41Q130 44 129 55L125 88Q123 99 117 106" fill="url(#${id}pf)" stroke="#377f92" stroke-width="1.35" stroke-linecap="round"/>
 <!-- Thumb naturally extends from the side rather than from the wrist. -->
 <path data-digit="thumb" d="M43 118Q30 106 20 96Q14 89 20 83Q25 78 33 83L49 96Q55 94 59 101Q66 114 53 124" fill="url(#${id}pf)" stroke="#397b8c" stroke-width="1.55" stroke-linecap="round"/>
 <g stroke="#327185" stroke-width="1.28" opacity=".77" fill="none" stroke-linecap="round">
  <path d="M46 51Q53 48 63 49M48 59Q55 56 65 58M67 39Q75 36 83 38M68 47Q76 44 84 46M89 45Q97 43 104 46M89 53Q97 50 104 53M112 65Q119 63 126 65M111 73Q119 71 125 73"/>
  <path d="M40 103Q46 99 50 102M57 105Q72 91 93 96Q106 99 112 107M60 109Q63 122 89 134M96 110Q87 117 78 115M56 140Q74 144 102 139"/>
 </g>
 <g stroke="#f0fffc" stroke-width="2.15" stroke-linecap="round" opacity=".82" fill="none"><path d="M45 32Q49 25 55 29M66 18Q70 9 77 13M90 29Q94 21 101 26M115 49Q119 42 124 48M21 89Q25 83 31 87M55 104Q64 96 72 97"/></g>
 <path d="M65 105Q80 98 92 105Q88 122 77 127Q67 123 65 105Z" fill="#d7ffee" opacity=".22"/>
 <ellipse cx="83" cy="95" rx="39" ry="41" fill="url(#${id}pglow)" opacity=".23"/>
 </g>`;
}
export function scissorsHand(id:string):string{
 return `<g data-hand-anatomy="two-finger-v">
 <defs>
  <linearGradient id="${id}sc" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f0e5ff"/><stop offset=".22" stop-color="#c0a0fb"/><stop offset=".52" stop-color="#8055c2"/><stop offset="1" stop-color="#402c76"/></linearGradient>
  <linearGradient id="${id}sf" x1="0" y1="0" x2=".85" y2="1"><stop stop-color="#faf0ff"/><stop offset=".27" stop-color="#dac2ff"/><stop offset=".57" stop-color="#ae91ed"/><stop offset="1" stop-color="#6244ad"/></linearGradient>
  <linearGradient id="${id}sth" x1="0" y1="0" x2="1" y2=".8"><stop stop-color="#f9efff"/><stop offset=".4" stop-color="#c7a9fb"/><stop offset="1" stop-color="#6a46a7"/></linearGradient>
 </defs>
 <path d="M52 151Q54 137 46 126Q33 113 32 94Q29 77 39 69L53 66L68 78L78 75L97 66L111 66Q126 67 130 82L128 105Q124 120 110 133L107 151Q82 157 52 151Z" fill="url(#${id}sc)" stroke="#e5d1ff" stroke-width="2.1" stroke-linejoin="round"/>
 <!-- The two straightened fingers form a clear V. -->
 <path data-digit="index-extended" d="M54 87L25 31Q20 20 29 15Q38 10 44 21L76 75Q80 87 72 94" fill="url(#${id}sf)" stroke="#71509f" stroke-width="1.7" stroke-linecap="round"/>
 <path data-digit="middle-extended" d="M76 83L95 17Q98 6 108 9Q118 12 115 24L99 82Q96 95 87 98" fill="url(#${id}sf)" stroke="#71509f" stroke-width="1.7" stroke-linecap="round"/>
 <!-- Ring and pinky are curled into the palm. -->
 <path data-digit="ring-folded" d="M92 79Q99 65 110 69Q121 72 120 85L115 103Q109 112 99 107Q89 103 92 91Z" fill="url(#${id}sf)" stroke="#71509f" stroke-width="1.7"/>
 <path data-digit="little-folded" d="M114 86Q120 76 129 81Q136 85 132 97L127 109Q122 118 111 111Q107 107 110 99Z" fill="url(#${id}sf)" stroke="#71509f" stroke-width="1.7"/>
 <!-- Thumb curls over the folded fingers to make the authentic sign. -->
 <path data-digit="thumb-folded" d="M39 88Q44 76 55 81L83 92Q98 92 102 101Q105 110 95 115Q86 118 76 112L58 106Q52 115 44 108Q34 100 39 88Z" fill="url(#${id}sth)" stroke="#6a4c9b" stroke-width="2"/>
 <path d="M86 95Q96 96 98 103Q97 109 91 109L83 105Q80 100 86 95Z" fill="#ead8ff" stroke="#aa8ddf" stroke-width="1"/>
 <g fill="none" stroke="#64428e" stroke-width="1.6" stroke-linecap="round" opacity=".82"><path d="M39 44Q47 39 54 38M44 52Q52 47 59 46M92 42Q102 43 108 47M89 50Q99 51 106 55M98 87Q105 88 115 91M116 96Q123 97 130 100M56 120Q75 132 97 123M60 140Q81 145 102 138"/></g>
 <g fill="none" stroke="#fff1ff" stroke-width="2.15" stroke-linecap="round" opacity=".8"><path d="M28 25Q29 16 36 20M100 18Q103 9 109 15M96 79Q104 70 110 75M118 89Q124 82 128 86M44 88Q49 83 56 85L71 91"/></g>
 <path d="M61 117Q74 123 85 121L93 127Q81 137 66 130Z" fill="#dcc6ff" fill-opacity=".19"/>
 </g>`;
}
