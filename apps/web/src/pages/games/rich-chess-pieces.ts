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
const id='rc-metal-'+square,colors=side==='w'?['#fff3bf','#d8a54b','#79501e']:['#83ad9a','#24483e','#071713'];
return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${colors[0]}"/><stop offset=".48" stop-color="${colors[1]}"/><stop offset="1" stop-color="${colors[2]}"/></linearGradient></defs><ellipse cx="50" cy="91" rx="34" ry="5" fill="#000" opacity=".35"/><g fill="url(#${id})" stroke="${colors[0]}" stroke-width="1.7" stroke-linejoin="round">${silhouettes[kind]}<path d="M28 77H72L79 87Q50 94 21 87Z"/><path d="M28 81H72" fill="none" opacity=".65"/></g></svg>`;
}
