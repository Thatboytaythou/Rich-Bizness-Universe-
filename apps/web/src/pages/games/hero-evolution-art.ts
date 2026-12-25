import type {Species,Element} from './hero-evolution-engine';
export const palette:Record<Element,readonly [string,string,string]>={fire:['#f89639','#743021','#fff1a0'],water:['#4eaff5','#133b74','#a5f8ff'],earth:['#a1bf62','#3e5b2d','#efffb7'],air:['#77d9d5','#23596c','#e8fffc'],light:['#e7c668','#65502a','#fff7bb'],dark:['#ac77e6','#402557','#f0c1ff'],volt:['#9cd7ff','#3844a2','#fcf6ae'],spirit:['#e58ec6','#6b3168','#ffe0f7']};
const body:Record<Species['shape'],string>={
 knight:'M65 66 94 66 108 83 96 121 88 130 94 155 105 188 83 192 78 165 71 137 65 167 59 193 37 193 48 163 53 129 45 96 48 81Z',
 mage:'M66 66 94 66 103 80 91 122 113 191 31 191 50 122 43 80Z',
 rogue:'M61 65 88 65 99 83 91 113 95 130 109 180 89 191 71 145 62 179 47 192 31 188 49 147 45 124 39 83Z',
 mech:'M53 61 100 61 115 83 104 122 91 132 107 182 119 192 85 196 75 155 62 196 27 193 43 175 53 132 36 113 38 83Z',
 winged:'M56 65 94 65 107 83 90 126 102 170 82 193 70 148 53 192 31 191 47 164 52 126 41 87Z',
 warden:'M56 65 94 65 110 84 96 124 112 190 29 190 45 125 33 85Z',
 dragon:'M48 91Q76 70 98 88L119 123 105 151 117 172 140 184 132 198 102 187 86 154 64 154 50 186 31 192 23 181 38 143 28 116Z',
 wolf:'M32 92 51 69 78 85 105 91 133 111 129 137 110 142 107 170 94 189 77 189 83 153 52 144 47 170 28 190 13 189 29 151 20 119Z',
 golem:'M42 73 90 73 113 93 119 129 99 142 97 181 111 193 78 196 70 166 58 196 25 193 39 174 41 143 22 125 27 91Z',
 serpent:'M57 69Q103 55 105 91Q109 114 76 130Q47 147 77 159Q119 172 101 191Q81 214 43 197L25 181Q70 192 65 179Q21 161 34 130Q41 107 65 96Z',
 insect:'M56 77 96 76 111 103 96 136 86 152 66 157 53 139 40 105Z',
 leviathan:'M26 98Q69 59 111 91L136 115 119 138 132 156 111 164 87 148 55 153 25 137 12 121Z'
};
const silhouette:Record<Species['shape'],string>={
 knight:'M47 72 28 83 20 123 36 133 55 104M100 71 120 84 129 123 112 136 93 104',
 mage:'M51 72 28 85 17 117 34 129 57 105M97 73 118 86 133 119 116 129 93 105',
 rogue:'M47 71 28 67 18 105 36 121 55 94M99 70 119 66 134 103 116 121 92 94',
 mech:'M43 75 15 76 9 112 20 143 43 139 49 104M109 75 137 76 143 112 132 143 109 139 103 104',
 winged:'M47 78 12 42 17 94 1 76 16 132 47 119M101 77 139 42 133 94 151 76 135 132 100 119',
 warden:'M47 78 25 55 18 103 8 118 30 142 53 115M101 77 125 55 133 103 144 118 122 142 96 115',
 dragon:'M49 104 1 35 8 88 1 101 15 109 25 143 48 125M96 103 149 35 142 88 151 101 136 109 124 143 96 125',
 wolf:'M104 105 139 70 145 88 131 115M35 102 13 82 4 109 18 133',
 golem:'M31 83 9 91 3 126 18 151 38 145 44 117M108 83 137 91 146 126 130 151 109 145 101 117',
 serpent:'M57 76 17 49 18 86 5 101 43 114M99 76 136 49 137 86 150 101 113 114',
 insect:'M51 95 12 67 5 109 28 139 54 122M100 95 139 67 146 109 123 139 97 122M59 134 34 174 11 184 25 194 53 173 74 149M92 134 117 174 140 184 126 194 98 173 77 149',
 leviathan:'M36 117 5 72 16 136 42 145M110 113 143 76 135 134 112 149M57 148 34 181 56 184 79 153M90 149 117 184 92 185 77 156'
};
const heads:Record<Species['shape'],string>={
 knight:'M53 65 49 39 57 23 91 23 101 39 95 64 76 78Z',
 mage:'M51 65 51 36 65 18 87 19 102 36 95 66 76 78Z',
 rogue:'M48 62 48 31 59 20 94 24 104 42 95 64 76 76Z',
 mech:'M49 62 42 36 55 20 99 20 111 37 100 64 76 76Z',
 winged:'M50 61 43 34 66 19 75 8 87 19 108 34 96 63 76 77Z',
 warden:'M47 63 49 33 56 13 68 26 76 10 85 26 97 13 105 35 101 62 76 78Z',
 dragon:'M37 89 32 56 44 33 60 42 70 21 83 44 99 37 107 62 98 83 76 96Z',
 wolf:'M17 94 10 61 24 32 47 53 68 44 90 66 78 90 54 108 28 106Z',
 golem:'M46 79 39 51 51 34 99 34 111 51 101 78 76 91Z',
 serpent:'M43 75 42 46 55 27 98 27 111 46 107 74 76 93Z',
 insect:'M51 72 43 46 56 25 96 25 108 46 100 72 76 87Z',
 leviathan:'M34 84 41 50 69 33 100 39 117 61 109 86 83 99 53 95Z'
};
function creatureDetails(s:Species,metal:string,shade:string,light:string,id:string,stage:number){
 if(s.kind==='Hero')return '';
 const v=s.variant,fill='url(#'+id+'m)';
 const adorn=[
 'M42 91 28 73 19 89 37 108Z M99 91 118 73 130 89 111 108Z',
 'M39 87 18 81 25 110 43 117Z M108 87 132 81 124 110 107 117Z',
 'M37 95 14 103 33 126 51 115Z M113 95 139 103 120 126 101 115Z',
 'M43 85 12 58 21 96 39 112Z M109 85 140 58 130 96 113 112Z',
 'M40 90 17 95 23 119 43 124Z M112 90 135 95 129 119 109 124Z'
 ][v]!;
 const shape=s.shape;
 if(shape==='dragon')return `<path fill="${fill}" d="M40 135 27 165 12 172 25 181 44 175 59 151M92 137 109 159 127 166 122 178 102 174 82 155"/><path fill="${shade}" d="M87 114 112 131 137 153 149 143 143 163 122 171 95 148Z"/><path fill="${light}" opacity=".8" d="M71 86 80 96 72 108 62 96 64 88Z M63 111 73 117 67 127 57 120Z M78 130 88 137 79 146 70 140Z"/><path fill="${fill}" d="M34 58 23 47 29 29 42 47 49 52 62 42 64 58 83 57 95 70 76 79 54 81 37 73Z"/><path fill="${shade}" d="M35 68 54 68 72 75 54 83 37 78Z"/><path fill="${light}" stroke="none" d="M43 58 55 56 53 63 45 64Z M41 73 48 73 45 79Z M53 74 60 76 55 81Z"/><path fill="none" stroke="${light}" d="M27 102 48 115 59 135M121 101 101 116 89 136"/><path fill="${metal}" opacity=".75" d="${adorn}"/>${stage>=2?`<path fill="${light}" d="M43 34 34 7 57 29 66 35 77 9 82 39 92 32 104 13 105 47 94 58 59 51Z"/>`:''}`;
 if(shape==='wolf')return `<path fill="${shade}" d="M55 138 42 173 28 188 17 183 31 161 35 139M111 139 120 166 137 178 129 188 109 176 96 145"/><path fill="${fill}" d="M106 98 131 82 145 43 149 86 133 117 110 126Z"/><path fill="${fill}" d="M24 78 16 45 33 59 40 33 60 56 81 62 90 76 71 88 53 104 28 102 12 90Z"/><path fill="${shade}" d="M11 90 29 82 49 89 42 102 20 101Z"/><path fill="${light}" stroke="none" d="M36 72 52 70 49 79 38 79Z M20 87 26 86 23 91Z"/><path fill="${metal}" d="M55 98 66 82 75 93 66 116 86 107 99 120 85 142 62 137 41 123Z"/><path fill="${light}" opacity=".67" d="M65 104 74 110 66 121 59 115Z M83 123 92 129 84 139 77 132Z"/>${stage>=2?`<path fill="${light}" d="M38 49 44 18 57 44 72 31 82 49 72 65 52 64Z"/>`:''}`;
 if(shape==='golem')return `<path fill="${fill}" d="M22 95 10 82 18 66 35 64 49 82 45 108 21 117Z M108 79 127 65 143 73 148 96 133 118 112 112Z"/><path fill="${shade}" d="M27 131 42 133 51 157 39 181 22 177 17 156Z M101 133 125 130 135 155 129 178 109 184 98 162Z"/><path fill="${light}" d="M66 93 90 93 100 115 86 137 63 137 53 117Z"/><path fill="${shade}" d="M61 109 79 101 91 117 75 131Z"/><path stroke="${light}" fill="none" d="M56 42 55 61 70 72 68 87 M97 43 97 62 85 69 88 89 M27 126 32 145 22 151 M128 127 118 145 134 156"/>${stage>=2?`<path fill="${metal}" d="M31 71 26 31 45 48 54 79M102 78 119 32 126 66 117 83M66 41 75 9 89 40Z"/>`:''}`;
 if(shape==='serpent')return `<path fill="${fill}" d="M44 98Q18 119 31 155Q43 180 92 174L109 190Q89 210 51 199Q13 187 12 157Q9 126 44 98Z"/><path stroke="${light}" fill="none" d="M24 145Q19 167 43 183 M35 139Q47 132 59 139 M78 150Q89 153 97 159M29 167Q45 167 52 177"/><path fill="${shade}" d="M45 54 18 37 12 56 21 84 48 98 61 81M100 54 130 37 139 56 130 84 104 98 91 81"/><path fill="${fill}" d="M46 55 57 37 95 37 107 55 100 77 77 91 52 77Z"/><path fill="${shade}" d="M47 65 62 60 77 67 91 60 106 65 99 77 77 85 54 77Z"/><path fill="${light}" stroke="none" d="M53 58 68 61 63 66 54 64Z M87 61 101 58 100 64 90 66Z M70 77 74 86 77 77Z M83 77 87 86 91 76Z"/><path fill="${metal}" d="${adorn}"/>`;
 if(shape==='insect')return `<path fill="${fill}" d="M47 97 15 39 4 57 14 104 28 129 53 122Z M101 97 136 39 147 57 137 104 124 129 98 122Z"/><path fill="none" stroke="${light}" opacity=".8" d="M13 57 36 98 23 109M139 57 116 98 130 109M14 76 41 112M138 76 112 112"/><path fill="${shade}" d="M54 135 35 164 11 174 5 188 24 196 45 184 74 149M96 135 115 164 139 174 145 188 127 196 106 184 76 149"/><path fill="${fill}" d="M47 50 29 19 38 8 58 40M103 50 120 19 111 8 94 40"/><path fill="${fill}" d="M50 45 64 35 90 35 104 45 97 67 89 80 76 70 62 80 54 67Z"/><path fill="${light}" stroke="none" d="M54 46 70 47 67 58 56 56Z M82 47 99 46 96 56 84 58Z"/><path fill="${shade}" d="M57 69 47 87 61 92 76 73 89 92 104 87 95 69Z"/><path fill="${metal}" d="${adorn}"/>`;
 return `<path fill="${fill}" d="M34 102 7 67 2 90 20 133 45 145Z M110 102 143 67 149 90 133 133 106 145Z"/><path fill="${shade}" d="M94 143 114 167 145 173 135 186 112 186 94 175 77 186 60 174 75 151Z"/><path fill="${fill}" d="M30 87Q61 45 100 69L126 97 119 119 86 136 53 130 27 113 16 101Z"/><path fill="${shade}" d="M18 102 44 94 70 109 96 111 117 102 111 119 82 132 53 126 29 115Z"/><path fill="${light}" stroke="none" d="M37 94 49 89 56 96 45 101Z M94 89 108 93 99 100 91 96Z"/><path fill="none" stroke="${light}" d="M46 117 53 126 M65 119 70 130 M84 119 89 128 M23 93 16 83 M129 95 139 83"/><path fill="${metal}" d="${adorn}"/>`;
}
export function evolutionArt(s:Species,stage:number,uid:string){
 const [metal,shade,light]=palette[s.element],n=s.variant;const id=uid.replace(/[^A-Za-z0-9_-]/g,'');
 const crest=n===0?'M76 21 65 3 87 3Z':n===1?'M55 22 37 6 66 15 88 15 115 6 98 22Z':n===2?'M45 34 30 20 56 22M103 34 125 20 96 22':n===3?'M61 20 69 4 78 17 86 3 94 20Z':'M44 38 29 29 38 17 57 25M105 38 123 29 114 17 95 25';
 const mark=n===0?'M76 91 89 108 76 120 63 108Z':n===1?'M59 91 92 91 81 103 93 116 59 116 70 104Z':n===2?'M76 85 84 100 97 105 84 110 76 127 68 110 55 105 68 100Z':n===3?'M59 92 93 92 93 118 59 118Z':'M76 90 91 98 87 118 65 118 61 98Z';
 const armor=stage>0?`<path fill="url(#${id}m)" d="M34 77 57 67 64 89 44 100 26 93Z M97 67 120 77 128 93 108 100 88 89Z"/><path fill="${light}" stroke="none" d="M40 83 55 77 58 88 44 93M96 77 112 83 108 93 92 88"/>`:'';
 const wings=stage>=2?`<path fill="url(#${id}m)" opacity=".84" d="M47 107 3 17 12 101 0 113 40 152 55 122M104 107 149 17 138 101 151 113 111 152 95 122"/><path fill="none" stroke="${light}" d="M14 54 32 108 44 125M138 54 120 108 108 125"/>`:'';
 const halo=stage===3?`<circle cx="76" cy="91" r="65" fill="none" stroke="${light}" stroke-width="2" opacity=".7" stroke-dasharray="8 5"/><path fill="${light}" opacity=".85" d="M76 1 81 18 76 29 71 18ZM3 91 21 85 29 91 21 97ZM149 91 131 85 123 91 131 97Z"/>`:'';
 return `<svg class="evo-unit-art" viewBox="-9 -8 170 218" role="img" aria-label="${s.name}, evolution stage ${stage+1}" data-art-id="${s.id}" data-evolution="${stage}"><defs><linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${light}"/><stop offset=".3" stop-color="${metal}"/><stop offset=".7" stop-color="${shade}"/><stop offset="1" stop-color="${metal}"/></linearGradient><linearGradient id="${id}b" x2="1" y2="1"><stop stop-color="${shade}"/><stop offset=".6" stop-color="#0b1426"/><stop offset="1" stop-color="${metal}"/></linearGradient></defs><ellipse cx="76" cy="199" rx="59" ry="8" fill="#0007"/><g stroke="#080d1c" stroke-width="2.4" stroke-linejoin="round">${halo}${wings}<path fill="url(#${id}b)" d="${silhouette[s.shape]}"/><path fill="url(#${id}m)" d="${body[s.shape]}"/><path fill="none" opacity=".57" stroke="${light}" d="M48 94 62 85 76 96 91 85 102 96M57 133 76 145 94 133"/>${armor}<path fill="url(#${id}m)" d="${heads[s.shape]}"/><path fill="${shade}" d="${crest}"/>${s.kind==='Hero'?`<path fill="#11192a" stroke="${shade}" d="M53 48 75 43 99 47 93 59 76 64 59 58Z"/><path fill="${light}" stroke="none" d="M57 49 73 52 70 56 59 54Z M80 52 95 49 92 55 81 56Z"/>`:''}<path fill="${light}" stroke="${shade}" fill-rule="evenodd" d="${mark}"/>${creatureDetails(s,metal,shade,light,id,stage)}${stage===3&&s.kind==='Hero'?'<path fill="#fff0c6" d="M56 13 67 1 76 13 85 1 96 13 91 25 61 25Z"/>':''}</g></svg>`;
}
export function evolutionWorld(zone:number){
 const worlds=[['#101e42','#7d5d96','#efd4c0'],['#0b2541','#4898a4','#ccf3e9'],['#392030','#b26b4f','#ffdf9a'],['#101f34','#3d7b59','#b7e9a7'],['#180d3e','#774fbd','#f5bcff']];
 const [sky,mid,light]=worlds[Math.floor(zone/4)%worlds.length]!;
 const towers=Array.from({length:12},(_,i)=>`<path d="M${i*62-15} 184v-${35+(i*47+zone*13)%108}h35v${35+(i*47+zone*13)%108}Z" fill="#10162c" opacity=".6" stroke="${mid}"/>`).join('');
 return `<svg class="evo-world" viewBox="0 0 720 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="evoSky" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${sky}"/><stop offset=".65" stop-color="${mid}"/><stop offset="1" stop-color="${light}"/></linearGradient><linearGradient id="evoFloor" x2="0" y2="1"><stop stop-color="${mid}"/><stop offset="1" stop-color="#091326"/></linearGradient></defs><path d="M0 0h720v300H0Z" fill="url(#evoSky)"/><circle cx="518" cy="65" r="42" fill="${light}" opacity=".84"/><path fill="#080f25" opacity=".6" d="M0 114 98 58 155 126 240 52 310 131 407 61 475 118 572 42 720 122 720 220H0Z"/>${towers}<path d="M0 181h720v119H0Z" fill="url(#evoFloor)"/><path d="M0 185h720M0 220h720M0 264h720M360 181 0 300M360 181l180 119M360 181l-180 119M360 181l360 119" stroke="${light}" opacity=".35" fill="none"/><ellipse cx="185" cy="236" rx="112" ry="24" fill="#080f25" opacity=".55" stroke="${light}"/><ellipse cx="535" cy="236" rx="112" ry="24" fill="#080f25" opacity=".55" stroke="${light}"/></svg>`;
}
