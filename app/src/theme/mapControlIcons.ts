/**
 * Explicit centre-line geometry for map controls. Font icons cannot expose a
 * stroke width independently of their em size. These SVGs use design units,
 * not device pixels; branding/pin assets continue through the existing path.
 */
const thumb = '<path d="M7 10v11H3V10zM7 10l5-8c3 0 3 4 2 7h5a2 2 0 0 1 2 2l-2 8a2 2 0 0 1-2 2H7"/>';
const circle = '<circle cx="12" cy="12" r="9"/>';
export const MAP_CONTROL_SHAPES: Record<string, string> = {
    x: '<path d="m6 6 12 12M6 18 18 6"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    'map-pin': '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    clock: circle + '<path d="M12 6v6l4 2"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    sliders: '<path d="M4 3v4m0 4v10M12 3v10m0 4v4M20 3v4m0 4v10M1 7h6m2 10h6m2-10h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
    users: '<circle cx="9" cy="7" r="4"/><path d="M1 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2M17 3a4 4 0 0 1 0 8m2 3a6 6 0 0 1 4 5v2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>',
    tv: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="m7 2 5 5 5-5"/>',
    award: '<path d="M7 3h10v5a5 5 0 0 1-10 0ZM7 5H3v2a4 4 0 0 0 4 4m10-6h4v2a4 4 0 0 1-4 4M12 13v8m-5 0h10"/>',
    coffee: '<path d="M3 8h14v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3ZM17 8h2a3 3 0 0 1 0 6h-2M6 2v3m4-3v3m4-3v3"/>',
    'glass-mug-variant': '<path d="M4 3h12v18H4ZM16 7h4a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-4M8 7v10m4-10v10"/>',
    wifi: '<path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0m-11 4a6 6 0 0 1 8 0M12 20h.01"/>',
    parking: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
    'snowflake-variant': '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4m15 9-4 1 1 4M6 19l1-4-4-1M18 5l-1 4 4 1"/>',
    music: '<path d="M9 18V5l12-3v13M9 8l12-3"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="18" cy="15" rx="3" ry="3"/>',
    target: circle + '<circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    'billiards-rack': '<path d="M12 2 1 21h22Z"/><circle cx="12" cy="10" r="2"/><circle cx="9" cy="16" r="2"/><circle cx="15" cy="16" r="2"/>',
    moon: '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',
    paw: '<ellipse cx="5" cy="7" rx="2" ry="3"/><ellipse cx="10" cy="4" rx="2" ry="3"/><ellipse cx="16" cy="5" rx="2" ry="3"/><ellipse cx="21" cy="9" rx="2" ry="3"/><path d="M5 18c0-3 4-8 7-8s7 5 7 8-4 2-7 2-7 1-7-2Z"/>',
    'wheelchair-accessibility': '<circle cx="12" cy="3" r="2"/><path d="M12 7v7h6l3 7M12 10h6M8 10a6 6 0 1 0 7 9"/>',
    'eye-off': '<path d="m2 2 20 20M9 5a12 12 0 0 1 13 7 15 15 0 0 1-3 4M6 6a17 17 0 0 0-4 6s4 7 10 7a11 11 0 0 0 5-1M10 10a3 3 0 0 0 4 4"/>',
    'thumbs-up': thumb,
    'thumbs-down': `<g transform="rotate(180 12 12)">${thumb}</g>`,
    'thumb-up': thumb,
    'thumb-down': `<g transform="rotate(180 12 12)">${thumb}</g>`,
    'alert-circle': circle + '<path d="M12 7v6m0 4h.01"/>',
    star: '<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',
    'star-filled': '<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',
    'arrow-left': '<path d="M20 12H4m6-6-6 6 6 6"/>',
    'chevrons-up': '<path d="m6 12 6-6 6 6M6 18l6-6 6 6"/>',
};

// The installed Android Expo Image data-URI loader decodes base64, not
// percent-encoded SVG. The generated document is ASCII; avoid browser-only
// btoa/Node Buffer so the same URI works with Hermes and RN Web.
function asciiBase64(text: string): string {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    let result = '';
    for (let i = 0; i < text.length; i += 3) {
        const a = text.charCodeAt(i), b = text.charCodeAt(i + 1) || 0, c = text.charCodeAt(i + 2) || 0;
        result += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)]
            + (i + 1 < text.length ? alphabet[((b & 15) << 2) | (c >> 6)] : '=')
            + (i + 2 < text.length ? alphabet[c & 63] : '=');
    }
    return result;
}

export function mapControlSvg(name: string, size: number, color: string, strokeWidth: number): string | undefined {
    const shape = MAP_CONTROL_SHAPES[name];
    if (!shape) return undefined;
    // At a rendered `size`, this remains >= 2 CSS px / RN layout units.
    const stroke = Math.max(2, strokeWidth) * 26 / size;
    const filled = name === 'thumb-up' || name === 'thumb-down' || name === 'star-filled';
    const paint = color.replace(/[^#a-zA-Z0-9(),.% -]/g, '');
    return `data:image/svg+xml;base64,${asciiBase64(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-1 -1 26 26" fill="${filled ? paint : 'none'}" stroke="${paint}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`)}`;
}
