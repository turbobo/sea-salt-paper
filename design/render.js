const COLORS = [
  { id: 'deepBlue', name: '深蓝', hex: '#2C5F8A', ink: '#FFFFFF', glyph: 'circleFilled' },
  { id: 'lightBlue', name: '浅蓝', hex: '#7DB6D8', ink: '#1E2A32', glyph: 'circleHollow' },
  { id: 'black', name: '黑', hex: '#2F3437', ink: '#FFFFFF', glyph: 'triangle' },
  { id: 'yellow', name: '黄', hex: '#E9C46A', ink: '#1E2A32', glyph: 'star' },
  { id: 'green', name: '绿', hex: '#6E9E77', ink: '#FFFFFF', glyph: 'diamond' },
  { id: 'white', name: '白', hex: '#F5F0E4', ink: '#1E2A32', glyph: 'diamondHollow' },
  { id: 'purple', name: '紫', hex: '#8B7BB5', ink: '#FFFFFF', glyph: 'cross' },
  { id: 'gray', name: '灰', hex: '#A3ABB0', ink: '#1E2A32', glyph: 'square' },
  { id: 'lightOrange', name: '浅橙', hex: '#EBAF7A', ink: '#1E2A32', glyph: 'triHollow' },
  { id: 'pink', name: '粉', hex: '#DFA0B4', ink: '#1E2A32', glyph: 'heart' },
  { id: 'orange', name: '橙', hex: '#D97941', ink: '#FFFFFF', glyph: 'burst' }
];

const TYPES = [
  { id: 'crab', name: '螃蟹', en: 'CRAB', total: 9, badge: '对子 +1 · 翻堆取牌' },
  { id: 'boat', name: '船', en: 'BOAT', total: 8, badge: '对子 +1 · 额外回合' },
  { id: 'fish', name: '鱼', en: 'FISH', total: 7, badge: '对子 +1 · 抽 1 张' },
  { id: 'shark', name: '鲨鱼', en: 'SHARK', total: 5, badge: '对子 +1 · 与游泳者偷牌' },
  { id: 'swimmer', name: '游泳者', en: 'SWIMMER', total: 5, badge: '对子 +1 · 与鲨鱼偷牌' },
  { id: 'shell', name: '贝壳', en: 'SHELL', total: 6, badge: '收集 0·2·4·6·8·10' },
  { id: 'octopus', name: '章鱼', en: 'OCTOPUS', total: 5, badge: '收集 0·3·6·9·12' },
  { id: 'penguin', name: '企鹅', en: 'PENGUIN', total: 3, badge: '收集 1·3·5' },
  { id: 'sailor', name: '水手', en: 'SAILOR', total: 2, badge: '收集 0·5' },
  { id: 'mermaid', name: '美人鱼', en: 'MERMAID', total: 4, badge: '按最多颜色计分 · 4 张即胜' },
  { id: 'lighthouse', name: '灯塔', en: 'LIGHTHOUSE', total: 1, badge: '每张船 +1' },
  { id: 'shoal', name: '鱼群', en: 'SHOAL', total: 1, badge: '每张鱼 +1' },
  { id: 'colony', name: '企鹅群落', en: 'COLONY', total: 1, badge: '每张企鹅 +2' },
  { id: 'captain', name: '船长', en: 'CAPTAIN', total: 1, badge: '每张水手 +3' }
];

const GLYPHS = {
  circleFilled: '<circle cx="5" cy="5" r="3.2" fill="currentColor"/>',
  circleHollow: '<circle cx="5" cy="5" r="2.9" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  triangle: '<path d="M5 1.5 L8.9 8.3 L1.1 8.3 Z" fill="currentColor"/>',
  star: '<path d="M5 1.1 L6.2 3.9 L9.3 4.1 L6.9 6.1 L7.7 9.1 L5 7.4 L2.3 9.1 L3.1 6.1 L0.7 4.1 L3.8 3.9 Z" fill="currentColor"/>',
  diamond: '<path d="M5 1.1 L8.9 5 L5 8.9 L1.1 5 Z" fill="currentColor"/>',
  diamondHollow: '<path d="M5 1.5 L8.5 5 L5 8.5 L1.5 5 Z" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  cross: '<path d="M3.9 1 H6.1 V3.9 H9 V6.1 H6.1 V9 H3.9 V6.1 H1 V3.9 H3.9 Z" fill="currentColor"/>',
  square: '<rect x="1.8" y="1.8" width="6.4" height="6.4" fill="currentColor"/>',
  triHollow: '<path d="M5 1.5 L8.9 8.3 L1.1 8.3 Z" fill="none" stroke="currentColor" stroke-width="1.5"/>',
  heart: '<path d="M5 8.9 C1.1 6.1 0.4 3.5 2.1 2.1 C3.6 0.9 5 2.1 5 3.3 C5 2.1 6.4 0.9 7.9 2.1 C9.6 3.5 8.9 6.1 5 8.9 Z" fill="currentColor"/>',
  burst: '<path d="M5 0.9 L6 3.5 L8.7 4.5 L6.4 6 L6.7 8.9 L5 7.2 L3.3 8.9 L3.6 6 L1.3 4.5 L4 3.5 Z" fill="currentColor"/>'
};

const ICONS = {
  crab: '<ellipse cx="50" cy="55" rx="16" ry="12"/><path d="M34 49 C25 46 18 38 21 30 C24 24 31 26 32 33 C33 38 30 42 26 41"/><path d="M66 49 C75 46 82 38 79 30 C76 24 69 26 68 33 C67 38 70 42 74 41"/><path d="M40 67 L36 76 M47 69 L44 79 M53 69 L56 79 M60 67 L64 76"/><circle cx="44" cy="52" r="1.7" fill="currentColor" stroke="none"/><circle cx="56" cy="52" r="1.7" fill="currentColor" stroke="none"/>',
  boat: '<path d="M50 16 L50 60 L26 60 Z"/><path d="M17 64 L83 64 L72 79 L28 79 Z"/><path d="M13 88 Q21 83 29 88 T45 88 T61 88 T77 88"/>',
  fish: '<path d="M24 50 Q42 31 64 41 Q78 46 81 50 Q78 54 64 59 Q42 69 24 50 Z"/><path d="M24 50 L10 37 L10 63 Z"/><circle cx="67" cy="47" r="2.2" fill="currentColor" stroke="none"/>',
  shark: '<path d="M14 53 Q38 37 64 45 L82 52 Q64 59 40 64 Q22 62 14 53 Z"/><path d="M43 43 L51 24 L58 44"/><path d="M82 52 L96 41 L93 63 Z"/><circle cx="70" cy="49" r="1.9" fill="currentColor" stroke="none"/>',
  swimmer: '<circle cx="63" cy="27" r="8"/><path d="M56 39 L38 51 L23 47"/><path d="M58 42 Q53 58 43 63"/><path d="M12 84 Q20 79 28 84 T44 84 T60 84 T76 84"/><path d="M22 74 Q30 69 38 74"/>',
  shell: '<path d="M50 80 L17 40 Q50 12 83 40 Z"/><path d="M50 80 L33 29 M50 80 L50 23 M50 80 L67 29"/><path d="M29 44 L71 44"/>',
  octopus: '<path d="M31 47 Q31 20 50 20 Q69 20 69 47 L69 56 Q69 62 63 60 Q60 59 60 64 L58 76 Q54 80 52 74 L50 66 L48 74 Q46 80 42 76 L40 64 Q40 59 37 60 Q31 62 31 56 Z"/><circle cx="43" cy="42" r="2" fill="currentColor" stroke="none"/><circle cx="57" cy="42" r="2" fill="currentColor" stroke="none"/>',
  penguin: '<ellipse cx="50" cy="52" rx="21" ry="27"/><path d="M50 33 Q59 44 57 62 Q54 71 50 73 Q46 71 43 62 Q41 44 50 33 Z"/><path d="M50 40 L57 44 L50 47 Z"/><circle cx="44" cy="38" r="1.5" fill="currentColor" stroke="none"/><circle cx="56" cy="38" r="1.5" fill="currentColor" stroke="none"/>',
  sailor: '<path d="M33 33 Q50 20 67 33 L62 39 L38 39 Z"/><circle cx="50" cy="48" r="8"/><path d="M32 70 Q50 57 68 70"/><path d="M42 44 Q46 41 50 44 Q54 41 58 44"/>',
  mermaid: '<circle cx="51" cy="24" r="7"/><path d="M51 31 L45 46 L57 46 Z"/><path d="M45 46 Q38 54 42 62"/><path d="M57 46 Q66 54 62 62"/><path d="M51 46 L51 60"/><path d="M51 60 Q64 64 70 76 Q60 78 51 72 Q42 78 32 76 Q38 64 51 60 Z"/><path d="M51 30 Q41 34 40 44"/>',
  lighthouse: '<path d="M41 82 L45 32 L55 32 L59 82 Z"/><path d="M44 52 L56 46 M43 65 L57 59 M42 76 L58 70"/><path d="M43 30 L44 23 L56 23 L57 30 Z"/><path d="M50 23 L50 16 M36 22 L26 15 M64 22 L74 15"/><path d="M36 82 L64 82"/>',
  shoal: '<path d="M22 42 Q32 33 44 38 Q51 41 52 42 Q51 43 44 46 Q32 51 22 42 Z"/><path d="M22 42 L15 35 L15 49 Z"/><path d="M46 60 Q56 51 68 56 Q75 59 76 60 Q75 61 68 64 Q56 69 46 60 Z"/><path d="M46 60 L39 53 L39 67 Z"/><path d="M56 26 Q64 19 74 23 Q79 25 80 26 Q79 27 74 29 Q64 33 56 26 Z"/><path d="M56 26 L50 20 L50 32 Z"/>',
  colony: '<ellipse cx="38" cy="57" rx="16" ry="22"/><path d="M38 41 Q46 51 44 66 Q41 73 38 75 Q35 73 32 66 Q30 51 38 41 Z"/><path d="M38 47 L44 50 L38 53 Z"/><ellipse cx="66" cy="64" rx="11" ry="15"/><path d="M66 53 Q72 60 71 70 Q69 75 66 76 Q63 75 61 70 Q60 60 66 53 Z"/><path d="M66 57 L70 60 L66 62 Z"/><path d="M12 84 Q32 78 52 84 T92 84"/>',
  captain: '<path d="M31 39 Q50 22 69 39 L64 46 L36 46 Z"/><path d="M50 52 L53.2 60.4 L62 60.8 L55.2 66.3 L57.4 75 L50 70 L42.6 75 L44.8 66.3 L38 60.8 L46.8 60.4 Z"/><path d="M33 78 Q50 68 67 78"/>'
};

function colorGlyph(glyph, size) {
  return '<svg viewBox="0 0 10 10" width="' + size + '" height="' + size + '" aria-hidden="true">' + GLYPHS[glyph] + '</svg>';
}

function iconSvg(type, strokeWidth) {
  return '<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="' + (strokeWidth || 3) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[type] + '</svg>';
}

function cardHtml(typeId, opts) {
  opts = opts || {};
  const type = TYPES.find(function (t) { return t.id === typeId; });
  const color = COLORS.find(function (c) { return c.id === opts.color; }) || COLORS[0];
  const w = opts.w || 190;
  const num = opts.num !== undefined ? opts.num : '01/' + String(type.total).padStart(2, '0');
  const numHtml = num ? '<span class="num">' + num + '</span>' : '<span class="num"></span>';
  const cls = ['card'];
  if (opts.compact) cls.push('compact');
  if (opts.back) cls.push('back');
  const accentValue = opts.cssVars ? 'var(--gc-' + color.id + ')' : color.hex;
  const style = '--w:' + w + 'px;--accent:' + accentValue + ';--tapeink:' + color.ink + ';';
  if (opts.back) {
    return '<div class="' + cls.join(' ') + '" style="' + style + '" aria-label="卡背">' +
      '<div class="back-art">' + backSvg() + '</div>' +
      '<div class="back-mark">海盐折纸</div></div>';
  }
  return '<div class="' + cls.join(' ') + '" style="' + style + '" aria-label="' + type.name + ' · ' + color.name + '">' +
    '<div class="tape">' + numHtml + '<span class="glyph" style="color:' + color.ink + '">' + colorGlyph(color.glyph, '100%') + '</span></div>' +
    '<div class="art">' + iconSvg(typeId, opts.stroke || 3) + '</div>' +
    (opts.compact ? '' : '<div class="meta"><div class="name">' + type.name + '</div><div class="en">' + type.en + '</div></div>' +
      '<div class="badge">' + type.badge + '</div>') +
    '</div>';
}

function backSvg() {
  return '<svg viewBox="0 0 200 280" preserveAspectRatio="none" aria-hidden="true">' +
    '<defs><pattern id="wave" width="40" height="28" patternUnits="userSpaceOnUse">' +
    '<path d="M0 20 Q10 12 20 20 T40 20" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.35"/>' +
    '</pattern></defs>' +
    '<rect width="200" height="280" fill="url(#wave)"/>' +
    '</svg>';
}
