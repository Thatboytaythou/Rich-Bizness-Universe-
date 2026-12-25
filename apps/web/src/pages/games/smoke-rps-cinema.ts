// Static, high-resolution vector scenery. Three genuinely different arenas;
// no animated background loops, downloads, or canvas work while awaiting input.
export function celestialScenery():string{
 return `<svg class="rps-celestial-scene" viewBox="0 0 360 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <defs>
  <linearGradient id="rpsStone" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#7895ae"/><stop offset=".26" stop-color="#31475e"/><stop offset=".64" stop-color="#101a2f"/><stop offset="1" stop-color="#060b16"/></linearGradient>
  <linearGradient id="rpsVeil" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d8baff"/><stop offset=".22" stop-color="#7764ad"/><stop offset=".6" stop-color="#33264d"/><stop offset="1" stop-color="#101221"/></linearGradient>
  <linearGradient id="rpsCrown" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe6a3"/><stop offset=".25" stop-color="#b98b50"/><stop offset=".6" stop-color="#5d3b30"/><stop offset="1" stop-color="#11131e"/></linearGradient>
  <radialGradient id="rpsHorizon"><stop stop-color="#e3e8ff" stop-opacity=".48"/><stop offset=".48" stop-color="#9dcbfc" stop-opacity=".14"/><stop offset="1" stop-color="#05090e" stop-opacity="0"/></radialGradient>
  <linearGradient id="rpsFloor" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#172b45"/><stop offset=".7" stop-color="#0a1528"/><stop offset="1" stop-color="#050a15"/></linearGradient>
 </defs>
 <g class="rps-scene-onyx">
 <ellipse cx="180" cy="99" rx="150" ry="82" fill="url(#rpsHorizon)"/>
 <g fill="url(#rpsStone)" stroke="#9cb9ca" stroke-opacity=".48" stroke-width=".7">
  <path d="M0 140V22L20 13 43 27 48 140Z"/><path d="M46 139V60L66 46 94 61 84 139Z"/><path d="M87 140V83L108 72 131 83 123 140Z"/>
  <path d="M360 140V22L340 13 317 27 312 140Z"/><path d="M314 139V60L294 46 266 61 276 139Z"/><path d="M273 140V83L252 72 229 83 237 140Z"/>
 </g>
 <g fill="none" stroke="#b6dbe3" stroke-opacity=".45" stroke-width=".65"><path d="M16 26V139M30 25V137M66 55V135M79 60V135M108 79V133M344 26V139M330 25V137M294 55V135M281 60V135M252 79V133"/><path d="M0 65H42M1 100H44M48 90H88M274 90H313M317 65H360M315 100H359"/></g>
 <g transform="translate(180 65)" fill="none" stroke="#8ee5e8" opacity=".75"><path d="M0-39 34-19 34 19 0 39-34 19-34-19Z" stroke-width=".95"/><path d="M0-30 26-15V15L0 30-26 15V-15Z" stroke-width="1.4"/><path d="M0-30V30M-26-15 26 15M-26 15 26-15" stroke-width=".55"/><circle r="47" stroke-dasharray="5 7" stroke-width=".7"/></g>
 </g>
 <g class="rps-scene-veil">
 <ellipse cx="180" cy="94" rx="158" ry="84" fill="url(#rpsHorizon)"/>
 <g fill="url(#rpsVeil)" stroke="#e1cdff" stroke-width=".8" stroke-opacity=".47"><path d="M0 153V17Q53-5 78 40L91 73 72 153Z"/><path d="M360 153V17Q307-5 282 40L269 73 288 153Z"/><path d="M64 151 68 86Q77 50 113 45Q139 49 151 80L139 153Z"/><path d="M296 151 292 86Q283 50 247 45Q221 49 209 80L221 153Z"/></g>
 <g fill="none" stroke="#cdb5ff" stroke-opacity=".65"><path d="M12 151 18 48Q23 14 54 26L79 80 58 151M348 151 342 48Q337 14 306 26L281 80 302 151" stroke-width="1.55"/><path d="M79 151 85 86Q105 52 124 66L139 95 130 151M281 151 275 86Q255 52 236 66L221 95 230 151" stroke-width=".7"/></g>
 <g transform="translate(180 63)" fill="none" stroke="#d5c1ff" opacity=".85"><circle r="43" stroke-dasharray="1 5" stroke-width="1.25"/><path d="M0-37Q-38-5 0 33Q38-5 0-37ZM-37 0Q-5-38 33 0Q-5 38-37 0Z" stroke-width="1.05"/><circle r="29" stroke-width=".6"/><path d="M0-12 12 0 0 12-12 0Z" stroke-width="2"/></g>
 </g>
 <g class="rps-scene-crown">
 <ellipse cx="180" cy="87" rx="158" ry="77" fill="url(#rpsHorizon)"/>
 <g fill="url(#rpsCrown)" stroke="#f4d0a2" stroke-opacity=".62" stroke-width=".85"><path d="M0 147V42L9 42V30L17 30V15L26 24 35 15V30H43V41H51V147Z"/><path d="M360 147V42L351 42V30L343 30V15L334 24 325 15V30H317V41H309V147Z"/><path d="M58 145V66L65 63 74 49 84 63 93 66V145Z"/><path d="M302 145V66L295 63 286 49 276 63 267 66V145Z"/></g>
 <path d="M30 130Q180-12 330 130" fill="none" stroke="#eac27c" stroke-width="8" opacity=".39"/><path d="M30 130Q180 9 330 130" fill="none" stroke="#f1dba9" stroke-width="1.4" opacity=".8"/>
 <g transform="translate(180 63)" fill="none" stroke="#fce1a0" opacity=".87"><circle r="48" stroke-width="1.4" stroke-dasharray="13 4"/><circle r="36" stroke-width=".75"/><path d="M-35 13-25-19-10 0 0-27 10 0 25-19 35 13 27 24-27 24Z" stroke-width="1.8"/><path d="M-28 18H28M-10 0 0 13 10 0" stroke-width=".85"/></g>
 </g>
 <path d="M0 143H360V230H0Z" fill="url(#rpsFloor)" opacity=".8"/>
 <g stroke="#b2e5f4" stroke-opacity=".19" stroke-width=".8" fill="none"><path d="M180 124 0 230M180 124 55 230M180 124 109 230M180 124 180 230M180 124 251 230M180 124 305 230M180 124 360 230"/><path d="M0 151H360M0 160H360M0 175H360M0 196H360M0 223H360"/></g>
 <ellipse cx="180" cy="183" rx="123" ry="25" fill="none" stroke="#d0e1f5" stroke-opacity=".3" stroke-width="1.2"/><ellipse cx="180" cy="183" rx="104" ry="20" fill="none" stroke="#a8d8e4" stroke-opacity=".37" stroke-width=".6" stroke-dasharray="4 6"/>
 </svg>`;
}
