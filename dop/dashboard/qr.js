/**
 * A QR code for a short text, drawn in the browser (no library, nothing sent anywhere): byte mode, error correction L,
 * versions 1 to 15 (up to about 520 bytes), the mask with the lowest penalty. Used for the otpauth:// link of an invite.
 * After Project Nayuki's QR Code generator (MIT), cut down to what dop needs.
 * window.dopQr(text) → an <svg> element, or null when the text is too long.
 * TypeScript: built into ui/qr.js by tsc -b (ui-src/tsconfig.json).
 */
(() => {
    const ECC_L = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22];
    const BLOCKS_L = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6];
    const rawModules = (v) => {
        let r = (16 * v + 128) * v + 64;
        if (v >= 2) {
            const n = Math.floor(v / 7) + 2;
            r -= (25 * n - 10) * n - 55;
            if (v >= 7)
                r -= 36;
        }
        return r;
    };
    const dataCodewords = (v) => Math.floor(rawModules(v) / 8) - ECC_L[v] * BLOCKS_L[v];
    const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
    } return z & 0xff; };
    const divisor = (deg) => {
        const r = new Array(deg - 1).fill(0);
        r.push(1);
        let root = 1;
        for (let i = 0; i < deg; i++) {
            for (let j = 0; j < r.length; j++) {
                r[j] = mul(r[j], root);
                if (j + 1 < r.length)
                    r[j] ^= r[j + 1];
            }
            root = mul(root, 2);
        }
        return r;
    };
    const remainder = (data, div) => {
        const r = div.map(() => 0);
        for (const b of data) {
            const f = b ^ r.shift();
            r.push(0);
            div.forEach((c, i) => { r[i] ^= mul(c, f); });
        }
        return r;
    };
    const alignPos = (v) => {
        if (v === 1)
            return [];
        const n = Math.floor(v / 7) + 2;
        const step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
        const out = [6];
        for (let i = 0, pos = v * 4 + 10; i < n - 1; i++, pos -= step)
            out.splice(1, 0, pos);
        return out;
    };
    function encode(text) {
        const bytes = [...new TextEncoder().encode(text)];
        let v = 1;
        for (; v <= 15; v++)
            if (4 + (v < 10 ? 8 : 16) + 8 * bytes.length <= dataCodewords(v) * 8)
                break;
        if (v > 15)
            return null;
        // the data bits: byte mode, the count, the bytes, the end, then padding
        const bits = [];
        const put = (val, n) => { for (let i = n - 1; i >= 0; i--)
            bits.push((val >>> i) & 1); };
        put(4, 4);
        put(bytes.length, v < 10 ? 8 : 16);
        for (const b of bytes)
            put(b, 8);
        const cap = dataCodewords(v) * 8;
        put(0, Math.min(4, cap - bits.length));
        put(0, (8 - (bits.length % 8)) % 8);
        for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11)
            put(p, 8);
        const data = [];
        for (let i = 0; i < bits.length; i += 8)
            data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
        // blocks with their error correction, interleaved
        const nb = BLOCKS_L[v];
        const el = ECC_L[v];
        const raw = Math.floor(rawModules(v) / 8);
        const short = nb - (raw % nb);
        const shortLen = Math.floor(raw / nb);
        const div = divisor(el);
        const blocks = [];
        for (let i = 0, k = 0; i < nb; i++) {
            const d = data.slice(k, k + shortLen - el + (i < short ? 0 : 1));
            k += d.length;
            const e = remainder(d, div);
            if (i < short)
                d.push(0);
            blocks.push(d.concat(e));
        }
        const all = [];
        for (let i = 0; i < blocks[0].length; i++)
            blocks.forEach((b, j) => { if (i !== shortLen - el || j >= short)
                all.push(b[i]); });
        const size = v * 4 + 17;
        const m = Array.from({ length: size }, () => new Array(size).fill(false));
        const fn = Array.from({ length: size }, () => new Array(size).fill(false));
        const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; };
        for (let i = 0; i < size; i++) {
            set(6, i, i % 2 === 0);
            set(i, 6, i % 2 === 0);
        }
        for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
            for (let dy = -4; dy <= 4; dy++)
                for (let dx = -4; dx <= 4; dx++) {
                    const x = cx + dx;
                    const y = cy + dy;
                    const dist = Math.max(Math.abs(dx), Math.abs(dy));
                    if (x >= 0 && x < size && y >= 0 && y < size)
                        set(x, y, dist !== 2 && dist !== 4);
                }
        }
        const al = alignPos(v);
        const last = al.length - 1;
        al.forEach((ax, i) => al.forEach((ay, j) => {
            if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))
                return;
            for (let dy = -2; dy <= 2; dy++)
                for (let dx = -2; dx <= 2; dx++)
                    set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }));
        const format = (mask) => {
            const d = (1 << 3) | mask; // L is 01
            let r = d;
            for (let i = 0; i < 10; i++)
                r = (r << 1) ^ ((r >>> 9) * 0x537);
            const b = ((d << 10) | r) ^ 0x5412;
            const bit = (i) => ((b >>> i) & 1) !== 0;
            for (let i = 0; i <= 5; i++)
                set(8, i, bit(i));
            set(8, 7, bit(6));
            set(8, 8, bit(7));
            set(7, 8, bit(8));
            for (let i = 9; i < 15; i++)
                set(14 - i, 8, bit(i));
            for (let i = 0; i < 8; i++)
                set(size - 1 - i, 8, bit(i));
            for (let i = 8; i < 15; i++)
                set(8, size - 15 + i, bit(i));
            set(8, size - 8, true);
        };
        format(0);
        if (v >= 7) {
            let r = v;
            for (let i = 0; i < 12; i++)
                r = (r << 1) ^ ((r >>> 11) * 0x1f25);
            const b = (v << 12) | r;
            for (let i = 0; i < 18; i++) {
                const bit = ((b >>> i) & 1) !== 0;
                const a = size - 11 + (i % 3);
                const c = Math.floor(i / 3);
                set(a, c, bit);
                set(c, a, bit);
            }
        }
        // the codewords, in the zigzag
        let i = 0;
        for (let right = size - 1; right >= 1; right -= 2) {
            if (right === 6)
                right = 5;
            for (let vert = 0; vert < size; vert++)
                for (let j = 0; j < 2; j++) {
                    const x = right - j;
                    const up = ((right + 1) & 2) === 0;
                    const y = up ? size - 1 - vert : vert;
                    if (!fn[y][x] && i < all.length * 8) {
                        m[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0;
                        i++;
                    }
                }
        }
        const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
            (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
            (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
        const flip = (k) => { for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++)
                if (!fn[y][x] && MASKS[k](x, y))
                    m[y][x] = !m[y][x]; };
        const penalty = () => {
            let p = 0;
            let dark = 0;
            for (let a = 0; a < size; a++) {
                for (const row of [(t) => m[a][t], (t) => m[t][a]]) {
                    let run = 1;
                    for (let t = 1; t <= size; t++) {
                        if (t < size && row(t) === row(t - 1))
                            run++;
                        else {
                            if (run >= 5)
                                p += run - 2;
                            run = 1;
                        }
                    }
                }
            }
            for (let y = 0; y < size; y++)
                for (let x = 0; x < size; x++) {
                    if (m[y][x])
                        dark++;
                    if (x < size - 1 && y < size - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1])
                        p += 3;
                }
            return p + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
        };
        let best = 0;
        let bestP = Infinity;
        for (let k = 0; k < 8; k++) {
            flip(k);
            format(k);
            const pk = penalty();
            if (pk < bestP) {
                bestP = pk;
                best = k;
            }
            flip(k);
        }
        flip(best);
        format(best);
        return m;
    }
    window.dopQr = (text) => {
        const m = encode(text);
        if (!m)
            return null;
        const n = m.length;
        const q = 4;
        let d = '';
        m.forEach((row, y) => row.forEach((on, x) => { if (on)
            d += `M${x + q},${y + q}h1v1h-1z`; }));
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', `0 0 ${n + q * 2} ${n + q * 2}`);
        svg.setAttribute('shape-rendering', 'crispEdges');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'QR code of the sign-in link');
        const bg = document.createElementNS(ns, 'rect');
        bg.setAttribute('width', '100%');
        bg.setAttribute('height', '100%');
        bg.setAttribute('fill', '#fff');
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', d);
        p.setAttribute('fill', '#000');
        svg.append(bg, p);
        return svg;
    };
    window.dopQr.matrix = encode;
})();
