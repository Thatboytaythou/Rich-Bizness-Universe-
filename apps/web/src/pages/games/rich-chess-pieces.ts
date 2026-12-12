type PieceKind='k'|'q'|'r'|'b'|'n'|'p';
const silhouettes:Record<PieceKind,string>={
k:'<path d="M44 8h12v13h13v10H56v13H44V31H31V21h13z"/><path d="M34 39Q50 30 66 39L60 62 70 79H30L40 62Z"/>',
q:'<path d="M22 27L37 43 50 18 63 43 78 27 66 57 60 65 70 79H30L40 65 34 57Z"/><circle cx="22" cy="23" r="5"/><circle cx="50" cy="14" r="5"/><circle cx="78" cy="23" r="5"/>',
r:'<path d="M26 19H38V31H44V19H56V31H62V19H74V42L64 51 61 65 72 79H28L39 65 36 51 26 42Z"/>',
b:'<path d="M50 12Q78 35 61 48L57 63 70 79H30L43 63 39 48Q22 35 50 12Z"/><path d="M48 20L59 36" fill="none" stroke="#493b24" stroke-width="4"/>',
n:'<path d="M31 79L38 62 56 42 40 48 25 40 38 19 47 23 56 12Q79 30 72 53L63 65 72 79Z"/><circle cx="43" cy="32" r="3" fill="#171c18"/>',
p:'<circle cx="50" cy="28" r="15"/><path d="M39 43H61L58 62 69 79H31L42 62Z"/>'
};
export function chessPiece(kind:PieceKind,side:'w'|'b',square:number):string{
const id='rc-metal-'+square;
const colors=side==='w'?['#6f3c12','#f8bd54','#fffbe1','#e7a739','#8e4a0c','#ffe199']:['#030b12','#17423d','#8dc7ae','#176257','#03151b','#5da08a'];
const edge=side==='w'?'#67380f':'#9dcfb8';
return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
<defs><linearGradient id="${id}" x1="0%" y1="0%" x2="100%" y2="9%">${colors.map((color,i)=>`<stop offset="${[0,.18,.34,.56,.82,1][i]}" stop-color="${color}"/>`).join('')}</linearGradient></defs>
<ellipse cx="50" cy="89" rx="35" ry="7" fill="#020603" opacity=".5"/>
<g fill="url(#${id})" stroke="${edge}" stroke-width="2" stroke-linejoin="round">
${silhouettes[kind]}
<path d="M30 73Q50 76 70 73L77 79V84L81 88Q50 98 19 88L23 84V79Z"/>
<path d="M35 57Q50 60 65 57L66 63Q50 67 34 63Z"/>
</g>
<path d="M26 80Q50 85 74 80M36 59Q50 62 64 59" fill="none" stroke="#ffdf94" stroke-width="2.4"/>
<path d="M23 86Q50 93 77 86" fill="none" stroke="#1b110b" opacity=".7" stroke-width="3"/>
<path d="M45 48L50 42L55 48L50 54Z" fill="${side==='w'?'#006552':'#ffd072'}" stroke="#fff2bd" stroke-width="1.3"/>
</svg>`;
}
