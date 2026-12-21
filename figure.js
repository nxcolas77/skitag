// Kleine Figur zum Outfit: äußerste Jacke, Brillenscheibe, Buff, Rucksack und Ski. Reines SVG, keine Bilddateien.
const SHELL = 'Arc\'teryx Beta', DOWN = 'Helium Daunenjacke', ZIP = 'Day One Quarter-Zip';

export function figure(o) {
  const outer = o.top.includes(SHELL) ? 'shell' : o.top.includes(DOWN) ? 'down' : o.top.includes(ZIP) ? 'zip' : 'base';
  const jacket = { shell: '#3f7fb0', down: '#e8894a', zip: '#8a9aa8', base: '#b8c2cc' }[outer];
  const sunny = o.lens.startsWith('Sonne'), nose = o.extra.some(x => x.startsWith('Buff über')), pack = o.pack !== 'Keiner nötig', ava = o.off;
  const wide = /Freeride/.test(o.ski), twin = /Twin/.test(o.ski);
  // Daunenjacke: Steppnähte; Shell: Reißverschluss; Daune unter Shell: Kragen schaut raus
  const quilt = outer === 'down' ? [78, 90, 102, 114].map(y => `<path d="M44 ${y} H76" stroke="rgba(0,0,0,.18)" stroke-width="1.5"/>`).join('') : '';
  const collar = outer === 'shell' && o.top.includes(DOWN) ? '<path d="M50 64 Q60 70 70 64 L70 69 Q60 75 50 69 Z" fill="#e8894a"/>' : '';
  const zip = outer === 'shell' ? '<path d="M60 68 V122" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/>' : outer === 'zip' ? '<path d="M60 66 V80" stroke="rgba(0,0,0,.3)" stroke-width="1.5"/>' : '';
  const ski = twin ? '<path d="M18 182 Q16 174 24 176 H96 Q104 174 102 182 Q100 186 94 186 H26 Q20 186 18 182 Z" fill="#555"/>'
    : `<path d="M16 178 Q14 172 22 174 H${wide ? 102 : 100} Q${wide ? 106 : 104} 182 96 ${wide ? 186 : 184} H22 Q16 ${wide ? 186 : 184} 16 178 Z" fill="#555"/>`;
  return `<svg class="fig" viewBox="0 0 120 190" role="img" aria-label="Outfit-Skizze">
    ${pack ? `<rect x="38" y="70" width="44" height="50" rx="10" fill="${ava ? '#d9452b' : '#4d5a66'}"/>` : ''}
    <rect x="52" y="122" width="7" height="54" rx="3" fill="#3b4652"/><rect x="61" y="122" width="7" height="54" rx="3" fill="#3b4652"/>
    <path d="M44 118 Q42 124 46 150 L58 150 L60 128 L62 150 L74 150 Q78 124 76 118 Z" fill="#3b4652"/>
    <path d="M44 66 Q60 58 76 66 L80 120 Q60 126 40 120 Z" fill="${jacket}"/>${quilt}${collar}${zip}
    <path d="M44 68 L30 104" stroke="${jacket}" stroke-width="10" stroke-linecap="round"/><path d="M76 68 L90 104" stroke="${jacket}" stroke-width="10" stroke-linecap="round"/>
    <circle cx="29" cy="107" r="6" fill="#222"/><circle cx="91" cy="107" r="6" fill="#222"/>
    ${pack ? `<path d="M48 66 L50 118 M72 66 L70 118" stroke="${ava ? '#a8321d' : '#2e3842'}" stroke-width="3"/>` : ''}
    <circle cx="60" cy="40" r="17" fill="#e8c4a8"/>
    <path d="M42 40 Q42 20 60 20 Q78 20 78 40 Z" fill="#2b2b2b"/>
    <rect x="45" y="36" width="30" height="10" rx="5" fill="${sunny ? '#3a2a1a' : '#f2c94c'}" stroke="#111" stroke-width="2"/>
    <path d="M${nose ? 44 : 46} ${nose ? 46 : 52} Q60 ${nose ? 46 : 50} ${nose ? 76 : 74} ${nose ? 46 : 52} L74 60 Q60 66 46 60 Z" fill="${nose ? '#555' : '#777'}"/>
    ${ski}
  </svg>`;
}

// Schichten von innen nach außen, für die Leiste neben der Figur
export const layers = o => o.top.map((x, i) => ({ n: x, c: x === SHELL ? '#3f7fb0' : x === DOWN ? '#e8894a' : x === ZIP ? '#8a9aa8' : '#b8c2cc', i: i + 1 }));
