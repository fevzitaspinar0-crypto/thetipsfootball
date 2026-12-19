// Verbatim from TheTipsFootball f828546 — do not edit formulas here.
// lib/automatic-sources.ts
export function teamKey(s) {
    const key = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
    const aliases = { fcbarcelona: 'barcelona', fcfamalicao: 'famalicao', fcalverca: 'alverca', alwaslfc: 'alwasl', alahlijeddah: 'alahli', fcbayernmunchen: 'bayernmunich', bayernmunchen: 'bayernmunich', bayern: 'bayernmunich', fcaugsburg: 'augsburg', fsvmainz05: 'mainz', mainz05: 'mainz', '1fsvmainz05': 'mainz', bayer04leverkusen: 'bayerleverkusen', bayerleverkusen: 'bayerleverkusen', borussiadortmund: 'dortmund', borussiamonchengladbach: 'monchengladbach', borussiamgladbach: 'monchengladbach', vflwolfsburg: 'wolfsburg', vflbochum: 'bochum', vfbstuttgart: 'stuttgart', scfreiburg: 'freiburg', svwerderbremen: 'werderbremen', '1fckoln': 'koln', fckoln: 'koln', cologne: 'koln', '1fcunionberlin': 'unionberlin', fcunionberlin: 'unionberlin', rbleipzig: 'rbleipzig', hamburgersv: 'hamburg', fcheidenheim1846: 'heidenheim', '1fcheidenheim1846': 'heidenheim', tsg1899hoffenheim: 'hoffenheim', tsghoffenheim: 'hoffenheim', fcstpauli: 'stpauli' };
    return aliases[key] || key;
}
export const leagueKey = (name) => { const key = typeof name === 'string' ? name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() : ''; return key === 'brasileirão série a' ? 'campeonato brasileiro série a' : key; };
export function exactHistory(rows, fixture, selection, scope, offset = 0) {
    const cutoff = Math.min(Date.now(), Date.parse(fixture.date));
    const keys = [teamKey(fixture.home), teamKey(fixture.away)];
    const isLeague = scope === 'league' || scope === 'leagueExact', league = leagueKey(fixture.league);
    const sample = rows.filter(r => (!isLeague || !!league && leagueKey(r.league) === league) && (scope === 'league' || r.market === selection.market && r.predicted === selection.predicted.toLowerCase()) && (scope !== 'teams' || keys.includes(teamKey(r.home)) || keys.includes(teamKey(r.away))) && Date.parse(r.date) < cutoff && Date.parse(r.settledAt) < cutoff);
    const correct = sample.filter(r => r.correct).length;
    return { leagueKnown: isLeague ? !!league : null, samples: sample.length, correct, rate: sample.length ? Math.round(correct / sample.length * 100) : null, records: sample.slice(offset, offset + 20), offset, nextOffset: offset + 20 < sample.length ? offset + 20 : null };
}
// Request-local index: normalize each historical row once, preserving source order.
export function createHistoryLookup(rows, now = Date.now()) {
    const buckets = new Map(), summaries = new Map();
    const key = (scope, ...parts) => JSON.stringify([scope, ...parts]);
    const add = (k, r) => { let bucket = buckets.get(k); if (!bucket)
        buckets.set(k, bucket = []); bucket.push(r); };
    for (const r of rows) {
        if (!(Date.parse(r.date) < now && Date.parse(r.settledAt) < now))
            continue;
        const pick = [r.market, r.predicted], league = leagueKey(r.league);
        add(key('all', ...pick), r);
        for (const team of new Set([teamKey(r.home), teamKey(r.away)]))
            add(key('teams', team, ...pick), r);
        if (league) {
            add(key('league', league), r);
            add(key('leagueExact', league, ...pick), r);
        }
    }
    return (fixture, selection, scope, offset = 0) => {
        const cutoff = Math.min(now, Date.parse(fixture.date)), league = leagueKey(fixture.league), pick = [selection.market, selection.predicted.toLowerCase()];
        const keys = scope === 'teams' ? [...new Set([teamKey(fixture.home), teamKey(fixture.away)])].map(t => key(scope, t, ...pick)) : [scope === 'all' ? key(scope, ...pick) : scope === 'league' ? key(scope, league) : key(scope, league, ...pick)];
        const cacheKey = JSON.stringify([keys, cutoff]);
        let summary = summaries.get(cacheKey);
        if (!summary) {
            // Team buckets overlap. Restore the original history order without double-counting.
            const members = keys.length > 1 ? new Set(keys.flatMap(k => buckets.get(k) || [])) : null;
            const source = members ? rows.filter(r => members.has(r)) : (buckets.get(keys[0]) || []);
            const sample = cutoff === now ? source : source.filter(r => Date.parse(r.date) < cutoff && Date.parse(r.settledAt) < cutoff);
            const correct = sample.reduce((n, r) => n + (r.correct ? 1 : 0), 0);
            summary = { sample, correct };
            summaries.set(cacheKey, summary);
        }
        const { sample, correct } = summary;
        return { leagueKnown: scope === 'league' || scope === 'leagueExact' ? !!league : null, samples: sample.length, correct, rate: sample.length ? Math.round(correct / sample.length * 100) : null, records: sample.slice(offset, offset + 20), offset, nextOffset: offset + 20 < sample.length ? offset + 20 : null };
    };
}
// lib/daily-tip.ts
export function wilson(correct, n) { if (!n)
    return 0; const z = 1.96, p = correct / n; return (p + z * z / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n); }
// lib/foot-coupons.ts
export function evaluateFootPick(market, predicted, h, a) {
    if (!Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0)
        return null;
    const p = predicted.toLowerCase();
    if (market === '1x2')
        return p === 'home' ? h > a : p === 'draw' ? h === a : p === 'away' ? h < a : null;
    if (market === 'dc')
        return p === '1x' ? h >= a : p === 'x2' ? a >= h : p === '12' ? h !== a : null;
    if (market === 'btts')
        return p === 'yes' ? h > 0 && a > 0 : p === 'no' ? h === 0 || a === 0 : null;
    if (['ou15', 'ou25', 'ou35'].includes(market)) {
        const line = Number(market.slice(2)) / 10;
        return p === 'over' ? h + a > line : p === 'under' ? h + a < line : null;
    }
    if (market === 'cs' && /^\d+-\d+$/.test(p))
        return p === h + '-' + a;
    return null;
}
// lib/foot-labels.ts
export function footPredictionLabel(market, predicted) {
    const pick = predicted.toLowerCase();
    const category = { best: 'En iyi tahmin', banker: 'Banko', goals: 'Gol tercihi', result: 'Sonuç tercihi', both: 'KG tercihi', value: 'Değer tercihi' };
    if (category[market]) {
        const parts = pick.split('/');
        return category[market] + ' · ' + (parts.length === 2 ? footPredictionLabel(parts[0], parts[1]) : predicted);
    }
    if (market === '1x2')
        return { home: 'MS 1 · Ev sahibi kazanır', draw: 'MS X · Beraberlik', away: 'MS 2 · Deplasman kazanır' }[pick] || `MS · ${predicted}`;
    if (market === 'dc')
        return { '1x': '1X · Ev sahibi veya beraberlik', x2: 'X2 · Beraberlik veya deplasman', '12': '12 · Ev sahibi veya deplasman' }[pick] || `Çifte şans · ${predicted}`;
    if (market === 'btts')
        return pick === 'yes' ? 'KG Var' : pick === 'no' ? 'KG Yok' : `KG · ${predicted}`;
    if (['ou15', 'ou25', 'ou35'].includes(market) && ['over', 'under'].includes(pick))
        return market.slice(2, 3) + ',' + market.slice(3) + ' ' + (pick === 'over' ? 'Üst' : 'Alt');
    if (market === 'cs')
        return 'Skor · ' + predicted;
    return market + ' · ' + predicted;
}
export function unescapeHtml(s) { return s.replace(/&#x([a-f0-9]+);/gi, (_, v) => String.fromCodePoint(parseInt(v, 16))).replace(/&#(\d+);/g, (_, v) => String.fromCodePoint(+v)).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&nbsp;/g, ' '); }
export function parseHtml(html) {
    const root = { tag: 'root', attrs: {}, children: [], text: '' }, stack = [root];
    const safe = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
    for (const m of safe.matchAll(/<\/?[a-zA-Z][^>]*>|[^<]+/g)) {
        const token = m[0];
        if (!token.startsWith('<')) {
            stack.at(-1).children.push({ tag: '#text', attrs: {}, children: [], text: unescapeHtml(token) });
            continue;
        }
        const tag = token.match(/^<\/?([\w-]+)/)[1].toLowerCase();
        if (token.startsWith('</')) {
            const i = stack.map(n => n.tag).lastIndexOf(tag);
            if (i > 0)
                stack.splice(i);
            continue;
        }
        const attrs = {};
        for (const a of token.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))
            attrs[a[1].toLowerCase()] = unescapeHtml(a[2] ?? a[3] ?? a[4]);
        const node = { tag, attrs, children: [], text: '' };
        stack.at(-1).children.push(node);
        if (!/\/>$/.test(token) && !['meta', 'img', 'br', 'hr', 'input', 'link', 'source', 'wbr', 'area', 'embed'].includes(tag))
            stack.push(node);
    }
    return root;
}
export function nodes(root, predicate) { const found = []; function visit(n) { if (predicate(n))
    found.push(n); n.children.forEach(visit); } visit(root); return found; }
export const hasClass = (n, c) => (n.attrs.class || '').split(/\s+/).includes(c);
export const textOf = (n) => (n.text + n.children.map(textOf).join('')).replace(/\s+/g, ' ').trim();
export const byClass = (n, c) => nodes(n, x => hasClass(x, c));
function validPercent(values, count) { return values.length === count && values.every(v => Number.isFinite(v) && v >= 0 && v <= 100) && Math.abs(values.reduce((a, b) => a + b, 0) - 100) <= 2; }
export function parseForebet(html) {
    const root = parseHtml(html), rows = [];
    // Forebet's public all.js changeDate uses offset = 60 * (cookievalue - 2).
    // No timezone cookie is sent: server date_bah is the site's default UTC+02:00.
    for (const n of byClass(root, 'rcnt')) {
        const home = byClass(n, 'homeTeam')[0], away = byClass(n, 'awayTeam')[0], time = byClass(n, 'date_bah')[0], prob = byClass(n, 'fprc')[0], tip = byClass(n, 'forepr')[0];
        const stamp = time && textOf(time).match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}:\d{2})$/), values = prob ? nodes(prob, x => x.tag === 'span').map(x => Number(textOf(x))) : [];
        if (!home || !away || !stamp || !tip || !validPercent(values, 3) || !['1', 'X', '2'].includes(textOf(tip)))
            continue;
        const date = `${stamp[3]}-${stamp[2]}-${stamp[1]}T${stamp[4]}:00+02:00`;
        if (!Number.isFinite(Date.parse(date)))
            continue;
        const anchor = nodes(n, x => x.tag === 'a' && !!x.attrs.href && x.attrs.href.includes('/matches/'))[0];
        const url = new URL(anchor?.attrs.href || '/en/football-predictions', 'https://www.forebet.com');
        if (url.protocol !== 'https:' || url.hostname !== 'www.forebet.com')
            continue;
        rows.push({ home: textOf(home), away: textOf(away), date: new Date(date).toISOString(), values, tip: textOf(tip), url: url.href });
    }
    if (!rows.length)
        throw new Error('Forebet: takım, saat ve MS tahmini doğrulanamadı; sayfa yapısı değişmiş olabilir.');
    return rows;
}
export function parseVitibet(html) {
    const root = parseHtml(html), rows = [];
    for (const n of byClass(root, 'livescore-match-row')) {
        if (n.attrs['data-status'] !== 'scheduled')
            continue;
        const teams = byClass(n, 'livescore-team-name').map(textOf), date = byClass(n, 'local-time')[0]?.attrs['data-time'];
        const values = byClass(n, 'pct-item').map(x => Number(textOf(byClass(x, 'prob-val')[0] || x).replace('%', ''))), tip = byClass(n, 'tip-indicator-circle')[0];
        if (teams.length !== 2 || !date || !/[+-]\d{2}:\d{2}$|Z$/.test(date) || !Number.isFinite(Date.parse(date)) || !validPercent(values, 3) || !tip)
            continue;
        const pick = textOf(tip);
        if (!['1', 'X', '2', '1X', 'X2', '12'].includes(pick))
            continue;
        if (!n.attrs.href)
            continue;
        const url = new URL(n.attrs.href, 'https://www.vitibet.com');
        if (url.protocol !== 'https:' || url.hostname !== 'www.vitibet.com')
            continue;
        rows.push({ id: n.attrs['data-fid'], home: teams[0], away: teams[1], date: new Date(date).toISOString(), values, tip: pick, url: url.href });
    }
    if (!rows.length && !byClass(root, 'livescore-match-row').length)
        throw new Error('Vitibet: başlama saati ve tahmini doğrulanmış gelecek maç bulunamadı.');
    return rows;
}
export function parseFootInsights(html) {
    const root = parseHtml(html), rows = [], seen = new Set();
    let locked = 0;
    for (const n of nodes(root, x => x.tag === 'a' && hasClass(x, 'prow'))) {
        const href = n.attrs.href, time = nodes(n, x => x.tag === 'time')[0]?.attrs.datetime, teams = byClass(n, 'tn').map(textOf);
        if (!href?.startsWith('/predictions/') || teams.length !== 2 || !time || !/[+-]\d{2}:\d{2}$|Z$/.test(time) || !Number.isFinite(Date.parse(time)) || Date.parse(time) <= Date.now() || seen.has(href))
            continue;
        seen.add(href);
        if (nodes(n, x => x.attrs['data-lock-tip'] !== undefined || hasClass(x, 'is-lock')).length) {
            locked++;
            continue;
        }
        const description = byClass(n, 'sr-only')[0], prefix = teams[0] + ' vs ' + teams[1] + ' prediction, ';
        const caption = description ? textOf(description) : '', league = caption.startsWith(prefix) ? caption.slice(prefix.length).match(/^(.*?), (?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} [A-Za-z]{3}(?:\.|,)/)?.[1]?.trim() || null : null;
        const selections = [];
        for (const [cls, market] of [['mw', 'result'], ['goals', 'goals'], ['btts', 'btts']]) {
            const cell = byClass(n, cls)[0], sel = cell && byClass(cell, 'x-sel')[0];
            if (!sel)
                continue;
            const selection = parseFootSelection(market, textOf(sel), teams);
            if (selection) {
                const trustNode = byClass(cell, 'x-p')[0], m = trustNode && textOf(trustNode).match(/^Trust (10(?:\.0)?|[0-9](?:\.[0-9])?)$/), tx = m ? Number(m[1]) : null;
                selections.push({ ...selection, trust: tx === null ? null : Math.round(tx), trustX: tx });
            }
        }
        if (selections.length)
            rows.push({ home: teams[0], away: teams[1], league, date: new Date(time).toISOString(), url: new URL(href, 'https://footinsights.com').href, selections });
    }
    if (!rows.length && !locked)
        throw new Error('FootInsights halka açık tahmin sayfası doğrulanamadı.');
    return { rows, locked };
}
export function parseFootSelection(market, label, teams) {
    let code = '', pick = '';
    if (market === 'result') {
        const value = label.toLowerCase(), home = teams[0].toLowerCase(), away = teams[1].toLowerCase();
        code = '1x2';
        pick = value === home || value === home + ' win' ? 'home' : value === away || value === away + ' win' ? 'away' : value === 'draw' ? 'draw' : '';
        if (!pick) {
            code = 'dc';
            pick = [home + ' or draw', 'draw or ' + home].includes(value) ? '1x' : [away + ' or draw', 'draw or ' + away].includes(value) ? 'x2' : [home + ' or ' + away, away + ' or ' + home].includes(value) ? '12' : '';
        }
    }
    if (market === 'goals') {
        const m = label.match(/^(Over|Under) (1\.5|2\.5|3\.5)$/);
        if (m) {
            code = 'ou' + m[2].replace('.', '');
            pick = m[1].toLowerCase();
        }
    }
    if (market === 'btts' && ['Yes', 'No'].includes(label)) {
        code = 'btts';
        pick = label.toLowerCase();
    }
    if (code && pick) {
        const display = code === '1x2' ? { home: 'MS 1 · Ev sahibi kazanır', draw: 'MS X · Beraberlik', away: 'MS 2 · Deplasman kazanır' }[pick] : code === 'dc' ? { '1x': '1X · Ev sahibi veya beraberlik', x2: 'X2 · Beraberlik veya deplasman', '12': '12 · Ev sahibi veya deplasman' }[pick] : code === 'btts' ? (pick === 'yes' ? 'KG Var' : 'KG Yok') : code.slice(2, 3) + ',' + code.slice(3) + ' ' + (pick === 'over' ? 'Üst' : 'Alt');
        return { market: code, predicted: pick, label: display, sourceLabel: label };
    }
    return null;
}
// lib/automatic-sources.ts csvRows
export function csvRows(csv) {
    const rows = [];
    let row = [], value = '', quoted = false;
    for (let i = 0; i < csv.length; i++) {
        const c = csv[i];
        if (c === '"') {
            if (quoted && csv[i + 1] === '"') {
                value += '"';
                i++;
            }
            else
                quoted = !quoted;
        }
        else if (c === ',' && !quoted) {
            row.push(value);
            value = '';
        }
        else if (c === '\n' && !quoted) {
            row.push(value.replace(/\r$/, ''));
            rows.push(row);
            row = [];
            value = '';
        }
        else
            value += c;
    }
    if (value || row.length) {
        row.push(value.replace(/\r$/, ''));
        rows.push(row);
    }
    if (quoted)
        throw new Error('CSV tamamlanmamış.');
    return rows;
}
// lib/foot-insights.ts historyRows
export function historyRows(csv, includePublishedAt = false) {
    const [header, ...raw] = csvRows(csv);
    if (!header?.includes('correct') || !header.includes('home_team') || !header.includes('predicted'))
        throw new Error('FootInsights geçmiş sütunları doğrulanamadı.');
    const get = (r, k) => r[header.indexOf(k)] || '', seen = new Set(), rows = [];
    for (const r of raw) {
        const date = get(r, 'kickoff_utc'), settledAt = get(r, 'settled_at'), correct = get(r, 'correct');
        if (!['true', 'false'].includes(correct) || !Number.isFinite(Date.parse(date)) || !Number.isFinite(Date.parse(settledAt)) || Date.parse(date) >= Date.now() || Date.parse(settledAt) > Date.now() || Date.parse(settledAt) < Date.parse(date))
            continue;
        const market = get(r, 'market'), predicted = get(r, 'predicted').toLowerCase(), home = get(r, 'home_team'), away = get(r, 'away_team'), url = get(r, 'match_url');
        if (!home || !away || !/^https:\/\/footinsights\.com\/predictions\//.test(url))
            continue;
        const key = JSON.stringify([date, teamKey(home), teamKey(away), market, predicted]);
        if (seen.has(key))
            continue;
        seen.add(key);
        rows.push({ date, settledAt, home, away, league: get(r, 'league').trim() || null, market, predicted, actual: get(r, 'actual'), correct: correct === 'true', score: get(r, 'home_goals') + '–' + get(r, 'away_goals'), url, modelVersion: get(r, 'model_version'), ...(includePublishedAt ? { publishedAt: get(r, 'published_at') } : {}) });
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date));
}
// lib/manual-analysis.ts
export const manualPredictionTypes = ['ou15/over', 'ou15/under', 'ou25/over', 'ou25/under', 'ou35/over', 'ou35/under', 'btts/yes', 'btts/no', '1x2/home', '1x2/draw', '1x2/away', 'dc/1x', 'dc/12', 'dc/x2'];
export const manualCandidateKey = (c) => JSON.stringify([c.fixture.url, c.fixture.date, c.selection.market, c.selection.predicted]);
// lib/match-archive.ts
export const archiveMetrics = {
    homeFormPoints: 'Ev sahibi · son 10 maçta maç başı puan', awayFormPoints: 'Deplasman · son 10 maçta maç başı puan',
    homeGoals: 'Ev sahibi · maç başı attığı gol', awayGoals: 'Deplasman · maç başı attığı gol',
    homeConceded: 'Ev sahibi · maç başı yediği gol', awayConceded: 'Deplasman · maç başı yediği gol',
    homeCleanSheets: 'Ev sahibi · gol yemediği maç (%)', awayCleanSheets: 'Deplasman · gol yemediği maç (%)',
    homeOver25: 'Ev sahibi · 2,5 Üst biten maç (%)', awayOver25: 'Deplasman · 2,5 Üst biten maç (%)',
    homeBtts: 'Ev sahibi · karşılıklı gol olan maç (%)', awayBtts: 'Deplasman · karşılıklı gol olan maç (%)',
    h2hGoals: 'İkili geçmiş · maç başı gol', h2hOver25: 'İkili geçmiş · 2,5 Üst (%)',
};
const metricKeys = Object.keys(archiveMetrics);
const two = (n) => Math.round(n * 100) / 100;
const team = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function archiveKey(f) { return f.url.replace(/\/$/, '') + '|' + new Date(f.date).toISOString(); }
export function validateArchiveFilter(raw) {
    if (raw === undefined)
        return;
    const f = raw;
    if (!f || !Array.isArray(f.rules) || f.rules.length > 56 || (f.bestOnly !== undefined && f.bestOnly !== true))
        throw new Error('Maç verisi koşullarını kontrol edin.');
    const rules = new Map();
    for (const r of f.rules) {
        if (!r || !Object.hasOwn(archiveMetrics, r.metric) || !['gte', 'lte', 'between'].includes(r.op) || typeof r.value !== 'number' || !Number.isFinite(r.value) || r.value < 0 || r.value > 100)
            throw new Error('Geçerli bir maç verisi eşiği girin.');
        if (r.op === 'between' && (typeof r.max !== 'number' || !Number.isFinite(r.max) || r.max < r.value || r.max > 100))
            throw new Error('Geçerli bir aralık girin.');
        const key = r.metric + ':' + r.op, old = rules.get(key);
        const value = two(r.value);
        if (!old || (r.op === 'gte' ? value > old.value : value < old.value))
            rules.set(key, { metric: r.metric, op: r.op, value, ...(r.op === 'between' ? { max: two(r.max) } : {}) });
    }
    return rules.size || f.bestOnly ? { rules: [...rules.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, r]) => r), ...(f.bestOnly ? { bestOnly: true } : {}) } : undefined;
}
export function archiveRuleMatches(values, r) {
    const v = values[r.metric];
    return v !== undefined && (r.op === 'between' ? v >= r.value && v <= r.max : r.op === 'gte' ? v >= r.value : v <= r.value);
}
export function archiveFilterMatches(f, s, filter) {
    return !filter || !!f && (!filter.bestOnly || f.best?.market === s.market && f.best.predicted === s.predicted.toLowerCase()) && filter.rules.every(r => archiveRuleMatches(f.values, r));
}
const markets = /^(1x2\/(home|draw|away)|dc\/(1x|12|x2)|ou(15|25|35)\/(over|under)|btts\/(yes|no))$/;
export function indexMatchArchive(history) {
    const fixtures = new Map(), byTeam = new Map(), aliases = new Map();
    function addAlias(short, full) { const k = team(short), v = team(full); if (k && v) {
        let a = aliases.get(k);
        if (!a)
            aliases.set(k, a = new Set());
        a.add(v);
    } }
    for (const row of history) {
        if (typeof row.score !== 'string' || !/^\d+–\d+$/.test(row.score) || typeof row.url !== 'string' || !/^https:\/\/footinsights\.com\/predictions\/[a-z0-9-]+\/$/.test(row.url))
            continue;
        const start = Date.parse(row.date), settledAt = Date.parse(row.settledAt);
        if (!Number.isFinite(start) || !Number.isFinite(settledAt) || start >= settledAt)
            continue;
        const id = archiveKey(row), goals = row.score.split('–').map(Number);
        let f = fixtures.get(id);
        if (!f) {
            f = { id, home: row.home, away: row.away, date: new Date(start).toISOString(), url: row.url, league: row.league, values: {}, settledAt, start, score: row.score, goals };
            fixtures.set(id, f);
        }
        // Conflicting results must not enter form statistics.
        else if (f.score !== row.score)
            f.settledAt = Infinity;
        else if (row.market === 'best' && markets.test(row.predicted) && Date.parse(row.publishedAt) < start && (!f.best || Date.parse(row.publishedAt) < Date.parse(f.best.publishedAt))) {
            const [market, predicted] = row.predicted.split('/');
            f.best = { market, predicted, correct: row.correct, publishedAt: row.publishedAt };
        }
        if (!f.best && row.market === 'best' && markets.test(row.predicted) && Date.parse(row.publishedAt) < start) {
            const [market, predicted] = row.predicted.split('/');
            f.best = { market, predicted, correct: row.correct, publishedAt: row.publishedAt };
        }
    }
    for (const f of fixtures.values()) {
        if (!Number.isFinite(f.settledAt))
            continue;
        for (const name of new Set([team(f.home), team(f.away)])) {
            let list = byTeam.get(name);
            if (!list)
                byTeam.set(name, list = []);
            list.push(f);
        }
        const names = new URL(f.url).pathname.replace(/^\/predictions\/|\/$/g, '').replace(/-\d{4}-\d{2}-\d{2}$/, '').split('-vs-');
        if (names.length === 2) {
            addAlias(names[0], f.home);
            addAlias(names[1], f.away);
        }
    }
    for (const list of byTeam.values())
        list.sort((a, b) => b.start - a.start || a.id.localeCompare(b.id));
    function resolve(k) { if (byTeam.has(k))
        return k; const matches = aliases.get(k); return matches?.size === 1 ? [...matches][0] : k; }
    function valuesFor(f, cutoff, url) {
        const values = {}, slug = url?.split('/').at(-2)?.replace(/-\d{4}-\d{2}-\d{2}$/, '').split('-vs-') ?? [];
        const resolveSide = (name, i) => { const base = resolve(team(name)); return byTeam.has(base) ? base : resolve(team(slug[i] ?? name)); };
        const home = resolveSide(f.home, 0), away = resolveSide(f.away, 1);
        for (const [side, k] of [['home', home], ['away', away]]) {
            const recent = (byTeam.get(k) ?? []).filter(m => m.start < cutoff && m.settledAt < cutoff).slice(0, 10);
            if (recent.length < 3)
                continue;
            const n = recent.length, counts = { FormPoints: 0, Goals: 0, Conceded: 0, CleanSheets: 0, Over25: 0, Btts: 0 };
            for (const m of recent) {
                const [scored, conceded] = team(m.home) === k ? m.goals : [m.goals[1], m.goals[0]];
                counts.FormPoints += scored > conceded ? 3 : scored === conceded ? 1 : 0;
                counts.Goals += scored;
                counts.Conceded += conceded;
                counts.CleanSheets += conceded === 0 ? 100 : 0;
                counts.Over25 += scored + conceded >= 3 ? 100 : 0;
                counts.Btts += scored > 0 && conceded > 0 ? 100 : 0;
            }
            for (const [name, count] of Object.entries(counts))
                values[(side + name)] = two(count / n);
        }
        const h2h = (byTeam.get(home) ?? []).filter(m => m.start < cutoff && m.settledAt < cutoff && (team(m.home) === away || team(m.away) === away)).slice(0, 10);
        if (home !== away && h2h.length >= 3) {
            const totals = h2h.map(m => m.goals[0] + m.goals[1]);
            values.h2hGoals = two(totals.reduce((a, b) => a + b, 0) / h2h.length);
            values.h2hOver25 = two(totals.filter(v => v >= 3).length / h2h.length * 100);
        }
        return values;
    }
    function historical(row) {
        const { goals, settledAt, start, ...f } = row;
        return { ...f, values: valuesFor(row, start, row.url) };
    }
    return { fixtures, valuesFor, historical };
}
export const minArchiveExamples = 2;
export function archiveSupportPercent(value = 75) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 1 || value > 100)
        throw new Error('Örneklerde görülme oranı %1–100 arasında olmalı.');
    return value;
}
export function archiveSupportMinimum(count, percent = 75) { return Math.max(1, Math.ceil(count * archiveSupportPercent(percent) / 100)); }
export function deriveArchiveRules(fixtures, percent = 75) {
    if (fixtures.length < minArchiveExamples || new Set(fixtures.map(f => f.id)).size !== fixtures.length)
        throw new Error('En az iki farklı arşiv maçı seçin.');
    const minimum = archiveSupportMinimum(fixtures.length, percent);
    return metricKeys.flatMap(metric => {
        const values = fixtures.map(f => f.values[metric]).filter((n) => n !== undefined).sort((a, b) => a - b);
        if (values.length < minimum)
            return [];
        const preferLow = metric.endsWith('Conceded'), op = preferLow ? 'lte' : 'gte', value = preferLow ? values[minimum - 1] : values[values.length - minimum];
        const matched = values.filter(v => preferLow ? v <= value : v >= value).length;
        let start = 0;
        for (let i = 1; i + minimum <= values.length; i++)
            if (values[i + minimum - 1] - values[i] < values[start + minimum - 1] - values[start])
                start = i;
        const low = values[start], high = values[start + minimum - 1];
        return [{ metric, op, value, matched, missing: fixtures.length - values.length, range: { value: low, max: high, matched: values.filter(v => v >= low && v <= high).length } }];
    });
}
export function archiveReference(examples, filter) {
    const reference = {};
    for (const { metric } of filter.rules) {
        const values = examples.flatMap(f => f.values[metric] === undefined ? [] : [f.values[metric]]).sort((a, b) => a - b);
        if (!values.length)
            continue;
        const middle = Math.floor(values.length / 2), center = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
        reference[metric] = { center, scale: Math.max(values.at(-1) - values[0], Math.abs(center) * .1, .1) };
    }
    return reference;
}
export function scoreArchiveMatch(f, selection, filter, reference = {}) {
    const checks = filter.rules.map(rule => {
        const value = f.values[rule.metric];
        const state = value === undefined ? 'missing' : archiveRuleMatches(f.values, rule) ? 'matched' : 'missed';
        return { rule, value, state };
    });
    const best = !filter.bestOnly ? null : !f.best ? 'missing' : f.best.market === selection.market && f.best.predicted === selection.predicted.toLowerCase() ? 'matched' : 'missed';
    const total = checks.length + Number(best !== null), matched = checks.filter(c => c.state === 'matched').length + Number(best === 'matched');
    const metrics = [...new Set(filter.rules.map(rule => rule.metric))].filter(metric => reference[metric]);
    const distance = metrics.length ? metrics.reduce((sum, metric) => {
        const { center, scale } = reference[metric], value = f.values[metric];
        return sum + (value === undefined ? 1 : Math.min(1, Math.abs(value - center) / scale));
    }, 0) / metrics.length : null;
    return { checks, best, total, matched, score: total ? two(matched * 100 / total) : 0, distance };
}
export function archiveListCounts(matches) {
    return matches.reduce((totals, m) => { totals[m.status]++; return totals; }, { pending: 0, won: 0, lost: 0 });
}
function verifiedArchiveBest(best, date) {
    return !!best && Date.parse(best.publishedAt ?? '') < Date.parse(date) && markets.test(best.market + '/' + best.predicted);
}
export function archiveListMatch(f) {
    const { id, home, away, date, url, league } = f, { score, matched, total } = f.fit;
    const best = verifiedArchiveBest(f.best, date) ? { market: f.best.market, predicted: f.best.predicted, publishedAt: f.best.publishedAt } : undefined;
    const first = f.selections?.[0], pick = first && markets.test(first.market + '/' + first.predicted) ? { market: first.market, predicted: first.predicted, label: first.label, trust: Number.isInteger(first.trust) ? first.trust : null } : undefined;
    const couponPicks = f.couponPicks?.filter(p => markets.test(p.market + '/' + p.predicted)).map(({ market, predicted, label, trust, trustX, conditionFit }) => ({ market, predicted, label, conditionFit, trust: Number.isInteger(trust) ? trust : null, ...(Number.isFinite(trustX) ? { trustX } : {}) }));
    return { id, home, away, date, url, league, fit: { score, matched, total }, ...(couponPicks?.length ? { couponPicks } : {}), ...(pick ? { firstPick: pick } : {}), ...(best ? { best } : {}), status: 'pending' };
}
export function settleArchiveList(matches, index, now = Date.now()) {
    return matches.map(match => {
        const source = index.fixtures.get(match.id);
        if (!source || !(Date.parse(match.date) < now && source.settledAt <= now))
            return match;
        const published = verifiedArchiveBest(source.best, match.date) ? source.best : undefined;
        const best = match.best ?? published;
        // A later feed may show a different pick. Do not change one already saved,
        // or apply the verdict for that different pick to the saved selection.
        const compatible = best && published && best.market === published.market && best.predicted === published.predicted;
        const status = compatible && typeof published.correct === 'boolean' ? (published.correct ? 'won' : 'lost') : match.status;
        return { ...match, ...(source.score ? { score: source.score } : {}), ...(best ? { best } : {}), status };
    });
}
export const archiveHistoryScopes = ['teams', 'all', 'league', 'leagueExact'];
export const archiveHistoryLabels = { teams: 'Takımların geçmişinde aynı tahmin', all: 'Genel geçmişte aynı tahmin', league: 'Lig geçmişi', leagueExact: 'Aynı ligde aynı tahmin' };
export function validateArchiveHistory(raw) {
    if (raw === undefined)
        return;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw new Error('Geçmiş eşiklerini kontrol edin.');
    const { scopes, minTrust } = raw;
    if (!scopes || typeof scopes !== 'object' || Array.isArray(scopes) || Object.keys(scopes).some(k => !archiveHistoryScopes.includes(k)))
        throw new Error('Geçerli geçmiş ölçütü seçin.');
    const clean = { scopes: {} };
    if (minTrust !== undefined) {
        if (!Number.isInteger(minTrust) || minTrust < 0 || minTrust > 10)
            throw new Error('Trust 0–10 arasında olmalı.');
        clean.minTrust = minTrust;
    }
    for (const key of archiveHistoryScopes)
        if (scopes[key] !== undefined) {
            const v = scopes[key];
            if (!v || !Number.isInteger(v.samples) || v.samples < 1 || v.samples > 1000000 || [v.rate, v.wilson].some(n => typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 100))
                throw new Error('Geçmiş eşiklerini kontrol edin.');
            clean.scopes[key] = { samples: v.samples, rate: v.rate, wilson: v.wilson };
        }
    return clean.minTrust !== undefined || Object.keys(clean.scopes).length ? clean : undefined;
}
export function checkArchiveHistory(f, pick, filter, lookup, wilson) {
    const evidence = {}, conditions = [];
    let passed = true;
    if (filter)
        for (const key of archiveHistoryScopes) {
            const threshold = filter.scopes[key];
            if (!threshold)
                continue;
            const h = lookup(f, pick, key);
            if (!h.samples || h.leagueKnown === false) {
                passed = false;
                conditions.push({ label: archiveHistoryLabels[key], state: 'missing' });
                continue;
            }
            const rate = h.correct / h.samples * 100, lower = wilson(h.correct, h.samples) * 100;
            evidence[key] = { samples: h.samples, correct: h.correct, rate: two(rate), wilson: two(lower) };
            const met = h.samples >= threshold.samples && rate >= threshold.rate && lower >= threshold.wilson;
            conditions.push({ label: archiveHistoryLabels[key], state: met ? 'matched' : 'missed', detail: `${h.samples}/${threshold.samples} kayıt · Başarı %${two(rate)} / %${threshold.rate} · Wilson %${two(lower)} / %${threshold.wilson}` });
            if (!met)
                passed = false;
        }
    const missingTrust = filter?.minTrust !== undefined && !Number.isInteger(pick.trust);
    const trustOkay = filter?.minTrust === undefined || !missingTrust && pick.trust >= filter.minTrust;
    if (filter?.minTrust !== undefined)
        conditions.push({ label: `En düşük Trust: ${filter.minTrust}/10`, state: missingTrust ? 'missing' : trustOkay ? 'matched' : 'missed', detail: missingTrust ? undefined : `${pick.trust}/10` });
    return { passed: passed && trustOkay, missingTrust, evidence, conditions };
}
export function archivePublishedPicks(history, start, end) {
    const picks = new Map();
    for (const row of history) {
        const kickoff = Date.parse(row.date);
        if (!(kickoff >= start && kickoff < end && Date.parse(row.publishedAt) < kickoff) || typeof row.predicted !== 'string')
            continue;
        const pick = row.predicted.includes('/') ? row.predicted : row.market + '/' + row.predicted;
        if (!markets.test(pick))
            continue;
        const key = archiveKey(row), [market, predicted] = pick.split('/');
        let list = picks.get(key);
        if (!list)
            picks.set(key, list = new Map());
        if (!list.has(pick))
            list.set(pick, { market, predicted, trust: null });
    }
    return picks;
}
export function archiveMinScore(value) {
    if (value === undefined)
        return undefined;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100)
        throw new Error('En az eşleşme puanı 0–100 arasında olmalı.');
    return two(value);
}
// Compare the effective rules and thresholds. The sample matches and their
// reference values are specific to an analysis, as are its date and name.
export function archiveCouponFilterSignature(settings) {
    if (!settings)
        return null;
    try {
        const filter = validateArchiveFilter(settings.filter), history = validateArchiveHistory(settings.historyFilter), minScore = archiveMinScore(settings.minScore);
        return filter || history ? JSON.stringify([filter ?? null, history ?? null, minScore ?? 0]) : null;
    }
    catch {
        return null;
    }
}
const archiveDayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' });
export function archiveFixtureDay(value) { return archiveDayFormatter.format(value); }
export function archiveExampleDays(now = Date.now()) {
    return Array.from({ length: 90 }, (_, i) => archiveFixtureDay(now - i * 86400000));
}
export function filterArchiveExamples(rows, types, onlyWon) {
    const wanted = new Set(types);
    return rows.filter(f => (!onlyWon || f.best?.correct === true) && (!wanted.size || !!f.best && wanted.has(f.best.market + '/' + f.best.predicted.toLowerCase())));
}
// Port of app/api/match-archive/route.ts (derive/search/save-coupon) and lib/foot-account.ts
// for the browser. Logic kept line-for-line; storage handled by the page.
const istDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul'});
export function decodeHistory(h){
 const out=new Array(h.rows.length);
 for(let i=0;i<h.rows.length;i++){
  const r=h.rows[i],d=h.t0+r[0]*60000,[market,predicted]=h.picks[r[6]].split('|'),league=h.leagues[r[5]];
  const row={date:new Date(d).toISOString(),settledAt:new Date(d+r[1]).toISOString(),home:h.teams[r[3]],away:h.teams[r[4]],league:league==='\u0000'?null:league,market,predicted,correct:r[7]===1,score:h.scores[r[8]],url:'https://footinsights.com/predictions/'+h.urls[r[9]],modelVersion:h.models[r[10]]};
  row.publishedAt=r[2]===null?'':new Date(d+r[2]).toISOString();
  out[i]=row;
 }
 return out;
}
// lib/foot-account.ts accountFootRows (snapshot passed in)
export function accountFootRows(data,now=Date.now()){
 const captured=Date.parse(data?.capturedAt),expired=!Number.isFinite(captured)||captured>now+120000||now-captured>7*86400000;
 const rows=[],rejected=[];
 if(expired)return {rows,capturedAt:data?.capturedAt||null,expired,observed:data?.rows?.length||0,rejected};
 for(const raw of data.rows||[]){
  if(!Array.isArray(raw)||![8,9,10].includes(raw.length))continue;const [home,away,date,path,league,result,goals,btts,trusts]=raw;
  if([home,away,date,path].some(x=>typeof x!=='string'||!x.length)||!/(?:Z|[+-]\d{2}:\d{2})$/i.test(date)||!Number.isFinite(Date.parse(date))||Date.parse(date)<=now||Date.parse(date)<=captured)continue;
  const stamp=path.match(/^\/predictions\/[a-z0-9-]+-(\d{4}-\d{2}-\d{2})\/$/)?.[1];
  if(!stamp||!Number.isFinite(Date.parse(stamp))||Math.abs(Date.parse(stamp)-Date.parse(date.slice(0,10)))>86400000){rejected.push({home,away,date,reason:'Kaynak bağlantısındaki tarih ile başlama tarihi çelişiyor.'});continue;}
  const selections=[['result',result],['goals',goals],['btts',btts]].flatMap(([kind,label])=>typeof label==='string'?(()=>{const s=parseFootSelection(kind,label,[home,away]);if(!s)return [];const t=trusts?.[kind],tx=trusts?.x?.[kind];return [{...s,trust:Number.isInteger(t)&&t>=0&&t<=10?t:null,...(Number.isFinite(tx)&&tx>=0&&tx<=10?{trustX:tx}:{})}];})():[]);
  if(!selections.length)continue;
  rows.push({home,away,date:new Date(date).toISOString(),url:'https://footinsights.com'+path,league:typeof league==='string'?league:null,selections,capturedAt:data.capturedAt,entryMode:'account_import'});
 }
 const unique=[...new Map(rows.map(r=>[JSON.stringify([r.home,r.away,r.date]),r])).values()];
 return {rows:unique,capturedAt:data.capturedAt,expired:false,observed:data.rows.length,rejected};
}
export function createStore(history,snapshot){
 const archive=indexMatchArchive(history);
 return {history,snapshot,archive,istDay};
}
// GET ?dates=… → example fixtures
export function exampleFixtures(S,days){
 const allowed=new Set(archiveExampleDays());
 if(days.length>90||days.some(d=>!allowed.has(d)))throw new Error('Örnek maçlar için son 90 günden tarih seçin.');
 const selectedDays=new Set(days);
 const ordered=[...S.archive.fixtures.values()].filter(f=>Number.isFinite(f.settledAt)&&(!selectedDays.size||selectedDays.has(istDay.format(f.start)))).sort((a,b)=>b.start-a.start);
 const rows=selectedDays.size?ordered:ordered.slice(0,40);
 return rows.map(f=>S.archive.historical(f));
}
export function deriveFromExamples(S,ids,supportPercent){
 if(!Array.isArray(ids)||ids.length<minArchiveExamples||new Set(ids).size!==ids.length)throw new Error('En az iki farklı arşiv maçı seçin.');
 const sp=archiveSupportPercent(supportPercent);
 const examples=ids.map(id=>{const f=S.archive.fixtures.get(id);if(!f||!Number.isFinite(f.settledAt))throw new Error('Örnek maçlardan biri arşivde bulunamadı.');return S.archive.historical(f);});
 return {suggestions:deriveArchiveRules(examples,sp),bestCount:examples.filter(f=>f.best?.correct===true).length,examples};
}
// body: {analysisDate, ids, filter, historyFilter, minScore, rangeMode, supportPercent, filterName}; preset: saved filter (optional)
// Saved records keep at most 300 example ids (only informative; conditions and reference come from all examples)
export function capIds(ids){return Array.isArray(ids)?ids.slice(0,300):[];}
export function cleanTypes(v){return Array.isArray(v)?[...new Set(v.filter(x=>typeof x==='string'&&/^[a-z0-9_]+\/[^/]{1,20}$/i.test(x)))].slice(0,16):[];}
export function typeLabel(k){const [m,p]=String(k).split('/');try{return footPredictionLabel(m,p);}catch{return k;}}
function lockAwareList(matches,excl){
 const k=p=>p.market+'/'+p.predicted;
 return matches.flatMap(f=>{const m=archiveListMatch(f);
  // rank = position in the tip list as the app shows it (1 = first)
  const order=(f.couponPicks??f.selections??[]).map(k),rk=p=>{const i=order.indexOf(k(p));return i>=0?i+1:undefined;};
  if(m.couponPicks)m.couponPicks=m.couponPicks.map(p=>({...p,rank:rk(p)}));if(m.firstPick)m.firstPick={...m.firstPick,rank:rk(m.firstPick)};
  if(!excl.size)return [m];
  const locked=(m.couponPicks||[]).filter(p=>excl.has(k(p))).map(({market,predicted,label})=>({market,predicted,label}));
  if(m.firstPick&&excl.has(k(m.firstPick))){const alt=(m.couponPicks||[]).find(p=>!excl.has(k(p)));if(!alt)return [];m.firstPick={market:alt.market,predicted:alt.predicted,label:alt.label,trust:alt.trust,trustX:alt.trustX,rank:alt.rank};}
  if(m.couponPicks)m.couponPicks=m.couponPicks.filter(p=>!excl.has(k(p)));
  return [{...m,...(locked.length?{lockedTips:locked}:{})}];});
}
// Multi-arm presets: each arm has its own types and conditions; results are merged (one tip per match, best arm first).
export function archiveSearch(S,body,preset){
 if(!preset?.arms?.length)return archiveSearch1(S,body,preset);
 const arms=[...preset.arms].map((a,i)=>({...a,i})).sort((a,b)=>(b.rate??0)-(a.rate??0));
 const res=arms.map(a=>{const types=new Set(a.types||[]);const p={...preset,arms:undefined,filter:a.filter||{rules:[]},historyFilter:a.historyFilter,minScore:a.minScore??preset.minScore,excludeTypes:ALL_TYPES.filter(t=>!types.has(t))};
  try{return {a,r:archiveSearch1(S,body,p)};}catch(e){return {a,r:null,err:e};}}).filter(x=>x.r);
 if(!res.length)return archiveSearch1(S,body,{...preset,arms:undefined});
 const base=res[0].r,mm=new Map(),lm=new Map();
 for(const {a,r} of res){for(const m of r.matches)if(!mm.has(m.id))mm.set(m.id,{...m,arm:{i:a.i,label:a.label||(a.types||[]).map(typeLabel).join('+')}});
  for(const m of r.listMatches)if(!lm.has(m.id))lm.set(m.id,{...m,arm:{i:a.i,label:a.label||(a.types||[]).map(typeLabel).join('+')}});}
 const capF=arr=>{if(!preset.dailyCap)return arr;const ord=[...arr].sort((x,y)=>x.arm.r-y.arm.r),per=new Map(),keep=new Set();for(const m of ord){const d=String(m.date).slice(0,10),c=per.get(d)||0;if(c<preset.dailyCap){per.set(d,c+1);keep.add(m.id);}}return arr.filter(m=>keep.has(m.id));};
 const rk=new Map(arms.map((a,j)=>[a.i,j]));for(const m of [...mm.values(),...lm.values()])m.arm.r=rk.get(m.arm.i);
 const matches=capF([...mm.values()]).sort((x,y)=>x.date.localeCompare(y.date)),listMatches=capF([...lm.values()]).sort((x,y)=>x.date.localeCompare(y.date));
 return {...base,matches,listMatches,settings:{...base.settings,filterName:preset.name??base.settings.filterName,arms:arms.map(a=>({types:a.types,label:a.label,rate:a.rate}))},checked:res.reduce((n,x)=>n+(x.r.checked||0),0)};
}
function archiveSearch1(S,body,preset){
 const now=Number.isFinite(body?.now)?body.now:Date.now(),today=istDay.format(now);
 const validDay=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 if(body.analysisDate!==undefined&&!validDay(body.analysisDate))throw new Error('Geçerli bir analiz tarihi seçin.');
 const analysisDate=body.analysisDate??today,historicalDay=analysisDate<today;
 const archive=S.archive;
 const idsList=preset?.ids??body.ids??[];
 if(!Array.isArray(idsList)||(idsList.length!==0&&idsList.length<minArchiveExamples)||new Set(idsList).size!==idsList.length)throw new Error('En az iki farklı arşiv maçı seçin.');
 const historical=f=>archive.historical(f);
 const selected=idsList.flatMap(id=>{const f=archive.fixtures.get(id);return f&&Number.isFinite(f.settledAt)?[f]:[];});
 if(!preset&&selected.length!==idsList.length)throw new Error('Örnek maçlardan biri arşivde bulunamadı.');
 const supportPercent=archiveSupportPercent(preset?.supportPercent??body.supportPercent);
 let filter=validateArchiveFilter(preset?.filter??body.filter);
 if(!preset&&body.rangeMode===true&&filter?.rules.some(r=>r.op!=='between')){
  const ranges=selected.length>=minArchiveExamples?deriveArchiveRules(selected.map(historical),supportPercent):[];
  filter=validateArchiveFilter({...filter,rules:filter.rules.map(rule=>{
   if(rule.op==='between')return rule;
   const range=ranges.find(r=>r.metric===rule.metric)?.range;
   if(!range)throw new Error('Aralık belirlemek için bu koşula ait yeterli örnek maç verisi yok.');
   return {metric:rule.metric,op:'between',value:range.value,max:range.max};
  })});
 }
 const historyFilter=validateArchiveHistory(preset?preset.historyFilter:body.historyFilter);
 if(!filter&&!historyFilter)throw new Error('En az bir arşiv, geçmiş veya Trust koşulu seçin.');
 const minScore=archiveMinScore(preset?preset.minScore:body.minScore);
 const rangeMode=preset?preset.rangeMode===true:body.rangeMode===true;
 const useFilter=filter??{rules:[]};
 const excludeTypes=cleanTypes(preset?preset.excludeTypes:body.excludeTypes),excl=new Set(excludeTypes);
 const reference=preset?.reference??archiveReference(selected.map(historical),useFilter);
 const start=Date.parse(analysisDate+'T00:00:00+03:00'),end=start+86400000;
 const lookup=Object.values(historyFilter?.scopes??{}).some(Boolean)?createHistoryLookup(S.history,historicalDay?start:now):()=>({samples:0,correct:0});
 const historicPicks=historicalDay?archivePublishedPicks(S.history,start,end):null;
 const upcoming=accountFootRows(S.snapshot,now);
 const fixtures=historicPicks?[...archive.fixtures.values()].filter(f=>f.start>=start&&f.start<end&&Number.isFinite(f.settledAt)).map(f=>({...f,selections:[...(historicPicks.get(f.id)??new Map()).values()]})):upcoming.rows.filter(f=>Date.parse(f.date)>now&&istDay.format(new Date(f.date))===analysisDate);
 let missingTrust=0,checked=0;
 const rankedMatches=fixtures.flatMap(f=>{
  const id=archiveKey(f),cutoff=historicalDay?start:Math.min(now,Date.parse(f.capturedAt)||now);
  const values=archive.valuesFor(f,cutoff,f.url);
  const fixture={id,home:f.home,away:f.away,date:f.date,url:f.url,league:f.league,values,best:historicPicks?f.best:undefined};
  const evidenceByPick=new Map(),conditionsByPick=new Map();
  const picks=f.selections.flatMap(pick=>{
   checked++;
   const gate=checkArchiveHistory(f,pick,historyFilter,lookup,wilson);
   evidenceByPick.set(pick,gate.evidence);conditionsByPick.set(pick,gate.conditions);
   if(gate.missingTrust)missingTrust++;
   if(!gate.passed)return [];
   return [{pick,gate,fit:scoreArchiveMatch(fixture,pick,useFilter,reference)}];
  }).sort((a,b)=>b.fit.matched-a.fit.matched||(b.pick.trust??-1)-(a.pick.trust??-1));
  const isL=p=>excl.has(p.market+'/'+p.predicted);
  const top=picks[0];
  if(!top||filter&&!top.fit.matched)return [];
  const gateCount=Object.keys(historyFilter?.scopes??{}).length+Number(historyFilter?.minTrust!==undefined);
  const total=top.fit.total+gateCount,matched=top.fit.matched+gateCount;
  const selections=picks.filter(p=>p.fit.matched===top.fit.matched).sort((a,b)=>isL(a.pick)-isL(b.pick)).map(({pick,gate})=>{
   const scores=historicalDay&&f.score?String(f.score).split('–').map(Number):[];
   const correctness=scores.length===2?evaluateFootPick(pick.market,pick.predicted,scores[0],scores[1]):null;
   return {...pick,label:pick.label||footPredictionLabel(pick.market,pick.predicted),history:gate.evidence,...(isL(pick)?{locked:true}:{}),...(correctness===null?{}:{outcome:{score:f.score,correct:correctness}})};
  });
  const options=f.selections.map(p=>{
   const fit=scoreArchiveMatch(fixture,p,useFilter,reference);
   const conditions=fit.checks.map(({rule,value,state})=>({
    label:archiveMetrics[rule.metric]+' '+(rule.op==='between'?`${rule.value}–${rule.max}`:`${rule.op==='gte'?'≥':'≤'} ${rule.value}`),state,detail:value===undefined?undefined:`Maç değeri: ${value}`
   }));
   if(fit.best)conditions.push({label:'Best Tip',state:fit.best});
   conditions.push(...(conditionsByPick.get(p)??[]));
   const total=conditions.length,matched=conditions.filter(c=>c.state==='matched').length;
   // Evidence for every enabled scope, also when the pick failed the gate (shown as "Veri yok" when absent).
   return {...p,label:p.label||footPredictionLabel(p.market,p.predicted),history:evidenceByPick.get(p),...(isL(p)?{locked:true}:{}),conditionFit:{conditions,total,matched,score:total?Math.round(matched*10000/total)/100:0}};
  });
  const byKey=new Map(options.map(p=>[p.market+'/'+p.predicted,p]));
  const optionMap=new Map();
  for(const p of [...selections,...options]){const key=p.market+'/'+p.predicted;if(!optionMap.has(key))optionMap.set(key,byKey.get(key)??p);}
  const couponPicks=historicalDay?undefined:[...optionMap.values()].slice(0,3);
  return [{...fixture,fit:{...top.fit,score:total?Math.round(matched*10000/total)/100:0,matched,total},selections,couponPicks}];
 }).sort((a,b)=>b.fit.matched-a.fit.matched||(a.fit.distance??Infinity)-(b.fit.distance??Infinity)||a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const matches=[...new Map(rankedMatches.filter(f=>minScore===undefined||f.fit.score>=minScore).map(f=>[f.id,f])).values()];
 const LL=preset?.lockLists&&((preset.lockLists.leagues||[]).length||(preset.lockLists.teams||[]).length)?preset.lockLists:null,lockOn=!!(LL&&preset.lockOn),lgS=new Set(LL?.leagues||[]),tmS=new Set(LL?.teams||[]);
 const matchesL=LL?matches.map(f=>{const h=[];if(lgS.has(f.league||''))h.push('lig');if(tmS.has(f.home)||tmS.has(f.away))h.push('takım');if(!h.length)return f;const lk=x=>({...x,locked:true});return lockOn?{...f,lockList:h,lockOn:true,selections:(f.selections||[]).map(lk),...(f.couponPicks?{couponPicks:f.couponPicks.map(lk)}:{})}:{...f,lockList:h};}):matches;
 const settings={...(LL?{lockLists:LL,lockOn}:{}),searchDate:analysisDate,filterName:preset?.name??(typeof body.filterName==='string'&&body.filterName.trim()&&body.filterName.length<=60?body.filterName:'Arşiv araması'),filter,historyFilter,minScore,rangeMode,supportPercent,ids:idsList,reference,...(excludeTypes.length?{excludeTypes}:{})};
 return {lookupNow:historicalDay?start:now,matches:matchesL,listMatches:historicalDay?[]:lockAwareList(matchesL.filter(f=>!f.lockOn),excl),settings,filter,historyScopes:archiveHistoryScopes.filter(scope=>!!historyFilter?.scopes[scope]),analysisDate,historical:historicalDay,checked,missingTrust,upcomingExpired:upcoming.expired};
}
// action 'save-archive-coupon' (coupon built from a search's list matches)
export function buildArchiveCoupon(search,requested,chosenPicks,groupName){
 const payload={...search.settings,matches:search.listMatches};
 if(!payload.matches.length||payload.matches.some(m=>!m.firstPick))throw new Error('Bu aramada ilk tahminler kayıtlı değil. Seçilen günü yeniden analiz et.');
 if(requested!==undefined&&(!Array.isArray(requested)||!requested.length||new Set(requested).size!==requested.length))throw new Error('En az bir maç seçin.');
 const chosen=new Set(requested),matches=requested===undefined?payload.matches:payload.matches.filter(m=>chosen.has(m.id));
 if(requested!==undefined&&matches.length!==chosen.size)throw new Error('Arama sonucunda olmayan maç seçildi.');
 chosenPicks=chosenPicks??{};
 const key=p=>p.market+'/'+p.predicted;
 const selected=matches.map(m=>{
  const options=m.couponPicks??[m.firstPick],keys=chosenPicks[m.id]??[];
  if(!Array.isArray(keys)||keys.length>3||new Set(keys).size!==keys.length||keys.some(k=>!options.some(p=>key(p)===k)))throw new Error('Bu maç için geçerli tahminleri seçin.');
  return keys.length?options.filter(p=>keys.includes(key(p))):[options.find(p=>key(p)===key(m.firstPick))??m.firstPick];
 });
 const legs=matches.flatMap((m,i)=>selected[i].map(p=>{
  const {home,away,date,url,league}=m,fixture={home,away,date,url,league};
  const {conditionFit,...pick}=p,selection={...pick,label:p.label||footPredictionLabel(p.market,p.predicted)};
  const archiveFit=conditionFit??m.fit;
  return {key:manualCandidateKey({fixture,selection}),fixture,selection,score:archiveFit.score,archiveFit,...(m.lockedTips?.length?{lockedTips:m.lockedTips}:{})};
 }));
 const filterName=groupName??payload.filterName;
 return {kind:'manual-analysis-coupon',date:payload.searchDate,archiveSearch:{filterName,searchDate:payload.searchDate,filter:payload.filter,historyFilter:payload.historyFilter,minScore:payload.minScore,rangeMode:payload.rangeMode,supportPercent:payload.supportPercent,ids:capIds(payload.ids),...(Array.isArray(payload.ids)&&payload.ids.length>300?{exampleCount:payload.ids.length}:{}),reference:payload.reference,...(payload.excludeTypes?.length?{excludeTypes:payload.excludeTypes}:{})},legs};
}
// lib/automatic-results.ts automaticScore + lib/manual-coupon-results.ts status rule
export function legScore(leg,home,away,manual,now=Date.now(),sourceLabel){
 if(![home,away].every(n=>Number.isInteger(n)&&n>=0&&n<=99))throw new Error('Skorlar 0–99 arasında tam sayı olmalı.');
 if(!Number.isFinite(Date.parse(leg.fixture?.date))||Date.parse(leg.fixture.date)>now)throw new Error('Başlamamış veya tarihi doğrulanamayan maça skor girilemez.');
 const won=evaluateFootPick(leg.selection.market,leg.selection.predicted,home,away);
 if(won===null)throw new Error('Bu tahmin türü skorla değerlendirilemiyor.');
 return {status:won?'won':'lost',score:`${home} – ${away}`,home,away,manual,source:manual?'Elle girildi':(sourceLabel||'FootInsights CSV'),checkedAt:new Date(now).toISOString()};
}
const hasScore=r=>Number.isInteger(r?.home)&&Number.isInteger(r?.away)&&r.home>=0&&r.home<=99&&r.away>=0&&r.away<=99&&['won','lost'].includes(r.status);
export function couponStatus(c,matches){
 const results=(c.legs||[]).map(l=>matches[manualCandidateKey(l)]);
 return results.some(r=>hasScore(r)&&r.status==='lost')?'lost':results.length>0&&results.every(r=>hasScore(r)&&r.status==='won')?'won':'pending';
}
// Settle from FootInsights archive scores. Manual scores are kept.
// pageScores: Map(url → {home_goals,away_goals}) of full-time scores read from the FootInsights predictions page (robot).
export function settleCoupon(S,c,previous,now=Date.now(),pageScores){
 const matches={...(previous.matches||{})};let updated=0,missing=0;
 for(const leg of c.legs||[]){
  const k=manualCandidateKey(leg);if(matches[k]?.manual)continue;
  const f=S.archive.fixtures.get(archiveKey(leg.fixture));
  let h,a,src;
  if(f&&Number.isFinite(f.settledAt)&&f.settledAt<=now&&f.score){[h,a]=f.score.split('–').map(Number);src='FootInsights CSV';}
  else{const p=pageScores?.get(leg.fixture?.url);if(p){h=p.home_goals;a=p.away_goals;src='FootInsights sayfası';}}
  if(src===undefined){missing++;continue;}
  const before=JSON.stringify([matches[k]?.home,matches[k]?.away,matches[k]?.status]);
  try{matches[k]=legScore(leg,h,a,false,now,src);if(JSON.stringify([h,a,matches[k].status])!==before)updated++;}catch{missing++;}
 }
 return {result:{...previous,matches,status:couponStatus(c,matches),updatedAt:new Date(now).toISOString()},updated,missing};
}
export function manualScore(c,previous,key,home,away,now=Date.now()){
 const leg=(c.legs||[]).find(l=>manualCandidateKey(l)===key);if(!leg)throw new Error('Kupondaki maç bulunamadı.');
 const matches={...(previous.matches||{}),[key]:legScore(leg,home,away,true,now)};
 return {...previous,matches,status:couponStatus(c,matches),updatedAt:new Date(now).toISOString()};
}
// v3: page upload helpers. A saved FootInsights predictions page → snapshot rows in lib/foot-account-data.json format.
export function cleanFootHtml(html){return html.replace(/­|&shy;/g,'');}
export function pageLeagues(html){const lg=new Map();for(const sec of html.split(/<section\b/).slice(1)){const n=sec.match(/<h3 class="n">([^<]*)<\/h3>/)?.[1];if(!n)continue;for(const m of sec.matchAll(/href="(\/predictions\/[a-z0-9-]+\/)"/g))if(!lg.has(m[1]))lg.set(m[1],unescapeHtml(n).trim());}return lg;}
export function pageOdds(html){const out=new Map();for(const m of html.matchAll(/<a href="(\/predictions\/[a-z0-9-]+-\d{4}-\d{2}-\d{2}\/)"[^>]*class="prow[^"]*"[^>]*>([\s\S]*?)<\/a>/g)){if(out.has(m[1]))continue;const o={};for(const c of m[2].split('<span class="xcell ').slice(1)){const k=c.match(/^(mw|goals|btts)\b/)?.[1],v=c.match(/class="x-odd">(\d{1,3}(?:\.\d{1,3})?)</)?.[1];if(k&&v&&+v>1)o[k==='mw'?'result':k]=+v;}if(Object.keys(o).length)out.set(m[1],o);}return out;}
export function snapshotFromPage(rawHtml,capturedAt){
 const html=cleanFootHtml(rawHtml),page=parseFootInsights(html),lg=pageLeagues(html),od=pageOdds(html);
 const kind=m=>m==='1x2'||m==='dc'?'result':m==='btts'?'btts':'goals';
 const rows=page.rows.map(r=>{const path=new URL(r.url).pathname,by={},trust={};for(const s of r.selections){by[kind(s.market)]=s.sourceLabel;if(Number.isInteger(s.trust))trust[kind(s.market)]=s.trust;if(Number.isFinite(s.trustX))(trust.x||(trust.x={}))[kind(s.market)]=s.trustX;}
  const o=od.get(path),oo={};if(o)for(const k of Object.keys(by))if(by[k]&&o[k])oo[k]=o[k];return [r.home,r.away,r.date,path,r.league??lg.get(path)??null,by.result??null,by.goals??null,by.btts??null,trust,...(Object.keys(oo).length?[oo]:[])];});
 return {capturedAt,meta:{mode:'saved signed-in page',source:'https://footinsights.com/predictions/',locked:page.locked},rows,stats:{matches:rows.length,selections:page.rows.reduce((n,r)=>n+r.selections.length,0),withTrust:page.rows.reduce((n,r)=>n+r.selections.filter(s=>Number.isInteger(s.trust)).length,0),withOdds:rows.reduce((n,r)=>n+Object.keys(r[9]||{}).length,0),locked:page.locked}};
}
// HTML inside a Safari .webarchive (binary plist keeps the main page bytes unchanged)
export function htmlFromWebArchive(bytes){
 const u8=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),dec=new TextDecoder('utf-8');
 const head=dec.decode(u8.subarray(0,8));
 if(!head.startsWith('bplist')){return dec.decode(u8);}
 const lo=c=>c>=65&&c<=90?c+32:c,find=(needle,from=0)=>{const n=new TextEncoder().encode(needle);outer:for(let i=from;i<=u8.length-n.length;i++){for(let j=0;j<n.length;j++)if(lo(u8[i+j])!==n[j])continue outer;return i;}return -1;};
 const start=find('<!doctype html');if(start<0)throw new Error('Arşivde sayfa bulunamadı.');
 const end=find('</html>',start);if(end<0)throw new Error('Arşivdeki sayfa eksik.');
 return dec.decode(u8.subarray(start,end+7));
}

// Full-time scores from a FootInsights predictions page. Extra time / penalties / live / postponed rows are skipped.
export function finishedScoresFromPage(rawHtml,checkedAt){
 const html=cleanFootHtml(rawHtml),out=new Map();
 for(const m of html.matchAll(/<a href="(\/predictions\/[a-z0-9-]+-\d{4}-\d{2}-\d{2}\/)"[^>]*>([\s\S]*?)<\/a>\s*<\/li>/g)){
  const [,path,body]=m;if(out.has(path))continue;
  if(!/<span class="ft">FT<\/span>/.test(body))continue;
  const sc=[...body.matchAll(/<span class="sc tnum[^"]*">(\d{1,2})<\/span>/g)].map(x=>+x[1]);
  const tn=[...body.matchAll(/<span class="tn[^"]*">([^<]+)<\/span>/g)].map(x=>unescapeHtml(x[1]).trim());
  if(sc.length!==2||tn.length<2)continue;
  const sr=body.match(/<span class="sr-only">([^<]*?)\s(\d{1,2})–(\d{1,2})\s/);
  if(sr&&(+sr[2]!==sc[0]||+sr[3]!==sc[1]))continue;
  out.set(path,{url:'https://footinsights.com'+path,home:tn[0],away:tn[1],home_goals:sc[0],away_goals:sc[1],checkedAt});
 }
 return [...out.values()];
}

// ---------- v8: coupon analysis (descriptive statistics over saved coupons; formulas above unchanged) ----------
const metricKeysA=Object.keys(archiveMetrics);
const r2=n=>Math.round(n*100)/100,trn=n=>String(r2(n)).replace('.',',');
export function wl(won,n){return n?r2(wilson(won,n)*100):0;}
export function rate(won,n){return n?r2(won/n*100):0;}
// One row per saved prediction, with its result and the archive values recomputed at save time.
export function analysisLegs(S,coupons){
 const out=[];
 for(const c of coupons){
  const s=c.snapshot||{},a=s.archiveSearch||{};
  for(const leg of s.legs||[]){
   const key=manualCandidateKey(leg),res=c.result?.matches?.[key];
   const status=res&&(res.status==='won'||res.status==='lost')?res.status:'pending';
   const start=Date.parse(leg.fixture?.date),cutoff=Math.min(Date.parse(c.createdAt)||start,start);
   let values={};try{values=S.archive.valuesFor(leg.fixture,Number.isFinite(cutoff)?cutoff:Date.now(),leg.fixture.url)||{};}catch{}
   out.push({coupon:c,leg,key,status,res,values,trust:Number.isInteger(leg.selection?.trust)?leg.selection.trust:null,type:leg.selection.market+'/'+leg.selection.predicted,label:leg.selection.label||footPredictionLabel(leg.selection.market,leg.selection.predicted),score:leg.score??leg.archiveFit?.score??null,settings:a});
  }
 }
 return out;
}
const count=items=>({won:items.filter(i=>i.status==='won').length,n:items.length});
export function breakdown(items,keyFn){
 const m=new Map();for(const i of items){const k=keyFn(i);if(!m.has(k))m.set(k,[]);m.get(k).push(i);}
 return [...m.entries()].map(([k,v])=>{const c=count(v);return {key:k,...c,rate:rate(c.won,c.n),wilson:wl(c.won,c.n)};}).sort((a,b)=>b.n-a.n);
}
const median=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:r2((s[m-1]+s[m])/2);};
export function compareMetrics(items,filter){
 const used=new Set((filter?.rules||[]).map(r=>r.metric));
 return metricKeysA.map(k=>{
  const w=items.filter(i=>i.status==='won'&&Number.isFinite(i.values[k])).map(i=>i.values[k]),l=items.filter(i=>i.status==='lost'&&Number.isFinite(i.values[k])).map(i=>i.values[k]);
  const sum=a=>a.length?{min:Math.min(...a),med:median(a),max:Math.max(...a),n:a.length}:null;
  const sw=sum(w),sl=sum(l);
  // separation: share of won values outside the lost range-overlap, a simple 0..1 indicator
  let sep=0;if(sw&&sl){const over=[...w,...l].filter(v=>v>=Math.max(sw.min,sl.min)&&v<=Math.min(sw.max,sl.max)).length;sep=r2(1-over/(w.length+l.length));}
  return {metric:k,label:archiveMetrics[k],inFilter:used.has(k),won:sw,lost:sl,sep};
 });
}
// Best single threshold on one metric. Items without the value fail the rule (as in the original scorer).
function bestCut(items,metric,ops,current){
 const base=count(items),vals=[...new Set(items.map(i=>i.values[metric]).filter(Number.isFinite))].sort((a,b)=>a-b);
 let best=null;
 for(const op of ops)for(const t of vals){
  if(current!==undefined&&(op==='gte'?t<=current:t>=current))continue;
  const kept=items.filter(i=>Number.isFinite(i.values[metric])&&(op==='gte'?i.values[metric]>=t:i.values[metric]<=t)),k=count(kept);
  const removedLost=(base.n-base.won)-(k.n-k.won),removedWon=base.won-k.won;
  if(removedLost<1||k.n<2||k.won<Math.ceil(base.won*0.6))continue;
  const w=wl(k.won,k.n);
  if(w<=wl(base.won,base.n))continue;
  if(!best||w>best.wAfter||(w===best.wAfter&&k.n>best.after.n))best={metric,op,value:t,after:k,removedLost,removedWon,wAfter:w};
 }
 return best;
}
let weakBase=0;const weakOf=(after,removedLost)=>weakBase<20||after.n<10||removedLost<2;
export function suggestions(items,settings){
 const settled=items.filter(i=>i.status!=='pending'),base=count(settled),wBase=wl(base.won,base.n),out=[];
 weakBase=base.n;if(base.n<3)return out;
 const filter=settings?.filter||{rules:[]};
 for(const rule of filter.rules||[]){
  const bounds=rule.op==='between'?[['gte',rule.value],['lte',rule.max]]:[[rule.op,rule.value]];
  for(const [op,cur] of bounds){
   const b=bestCut(settled,rule.metric,[op],cur);if(!b)continue;
   const next={...filter,rules:filter.rules.map(r=>r!==rule?r:rule.op==='between'?(op==='gte'?{...r,value:b.value}:{...r,max:b.value}):{...r,value:b.value})};
   out.push({kind:'tighten',metric:rule.metric,text:`${archiveMetrics[rule.metric]}: ${op==='gte'?'alt':'üst'} sınırı ${trn(cur)} → ${trn(b.value)} yap`,before:base,after:b.after,wBefore:wBase,wAfter:b.wAfter,removedLost:b.removedLost,removedWon:b.removedWon,weak:weakOf(b.after,b.removedLost),filter:next});
  }
 }
 const used=new Set((filter.rules||[]).map(r=>r.metric));
 const adds=metricKeysA.filter(k=>!used.has(k)).map(k=>bestCut(settled,k,['gte','lte'])).filter(Boolean).sort((a,b)=>b.wAfter-a.wAfter||b.removedLost-a.removedLost).slice(0,3);
 for(const b of adds)out.push({kind:'add',metric:b.metric,text:`Yeni koşul ekle: ${archiveMetrics[b.metric]} ${b.op==='gte'?'≥':'≤'} ${trn(b.value)}`,before:base,after:b.after,wBefore:wBase,wAfter:b.wAfter,removedLost:b.removedLost,removedWon:b.removedWon,weak:weakOf(b.after,b.removedLost),filter:{...filter,rules:[...(filter.rules||[]),{metric:b.metric,op:b.op,value:b.value}]}});
 for(const t of breakdown(settled,i=>i.type))if(t.n>=2&&t.rate<rate(base.won,base.n)-15){const rest=count(settled.filter(i=>i.type!==t.key));if(rest.n)out.push({kind:'type',text:`“${footPredictionLabel(...t.key.split('/'))}” tahminlerini bu filtrede seçme (${t.won}/${t.n})`,before:base,after:rest,wBefore:wBase,wAfter:wl(rest.won,rest.n),removedLost:(t.n-t.won),removedWon:t.won,weak:weakOf(rest,t.n-t.won),excludeType:t.key});}
 const trusts=[...new Set(settled.map(i=>i.trust).filter(Number.isInteger))].sort((a,b)=>a-b);let bt=null;
 for(const t of trusts.slice(1)){const kept=settled.filter(i=>Number.isInteger(i.trust)&&i.trust>=t),k=count(kept),rl=(base.n-base.won)-(k.n-k.won);if(rl<1||k.n<2)continue;const w=wl(k.won,k.n);if(w>wBase&&(!bt||w>bt.wAfter))bt={t,after:k,wAfter:w,removedLost:rl,removedWon:base.won-k.won};}
 if(bt)out.push({kind:'trust',text:`En düşük Trust’ı ${bt.t}/10 yap`,before:base,after:bt.after,wBefore:wBase,wAfter:bt.wAfter,removedLost:bt.removedLost,removedWon:bt.removedWon,weak:weakOf(bt.after,bt.removedLost),minTrust:bt.t});
 out.push(...extraSuggestions(settled,settings,base));
 return out.sort((a,b)=>(a.weak-b.weak)||(b.wAfter-b.wBefore)-(a.wAfter-a.wBefore));
}
// Per-leg rule check against a filter (uses the original scorer).
export function legChecks(item,filter,reference){
 if(!filter?.rules?.length)return [];
 const fit=scoreArchiveMatch({values:item.values},item.leg.selection,{rules:filter.rules},reference||{});
 return fit.checks.map(({rule,value,state})=>{
  let near=false;if(Number.isFinite(value)&&state==='matched'){const lims=rule.op==='between'?[rule.value,rule.max]:[rule.value];near=lims.some(l=>Math.abs(value-l)<=Math.max(Math.abs(l)*0.08,0.05));}
  return {rule,label:archiveMetrics[rule.metric],limit:rule.op==='between'?`${trn(rule.value)}–${trn(rule.max)}`:`${rule.op==='gte'?'≥':'≤'} ${trn(rule.value)}`,value,state,near};
 });
}
// Backtest one filter over past days (historical searches; Trust is not published for past days, so minTrust is ignored).
export function backtestDay(S,settings,filter,day,excludeTypes){
 const hf=settings.historyFilter?{scopes:settings.historyFilter.scopes||{}}:undefined;
 const preset={name:'test',filter,historyFilter:hf&&Object.keys(hf.scopes).length?hf:undefined,minScore:settings.minScore,rangeMode:false,supportPercent:settings.supportPercent,ids:settings.ids||[],reference:settings.reference||{},excludeTypes:excludeTypes??settings.excludeTypes};
 if(!validateArchiveFilter(filter)&&!preset.historyFilter)return {won:0,n:0,list:[]};
 const r=archiveSearch(S,{analysisDate:day},preset);let won=0,n=0;const list=[];
 const need=settings.minScore??100;
 for(const m of r.matches){if(m.fit.score<need)continue;const p=(m.selections||[]).find(s=>s.outcome&&!s.locked);if(!p)continue;n++;if(p.outcome.correct)won++;list.push({id:m.id,home:m.home,away:m.away,date:m.date,league:m.league,url:m.url,label:p.label,fit:m.fit.score,score:p.outcome.score,correct:p.outcome.correct});}
 return {won,n,list};
}

// ---------- v10: all archive days, shown-tip and outcome filters for example matches ----------
// Every Istanbul day that has at least one settled fixture, newest first (no 90-day cap).
export function archiveAllDays(S){
 if(S._days)return S._days;
 const set=new Set();for(const f of S.archive.fixtures.values())if(Number.isFinite(f.settledAt))set.add(istDay.format(f.start));
 return S._days=[...set].sort().reverse();
}
export function exampleFixturesAll(S,days){
 const allowed=new Set(archiveAllDays(S));
 if(days.some(d=>!allowed.has(d)))throw new Error('Seçilen günlerden birinde arşiv verisi yok.');
 const sel=new Set(days);
 return [...S.archive.fixtures.values()].filter(f=>Number.isFinite(f.settledAt)&&sel.has(istDay.format(f.start))).sort((a,b)=>b.start-a.start).map(f=>S.archive.historical(f));
}
// Tips FootInsights showed on the page (result / goals / btts rows) and the Best Tip, published before kick-off, with their outcome.
export function shownTips(S){
 if(S._tips)return S._tips;
 const tips=new Map();
 for(const row of S.history){
  if(!['result','goals','both','best'].includes(row.market)||typeof row.predicted!=='string'||!row.predicted.includes('/'))continue;
  const kickoff=Date.parse(row.date);if(!(Date.parse(row.publishedAt)<kickoff))continue;
  const type=row.predicted.toLowerCase();if(!/^(1x2\/(home|draw|away)|dc\/(1x|12|x2)|ou(15|25|35)\/(over|under)|btts\/(yes|no))$/.test(type))continue;
  const key=archiveKey(row),src=row.market==='best'?'best':'shown';
  let m=tips.get(key);if(!m)tips.set(key,m={shown:new Map(),best:null});
  if(src==='best'){if(!m.best)m.best={type,correct:row.correct===true};}
  else if(!m.shown.has(type))m.shown.set(type,row.correct===true);
 }
 return S._tips=tips;
}
export function tipsSince(S){let shown=null,best=null;for(const row of S.history){if(['result','goals','both'].includes(row.market)&&(!shown||row.date<shown))shown=row.date;if(row.market==='best'&&(!best||row.date<best))best=row.date;}return {shown:shown&&istDay.format(new Date(shown)),best:best&&istDay.format(new Date(best))};}
// a: {src:'shown'|'best', types:[...|'*'], won:boolean}  b: {types:[...]}  — both optional, combined with AND.
export function filterExamplesAB(S,rows,a,b){
 const tips=shownTips(S);let noData=0;
 const out=rows.filter(f=>{
  if(a&&a.types.length){
   const t=tips.get(f.id),any=a.types.includes('*');
   if(a.src==='best'){
    const best=t?.best||(f.best?{type:(f.best.market+'/'+f.best.predicted).toLowerCase(),correct:f.best.correct===true}:null);
    if(!best){noData++;return false;}
    if(!(any||a.types.includes(best.type))||(a.won&&!best.correct))return false;
   }else{
    if(!t||!t.shown.size){noData++;return false;}
    const ok=[...t.shown.entries()].some(([type,correct])=>(any||a.types.includes(type))&&(!a.won||correct));
    if(!ok)return false;
   }
  }
  if(b&&b.types.length){
   const sc=String(f.score||'').split('–').map(Number);if(sc.length!==2||sc.some(n=>!Number.isInteger(n)))return false;
   if(!b.types.some(type=>{const [m,p]=type.split('/');return evaluateFootPick(m,p,sc[0],sc[1])===true;}))return false;
  }
  return true;
 });
 return {rows:out,noData};
}

// Combined suggestion packages: greedily combine changes on the user's settled tips.
// Dengeli keeps ≥85% of the won tips, Sıkı ≥60%. Numbers come only from the coupons' results.
function ruleOK(v,r){if(!Number.isFinite(v))return false;return r.op==='between'?v>=r.value&&v<=r.max:r.op==='gte'?v>=r.value:v<=r.value;}
const PKCACHE=new Map();
export function suggestionPackages(items,settings){
 const ck=JSON.stringify(settings||null)+'#'+items.map(i=>i.key+':'+i.status+':'+i.type).join('|');if(PKCACHE.has(ck))return PKCACHE.get(ck);
 const res=suggestionPackages0(items,settings);if(PKCACHE.size>40)PKCACHE.clear();PKCACHE.set(ck,res);return res;}
function suggestionPackages0(items,settings,opt={}){
 const settled=items.filter(i=>i.status!=='pending'),base=count(settled);const BW=opt.beam||250,XBW=opt.beam?Math.min(opt.beam,200):200;
 if(base.n<3)return [];
 const filter=settings?.filter||{rules:[]},rules0=filter.rules||[];
 const baseTypes=cleanTypes(settings?.excludeTypes),baseTrust=settings?.historyFilter?.minTrust;
 // candidate changes as state transforms
 const cands=[];
 const vals=k=>{const v=[...new Set(settled.map(i=>i.values[k]).filter(Number.isFinite))].sort((a,b)=>a-b);if(v.length<=30)return v;return [...new Set(Array.from({length:30},(_,j)=>v[Math.round(j*(v.length-1)/29)]))];};
 rules0.forEach((r,ri)=>{
  const bounds=r.op==='between'?['gte','lte']:[r.op];
  for(const op of bounds){const cur=r.op==='between'?(op==='gte'?r.value:r.max):r.value;
   for(const t of vals(r.metric)){if(op==='gte'?t<=cur:t>=cur)continue;cands.push({slot:'r'+ri+op,apply:st=>{const x=st.rules[ri];st.rules[ri]=r.op==='between'?(op==='gte'?{...x,value:t}:{...x,max:t}):{...x,value:t};},text:`${archiveMetrics[r.metric]}: ${op==='gte'?'alt':'üst'} sınır ${trn(cur)} → ${trn(t)}`});}
  }
 });
 const used=new Set(rules0.map(r=>r.metric));
 for(const k of metricKeysA)if(!used.has(k))for(const op of ['gte','lte'])for(const t of vals(k))cands.push({slot:'a'+k,apply:st=>{st.rules.push({metric:k,op,value:t});},text:`Yeni koşul: ${archiveMetrics[k]} ${op==='gte'?'≥':'≤'} ${trn(t)}`});
 for(const t of [...new Set(settled.map(i=>i.trust).filter(Number.isInteger))].sort((a,b)=>a-b))if(baseTrust===undefined||t>baseTrust)cands.push({slot:'trust',apply:st=>{st.minTrust=t;},text:`En düşük Trust ${t}/10`});
 for(const t of new Set(settled.map(i=>i.type)))cands.push({slot:'type:'+t,apply:st=>{st.types.push(t);},text:`“${typeLabel(t)}” tahminlerini seçme`});
 const baseMin=settings?.minScore,scopes0=settings?.historyFilter?.scopes||{};
 for(const t of quant(settled.map(i=>i.score).filter(Number.isFinite),12))if(baseMin===undefined||t>baseMin)cands.push({slot:'minscore',apply:st=>{st.minScore=t;},text:baseMin!==undefined?`En düşük eşleşme puanı ${trn(baseMin)} → ${trn(t)}`:`En düşük eşleşme puanı ekle: ${trn(t)}`});
 for(const sc of archiveHistoryScopes)for(const m of ['samples','rate','wilson']){const vals=settled.map(i=>i.hist?.[sc]?.[m]).filter(Number.isFinite);const cur=scopes0[sc];
  for(const t of quant(m==='samples'?vals:vals.map(v=>Math.floor(v)),10)){if(cur&&t<=(cur[m]||0))continue;
   cands.push({slot:'h:'+sc+':'+m,apply:st=>{const c=st.scopes[sc];st.scopes={...st.scopes,[sc]:c?{...c,[m]:t}:{samples:m==='samples'?t:1,rate:m==='rate'?t:0,wilson:m==='wilson'?t:0}};},text:cur?`“${archiveHistoryLabels[sc]}” ölçütü: ${histMetricLabel[m]} ${histVal(m,cur[m]||0)} → ${histVal(m,t)}`:`“${archiveHistoryLabels[sc]}” ölçütünü ekle: ${histMetricLabel[m]} en az ${histVal(m,t)}`});}}
 const keep=(st,i)=>(st.minScore===baseMin||!Number.isFinite(i.score)||i.score>=st.minScore)&&archiveHistoryScopes.every(sc=>st.scopes[sc]===scopes0[sc]||histPass(i.hist?.[sc],st.scopes[sc]))&&st.rules.every((r,ri)=>ri<rules0.length&&r===rules0[ri]?true:ruleOK(i.values[r.metric],r))&&(st.minTrust===undefined||st.minTrust===baseTrust||(Number.isInteger(i.trust)&&i.trust>=st.minTrust))&&!st.types.includes(i.type);
 const clone=st=>({rules:[...st.rules],minTrust:st.minTrust,types:[...st.types],minScore:st.minScore,scopes:{...st.scopes}});
 const make=(minWonShare,name,desc)=>{
  let st={rules:[...rules0],minTrust:baseTrust,types:[...baseTypes],minScore:baseMin,scopes:{...scopes0}},cur=count(settled),texts=[],slots=new Set(),steps=[];
  for(let step=0;step<6;step++){
   let best=null;
   for(const c of cands){if(slots.has(c.slot))continue;const nx=clone(st);c.apply(nx);const kept=settled.filter(i=>keep(nx,i)),k=count(kept);
    if(k.n<2||k.won<Math.ceil(base.won*minWonShare))continue;
    const rl=(cur.n-cur.won)-(k.n-k.won);if(rl<1)continue;
    const w=wl(k.won,k.n);if(w<=wl(cur.won,cur.n)+0.5)continue;
    if(!best||w>best.w||(w===best.w&&k.n>best.k.n))best={c,nx,k,w};}
   if(!best)break;
   st=best.nx;cur=best.k;texts.push(best.c.text);slots.add(best.c.slot);steps.push(best.c);
  }
  if(!texts.length)return null;
  const removedLost=(base.n-base.won)-(cur.n-cur.won),removedWon=base.won-cur.won;
  const newFilter={...filter,rules:st.rules};
  return {name,desc,changes:texts,steps,state:st,before:base,after:cur,wBefore:wl(base.won,base.n),wAfter:wl(cur.won,cur.n),removedLost,removedWon,weak:base.n<20||cur.n<10||removedLost<2,
   filter:validateArchiveFilter(newFilter)?newFilter:filter,minTrust:st.minTrust,excludeTypes:st.types,minScore:st.minScore,historyScopes:st.scopes,trustChanged:st.minTrust!==baseTrust,typesChanged:st.types.length!==baseTypes.length};
 };
 const out=[];
 if(opt.only!=='loss'){const a=make(0.85,'Dengeli','Tutanların çoğunu korur, en belirgin zayıf noktaları eler.');
 const b=make(0.6,'Sıkı','Daha az ama daha seçici tahmin; tutan bazı maçları da kaybedebilirsin.');
 if(a)out.push(a);
 if(b&&(!a||b.changes.join('|')!==a.changes.join('|')))out.push(b);
 const u=ultra();if(u&&!out.some(x=>x.changes.join('|')===u.changes.join('|')))out.push(u);
 try{const x=xxl();if(x)out.push(x);}catch(e){}}
 try{const x=lossPk();if(x)out.push(x);}catch(e){}
 Object.defineProperty(out,'keep',{value:keep,enumerable:false});
 return out;
 // Ultra: beam search over all candidate combinations for 100% (no lost left), keeping most won
 function ultra(){
  const N=settled.length,W=Math.ceil(N/32),lostIdx=settled.map((i,j)=>i.status!=='won'?j:-1).filter(j=>j>=0);
  if(!lostIdx.length||base.won<2)return null;
  const st0=clone({rules:[...rules0],minTrust:baseTrust,types:[...baseTypes],minScore:baseMin,scopes:{...scopes0}});
  const wonMask=new Uint32Array(W);settled.forEach((i,j)=>{if(i.status==='won')wonMask[j>>5]|=1<<(j&31);});
  const pc=x=>{x-=(x>>>1)&0x55555555;x=(x&0x33333333)+((x>>>2)&0x33333333);return (((x+(x>>>4))&0x0F0F0F0F)*0x01010101)>>>24;};
  const cnt=m=>{let n=0,w=0;for(let k=0;k<W;k++){n+=pc(m[k]);w+=pc(m[k]&wonMask[k]);}return {n,won:w};};
  const C=[];const seen=new Map();
  for(const c of cands){const nx=clone(st0);c.apply(nx);const m=new Uint32Array(W);settled.forEach((i,j)=>{if(keep(nx,i))m[j>>5]|=1<<(j&31);});
   const k=cnt(m);if(k.won<2||k.n-k.won>=lostIdx.length)continue;
   const key=m.join(',');const prev=seen.get(key);if(prev!==undefined)continue;seen.set(key,C.length);C.push({c,m,k});}
  if(!C.length)return null;
  const better=(a,b)=>{const la=a.k.n-a.k.won,lb=b.k.n-b.k.won;return la!==lb?la<lb:a.k.won!==b.k.won?a.k.won>b.k.won:a.ids.length<b.ids.length;};
  const full=new Uint32Array(W).fill(0xFFFFFFFF);
  let beam=[{m:full,k:cnt(full),ids:[],slots:new Set()}],best=null;
  for(let depth=0;depth<5;depth++){
   const nextMap=new Map();
   for(const s of beam)for(let ci=0;ci<C.length;ci++){const x=C[ci];if(s.slots.has(x.c.slot))continue;
    const m=new Uint32Array(W);for(let k=0;k<W;k++)m[k]=s.m[k]&x.m[k];const k=cnt(m);
    if(k.won<2||k.n-k.won>=s.k.n-s.k.won)continue;
    const key=m.join(',');const o=nextMap.get(key);const cand={m,k,ids:[...s.ids,ci],slots:new Set([...s.slots,x.c.slot])};
    if(!o||cand.ids.length<o.ids.length)nextMap.set(key,cand);}
   if(!nextMap.size)break;
   const lvl=[...nextMap.values()].sort((a,b)=>better(a,b)?-1:better(b,a)?1:0);
   for(const s of lvl.slice(0,3))if(!best||better(s,best))best=s;
   beam=lvl.filter(s=>s.k.n>s.k.won).slice(0,BW);if(!beam.length)break;
  }
  if(!best)return null;
  const stF=clone(st0);for(const ci of best.ids)C[ci].c.apply(stF);
  const cur=count(settled.filter(i=>keep(stF,i))),texts=best.ids.map(ci=>C[ci].c.text);
  const perfect=cur.won===cur.n,removedLost=(base.n-base.won)-(cur.n-cur.won),removedWon=base.won-cur.won;
  const newFilter={...filter,rules:stF.rules};
  return {name:'Ultra',ultra:true,perfect,steps:best.ids.map(ci=>C[ci].c),state:stF,desc:perfect?'Kuponlarında tutmayan hiçbir tahmin kalmaz (100/100); bunu tutanlardan en az kayıpla yapan birleşim seçildi.':`%100’e ulaşan bir birleşim bulunamadı; en yakını: ${cur.n-cur.won} tutmayan kalıyor.`,changes:texts,before:base,after:cur,wBefore:wl(base.won,base.n),wAfter:wl(cur.won,cur.n),removedLost,removedWon,weak:base.n<20||cur.n<10||removedLost<2,
   filter:validateArchiveFilter(newFilter)?newFilter:filter,minTrust:stF.minTrust,excludeTypes:stF.types,minScore:stF.minScore,historyScopes:stF.scopes,trustChanged:stF.minTrust!==baseTrust,typesChanged:stF.types.length!==baseTypes.length};
 }
 // Kayıp analizi: greedy, explains losers step by step
 function lossPk(){
  const lost0=settled.filter(i=>i.status!=='won');if(lost0.length<2||base.won<3)return null;
  const need=Math.max(2,Math.ceil(base.won*0.5)),lossShare=lost0.length/settled.length;
  let st=clone({rules:[...rules0],minTrust:baseTrust,types:[...baseTypes],minScore:baseMin,scopes:{...scopes0}}),kept=settled.slice(),slots=new Set(),steps=[],detail=[];
  const nm=i=>({match:`${i.leg?.fixture?.home??'?'} – ${i.leg?.fixture?.away??'?'}`,label:i.label||'',score:Number.isInteger(i.res?.home)&&Number.isInteger(i.res?.away)?`${i.res.home}-${i.res.away}`:'',date:i.leg?.fixture?.date||null});
  for(let step=0;step<5;step++){
   const remL=kept.filter(i=>i.status!=='won').length;if(!remL)break;
   let best=null;
   for(const c of cands){if(slots.has(c.slot))continue;const nx=clone(st);c.apply(nx);const k2=kept.filter(i=>keep(nx,i)),rem=kept.filter(i=>!keep(nx,i));
    const L=rem.filter(i=>i.status!=='won').length,W=rem.length-L,won2=k2.filter(i=>i.status==='won').length;
    if(L<Math.max(step?1:2,Math.ceil(remL*0.15))||won2<need)continue;
    if(L/(L+W)<Math.min(0.9,lossShare+0.15)||W>L*3)continue;
    const sc=L-0.5*W;if(!best||sc>best.sc||(sc===best.sc&&W<best.W))best={c,nx,k2,rem,L,W,sc};}
   if(!best)break;
   st=best.nx;kept=best.k2;slots.add(best.c.slot);steps.push(best.c);
   detail.push({text:best.c.text,lost:best.L,won:best.W,remLost:remL,losers:best.rem.filter(i=>i.status!=='won').map(nm)});
  }
  if(!steps.length)return null;
  const cur=count(kept),surprises=kept.filter(i=>i.status!=='won').map(nm),removedLost=(base.n-base.won)-(cur.n-cur.won),removedWon=base.won-cur.won,newFilter={...filter,rules:st.rules};
  return {name:'Kayıp analizi',loss:true,desc:`Tutmayanların neden tutmadığını adım adım ölçer; her adımda en çok tutmayanı açıklayan, en az tutanı kaybettiren değişikliği seçer. ${lost0.length} tutmayandan ${removedLost} tanesi açıklandı${surprises.length?`, ${surprises.length} tanesi sürpriz sonuç sayıldı`:''}.`,
   changes:steps.map(c=>c.text),steps,state:st,detail,surprises,lostAll:lost0.length,before:base,after:cur,wBefore:wl(base.won,base.n),wAfter:wl(cur.won,cur.n),removedLost,removedWon,weak:base.n<20||cur.n<10||removedLost<2,
   filter:validateArchiveFilter(newFilter)?newFilter:filter,minTrust:st.minTrust,excludeTypes:st.types,minScore:st.minScore,historyScopes:st.scopes,trustChanged:st.minTrust!==baseTrust,typesChanged:st.types.length!==baseTypes.length};
 }

 // XXL Ultra: loss-reason analysis + beam search seeded by reasons, with time-split validation
 function xxl(){
  const st0=clone({rules:[...rules0],minTrust:baseTrust,types:[...baseTypes],minScore:baseMin,scopes:{...scopes0}});
  const run=(its)=>{
   const N=its.length,W=Math.ceil(N/32)||1,wonMask=new Uint32Array(W);its.forEach((i,j)=>{if(i.status==='won')wonMask[j>>5]|=1<<(j&31);});
   const pc=x=>{x-=(x>>>1)&0x55555555;x=(x&0x33333333)+((x>>>2)&0x33333333);return (((x+(x>>>4))&0x0F0F0F0F)*0x01010101)>>>24;};
   const cnt=m=>{let n=0,w=0;for(let k=0;k<W;k++){n+=pc(m[k]);w+=pc(m[k]&wonMask[k]);}return {n,won:w};};
   const full=new Uint32Array(W);its.forEach((i,j)=>{full[j>>5]|=1<<(j&31);});
   const b=cnt(full),bl=b.n-b.won;if(!bl||b.won<3)return null;
   const need=Math.max(2,Math.ceil(b.won*0.5)),seen=new Set(),C=[];
   cands.forEach((c,ci)=>{const nx=clone(st0);c.apply(nx);const m=new Uint32Array(W);its.forEach((i,j)=>{if(keep(nx,i))m[j>>5]|=1<<(j&31);});
    const k=cnt(m),L=bl-(k.n-k.won),Wr=b.won-k.won;if(L<1||k.won<need)return;const key=m.join(',');if(seen.has(key))return;seen.add(key);
    C.push({ci,c,m,k,L,Wr,lift:L/bl-Wr/b.won});});
   C.sort((a,b)=>b.lift-a.lift);
   const bySlot=new Map();for(const x of C)if(!bySlot.has(x.c.slot))bySlot.set(x.c.slot,x);
   const reasons=[...bySlot.values()].filter(x=>x.L>=Math.max(2,Math.ceil(bl*0.15))&&x.lift>0.1).slice(0,5);
   const pool=C.slice(0,140);for(const r of reasons)if(!pool.includes(r))pool.push(r);
   const score=k=>k.won<need||!k.n?-1:wl(k.won,k.n);
   const better=(a,b)=>{const sa=score(a.k),sb=score(b.k);return sa!==sb?sa>sb:a.k.won!==b.k.won?a.k.won>b.k.won:a.ids.length<b.ids.length;};
   const seed=reasons.map(r=>({m:r.m,k:r.k,ids:[r.ci],slots:new Set([r.c.slot])}));
   let beam=[{m:full,k:b,ids:[],slots:new Set()},...seed],best=null;
   for(const s of seed)if(!best||better(s,best))best=s;
   for(let depth=0;depth<5;depth++){
    const nextMap=new Map();
    for(const s of beam)for(const x of pool){if(s.slots.has(x.c.slot))continue;const m=new Uint32Array(W);for(let k=0;k<W;k++)m[k]=s.m[k]&x.m[k];const k=cnt(m);
     if(k.won<need||k.n-k.won>=s.k.n-s.k.won)continue;const key=m.join(',');const o=nextMap.get(key);const cand={m,k,ids:[...s.ids,x.ci],slots:new Set([...s.slots,x.c.slot])};
     if(!o||cand.ids.length<o.ids.length)nextMap.set(key,cand);}
    if(!nextMap.size)break;
    const lvl=[...nextMap.values()].sort((a,b)=>better(a,b)?-1:better(b,a)?1:0);
    if(!best||better(lvl[0],best))best=lvl[0];
    beam=lvl.filter(s=>s.k.n>s.k.won).slice(0,XBW);if(!beam.length)break;
   }
   if(best&&score(best.k)<=score(b)+0.5)best=null;
   return {b,bl,best,reasons};
  };
  const F=run(settled);if(!F||!F.best)return null;
  const stOf=ids=>{const x=clone(st0);for(const ci of ids)cands[ci].apply(x);return x;};
  const valid=null;
  const stF=stOf(F.best.ids),cur=count(settled.filter(i=>keep(stF,i))),texts=F.best.ids.map(ci=>cands[ci].text);
  const removedLost=(base.n-base.won)-(cur.n-cur.won),removedWon=base.won-cur.won,newFilter={...filter,rules:stF.rules};
  const reasons=F.reasons.map(r=>({text:r.c.text,lost:r.L,lostAll:F.bl,won:r.Wr,wonAll:F.b.won,used:F.best.ids.includes(r.ci)}));
  return {name:'XXL Ultra',xxl:true,desc:'Önce tutmayanların en çok hangi değerlerde toplandığına bakar, filtre değerlerini buna göre değiştirir; üstüne Ultra gibi bütün birleşimleri arar. En dengeli sonucu (Wilson alt sınırı en yüksek, tutanların en az yarısı korunur) önerir.',
   changes:texts,steps:F.best.ids.map(ci=>cands[ci]),state:stF,reasons,before:base,after:cur,wBefore:wl(base.won,base.n),wAfter:wl(cur.won,cur.n),removedLost,removedWon,weak:base.n<20||cur.n<10||removedLost<2,
   filter:validateArchiveFilter(newFilter)?newFilter:filter,minTrust:stF.minTrust,excludeTypes:stF.types,minScore:stF.minScore,historyScopes:stF.scopes,trustChanged:stF.minTrust!==baseTrust,typesChanged:stF.types.length!==baseTypes.length};
 }
}

// Locked (filter-excluded) tips of a settled leg: would they have won?
export function lockedOutcomes(leg,res){
 if(!leg?.lockedTips?.length||!res||!Number.isInteger(res.home)||!Number.isInteger(res.away))return [];
 return leg.lockedTips.map(t=>{let c=null;try{c=evaluateFootPick(t.market,t.predicted,res.home,res.away);}catch{}return {...t,label:t.label||typeLabel(t.market+'/'+t.predicted),correct:c};}).filter(t=>t.correct!==null);
}
export function lockedSummary(items){
 const seen=new Set();let won=0,n=0;const by=new Map();
 for(const i of items){if(i.status==='pending')continue;
  for(const t of lockedOutcomes(i.leg,i.res)){const k=(i.coupon.id||'')+'|'+i.leg.fixture.url+'|'+t.market+'/'+t.predicted;if(seen.has(k))continue;seen.add(k);n++;if(t.correct)won++;
   const b=by.get(t.label)||{label:t.label,won:0,n:0};b.n++;if(t.correct)b.won++;by.set(t.label,b);}}
 return {won,n,types:[...by.values()].sort((a,b)=>b.n-a.n)};
}

// Split the user's settled tips into kept / removed for a changed setup, with reasons.
export function splitByChange(items,settings,change){
 const rules0=settings?.filter?.rules||[],sig=r=>JSON.stringify([r.metric,r.op,r.value,r.max]);
 const orig=new Set(rules0.map(sig)),rules=(change.filter?.rules||rules0).filter(r=>!orig.has(sig(r)));
 const baseTrust=settings?.historyFilter?.minTrust,minTrust=change.minTrust!==undefined&&change.minTrust!==baseTrust?change.minTrust:undefined;
 const baseT=new Set(cleanTypes(settings?.excludeTypes)),types=new Set([...(change.excludeTypes||[])].filter(t=>!baseT.has(t)));
 const baseMin=settings?.minScore,minScore=change.minScore!==undefined&&change.minScore!==baseMin?change.minScore:undefined;
 const sc0=settings?.historyFilter?.scopes||{},scN=change.historyScopes||sc0,chg=archiveHistoryScopes.filter(sc=>scN[sc]&&JSON.stringify(scN[sc])!==JSON.stringify(sc0[sc]));
 const kept=[],removed=[];
 for(const i of items){if(i.status==='pending')continue;const why=[];
  if(minScore!==undefined&&Number.isFinite(i.score)&&i.score<minScore)why.push(`Eşleşme ${trn(i.score)} (en az ${trn(minScore)} isteniyor)`);
  for(const sc of chg){const h=i.hist?.[sc],th=scN[sc];if(!histPass(h,th))why.push(h?`${archiveHistoryLabels[sc]}: ${h.samples} kayıt · %${trn(h.rate)} · Wilson %${trn(h.wilson)} (istenen: en az ${th.samples} kayıt · başarı %${trn(th.rate||0)} · Wilson %${trn(th.wilson||0)})`:`${archiveHistoryLabels[sc]}: kayıt yok`);}
  for(const r of rules){const v=i.values[r.metric];if(!ruleOK(v,r))why.push(`${archiveMetrics[r.metric]} ${Number.isFinite(v)?trn(v):'yok'} (${r.op==='between'?trn(r.value)+'–'+trn(r.max):(r.op==='gte'?'≥ ':'≤ ')+trn(r.value)} isteniyor)`);}
  if(minTrust!==undefined&&!(Number.isInteger(i.trust)&&i.trust>=minTrust))why.push(`Trust ${i.trust??'yok'} (en az ${minTrust} isteniyor)`);
  if(types.has(i.type))why.push(`${i.label} kapalı`);
  (why.length?removed:kept).push(why.length?{item:i,why}:{item:i});}
 const byDate=(a,b)=>b.item.leg.fixture.date.localeCompare(a.item.leg.fixture.date);
 return {kept:kept.sort(byDate),removed:removed.sort(byDate)};
}

// Old app "Manuel Analiz" settings → archive history filter (only what maps 1:1).
export function manualToArchive(analysis){
 const st=analysis?.settings;if(!st)return null;
 const scopes={},not=[];
 for(const k of archiveHistoryScopes){const v=st.scopes?.[k];if(!v?.enabled)continue;
  const samples=Math.max(1,Math.round(+v.minSamples||1)),rate=Math.min(100,Math.max(0,+v.minRate||0)),wilson=Math.min(100,Math.max(0,+v.minLower||0));
  scopes[k]={samples,rate,wilson};
  if(v.advanced?.comparisons?.length||v.advanced?.wilsonMin!==undefined)not.push(`${archiveHistoryLabels[k]}: gelişmiş karşılaştırma`);}
 const minTrust=Number.isInteger(st.minTrust)&&st.minTrust>0?st.minTrust:undefined;
 let historyFilter;try{historyFilter=validateArchiveHistory(minTrust!==undefined||Object.keys(scopes).length?{scopes,...(minTrust!==undefined?{minTrust}:{})}:undefined);}catch{historyFilter=undefined;}
 not.unshift('Puan ağırlıkları (geçmiş, Trust, Wilson karışımı)');
 if(st.scoreFilters?.minEach!==undefined)not.push(`Her geçmiş en az ${st.scoreFilters.minEach} puan`);
 if(st.scoreFilters?.gaps?.length)not.push(`${st.scoreFilters.gaps.length} puan farkı kuralı`);
 if(st.extraSets?.length)not.push(`${st.extraSets.length} ek ayar seti`);
 if(st.teamStats?.enabled)not.push('Takım istatistikleri puanı');
 return {historyFilter,notCarried:not};
}

// ---- Filter "karne" (profile) from the user's settled coupons only, and automatic pick ----
const pctS=(w,n)=>n?Math.round(w/n*100):0;
const fitBucket=s=>!Number.isFinite(s)?null:s>=100?'100':s>=90?'90–99':s>=75?'75–89':'75 altı';
const trustBucket=t=>!Number.isInteger(t)?null:t>=9?'9–10':t<=5?'0–5':String(t);
export function filterProfile(S,coupons,inherited=[],source,sourceText){
 const own=analysisLegs(S,coupons).filter(i=>i.status!=='pending'),inh=inherited.filter(i=>i.status!=='pending'),items=[...inh,...own];
 const n=items.length,won=items.filter(i=>i.status==='won').length;
 const grp=(fn)=>{const m=new Map();for(const i of items){const k=fn(i);if(k===null||k===undefined)continue;const b=m.get(k)||{key:k,won:0,n:0};b.n++;if(i.status==='won')b.won++;m.set(k,b);}return m;};
 const byType=grp(i=>i.type),byFit=grp(i=>fitBucket(i.score)),byTrust=grp(i=>trustBucket(i.trust));
 // tips per match inside one coupon
const perMatch=new Map();for(const i of items){if(i.daily)continue;const k=(i.coupon.id||'')+'|'+i.leg.fixture.url;(perMatch.get(k)||perMatch.set(k,[]).get(k)).push(i);}
 const one={won:0,n:0},two={won:0,n:0,allWon:0,matches:0};
 for(const arr of perMatch.values()){const t=arr.length===1?one:two;for(const i of arr){t.n++;if(i.status==='won')t.won++;}if(arr.length>1){two.matches++;if(arr.every(i=>i.status==='won'))two.allWon++;}}
 // finished matches (unique) and their scores
 const fx=new Map();for(const i of items){const r=i.res;if(r&&Number.isInteger(r.home)&&Number.isInteger(r.away))fx.set(i.leg.fixture.url,{home:r.home,away:r.away});}
 const scores=[...fx.values()],m=scores.length,tg=scores.map(s=>s.home+s.away);
 const goals={matches:m,avg:m?r2(tg.reduce((a,b)=>a+b,0)/m):0,over15:tg.filter(g=>g>=2).length,over25:tg.filter(g=>g>=3).length,btts:scores.filter(s=>s.home>0&&s.away>0).length,home:scores.filter(s=>s.home>s.away).length,draw:scores.filter(s=>s.home===s.away).length,away:scores.filter(s=>s.home<s.away).length};
 return {n,won,rate:pctS(won,n),byType,byFit,byTrust,one,two,scores,goals,weak:n<20,enough:n>=10,own:{n:own.length,won:own.filter(i=>i.status==='won').length},inh:{n:inh.length,won:inh.filter(i=>i.status==='won').length},source,sourceText};
}
function smooth(w,n,base,k=3){return (w+base*k)/(n+k);}
export function tipEstimate(P,pick,fit,A){
 const base=(P.won+1)/(P.n+2),type=pick.market+'/'+pick.predicted,parts=[];
 const t=P.byType.get(type)||{won:0,n:0};parts.push({w:.35,p:smooth(t.won,t.n,base),txt:t.n?`bu türde ${t.won}/${t.n} tuttu`:'bu tür kuponlarında hiç yok'});
 if(P.scores.length){let w=0;for(const s of P.scores){try{if(evaluateFootPick(pick.market,pick.predicted,s.home,s.away))w++;}catch{}}parts.push({w:.30,p:smooth(w,P.scores.length,base),txt:`filtrenin biten maçlarında ${w}/${P.scores.length} tutardı`});}
 const fb=fitBucket(fit);if(fb){const b=P.byFit.get(fb)||{won:0,n:0};parts.push({w:.20,p:smooth(b.won,b.n,base),txt:`eşleşme ${trn(fit)} (${fb} puanlılar ${b.won}/${b.n})`});}
 const tb=trustBucket(pick.trust);if(tb){const b=P.byTrust.get(tb)||{won:0,n:0};parts.push({w:.15,p:smooth(b.won,b.n,base),txt:`Trust ${pick.trust} (Trust ${tb}: ${b.won}/${b.n})`});}
 if(A&&A.n){const ab=(A.won+1)/(A.n+2),t2=A.byType.get(type)||{won:0,n:0};parts.push({w:.20,p:smooth(t2.won,t2.n,ab,5),txt:`geçmişte dene (${A.days?A.days+' gün':'tümü'}): bu tür ${t2.won}/${t2.n}`});
  const fb2=fitBucket(fit);if(fb2){const b=A.byFit.get(fb2)||{won:0,n:0};parts.push({w:.10,p:smooth(b.won,b.n,ab,5),txt:`geçmişte dene: ${fb2} puanlılar ${b.won}/${b.n}`});}}
 const W=parts.reduce((a,x)=>a+x.w,0),p=parts.reduce((a,x)=>a+x.w*x.p,0)/W;
 return {p:Math.round(p*1000)/10,parts};
}
export function profileSummary(P,A){
 const types=[...P.byType.values()].filter(b=>b.n>=2).sort((a,b)=>b.won/b.n-a.won/a.n||b.n-a.n);
 const lines=[`Karne: ${P.n} sonuçlanmış tahmin, ${P.won} tuttu (%${P.rate}).`];
 if(P.sourceText)lines.push(`Kaynak: ${P.sourceText} ${P.inh.n} tahmin (${P.inh.won} tuttu)${P.own.n?` + kuponlarından ${P.own.n} tahmin (${P.own.won} tuttu)`:''}.`);
 else if(P.source)lines.push(`Kaynak: ana filtre “${P.source}” kuponlarından bu filtrenin koşullarına uyan ${P.inh.n} tahmin devralındı (${P.inh.won} tuttu) + bu filtrenin kendi ${P.own.n} tahmini (${P.own.won} tuttu).`);
 if(types.length)lines.push('Türler: '+types.slice(0,4).map(b=>`${typeLabel(b.key)} ${b.won}/${b.n}`).join(' · ')+'.');
 const fits=['100','90–99','75–89','75 altı'].map(k=>P.byFit.get(k)).filter(Boolean);if(fits.length)lines.push('Eşleşme puanı: '+fits.map(b=>`${b.key}: ${b.won}/${b.n}`).join(' · ')+'.');
 const tr=['9–10','8','7','6','0–5'].map(k=>P.byTrust.get(k)).filter(Boolean);if(tr.length)lines.push('Trust: '+tr.map(b=>`${b.key}: ${b.won}/${b.n}`).join(' · ')+'.');
 if(P.two.n)lines.push(`Maç başına 1 tahmin: ${P.one.won}/${P.one.n} (%${pctS(P.one.won,P.one.n)}) · 2+ tahmin: ${P.two.won}/${P.two.n} (%${pctS(P.two.won,P.two.n)}), ikisi birden tutan maç ${P.two.allWon}/${P.two.matches}.`);
 else lines.push(`Bu filtrede maç başına hep 1 tahmin seçilmiş (${P.one.won}/${P.one.n}).`);
 const g=P.goals;if(g.matches)lines.push(`Biten ${g.matches} maçta ortalama ${trn(g.avg)} gol · 2+ gol %${pctS(g.over15,g.matches)} · 3+ gol %${pctS(g.over25,g.matches)} · KG %${pctS(g.btts,g.matches)} · ev/beraberlik/deplasman ${g.home}/${g.draw}/${g.away}.`);
 if(A){const at=[...A.byType.values()].filter(b=>b.n>=3).sort((a,b)=>b.won/b.n-a.won/a.n||b.n-a.n);
  lines.push(`Geçmişte dene (${A.days?'son '+A.days+' gün':'tüm arşiv'}, ${A.need>=100?'tam eşleşen':'puanı '+trn(A.need)+'+'} maçlar): ${A.matches} maç, ${A.n} tahmin, ${A.won} tuttu (%${pctS(A.won,A.n)})${at.length?' · türler: '+at.slice(0,4).map(b=>`${typeLabel(b.key)} ${b.won}/${b.n}`).join(' · '):''}. Geçmiş günlerde Trust yok; Trust değerlendirmesi yalnız kuponlardan.`);}
 if(P.weak)lines.push('Kanıt az: 20’den az sonuçlanmış tahmin var; seçimler dikkatli değerlendirilmeli.');
 return lines;
}
// result: archiveSearch result; returns picks per match id with reasons
export const autoMethodLabels={profile:'Kupon profili',history:'Geçmiş başarısı'},autoModeLabels={balanced:'Dengeli',safe:'Güvenli',ultra:'Ultra güvenli'};
export const ultraRules={leagueExact:{samples:5,rate:70},teams:{samples:5,rate:70},all:{samples:1,rate:70},league:{samples:1,rate:60}};
// best of the 4 history criteria for one tip of an archive-search match (at the match's own time)
export function tipHistory(S,f,pick){
 if(!S._hl)S._hl=createHistoryLookup(S.history,Date.now());if(!S._hc)S._hc=new Map();
 const key='ap|'+(f.url||f.id)+'|'+f.date+'|'+pick.market+'/'+pick.predicted;if(S._hc.has(key))return S._hc.get(key);
 const all=[];for(const sc of archiveHistoryScopes){let h;try{h=S._hl(f,{market:pick.market,predicted:String(pick.predicted)},sc);}catch{h=null;}
  if(h&&h.samples&&h.leagueKnown!==false)all.push({scope:sc,samples:h.samples,rate:Math.round(h.correct/h.samples*1000)/10,wilson:Math.round(wilson(h.correct,h.samples)*1000)/10});}
 const ok=all.filter(x=>x.samples>=5).sort((a,b)=>b.wilson-a.wilson||b.samples-a.samples),best=ok[0]||null;
 const r={best,all};S._hc.set(key,r);return r;
}
export function autoPick(P,result,count,A,firstOnly,opt={}){
 const method=opt.method==='history'?'history':'profile',mode=opt.mode==='ultra'&&method==='history'?'ultra':opt.mode==='safe'||opt.mode==='ultra'?'safe':'balanced',S=opt.S;
 const minFit=Number.isFinite(opt.minFit)?opt.minFit:null;
 if(method==='history')return autoPickHistory(S,result,count,firstOnly,mode,P,Number.isFinite(opt.minW)?opt.minW:null,minFit);
 const listed=new Map(result.listMatches.map(m=>[m.id,m]));
 const k=p=>p.market+'/'+p.predicted;
 const twoOK=P.two.n>=3&&pctS(P.two.won,P.two.n)>=pctS(P.one.won,P.one.n)-2;
 const cands=[];
 for(const m of result.matches){if(!listed.has(m.id))continue;
  const fp=listed.get(m.id).firstPick;
  const opts=firstOnly?(fp?[(m.couponPicks??m.selections).find(p=>k(p)===k(fp))||fp]:[]):(m.couponPicks??m.selections).filter(p=>!p.locked&&listed.get(m.id).couponPicks?.some(q=>k(q)===k(p))||(!p.locked&&!listed.get(m.id).couponPicks&&k(p)===k(listed.get(m.id).firstPick)));
  const est=opts.map(p=>({pick:p,key:k(p),fit:p.conditionFit?.score??m.fit.score,...tipEstimate(P,p,p.conditionFit?.score??m.fit.score,A)})).filter(e=>minFit===null||(Number.isFinite(e.fit)&&e.fit>=minFit)).sort((a,b)=>b.p-a.p||b.fit-a.fit||(b.pick.trust??-1)-(a.pick.trust??-1));
  if(est.length)cands.push({m,est});}
 cands.sort((a,b)=>b.est[0].p-a.est[0].p||b.m.fit.score-a.m.fit.score);
 const pool=mode==='safe'?cands.filter(c=>c.est[0].p>=75):cands;
 const chosen=pool.slice(0,Math.max(1,count)),picks={},reasons={};
 for(const c of chosen){const sel=[c.est[0]];
  const s2=c.est[1];if(twoOK&&s2&&s2.p>=75&&s2.p>=c.est[0].p-6)sel.push(s2);
  picks[c.m.id]=sel.map(x=>x.key);
  const order=(c.m.couponPicks??c.m.selections??[]).map(k);
  sel.forEach((x,i)=>{const r=order.indexOf(x.key)+1;reasons[c.m.id+'|'+x.key]=`${r?r+'. tahmin · ':''}Tahmini başarı %${trn(x.p)} — ${x.parts.map(q=>q.txt).join(' · ')}${i===1?' · karnede 2 tahminli maçlar da başarılı olduğu için ikinci tahmin eklendi':''}`;});}
 return {picks,reasons,available:cands.length,count:chosen.length,twoOK,method,mode,minFit,safeShort:(mode==='safe'||minFit!==null)&&chosen.length<count,order:chosen.map(c=>c.m.id),scores:Object.fromEntries(chosen.map(c=>[c.m.id,`tahmini başarı %${trn(c.est[0].p)}`]))};
}
function autoPickHistory(S,result,count,firstOnly,mode,P,minW=null,minFit=null){
 const listed=new Map(result.listMatches.map(m=>[m.id,m]));
 const k=p=>p.market+'/'+p.predicted,cands=[];
 for(const m of result.matches){if(!listed.has(m.id))continue;const L=listed.get(m.id),fp=L.firstPick;
  const opts=firstOnly?(fp?[(m.couponPicks??m.selections).find(p=>k(p)===k(fp))||fp]:[]):(m.couponPicks??m.selections).filter(p=>!p.locked&&(L.couponPicks?L.couponPicks.some(q=>k(q)===k(p)):k(p)===k(fp)));
  const order=(m.couponPicks??m.selections??[]).map(k);
  const est=opts.map(p=>{const h=tipHistory(S,m,p),fit=p.conditionFit?.score??m.fit?.score;
    const by=Object.fromEntries(h.all.map(x=>[x.scope,x])),uok=mode==='ultra'&&archiveHistoryScopes.every(sc=>by[sc]&&by[sc].samples>=ultraRules[sc].samples&&by[sc].rate>=ultraRules[sc].rate);
    const base=mode==='ultra'?(uok?Math.round(archiveHistoryScopes.reduce((a,sc)=>a+by[sc].wilson,0)/4*10)/10:null):h.best?h.best.wilson:null;
    const kp=P&&base!==null?tipEstimate(P,p,fit):null;return {pick:p,key:k(p),rank:order.indexOf(k(p))+1,h,by,kp,base,fit,score:base===null?0:(kp?Math.round((base*.7+kp.p*.3)*10)/10:base)};})
   .filter(e=>e.base!==null).filter(e=>mode!=='safe'||(e.h.best.samples>=10&&e.h.best.wilson>=60)).filter(e=>minW===null||e.base>=minW).filter(e=>minFit===null||(Number.isFinite(e.fit)&&e.fit>=minFit))
   .sort((a,b)=>b.score-a.score||b.h.best.samples-a.h.best.samples||(b.pick.trust??-1)-(a.pick.trust??-1));
  if(est.length)cands.push({m,est});}
 cands.sort((a,b)=>b.est[0].score-a.est[0].score||b.m.fit.score-a.m.fit.score);
 const chosen=cands.slice(0,Math.max(1,count)),picks={},reasons={};
 const line=x=>`${archiveHistoryLabels[x.scope]}: ${x.samples} kayıt · %${trn(x.rate)} · Wilson %${trn(x.wilson)}`;
 for(const c of chosen){const e=c.est[0];picks[c.m.id]=[e.key];
  const others=e.h.all.filter(x=>x.scope!==e.h.best.scope);
  reasons[c.m.id+'|'+e.key]=mode==='ultra'?`${e.rank?e.rank+'. tahmin · ':''}4 ölçütte de başarılı (ortalama Wilson %${trn(e.base)}) — ${archiveHistoryScopes.map(sc=>'✓ '+line(e.by[sc])).join(' · ')}`:`${e.rank?e.rank+'. tahmin · ':''}En güçlü geçmiş — ${line(e.h.best)}${others.length?' · Diğer: '+others.map(line).join(' · '):''}${e.kp?` · Karne (%30 katkı): tahmini başarı %${trn(e.kp.p)} — ${e.kp.parts.map(q=>q.txt).join(' · ')}`:''}`;}
 return {picks,reasons,available:cands.length,count:chosen.length,twoOK:false,method:'history',mode,safeShort:(mode!=='balanced'||minW!==null||minFit!==null)&&chosen.length<count,minW,minFit,order:chosen.map(c=>c.m.id),scores:Object.fromEntries(chosen.map(c=>[c.m.id,c.est[0].kp?`puan %${trn(c.est[0].score)}`:mode==='ultra'?`ort. Wilson %${trn(c.est[0].base)}`:`Wilson %${trn(c.est[0].h.best.wilson)}`]))};
}

// "Geçmişte dene" records for the auto pick (optional second source; no Trust in past days).
export function backtestRecords(S,preset,day){
 let r;try{r=archiveSearch(S,{analysisDate:day},preset);}catch{return [];}
 const out=[];
 for(const m of r.matches)for(const p of m.selections||[]){if(!p.outcome||p.locked)continue;const sc=String(p.outcome.score).split('–').map(Number);
  out.push({id:m.id,type:p.market+'/'+p.predicted,fit:p.conditionFit?.score??m.fit.score,won:!!p.outcome.correct,home:sc[0],away:sc[1]});}
 return out;
}
export function archiveProfile(records,days,need=100){
 const by=(rs,fn)=>{const m=new Map();for(const r of rs){const k=fn(r);if(k===null)continue;const b=m.get(k)||{key:k,won:0,n:0};b.n++;if(r.won)b.won++;m.set(k,b);}return m;};
 // like "Geçmişte dene": type success over matches at/above the filter's minimum score (default only full matches)
 const main=records.filter(r=>r.fit>=need);
 return {days,need,n:main.length,won:main.filter(r=>r.won).length,matches:new Set(main.map(r=>r.id)).size,byType:by(main,r=>r.type),byFit:by(records,r=>fitBucket(r.fit))};
}

// ---- Günlük takip (daily records of "ana filtre" searches) ----
export function dailyRecord(S,preset,day,now){
 preset={...preset,lockOn:false,historyFilter:preset.historyFilter||undefined,minScore:preset.minScore??undefined,excludeTypes:preset.excludeTypes||[],ids:preset.ids||[],reference:preset.reference||{}};
 let r;try{r=archiveSearch(S,{analysisDate:day,...(Number.isFinite(now)?{now}:{})},preset);}catch(e){return {presetId:preset.id,name:preset.name,day,count:0,legs:[],note:'Arama yapılamadı: '+e.message};}
 const k=p=>p.market+'/'+p.predicted,list=new Map(r.listMatches.map(m=>[m.id,m]));
 const legs=[];
 for(const m of r.matches){const lm=list.get(m.id);if(!lm?.firstPick)continue;
  const fixture={home:m.home,away:m.away,date:m.date,url:m.url,league:m.league},fp=lm.firstPick,all=m.couponPicks??m.selections??[];
  const full=all.find(p=>k(p)===k(fp))||fp;
  const selection={market:fp.market,predicted:fp.predicted,label:fp.label||footPredictionLabel(fp.market,fp.predicted),trust:Number.isInteger(full.trust)?full.trust:null,...(Number.isFinite(full.trustX)?{trustX:full.trustX}:{})};
  const others=all.filter(p=>k(p)!==k(fp)).map(p=>({market:p.market,predicted:p.predicted,label:p.label||footPredictionLabel(p.market,p.predicted),trust:Number.isInteger(p.trust)?p.trust:null,...(Number.isFinite(p.trustX)?{trustX:p.trustX}:{}),fit:p.conditionFit?.score??null,...(p.locked?{locked:true}:{})}));
  legs.push({key:manualCandidateKey({fixture,selection}),fixture,selection,score:full.conditionFit?.score??m.fit.score,full:m.fit.matched===m.fit.total,others});}
 return {presetId:preset.id,name:preset.name,day,count:legs.length,legs,...(legs.length?{}:{note:r.upcomingExpired?'Fikstür verisi yoktu veya eskiydi.':'Bu filtreye uyan yaklaşan maç yoktu.'})};
}
export function dailyItems(S,docs,mode){
 const out=[];
 for(const d of docs){const created=Date.parse(d.createdAt);
  for(const leg of d.legs||[]){const res=d.result?.matches?.[leg.key],status=res&&(res.status==='won'||res.status==='lost')?res.status:'pending';
   const start=Date.parse(leg.fixture.date),cutoff=Math.min(Number.isFinite(created)?created:start,start);
   let values={};try{values=S.archive.valuesFor(leg.fixture,Number.isFinite(cutoff)?cutoff:Date.now(),leg.fixture.url)||{};}catch{}
   const base={coupon:{id:d.id},key:leg.key,res,values,daily:true,settings:{}};
   out.push({...base,leg,status,trust:leg.selection.trust??null,type:leg.selection.market+'/'+leg.selection.predicted,label:leg.selection.label,score:leg.score??null,first:true});
   if(mode==='all'&&status!=='pending'&&Number.isInteger(res.home)&&Number.isInteger(res.away))for(const o of leg.others||[]){let c=null;try{c=evaluateFootPick(o.market,o.predicted,res.home,res.away);}catch{}if(c===null)continue;
    out.push({...base,leg:{...leg,selection:o},status:c?'won':'lost',trust:o.trust??null,type:o.market+'/'+o.predicted,label:o.label,score:o.fit??leg.score??null,first:false});}
  }}
 return out;
}

// ---- History criteria and minimum fit score as suggestion targets ----
export function itemHistory(S,i){
 if(!S._hl)S._hl=createHistoryLookup(S.history,Date.now());if(!S._hc)S._hc=new Map();
 const sel=i.leg?.selection||{},k=(i.leg?.fixture?.url||'')+'|'+(i.leg?.fixture?.date||'')+'|'+i.type;
 if(S._hc.has(k))return S._hc.get(k);
 const o={};
 for(const sc of archiveHistoryScopes){let h;try{h=S._hl(i.leg.fixture,{market:sel.market,predicted:String(sel.predicted)},sc);}catch{h=null;}
  o[sc]=h&&h.samples&&h.leagueKnown!==false?{samples:h.samples,rate:Math.round(h.correct/h.samples*10000)/100,wilson:Math.round(wilson(h.correct,h.samples)*10000)/100}:null;}
 S._hc.set(k,o);return o;
}
export const histMetricLabel={samples:'kayıt sayısı',rate:'başarı',wilson:'Wilson alt sınırı'};
function histPass(h,th){return !!h&&h.samples>=(th.samples||0)&&h.rate>=(th.rate||0)&&h.wilson>=(th.wilson||0);}
function histVal(m,v){return m==='samples'?String(v):'%'+trn(v);}
function nice(v){return v>100?Math.floor(v/Math.pow(10,Math.floor(Math.log10(v))-1))*Math.pow(10,Math.floor(Math.log10(v))-1):Math.floor(v);}
function quant(vals,n=16){vals=vals.map(nice);const v=[...new Set(vals)].sort((a,b)=>a-b);if(v.length<=n)return v;return [...new Set(Array.from({length:n},(_,j)=>v[Math.round(j*(v.length-1)/(n-1))]))];}
function bestKeep(settled,base,pass){const kept=settled.filter(pass),k=count(kept),rl=(base.n-base.won)-(k.n-k.won);if(rl<1||k.n<2)return null;return {kept,k,rl,w:wl(k.won,k.n)};}
export function extraSuggestions(settled,settings,base){
 const out=[],wBase=wl(base.won,base.n),m0=settings?.minScore;
 // minimum fit score
 let best=null;for(const t of quant(settled.map(i=>i.score).filter(Number.isFinite))){if(m0!==undefined&&t<=m0)continue;const b=bestKeep(settled,base,i=>!Number.isFinite(i.score)||i.score>=t);if(b&&b.w>wBase&&(!best||b.w>best.w))best={...b,t};}
 if(best)out.push({kind:'minscore',text:m0!==undefined?`En düşük eşleşme puanını ${trn(m0)} → ${trn(best.t)} yap`:`En düşük eşleşme puanı ekle: ${trn(best.t)}`,before:base,after:best.k,wBefore:wBase,wAfter:best.w,removedLost:best.rl,removedWon:base.won-best.k.won,weak:weakOf(best.k,best.rl),minScore:best.t});
 // history criteria
 const scopes0=settings?.historyFilter?.scopes||{},cands=[];
 for(const sc of archiveHistoryScopes){const cur=scopes0[sc];let bs=null;
  for(const m of ['samples','rate','wilson']){const vals=settled.map(i=>i.hist?.[sc]?.[m]).filter(Number.isFinite);
   for(const t of quant(m==='samples'?vals:vals.map(v=>Math.floor(v)))){if(cur&&t<=(cur[m]||0))continue;
    const th=cur?{...cur,[m]:t}:{samples:m==='samples'?t:1,rate:m==='rate'?t:0,wilson:m==='wilson'?t:0};
    const b=bestKeep(settled,base,i=>histPass(i.hist?.[sc],th));if(b&&b.w>wBase&&(!bs||b.w>bs.w))bs={...b,th,m,t};}}
  if(bs)cands.push({sc,cur,...bs});}
 cands.sort((a,b)=>b.w-a.w);
 for(const c of cands.slice(0,3)){const scopes={...scopes0,[c.sc]:c.th},lab=archiveHistoryLabels[c.sc];
  out.push({kind:'hist',scope:c.sc,text:c.cur?`“${lab}” ölçütü: ${histMetricLabel[c.m]} ${histVal(c.m,c.cur[c.m]||0)} → ${histVal(c.m,c.t)} yap`:`“${lab}” ölçütünü ekle: ${histMetricLabel[c.m]} en az ${histVal(c.m,c.t)}`,before:base,after:c.k,wBefore:wBase,wAfter:c.w,removedLost:c.rl,removedWon:base.won-c.k.won,weak:weakOf(c.k,c.rl),historyScopes:scopes});}
 return out;
}

// ---- Günlük Takip kaydını otomatik seçime uygun sahte arama sonucuna çevir ----
export function dailyAsResult(doc){
 const matches=[],listMatches=[];
 (doc.legs||[]).forEach((leg,i)=>{const f=leg.fixture||{},sc=leg.score??null;
  const fp={market:leg.selection.market,predicted:leg.selection.predicted,label:leg.selection.label,trust:leg.selection.trust??null,conditionFit:{score:sc}};
  const sels=[fp,...(leg.others||[]).map(o=>({market:o.market,predicted:o.predicted,label:o.label,trust:o.trust??null,conditionFit:{score:o.fit??sc},...(o.locked?{locked:true}:{})}))];
  const m={id:'d'+i,legKey:leg.key,home:f.home,away:f.away,date:f.date,url:f.url,league:f.league,fit:{score:sc,matched:leg.full?1:0,total:1},selections:sels};
  matches.push(m);listMatches.push({id:m.id,firstPick:fp,couponPicks:sels.filter(p=>!p.locked)});});
 return {matches,listMatches};
}
export function dailyOutcome(doc,res,picks){
 const out=[];let won=0,lost=0,pend=0;
 for(const [id,keys] of Object.entries(picks)){const m=res.matches.find(x=>x.id===id);if(!m)continue;const r=doc.result?.matches?.[m.legKey];
  for(const key of keys){const p=m.selections.find(q=>q.market+'/'+q.predicted===key);let st='pending';
   if(r&&Number.isInteger(r.home)&&Number.isInteger(r.away)){try{st=evaluateFootPick(p.market,p.predicted,r.home,r.away)?'won':'lost';}catch{st='pending';}}
   if(st==='won')won++;else if(st==='lost')lost++;else pend++;
   out.push({id,key,match:m,pick:p,status:st,score:r&&Number.isInteger(r.home)?`${r.home}-${r.away}`:null});}}
 const status=lost?'lost':pend?'pending':out.length?'won':'none';
 return {legs:out,won,lost,pend,status};
}

// ---- Sınama (time split) and Kararlılık (bootstrap) for suggestion packages ----
const pkDate=i=>String(i.leg?.fixture?.date||'');
export function packageValidation(items,settings,opt={}){
 const settled=items.filter(i=>i.status!=='pending');if(settled.length<30)return {few:true,n:settled.length};
 const srt=[...settled].sort((a,b)=>pkDate(a).localeCompare(pkDate(b))),cut=Math.floor(srt.length*0.7),train=srt.slice(0,cut),test=srt.slice(cut);
 const T=suggestionPackages0(train,settings,{beam:opt.beam||120}),keep=T.keep,tb=count(test),trB=count(train),res={};
 for(const p of T){const ta=count(test.filter(i=>keep(p.state,i))),rT=ta.n?ta.won/ta.n*100:0,rB=tb.n?tb.won/tb.n*100:0,rTr=p.after.n?p.after.won/p.after.n*100:0;
  res[p.name]={trainBefore:trB,trainAfter:p.after,testBefore:tb,testAfter:ta,changes:p.changes,risk:!ta.n||rT<rB+1||rTr-rT>15};}
 return {from:pkDate(train[0])||null,split:pkDate(test[0])||null,to:pkDate(test[test.length-1])||null,trainN:train.length,testN:test.length,res};
}
export function stabilityRun(items,settings,seed,opt={}){
 const settled=items.filter(i=>i.status!=='pending');let x=(seed*2654435761)>>>0||1;const rnd=()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};
 const sample=Array.from({length:settled.length},()=>settled[Math.floor(rnd()*settled.length)]);
 const P=suggestionPackages0(sample,settings,{beam:opt.beam||60}),out={};
 for(const p of P)out[p.name]=p.steps.map(c=>({slot:c.slot,text:c.text,apply:c.apply}));
 return out;
}
export function stabilitySummary(items,settings,pk,runs){
 const settled=items.filter(i=>i.status!=='pending'),R=runs.length;if(!R)return null;
 const keep=suggestionPackages(items,settings).keep;
 const filter=settings?.filter||{rules:[]},st0=()=>({rules:[...(filter.rules||[])],minTrust:settings?.historyFilter?.minTrust,types:[...cleanTypes(settings?.excludeTypes)],minScore:settings?.minScore,scopes:{...(settings?.historyFilter?.scopes||{})}});
 const removed=apply=>{const s=st0();apply(s);return new Set(settled.filter(i=>!keep(s,i)));};
 const jac=(a,b)=>{let n=0;for(const v of a)if(b.has(v))n++;const u=a.size+b.size-n;return u?n/u:0;};
 const anyRun=new Map();for(const r of runs)for(const name in r)for(const c of r[name])if(!anyRun.has(c.slot))anyRun.set(c.slot,c);
 const remCache=new Map(),remOf=c=>{if(!remCache.has(c.slot))remCache.set(c.slot,removed(c.apply));return remCache.get(c.slot);};
 const res={},overall=new Map();
 for(const p of pk){const per=[];
  for(const c of p.steps||[]){const hit=runs.filter(r=>(r[p.name]||[]).some(x=>x.slot===c.slot)).length;
   // alternative: slot most often present in runs where c.slot absent, with strong overlap
   const alt=new Map();for(const r of runs){const ls=r[p.name]||[];if(ls.some(x=>x.slot===c.slot))continue;for(const x of ls)if(!(p.steps||[]).some(y=>y.slot===x.slot))alt.set(x.slot,(alt.get(x.slot)||0)+1);}
   let altBest=null;const mine=remOf(c);
   for(const [slot,n] of [...alt.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6)){const ac=anyRun.get(slot);if(!ac)continue;const j=jac(mine,remOf(ac));if(j>=0.5){altBest={text:ac.text,slot,n,j};break;}}
   const grp=altBest?runs.filter(r=>(r[p.name]||[]).some(x=>x.slot===c.slot||x.slot===altBest.slot)).length:hit;
   const e={text:c.text,slot:c.slot,s:Math.round(hit/R*100),alt:altBest?{text:altBest.text,g:Math.round(grp/R*100)}:null};per.push(e);
   const o=overall.get(c.slot);if(!o||e.s>o.s)overall.set(c.slot,{text:c.text,s:e.s,pk:p.name});}
  res[p.name]=per;}
 const allS=new Map();
 for(const r of runs)for(const name in r)for(const c of r[name]){const o=allS.get(c.slot)||{pk:{},v:new Map()};o.pk[name]=(o.pk[name]||0)+1;const v=o.v.get(c.text)||{n:0,c};v.n++;o.v.set(c.text,v);allS.set(c.slot,o);}
 const finals=new Map();for(const p of pk)for(const c of p.steps||[])if(!finals.has(c.slot))finals.set(c.slot,{c,pk:p.name});
 const all=[];for(const [slot,o] of allS){const [bp,bn]=Object.entries(o.pk).sort((a,b)=>b[1]-a[1])[0];const sc=Math.round(bn/R*100);if(sc<10)continue;
  const fin=finals.get(slot),rep=fin?fin.c:[...o.v.values()].sort((a,b)=>b.n-a.n)[0].c;all.push({slot,text:rep.text,s:sc,pk:bp,apply:rep.apply,inFinal:!!fin});}
 for(const [slot,f] of finals)if(!allS.has(slot))all.push({slot,text:f.c.text,s:0,pk:f.pk,apply:f.c.apply,inFinal:true});
 all.sort((a,b)=>b.s-a.s);
 return {runs:R,res,top:[...overall.values()].sort((a,b)=>b.s-a.s).slice(0,5),all};
}

// ---- Lig karnesi, Takım uyarı listesi, Benzerlik uyarısı ----
export function leagueBoard(items){
 const settled=items.filter(i=>i.status!=='pending'),all=count(settled),gr=all.n?all.won/all.n*100:0,m=new Map();
 for(const i of settled){const k=i.leg?.fixture?.league||'Lig bilgisi yok';const o=m.get(k)||{league:k,n:0,won:0};o.n++;if(i.status==='won')o.won++;m.set(k,o);}
 return {rate:gr,rows:[...m.values()].map(o=>{const r=o.won/o.n*100;return {...o,rate:r,flag:o.n>=3&&r<=Math.min(60,gr-15)?'weak':o.n>=3&&r>=Math.max(90,gr+10)?'strong':null};}).sort((a,b)=>(a.flag==='weak'?0:a.flag==='strong'?2:1)-(b.flag==='weak'?0:b.flag==='strong'?2:1)||b.n-a.n)};
}
export function teamBoard(coupons){
 const seen=new Set(),m=new Map();
 for(const c of coupons||[])for(const leg of c.snapshot?.legs||[]){const res=c.result?.matches?.[manualCandidateKey(leg)];if(!res||(res.status!=='won'&&res.status!=='lost'))continue;
  const k=(leg.fixture?.url||leg.fixture?.home+'|'+leg.fixture?.date)+'|'+leg.selection?.market+'/'+leg.selection?.predicted;if(seen.has(k))continue;seen.add(k);
  for(const t of [leg.fixture?.home,leg.fixture?.away]){if(!t)continue;const o=m.get(t)||{team:t,n:0,won:0,last:[]};o.n++;if(res.status==='won')o.won++;o.last.push({date:leg.fixture.date,match:`${leg.fixture.home} – ${leg.fixture.away}`,label:leg.selection?.label||'',won:res.status==='won',score:Number.isInteger(res.home)?`${res.home}-${res.away}`:''});m.set(t,o);}}
 const rows=[...m.values()].map(o=>({...o,lost:o.n-o.won,warn:o.n>=3&&o.n-o.won>=2&&(o.n-o.won)/o.n>=0.5,last:o.last.sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,6)}));
 return {warn:rows.filter(r=>r.warn).sort((a,b)=>b.lost-a.lost||b.lost/b.n-a.lost/a.n),rows};
}
export function similarityChecker(S,items,settings){
 const settled=items.filter(i=>i.status!=='pending');if(settled.filter(i=>i.status!=='won').length<3||settled.length<10)return null;
 const P=suggestionPackages0(items,settings,{only:'loss'}),p=P.find(x=>x.loss);if(!p)return null;const keep=P.keep;
 const filter=settings?.filter||{rules:[]},st0=()=>({rules:[...(filter.rules||[])],minTrust:settings?.historyFilter?.minTrust,types:[...cleanTypes(settings?.excludeTypes)],minScore:settings?.minScore,scopes:{...(settings?.historyFilter?.scopes||{})}});
 const steps=p.steps.map((c,j)=>{const s=st0();c.apply(s);return {s,text:c.text,lost:p.detail[j].lost,won:p.detail[j].won};}).filter(x=>x.lost>=2);
 if(!steps.length)return null;
 const fn=(f,pick,fit)=>{const fx={...f};let values={};try{values=S.archive.valuesFor(f,Date.now(),f.url)||{};}catch{}
  const it={leg:{fixture:fx,selection:pick},values,trust:Number.isInteger(pick.trust)?pick.trust:null,type:pick.market+'/'+pick.predicted,score:fit??null,status:'pending'};
  try{it.hist=itemHistory(S,it);}catch{it.hist={};}
  return steps.filter(x=>!keep(x.s,it)).map(x=>({text:x.text,lost:x.lost,won:x.won}));};
 fn.steps=steps.length;fn.lostAll=p.lostAll;return fn;
}

// ---- Arşivden filtre üretici (çoklu tür, günlük hedef, geniş arama) ----
export const ALL_TYPES=['1x2/home','1x2/draw','1x2/away','dc/1x','dc/12','dc/x2','ou15/over','ou15/under','ou25/over','ou25/under','ou35/over','ou35/under','btts/yes','btts/no'];
export function* generatorItemsIter(S,types,days){
 types=Array.isArray(types)?types:[types];const tips=[...shownTips(S)],now=Date.now(),from=days?now-days*864e5:0,out=[];let c=0;
 for(const [key,m] of tips){if(++c%400===0)yield {done:c,total:tips.length};const f=S.archive.fixtures.get(key);if(!f||!Number.isFinite(f.settledAt)||f.start<from||f.settledAt>now)continue;let values=null;
  for(const type of types){if(!m.shown.has(type))continue;if(!values){values={};try{values=S.archive.valuesFor(f,f.start,f.url)||{};}catch{}}const [market,predicted]=type.split('/');
   const it={leg:{fixture:{home:f.home,away:f.away,date:f.date,url:f.url,league:f.league},selection:{market,predicted}},key,day:istDay.format(f.start),type,values,status:m.shown.get(type)?'won':'lost',trust:null,score:null,best:m.best?.type===type};
   try{it.hist=itemHistory(S,it);}catch{it.hist={};}out.push(it);}}
 return out.sort((a,b)=>a.leg.fixture.date.localeCompare(b.leg.fixture.date));
}
export function generatorItems(S,types,days){
 types=Array.isArray(types)?types:[types];const tips=shownTips(S),now=Date.now(),from=days?now-days*864e5:0,out=[];
 for(const [key,m] of tips){const f=S.archive.fixtures.get(key);if(!f||!Number.isFinite(f.settledAt)||f.start<from||f.settledAt>now)continue;
  let values=null;
  for(const type of types){if(!m.shown.has(type))continue;if(!values){values={};try{values=S.archive.valuesFor(f,f.start,f.url)||{};}catch{}}
   const [market,predicted]=type.split('/');
   const it={leg:{fixture:{home:f.home,away:f.away,date:f.date,url:f.url,league:f.league},selection:{market,predicted}},key,day:istDay.format(f.start),type,values,status:m.shown.get(type)?'won':'lost',trust:null,score:null,best:m.best?.type===type};
   try{it.hist=itemHistory(S,it);}catch{it.hist={};}out.push(it);}}
 return out.sort((a,b)=>a.leg.fixture.date.localeCompare(b.leg.fixture.date));
}
function genSpecs(items,types,opt={}){const out=[];
 {const b=items.filter(i=>i.status==='won').length/items.length*100;
  const grp=(keyOf,min)=>{const m=new Map();for(const i of items)for(const k of keyOf(i)){if(!k)continue;const o=m.get(k)||{n:0,w:0};o.n++;if(i.status==='won')o.w++;m.set(k,o);}return [...m.entries()].filter(([,o])=>o.n>=min).map(([k,o])=>({k,r:o.w/o.n*100,n:o.n}));};
  if(opt.useLg){const L=grp(i=>[i.leg.fixture.league],10);for(const d of [5,10,15,20,25,30]){const set=L.filter(x=>x.r<b-d).sort((a,c)=>a.r-c.r).map(x=>x.k);if(set.length){const S2=new Set(set);out.push({slot:'lg',text:`Kötü giden ${set.length} lig hariç (başarısı %${Math.round(b-d)} altı): ${set.slice(0,4).join(', ')}${set.length>4?` +${set.length-4}`:''}`,test:i=>!S2.has(i.leg.fixture.league),spec:{exclLeagues:set}});}}}
  if(opt.useTm){const T=grp(i=>[i.leg.fixture.home,i.leg.fixture.away],5);for(const d of [5,10,15,20,25,30]){const set=T.filter(x=>x.r<b-d).sort((a,c)=>a.r-c.r).map(x=>x.k);if(set.length){const S2=new Set(set);out.push({slot:'tm',text:`Kötü giden ${set.length} takım hariç (başarısı %${Math.round(b-d)} altı): ${set.slice(0,4).join(', ')}${set.length>4?` +${set.length-4}`:''}`,test:i=>!S2.has(i.leg.fixture.home)&&!S2.has(i.leg.fixture.away),spec:{exclTeams:set}});}}}}
 for(const k of metricKeysA){const all=items.map(i=>i.values[k]).filter(Number.isFinite),vals=quant(all,14),sl=x=>opt.useRange?'m:'+k:'m:'+k+':'+x;
  if(opt.useRange&&all.length>=40){const q=quant(all,11),minCov=Math.ceil(all.length*0.25);for(let a=0;a<q.length;a++)for(let b=a+1;b<q.length;b++){if(a===0&&b===q.length-1)continue;const lo=q[a],hi=q[b],cov=all.filter(v=>v>=lo&&v<=hi).length;if(cov<minCov)continue;if(a===0||b===q.length-1)continue;
   out.push({slot:sl('rng'),text:`${archiveMetrics[k]} ${trn(lo)}–${trn(hi)} arası`,test:i=>ruleOK(i.values[k],{op:'between',value:lo,max:hi}),spec:{metric:k,op:'between',value:lo,max:hi}});}}
  for(const t of vals){out.push({slot:sl('gte'),text:`${archiveMetrics[k]} ≥ ${trn(t)}`,test:i=>ruleOK(i.values[k],{op:'gte',value:t}),spec:{metric:k,op:'gte',value:t}});
   out.push({slot:sl('lte'),text:`${archiveMetrics[k]} ≤ ${trn(t)}`,test:i=>ruleOK(i.values[k],{op:'lte',value:t}),spec:{metric:k,op:'lte',value:t}});}}
 for(const sc of archiveHistoryScopes.filter(x=>x!=='all'))for(const mm of ['samples','rate','wilson']){const vals=items.map(i=>i.hist?.[sc]?.[mm]).filter(Number.isFinite);
  for(const t of quant(mm==='samples'?vals:vals.map(v=>Math.floor(v)),12))if(t>0)out.push({slot:'h:'+sc+':'+mm,text:`“${archiveHistoryLabels[sc]}”: ${histMetricLabel[mm]} en az ${histVal(mm,t)}`,test:i=>{const h=i.hist?.[sc];return !!h&&h[mm]>=t;},spec:{scope:sc,m:mm,value:t}});}
 out.push({slot:'best',text:'Sadece sitenin “en iyi tahmin” olarak işaretlediği maçlar',test:i=>i.best,spec:{best:true}});
 if(types.length>1)for(const t of types)out.push({slot:'type:'+t,text:`“${typeLabel(t)}” tahminlerini çıkar`,test:i=>i.type!==t,spec:{exclType:t}});
 return out;}
function* genSearchIter(items,opt){
 const N=items.length,base=count(items);if(N<40||!base.won)return null;
 const days=new Set(items.map(i=>i.day)).size||1,target=opt.perDay||0,minN=Math.max(20,target?Math.ceil(target*days):Math.ceil(N*0.05)),W=Math.ceil(N/32);
 const matchIdx=new Map(),mi=items.map(i=>{let x=matchIdx.get(i.key);if(x===undefined){x=matchIdx.size;matchIdx.set(i.key,x);}return x;}),stamp=new Uint32Array(matchIdx.size);let gen=1;
 const pc=x=>{x-=(x>>>1)&0x55555555;x=(x&0x33333333)+((x>>>2)&0x33333333);return (((x+(x>>>4))&0x0F0F0F0F)*0x01010101)>>>24;};
 const wonMask=new Uint32Array(W);items.forEach((i,j)=>{if(i.status==='won')wonMask[j>>5]|=1<<(j&31);});
 const cnt=m=>{let n=0,w=0;for(let k=0;k<W;k++){n+=pc(m[k]);w+=pc(m[k]&wonMask[k]);}return {n,won:w};};
 const uniq=m=>{gen++;let u=0;for(let k=0;k<W;k++){let b=m[k];while(b){const t=b&-b,j=(k<<5)+(31-Math.clz32(t));b^=t;const x=mi[j];if(stamp[x]!==gen){stamp[x]=gen;u++;}}}return u;};
 const C=[],seen=new Set();
 for(const c of genSpecs(items,opt.types||[],opt)){const m=new Uint32Array(W);let miss=false;items.forEach((i,j)=>{if(c.test(i))m[j>>5]|=1<<(j&31);else miss=true;});if(!miss)continue;const k=cnt(m);if(k.n<minN)continue;const key=m.join(',');if(seen.has(key))continue;seen.add(key);C.push({...c,m,k});}
 const score=k=>wl(k.won,k.n);
 const full=new Uint32Array(W);items.forEach((i,j)=>{full[j>>5]|=1<<(j&31);});
 const okDay=s=>{if(!target)return true;if(s.u===undefined)s.u=uniq(s.m);return s.u>=target*days;};
 let beam=[{m:full,k:base,ids:[],slots:new Set()}];const byDepth=[];const maxD=opt.depth||8,BW=opt.beam||120;
 for(let depth=0;depth<maxD;depth++){
  const next=new Map();
  for(const st of beam)for(let ci=0;ci<C.length;ci++){const x=C[ci];if(st.slots.has(x.slot))continue;const m=new Uint32Array(W);for(let k=0;k<W;k++)m[k]=st.m[k]&x.m[k];const k=cnt(m);if(k.n<minN)continue;
   const key=m.join(',');if(next.has(key))continue;next.set(key,{m,k,ids:[...st.ids,ci],slots:new Set([...st.slots,x.slot])});}
  if(!next.size)break;
  const lvl=[...next.values()].sort((a,b)=>score(b.k)-score(a.k));const keep=[];
  for(const s of lvl){if(keep.length>=BW)break;if(okDay(s))keep.push(s);}
  if(!keep.length)break;byDepth[depth+1]=keep[0];beam=keep;
  yield {depth:depth+1,maxD};
 }
 const days0=days;return {base,minN,days:days0,target,C,byDepth:byDepth.map(s=>s&&{ids:s.ids,k:s.k,u:s.u??uniq(s.m)})};
}
function genResult(R,ids){const specs=ids.map(ci=>R.C[ci].spec),texts=ids.map(ci=>R.C[ci].text);const byM=new Map();let bestOnly=false;const scopes={},excl=[];
 let exclLeagues=[],exclTeams=[];for(const x of specs){if(x.best){bestOnly=true;continue;}if(x.exclLeagues){exclLeagues=x.exclLeagues;continue;}if(x.exclTeams){exclTeams=x.exclTeams;continue;}if(x.exclType){excl.push(x.exclType);continue;}if(x.scope){const o=scopes[x.scope]||{samples:1,rate:0,wilson:0};o[x.m]=x.m==='samples'?Math.max(1,Math.round(x.value)):x.value;scopes[x.scope]=o;continue;}
  const o=byM.get(x.metric)||{};if(x.op==='between'){o.lo=o.lo===undefined?x.value:Math.max(o.lo,x.value);o.hi=o.hi===undefined?x.max:Math.min(o.hi,x.max);}else if(x.op==='gte')o.lo=o.lo===undefined?x.value:Math.max(o.lo,x.value);else o.hi=o.hi===undefined?x.value:Math.min(o.hi,x.value);byM.set(x.metric,o);}
 const rules=[...byM.entries()].map(([metric,o])=>o.lo!==undefined&&o.hi!==undefined?{metric,op:'between',value:o.lo,max:o.hi}:o.lo!==undefined?{metric,op:'gte',value:o.lo}:{metric,op:'lte',value:o.hi});
 return {changes:texts,rules,bestOnly,scopes,exclTypes:excl,exclLeagues,exclTeams};}
export function genKeep(res){const ex=new Set(res.exclTypes||[]),xl=new Set(res.exclLeagues||[]),xt=new Set(res.exclTeams||[]);return i=>!ex.has(i.type)&&!xl.has(i.leg.fixture.league)&&!xt.has(i.leg.fixture.home)&&!xt.has(i.leg.fixture.away)&&res.rules.every(r=>ruleOK(i.values[r.metric],r))&&(!res.bestOnly||i.best)&&Object.entries(res.scopes||{}).every(([sc,th])=>histPass(i.hist?.[sc],th));}
function perDay(items){const d=new Set(items.map(i=>i.day)).size||1;return new Set(items.map(i=>i.key)).size/d;}
// Async-friendly: returns an iterator; final value is the full result
export function* generateFilterIter(items,opt={}){
 const total=(opt.depth||8)*(items.length>=80?2:1);let done=0;
 const run=function*(its){const it=genSearchIter(its,opt);let r=it.next();while(!r.done){done++;yield {done,total};r=it.next();}return r.value;};
 const F=yield* run(items);if(!F)return {few:true,n:items.length};
 const levels=[];
 for(let d=1;d<F.byDepth.length;d++){const s=F.byDepth[d];if(!s)continue;const g=genResult(F,s.ids),kept=items.filter(genKeep(g));levels.push({depth:d,...g,after:count(kept),perDay:perDay(kept)});}
 if(!levels.length)return {none:true,base:F.base,minN:F.minN};
 let valid=null;
 if(items.length>=80){const cut=Math.floor(items.length*0.7),train=items.slice(0,cut),test=items.slice(cut),T=yield* run(train);
  if(T){const tb=count(test),rB=tb.n?tb.won/tb.n*100:0;valid={trainBefore:T.base,testBefore:tb,from:train[0].leg.fixture.date,split:test[0].leg.fixture.date,to:test[test.length-1].leg.fixture.date,levels:[]};
   for(let d=1;d<T.byDepth.length;d++){const s=T.byDepth[d];if(!s)continue;const g=genResult(T,s.ids),tk=test.filter(genKeep(g)),ta=count(tk),rT=ta.n?ta.won/ta.n*100:0;
    valid.levels.push({depth:d,trainAfter:s.k,testAfter:ta,testPerDay:perDay(tk),gain:rT-rB,wTest:wl(ta.won,ta.n)});}}}
 // choose options
 const L=d=>levels.find(x=>x.depth===d),V=d=>valid?.levels.find(x=>x.depth===d);
 const testDays=valid?Math.max(1,new Set(items.slice(Math.floor(items.length*0.7)).map(i=>i.day)).size):1,minTest=Math.max(12,Math.ceil((F.target||1)*testDays*0.4));
 const lvlScore=x=>{const v=V(x.depth);return v&&v.testAfter.n>=minTest?v.testAfter.won/v.testAfter.n*100:-1;};
 const ranked=[...levels].sort((a,b)=>lvlScore(b)-lvlScore(a)||a.depth-b.depth);
 const rec=valid&&ranked[0]&&lvlScore(ranked[0])>=0?ranked[0]:levels[Math.min(levels.length-1,2)];
 const bestTest=lvlScore(rec);
 const simple=valid&&bestTest>=0?[...levels].sort((a,b)=>a.depth-b.depth).find(x=>lvlScore(x)>=bestTest-2)||rec:levels[0];
 const maxFit=[...levels].sort((a,b)=>wl(b.after.won,b.after.n)-wl(a.after.won,a.after.n))[0];
 const opts=[];const add=(x,tag)=>{if(!x)return;const o=opts.find(y=>y.depth===x.depth);if(o){o.tags.push(tag);return;}const v=V(x.depth);opts.push({...x,tags:[tag],valid:v||null,level:v?(!v.testAfter.n||v.gain<2?'risk':v.gain<5?'partial':'ok'):null});};
 const deepest=[...levels].sort((a,b)=>b.depth-a.depth)[0];
 add(rec,'Önerilen');add(simple,'En sade');add(maxFit,'Geçmişe en uygun');add(deepest,`Tüm koşullarla (${deepest.depth})`);
 const cutT=Date.now()-14*864e5,rec14=items.filter(i=>Date.parse(i.leg.fixture.date)>=cutT);
 for(const o of opts){const k=genKeep(o);o.last14={before:count(rec14),after:count(rec14.filter(k)),perDay:perDay(rec14.filter(k))};}
 return {base:F.base,basePerDay:perDay(items),days:F.days,target:F.target,levels:levels.map(x=>({depth:x.depth,after:x.after,perDay:x.perDay})),valid,opts};
}
export function generateFilter(items,opt={}){const it=generateFilterIter(items,opt);let r=it.next();while(!r.done)r=it.next();return r.value;}

export function stabilityApply(items,settings,picks){
 const P=suggestionPackages(items,settings),keep=P.keep,filter=settings?.filter||{rules:[]};
 const st={rules:[...(filter.rules||[])],minTrust:settings?.historyFilter?.minTrust,types:[...cleanTypes(settings?.excludeTypes)],minScore:settings?.minScore,scopes:{...(settings?.historyFilter?.scopes||{})}};
 for(const c of picks)try{c.apply(st);}catch{}
 const settled=items.filter(i=>i.status!=='pending'),kept=settled.filter(i=>keep(st,i)),newFilter={...filter,rules:st.rules};
 const before=count(settled),after=count(kept);
 return {name:'Kararlı',changes:picks.map(c=>c.text),before,after,wBefore:wl(before.won,before.n),wAfter:wl(after.won,after.n),removedLost:(before.n-before.won)-(after.n-after.won),removedWon:before.won-after.won,
  filter:validateArchiveFilter(newFilter)?newFilter:filter,minTrust:st.minTrust,excludeTypes:st.types,minScore:st.minScore,historyScopes:st.scopes,trustChanged:st.minTrust!==settings?.historyFilter?.minTrust,typesChanged:st.types.length!==cleanTypes(settings?.excludeTypes).length};
}

// ---- Filtre Laboratuvarı: çok kollu, günlük hedefli, sıkı filtre ----
function armCandidates(items,type,opt){
 const its=items.filter(i=>i.type===type);if(its.length<40)return [];
 const it=genSearchIter(its,{types:[type],perDay:0,depth:opt.depth||5,beam:opt.beam||80,useRange:opt.useRange!==false,useLg:opt.useLg,useTm:opt.useTm});
 let r=it.next();while(!r.done)r=it.next();const F=r.value;if(!F)return [];
 const out=[];
 for(let d=1;d<F.byDepth.length;d++){const s=F.byDepth[d];if(!s)continue;const g=genResult(F,s.ids);if(opt.minDepth&&g.changes.length<opt.minDepth)continue;const k=genKeep(g),kept=its.filter(k);const c=count(kept);if(c.n<5)continue;
  out.push({type,depth:d,...g,keys:new Map(kept.map(i=>[i.key,i])),n:c.n,won:c.won,rate:c.won/c.n*100,w:wl(c.won,c.n)});}
 // also the raw type (no conditions) as a weak option
 if(opt.minDepth)return out.filter((x,i,a)=>a.findIndex(y=>y.n===x.n&&y.won===x.won)===i);
 const c0=count(its);out.push({type,depth:0,changes:[],rules:[],bestOnly:false,scopes:{},exclTypes:[],exclLeagues:[],exclTeams:[],keys:new Map(its.map(i=>[i.key,i])),n:c0.n,won:c0.won,rate:c0.won/c0.n*100,w:wl(c0.won,c0.n)});
 return out.filter((x,i,a)=>a.findIndex(y=>y.n===x.n&&y.won===x.won)===i);
}
function labEval(arms,days,cap){
 let by=new Map();
 for(const a of [...arms].sort((x,y)=>y.rate-x.rate))for(const [k,i] of a.keys)if(!by.has(k))by.set(k,{i,a});
 if(cap){const per=new Map(),nb=new Map();for(const [k,v] of by){const c=per.get(v.i.day)||0;if(c<cap){per.set(v.i.day,c+1);nb.set(k,v);}}by=nb;}
 const dayStat=new Map();let won=0,n=0;
 for(const {i} of by.values()){n++;if(i.status==='won')won++;const d=dayStat.get(i.day)||{n:0,won:0};d.n++;if(i.status==='won')d.won++;dayStat.set(i.day,d);}
 const nd=days.length||1,perDay=n/nd,zero=days.filter(d=>!dayStat.has(d)).length,bad=[...dayStat.values()].filter(d=>d.won/d.n<0.67).length;
 return {n,won,perDay,zero,bad,days:dayStat,picks:by};
}
function labScore(e,opt){if(!e.n)return -1;const [lo,hi]=opt.range||[2,4];let s=wl(e.won,e.n);if(e.perDay<lo)s-=(lo-e.perDay)*25;if(e.perDay>hi)s-=(e.perDay-hi)*6;
 if(opt.strict==='very')s-=e.bad*3+e.zero*2;else s-=e.bad*1+e.zero*1;return s;}
function labCombine(cands,days,opt){
 const types=[...new Set(cands.map(c=>c.type))];let beam=[{arms:[],e:{n:0,won:0,perDay:0,zero:days.length,bad:0}}],best=null;
 for(let step=0;step<Math.min(types.length,opt.maxArms||4);step++){
  const next=[];
  for(const b of beam){const used=new Set(b.arms.map(a=>a.type));for(const c of cands){if(used.has(c.type)||c.depth===0&&opt.strict==='very')continue;const arms=[...b.arms,c],e=labEval(arms,days,opt.cap);next.push({arms,e,sc:labScore(e,opt)});}}
  if(!next.length)break;next.sort((a,b)=>b.sc-a.sc);beam=next.slice(0,40);
  if(!best||beam[0].sc>best.sc)best=beam[0];
 }
 return best;
}
function labSummary(arms){return arms.map(a=>({type:a.type,label:typeLabel(a.type),depth:a.depth,changes:a.changes,rules:a.rules,bestOnly:a.bestOnly,scopes:a.scopes,exclLeagues:a.exclLeagues,exclTeams:a.exclTeams,n:a.n,won:a.won,rate:a.rate}));}
export function* labIter(S,opt){
 const types=opt.types&&opt.types.length?opt.types:ALL_TYPES,proofDays=(opt.proofDays||[]).slice().sort(),firstProof=proofDays[0]||'9999';
 let items=null;{const it=generatorItemsIter(S,types,opt.days||60);let x=it.next();while(!x.done){yield {phase:'Arşiv hazırlanıyor',done:x.value.done,total:x.value.total};x=it.next();}items=x.value;}
 const learn=items.filter(i=>i.day<firstProof),proof=items.filter(i=>proofDays.includes(i.day));
 if(learn.length<80)return {few:true,n:learn.length};
 // Learn conditions on older 70% of learning days; choose depth and arm mix by the newer 30% (holdout); prove on daily-tracking days.
 const ldays=[...new Set(learn.map(i=>i.day))].sort(),cut=ldays[Math.floor(ldays.length*0.7)],train=learn.filter(i=>i.day<cut),test=learn.filter(i=>i.day>=cut);
 if(train.length<60||test.length<20)return {few:true,n:learn.length};
 const trDays=[...new Set(train.map(i=>i.day))].sort(),teDays=[...new Set(test.map(i=>i.day))].sort();
 const cands=[];let k=0;
 for(const t of types){k++;yield {phase:'Öğrenme: '+typeLabel(t),done:k,total:types.length};
  for(const c of armCandidates(train,t,opt)){const kt=test.filter(i=>i.type===t).filter(genKeep(c)),ct=count(kt);if(ct.n<(opt.strict==='very'?6:4))continue;
   c.trainKeys=c.keys;c.testKeys=new Map(kt.map(i=>[i.key,i]));c.tn=ct.n;c.tw=ct.won;c.trate=c.rate;
   // honest reliability: blend of holdout Wilson and train Wilson (holdout weighted)
   c.rate=(wl(ct.won,ct.n)*2+c.w)/3;cands.push(c);}}
 if(!cands.length)return {none:true,n:learn.length};
 yield {phase:'Kollar birleştiriliyor',done:1,total:1};
 const combo=labCombine(cands.map(c=>({...c,keys:c.testKeys})),teDays,opt);
 if(!combo||!combo.arms.length)return {none:true,n:learn.length};
 const arms=combo.arms;
 const trE=labEval(arms.map(a=>({...a,keys:a.trainKeys})),trDays,opt.cap),e=combo.e,tb=count(test);
 const valid={from:trDays[0],split:cut,to:teDays[teDays.length-1],train:{n:trE.n,won:trE.won,perDay:trE.perDay},test:{n:e.n,won:e.won,perDay:e.perDay,zero:e.zero,bad:e.bad,days:teDays.length},testBase:tb};
 const allDays=[...trDays,...teDays],aE=labEval(arms.map(a=>({...a,keys:new Map([...a.trainKeys,...a.testKeys])})),allDays,opt.cap);
 const F={days:allDays},E2=aE;
 const pe=labEval(arms.map(a=>({...a,keys:new Map(proof.filter(i=>i.type===a.type).filter(genKeep(a)).map(i=>[i.key,i]))})),proofDays,opt.cap);
 const proofList=[...pe.picks.values()].map(({i,a})=>({day:i.day,date:i.leg.fixture.date,match:`${i.leg.fixture.home} – ${i.leg.fixture.away}`,league:i.leg.fixture.league,type:i.type,label:typeLabel(i.type),won:i.status==='won',arm:typeLabel(a.type)})).sort((x,y)=>x.date.localeCompare(y.date));
 const learnDays=[...E2.days.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([d,v])=>({day:d,...v}));
 return {arms:labSummary(arms),learn:{n:E2.n,won:E2.won,perDay:E2.perDay,zero:E2.zero,bad:E2.bad,days:F.days.length,from:F.days[0],to:F.days[F.days.length-1],dayList:learnDays},valid,proof:{days:proofDays,n:pe.n,won:pe.won,perDay:pe.perDay,list:proofList},items:items.length,opt:{cap:opt.cap,range:opt.range,strict:opt.strict,days:opt.days,types,depth:opt.depth,minDepth:opt.minDepth||0}};
}
export function labPreset(res,name){
 const arms=res.arms.map(a=>({types:[a.type],label:a.label,rate:Math.round(a.rate*10)/10,n:a.n,won:a.won,depth:a.depth,excl:{leagues:a.exclLeagues||[],teams:a.exclTeams||[]},filter:{rules:a.rules,...(a.bestOnly?{bestOnly:true}:{})},...(Object.keys(a.scopes||{}).length?{historyFilter:{scopes:a.scopes}}:{}),minScore:100,changes:a.changes}));
 const ll={leagues:[...new Set(res.arms.flatMap(a=>a.exclLeagues||[]))],teams:[...new Set(res.arms.flatMap(a=>a.exclTeams||[]))]};
 const kept=new Set(res.arms.map(a=>a.type));
 return {kind:'preset',name,createdAt:new Date().toISOString(),arms,filter:arms[0].filter,...(arms[0].historyFilter?{historyFilter:arms[0].historyFilter}:{}),minScore:100,rangeMode:false,supportPercent:75,ids:[],reference:{},couponGroupName:false,...(res.opt.cap?{dailyCap:res.opt.cap}:{}),excludeTypes:ALL_TYPES.filter(t=>!kept.has(t)),...(ll.leagues.length||ll.teams.length?{lockLists:ll,lockOn:false}:{}),
  lab:{cap:res.opt.cap,range:res.opt.range,strict:res.opt.strict,days:res.opt.days,learn:{n:res.learn.n,won:res.learn.won,perDay:res.learn.perDay},valid:res.valid?{n:res.valid.test.n,won:res.valid.test.won}:null,proof:{n:res.proof.n,won:res.proof.won}},
  labView:{valid:res.valid||null,learn:{n:res.learn.n,won:res.learn.won,perDay:res.learn.perDay,zero:res.learn.zero,bad:res.learn.bad,days:res.learn.days,from:res.learn.from,to:res.learn.to},opt:res.opt},
  note:'Filtre Laboratuvarı: '+arms.map(a=>a.label+' ('+(a.changes.length?a.changes.join('; '):'koşulsuz')+')').join(' | ')};
}

// Kayıtlı Lab filtresinin ispatı: günlük takip günlerinde (kayıttan sonra eklenenler dahil) hangi maçları verirdi
export function* labProofIter(S,preset,proofDays){
 proofDays=(proofDays||[]).slice().sort();const PA=preset.arms||[];if(!proofDays.length||!PA.length)return {days:proofDays,n:0,won:0,perDay:0,list:[]};
 const ll=preset.lockLists||{},types=[...new Set(PA.map(a=>a.types[0]))];
 const first=Date.parse(proofDays[0]+'T00:00:00Z'),days=Math.max(2,Math.ceil((Date.now()-first)/864e5)+2);
 let items=null;{const it=generatorItemsIter(S,types,days);let x=it.next();while(!x.done){yield {done:x.value.done,total:x.value.total};x=it.next();}items=x.value;}
 const proof=items.filter(i=>proofDays.includes(i.day));
 const arms=PA.map(a=>{const ex=a.excl||{leagues:ll.leagues||[],teams:ll.teams||[]};const g={rules:a.filter?.rules||[],bestOnly:!!a.filter?.bestOnly,scopes:a.historyFilter?.scopes||{},exclLeagues:ex.leagues,exclTeams:ex.teams};const t=a.types[0],k=genKeep(g);
  return {type:t,rate:a.rate||0,keys:new Map(proof.filter(i=>i.type===t).filter(k).map(i=>[i.key,i]))};});
 const pool={};for(const d of proofDays)pool[d]=[];{const seen=new Set();for(const A of arms)for(const i of A.keys.values()){const k=i.leg.fixture.url+'|'+i.type;if(seen.has(k))continue;seen.add(k);if(pool[i.day])pool[i.day].push({leg:i.leg,status:i.status});}}
 const pe=labEval(arms,proofDays,'dailyCap' in preset?preset.dailyCap:preset.lab?.cap);
 const list=[...pe.picks.values()].map(({i})=>({day:i.day,date:i.leg.fixture.date,match:`${i.leg.fixture.home} – ${i.leg.fixture.away}`,league:i.leg.fixture.league,type:i.type,label:typeLabel(i.type),won:i.status==='won'})).sort((x,y)=>x.date.localeCompare(y.date));
 return {days:proofDays,n:pe.n,won:pe.won,perDay:pe.perDay,list,pool};
}

// ---- Kupon tutma ihtimali: filtre + lig + takımlar + genel geçmiş, örneklem büyüklüğüne göre ağırlıklı ----
export function couponProb(items,legs,preset){
 const byType=new Map();for(const i of items){if(!byType.has(i.type))byType.set(i.type,[]);byType.get(i.type).push(i);}
 const scopeOK=sc=>Object.fromEntries(Object.entries(sc||{}).filter(([,v])=>v&&typeof v==='object'&&('samples' in v||'rate' in v||'wilson' in v)));
 const filterFor=type=>{if(!preset)return null;const arm=preset.arms?.find(a=>(a.types||[]).includes(type));const f=arm?arm.filter:preset.filter,h=arm?arm.historyFilter:preset.historyFilter;
  if(!f)return null;if(!arm&&(preset.excludeTypes||[]).includes(type))return null;const rules=f.rules||[],scopes=scopeOK(h?.scopes);if(!rules.length&&!f.bestOnly&&!Object.keys(scopes).length)return null;
  return genKeep({rules,bestOnly:!!f.bestOnly,scopes});};
 const out=legs.map(l=>{const type=l.selection.market+'/'+l.selection.predicted,url=l.fixture.url,its=(byType.get(type)||[]).filter(i=>i.leg.fixture.url!==url);
  const c=a=>{let w=0;for(const i of a)if(i.status==='won')w++;return {n:a.length,won:w};};
  const g=c(its),p0=g.n?g.won/g.n:0.5,tm=new Set([l.fixture.home,l.fixture.away].filter(Boolean));
  const parts=[];const fk=filterFor(type);
  if(fk)parts.push({k:'filtre',...c(its.filter(fk)),imp:3});
  parts.push({k:'lig',...c(its.filter(i=>i.leg.fixture.league===l.fixture.league)),imp:2});
  parts.push({k:'takımlar',...c(its.filter(i=>tm.has(i.leg.fixture.home)||tm.has(i.leg.fixture.away))),imp:2});
  parts.push({k:'genel',...g,imp:1});
  let sw=0,sp=0;for(const x of parts){x.rate=x.n?x.won/x.n:null;if(!x.n)continue;const r=(x.won+5*p0)/(x.n+5),w=x.imp*x.n/(x.n+15);sw+=w;sp+=w*r;}
  const p=sw?sp/sw:p0;return {key:manualCandidateKey(l),type,p,parts:parts.map(({k,n,won,rate})=>({k,n,won,rate}))};});
 const total=out.reduce((a,x)=>a*x.p,1),weak=out.length>1?out.reduce((a,x)=>x.p<a.p?x:a,out[0]).key:null;
 return {at:new Date().toISOString(),total,legs:out,weak};
}
// Lighter archive items for probability: values only when the filter has rules, history only when it has scope thresholds.
export function* probItemsIter(S,types,days,need={}){
 types=Array.isArray(types)?types:[types];const tips=[...shownTips(S)],now=need.before||Date.now(),from=days?now-days*864e5:0,out=[];let c=0;
 for(const [key,m] of tips){if(++c%800===0)yield {done:c,total:tips.length};const f=S.archive.fixtures.get(key);if(!f||!Number.isFinite(f.settledAt)||f.start<from||f.settledAt>now)continue;let values=null;
  for(const type of types){if(!m.shown.has(type))continue;if(need.values&&!values){values={};try{values=S.archive.valuesFor(f,f.start,f.url)||{};}catch{}}const [market,predicted]=type.split('/');
   const it={leg:{fixture:{home:f.home,away:f.away,date:f.date,url:f.url,league:f.league},selection:{market,predicted}},key,type,values:values||{},status:m.shown.get(type)?'won':'lost',best:m.best?.type===type};
   if(need.hist){try{it.hist=itemHistory(S,it);}catch{it.hist={};}}out.push(it);}}
 return out;
}

// ================= 🔬 Derin filtre arama (yalnız Filtre Lab) =================
// Skordan türetilen tahmin türleri: sitenin tahmini gerekmez; arşivdeki her maç için sonuç skordan hesaplanır.
export const DEEP_TYPES=[
 ['ms1','MS 1',(h,a)=>h>a],['msx','MS X',(h,a)=>h===a],['ms2','MS 2',(h,a)=>h<a],
 ['dc1x','1X',(h,a)=>h>=a],['dcx2','X2',(h,a)=>h<=a],['dc12','12',(h,a)=>h!==a],
 ['t05o','Toplam 0.5 Üst',(h,a)=>h+a>=1],['t15o','Toplam 1.5 Üst',(h,a)=>h+a>=2],['t15u','Toplam 1.5 Alt',(h,a)=>h+a<=1],
 ['t25o','Toplam 2.5 Üst',(h,a)=>h+a>=3],['t25u','Toplam 2.5 Alt',(h,a)=>h+a<=2],['t35o','Toplam 3.5 Üst',(h,a)=>h+a>=4],
 ['t35u','Toplam 3.5 Alt',(h,a)=>h+a<=3],['t45u','Toplam 4.5 Alt',(h,a)=>h+a<=4],
 ['bttsy','KG Var',(h,a)=>h>0&&a>0],['bttsn','KG Yok',(h,a)=>h===0||a===0],
 ['hg05o','Ev 0.5 Üst',(h)=>h>=1],['hg05u','Ev 0.5 Alt (ev gol atamaz)',(h)=>h===0],['hg15o','Ev 1.5 Üst',(h)=>h>=2],['hg15u','Ev 1.5 Alt',(h)=>h<=1],['hg25o','Ev 2.5 Üst',(h)=>h>=3],['hg25u','Ev 2.5 Alt',(h)=>h<=2],
 ['ag05o','Dep 0.5 Üst',(h,a)=>a>=1],['ag05u','Dep 0.5 Alt (dep gol atamaz)',(h,a)=>a===0],['ag15o','Dep 1.5 Üst',(h,a)=>a>=2],['ag15u','Dep 1.5 Alt',(h,a)=>a<=1],['ag25o','Dep 2.5 Üst',(h,a)=>a>=3],['ag25u','Dep 2.5 Alt',(h,a)=>a<=2],
 ['h2p','Ev 2+ farkla kazanır',(h,a)=>h-a>=2],['a2p','Dep 2+ farkla kazanır',(h,a)=>a-h>=2],
 ['dc1x15o','1X ve 1.5 Üst',(h,a)=>h>=a&&h+a>=2],['dcx215o','X2 ve 1.5 Üst',(h,a)=>h<=a&&h+a>=2],['dc1x35u','1X ve 3.5 Alt',(h,a)=>h>=a&&h+a<=3],['dcx235u','X2 ve 3.5 Alt',(h,a)=>h<=a&&h+a<=3],
];
const DT=new Map(DEEP_TYPES.map(([k,l,f])=>[k,{k,l,f}]));
export function deepTypeLabel(k){return DT.get(k)?.l||k;}
const DM=Object.keys(archiveMetrics);
const fmtN=v=>String(Math.round(v*100)/100).replace('.',',');
export function deepCondText(c){const L=archiveMetrics[c.metric]||c.metric;return c.op==='gte'?`${L} ≥ ${fmtN(c.value)}`:c.op==='lte'?`${L} ≤ ${fmtN(c.value)}`:c.op==='between'?`${L} ${fmtN(c.value)}–${fmtN(c.max)} arası`:`${L} ${fmtN(c.value)}–${fmtN(c.max)} DIŞINDA`;}
function deepOk(v,c){if(!Number.isFinite(v))return false;return c.op==='gte'?v>=c.value:c.op==='lte'?v<=c.value:c.op==='between'?v>=c.value&&v<=c.max:(v<c.value||v>c.max);}
// kenar payı: maç koşulların sınırına ne kadar uzak (0 = sınırda); her metrik kendi yayılımına bölünür
function deepMargin(vals,conds,spread){let m=Infinity;for(const c of conds){const v=vals[c.metric],s=spread[c.metric]||1;let d;
 if(c.op==='gte')d=(v-c.value)/s;else if(c.op==='lte')d=(c.value-v)/s;else if(c.op==='between')d=Math.min(v-c.value,c.max-v)/s;else d=(v<c.value?c.value-v:v-c.max)/s;if(d<m)m=d;}return m===Infinity?0:m;}
export function deepRankText(r){if(!r)return '';if(r.kind==='margin')return 'koşullara en rahat uyan (kenar payı en büyük)';return `${archiveMetrics[r.metric]||r.metric} ${r.dir>0?'en yüksek':'en düşük'}`;}
function deepRankKey(it,r,conds,spread){return r.kind==='margin'?deepMargin(it.values,conds,spread):(r.dir>0?1:-1)*(Number.isFinite(it.values[r.metric])?it.values[r.metric]:-1e9*(r.dir>0?1:-1));}
const CUPX=/cup|copa|coupe|pokal|kupa|trophy|shield|playoff|play-off|qualif/i;
function deepCoupon(dayItems,f){// dayItems: o günün maçları; f: {type,conds,rank,spread,N,noCup}
 const T=DT.get(f.type);let c=dayItems.filter(it=>f.conds.every(k=>deepOk(it.values[k.metric],k)));
 if(f.noCup){const nc=c.filter(it=>!CUPX.test(it.league||''));if(nc.length>=f.N)c=nc;}
 if(c.length<f.N)return {n:c.length,picks:null};
 const s=c.map(it=>({it,k:deepRankKey(it,f.rank,f.conds,f.spread)})).sort((a,b)=>b.k-a.k||String(a.it.url).localeCompare(String(b.it.url))).slice(0,f.N);
 const picks=s.map(({it})=>({home:it.home,away:it.away,league:it.league,date:it.date,url:it.url,key:it.key,st:it.goals?(T.f(it.goals[0],it.goals[1])?'won':'lost'):null,score:it.goals?it.goals.join('-'):null}));
 const res=picks.some(p=>p.st==='lost')?'lost':picks.every(p=>p.st==='won')?'won':'pending';return {n:c.length,picks,res};}
function wlb(w,n){if(!n)return 0;const z=1.64,p=w/n,d=1+z*z/n;return (p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/d;}
function deepFixtureItems(S,from,to,excl){const out=[];for(const f of S.archive.fixtures.values()){if(!Number.isFinite(f.settledAt)||!f.goals||f.start<from||f.start>=to)continue;const day=istDay.format(f.start);if(excl&&excl.has(day))continue;
 let values={};try{values=S.archive.valuesFor(f,f.start,f.url)||{};}catch{}if(Object.keys(values).length<6)continue;out.push({key:archiveKey(f),home:f.home,away:f.away,league:f.league,date:f.date,url:f.url,start:f.start,day,values,goals:f.goals});}
 return out.sort((a,b)=>a.start-b.start);}
export function* deepIter(S,opt){
 const now=Date.now(),proof=new Set(opt.proofDays||[]),today=istDay.format(now),excl=new Set([...proof,today]);
 const from=opt.days?now-opt.days*864e5:0;yield {phase:'Maçlar hazırlanıyor',done:0,total:1};
 const items=deepFixtureItems(S,from,now,excl);const days=[...new Set(items.map(i=>i.day))].sort();
 if(days.length<10)return {few:true,days:days.length};
 const split=days[Math.floor(days.length*0.75)],tr=items.filter(i=>i.day<split),te=items.filter(i=>i.day>=split),trDays=days.filter(d=>d<split),teDays=days.filter(d=>d>=split);
 const n=tr.length,W=Math.ceil(n/32);const bits=()=>new Uint32Array(W);const pc=x=>{x-=(x>>>1)&0x55555555;x=(x&0x33333333)+((x>>>2)&0x33333333);return(((x+(x>>>4))&0x0F0F0F0F)*0x01010101)>>>24;};
 const spread={};const Q=opt.mode==='full'?20:12;const conds=[];
 for(const m of DM){const vs=tr.map(i=>i.values[m]).filter(Number.isFinite).sort((a,b)=>a-b);if(vs.length<n*0.3)continue;const q=[];for(let i=1;i<Q;i++){const v=vs[Math.floor(vs.length*i/Q)];if(!q.includes(v))q.push(v);}
  spread[m]=Math.max(1e-6,vs[Math.floor(vs.length*0.9)]-vs[Math.floor(vs.length*0.1)]);
  for(const t of q){conds.push({metric:m,op:'gte',value:t},{metric:m,op:'lte',value:t});}
  for(let a=0;a<q.length;a++)for(let b=a+1;b<q.length;b++){conds.push({metric:m,op:'between',value:q[a],max:q[b]},{metric:m,op:'outside',value:q[a],max:q[b]});}}
 const CB=conds.map((c,ci)=>{const b=bits();tr.forEach((it,i)=>{if(deepOk(it.values[c.metric],c))b[i>>5]|=1<<(i&31);});return b;});
 const trD=trDays.length,N=opt.N,minN=Math.ceil(trD*N*1.15),beam=opt.mode==='full'?16:8,depth=opt.depth||5,minD=opt.minDepth||0;
 const cand=[];let step=0;const totalSteps=opt.types.length*depth;
 for(const tk of opt.types){const T=DT.get(tk);if(!T)continue;const Wb=bits();tr.forEach((it,i)=>{if(T.f(it.goals[0],it.goals[1]))Wb[i>>5]|=1<<(i&31);});
  const all=bits();for(let i=0;i<n;i++)all[i>>5]|=1<<(i&31);let B=[{ids:[],b:all,sc:0}];const seen=new Set();
  for(let d=0;d<depth;d++){step++;yield {phase:`${T.l} · ${d+1}. koşul aranıyor`,done:step,total:totalSteps};const next=[];
   for(const st of B)for(let ci=0;ci<conds.length;ci++){if(st.ids.some(j=>conds[j].metric===conds[ci].metric))continue;const cb=CB[ci],sb=st.b;let k=0,w=0;for(let x=0;x<W;x++){const v=sb[x]&cb[x];if(v){k+=pc(v);w+=pc(v&Wb[x]);}}
    if(k<minN)continue;const sc=wlb(w,k);const ids=[...st.ids,ci].sort((a,b)=>a-b),sig=ids.join(',');if(seen.has(sig))continue;seen.add(sig);next.push({ids,sc,k,w,cb,sb});}
   next.sort((a,b)=>b.sc-a.sc);const top=[];const sigs=new Set();for(const x of next){const s2=x.k+'/'+x.w;if(sigs.has(s2))continue;sigs.add(s2);const b=bits();for(let i=0;i<W;i++)b[i]=x.sb[i]&x.cb[i];top.push({ids:x.ids,b,sc:x.sc,k:x.k,w:x.w});if(top.length>=beam)break;}
   if(!top.length)break;B=top;if(d+1>=minD)for(const x of top.slice(0,beam))cand.push({type:tk,ids:x.ids,sc:x.sc,k:x.k,w:x.w});}}
 // kupon değerlendirmesi: her aday için her sıralama kuralı denenir (öğrenme günleri), seçilen kural sınama günlerinde ölçülür
 yield {phase:'Kupon kuralları deneniyor',done:0,total:1};
 const byDay=(arr)=>{const m=new Map();for(const it of arr){if(!m.has(it.day))m.set(it.day,[]);m.get(it.day).push(it);}return m;};
 const TRD=byDay(tr),TED=byDay(te),rules=[{kind:'margin'},...DM.filter(m=>spread[m]).flatMap(m=>[{kind:'metric',metric:m,dir:1},{kind:'metric',metric:m,dir:-1}])];
 const evalF=(f,dayMap,dayList)=>{let cd=0,won=0,lost=0,lw=0,ll=0;const per={};for(const d of dayList){const r=deepCoupon(dayMap.get(d)||[],f);per[d]=r;if(!r.picks)continue;cd++;if(r.res==='won')won++;else if(r.res==='lost')lost++;for(const p of r.picks){if(p.st==='won')lw++;else if(p.st==='lost')ll++;}}return {days:dayList.length,cd,won,lost,lw,ll,rate:cd?won/cd:0,per};};
 const uniq=new Map();for(const c of cand.sort((a,b)=>b.sc-a.sc)){const s=c.type+'|'+c.ids.join(',');if(!uniq.has(s))uniq.set(s,c);}
 const PT=opt.mode==='full'?14:7,cnt={},C2=[...uniq.values()].filter(c=>(cnt[c.type]=(cnt[c.type]||0)+1)<=PT),out=[];let ci2=0;
 for(const c of C2){ci2++;if(ci2%4===0)yield {phase:`Kupon kuralları deneniyor · ${ci2}/${C2.length}`,done:ci2,total:C2.length};
  const cs=c.ids.map(i=>conds[i]);let best=null;
  for(const r of rules){const f={type:c.type,conds:cs,rank:r,spread,N,noCup:true};const e=evalF(f,TRD,trDays);if(e.cd<Math.max(8,trD*0.3))continue;const s=e.won-e.lost*0.5+e.cd*0.01;if(!best||s>best.s)best={s,r,e};}
  if(!best)continue;const f={type:c.type,conds:cs,rank:best.r,spread,N,noCup:true};const t=evalF(f,TED,teDays);
  out.push({type:c.type,conds:cs,rank:best.r,spread,N,noCup:true,train:{...best.e,per:undefined},test:{...t,per:undefined},itemRate:c.w/c.k,itemN:c.k});}
 const tgt=opt.target||0.8;
 out.sort((a,b)=>{const pa=a.train.rate>=tgt&&a.test.rate>=tgt?1:0,pb=b.train.rate>=tgt&&b.test.rate>=tgt?1:0;return pb-pa||(b.test.rate*b.test.cd+b.train.rate*b.train.cd)/(b.test.cd+b.train.cd||1)-(a.test.rate*a.test.cd+a.train.rate*a.train.cd)/(a.test.cd+a.train.cd||1)||b.train.cd-a.train.cd;});
 const comb=x=>(x.test.won+x.train.won)/((x.test.cd+x.train.cd)||1);
 const res=[],sg=new Set();for(const x of out){if(comb(x)<tgt-0.15)continue;const s=x.type+'|'+x.rank.kind+(x.rank.metric||'')+'|'+x.train.won+'/'+x.test.won;if(sg.has(s))continue;sg.add(s);const tc=res.filter(y=>y.type===x.type).length;if(tc>=3)continue;res.push(x);if(res.length>=15)break;}
 return {results:res,split,trDays:trD,best:out[0]?{rate:comb(out[0]),type:out[0].type}:null,teDays:teDays.length,tested:conds.length*beam*depth*opt.types.length,items:items.length,target:tgt};
}
export function deepProof(S,f,proofDays){const ds=[...(proofDays||[])].sort();if(!ds.length)return {days:[],per:{}};const from=Date.parse(ds[0]+'T00:00:00+03:00'),to=Date.parse(ds[ds.length-1]+'T00:00:00+03:00')+864e5;
 const items=deepFixtureItems(S,from,to,null),m=new Map();for(const it of items){if(!m.has(it.day))m.set(it.day,[]);m.get(it.day).push(it);}const per={};for(const d of ds)per[d]=deepCoupon(m.get(d)||[],f);return {days:ds,per};}
export function deepToday(S,f,day){const snap=S.snapshot;if(!snap?.rows)return {err:'Bugünün fikstürü yüklenmemiş.'};const cap=Date.parse(snap.capturedAt);const rows=accountFootRows(snap,Number.isFinite(cap)?cap-1:Date.now()).rows.filter(r=>istDay.format(Date.parse(r.date))===day);
 const start=Date.parse(day+'T00:00:00+03:00');const items=rows.map(r=>{let values={};try{values=S.archive.valuesFor(r,start,r.url)||{};}catch{}const key=archiveKey(r),fx=S.archive.fixtures.get(key);return {key,home:r.home,away:r.away,league:r.league,date:r.date,url:r.url,day,values,goals:fx&&Number.isFinite(fx.settledAt)?fx.goals:null};}).filter(i=>Object.keys(i.values).length>=6);
 return deepCoupon(items,f);}

// ---------- Benzer Maç Kuponu (kNN) ----------
const SIM_SITE={'1x2/home':'ms1','1x2/draw':'msx','1x2/away':'ms2','dc/1x':'dc1x','dc/x2':'dcx2','dc/12':'dc12','ou15/over':'t15o','ou15/under':'t15u','ou25/over':'t25o','ou25/under':'t25u','ou35/over':'t35o','ou35/under':'t35u','btts/yes':'bttsy','btts/no':'bttsn'};
export const SIM_DEFAULT=['ms1','msx','ms2','dc1x','dcx2','dc12','t15o','t15u','t25o','t25u','t35o','t35u','bttsy','bttsn'];
export const SIM_REV=Object.fromEntries(Object.entries(SIM_SITE).map(([a,b])=>[b,a]));
function simTeams(url){const s=String(url||'').replace(/\/+$/,'').split('/').pop().replace(/-\d{4}-\d{2}-\d{2}$/,'');const i=s.indexOf('-vs-');return i<0?[s,s]:[s.slice(0,i),s.slice(i+4)];}
function simCat(m){return m==='1x2'||m==='dc'?'result':m.startsWith('ou')?'goals':m==='btts'?'both':null;}
const SIM_F=['gf','ga','btts','o25','cs','pts'];let SIM_VENUE=true;export function simSetVenue(v){SIM_VENUE=!!v;}
function simTeamFeat(L){if(!L||!L.length)return null;const R=L.slice(-10),n=R.length,o={n};o.gf=R.reduce((a,x)=>a+x.f,0)/n;o.ga=R.reduce((a,x)=>a+x.g,0)/n;o.btts=R.filter(x=>x.f>0&&x.g>0).length/n;o.o25=R.filter(x=>x.f+x.g>=3).length/n;o.cs=R.filter(x=>x.g===0).length/n;o.pts=R.reduce((a,x)=>a+(x.f>x.g?3:x.f===x.g?1:0),0)/n;return o;}
export function simIndex(rows){const M=new Map();
 for(const r of rows){const sc=String(r.score||'').split('–').map(Number);if(sc.length!==2||sc.some(x=>!Number.isInteger(x)))continue;let m=M.get(r.url);
  if(!m){const [th,ta]=simTeams(r.url);m={url:r.url,t:Date.parse(r.date),home:r.home,away:r.away,th,ta,league:r.league||'',h:sc[0],a:sc[1],fp:{},site:{}};M.set(r.url,m);}
  if(r.market==='result'||r.market==='goals'||r.market==='both'||r.market==='best'){m.fp[r.market]=r.predicted;if(r.market!=='best'){const id=SIM_SITE[r.predicted];if(id){(m.siteIds||(m.siteIds=[])).includes(id)||m.siteIds.push(id);}}}
  else{const id=SIM_SITE[r.market+'/'+r.predicted];if(id)m.site[id]=r.correct?1:0;}}
 const L=[...M.values()].sort((a,b)=>a.t-b.t),T=new Map(),add=(k,f,g)=>{let a=T.get(k);if(!a)T.set(k,a=[]);a.push({f,g});};
 for(const m of L){m.fh=simTeamFeat(T.get(m.th));m.fa=simTeamFeat(T.get(m.ta));m.vh=simTeamFeat(T.get('H:'+m.th));m.va=simTeamFeat(T.get('A:'+m.ta));add(m.th,m.h,m.a);add(m.ta,m.a,m.h);add('H:'+m.th,m.h,m.a);add('A:'+m.ta,m.a,m.h);}
 // ölçek: özelliklerin yayılımı
 const sd={};for(const k of SIM_F){const v=L.flatMap(m=>[m.fh?.[k],m.fa?.[k]]).filter(Number.isFinite);const mu=v.reduce((a,b)=>a+b,0)/(v.length||1);sd[k]=Math.sqrt(v.reduce((a,b)=>a+(b-mu)**2,0)/(v.length||1))||1;}
 return {L,T,sd};}
function simDist(q,m,sd){let fp=0,fn=0;for(const c of ['result','goals','both']){const a=q.fp[c];if(!a)continue;fn++;const b=m.fp[c];fp+=!b?0.6:a===b?0:a.split('/')[0]===b.split('/')[0]?0.5:1;}
 const fpd=fn?fp/fn:0.5;let s=0,k=0;
 for(const [x,y] of (SIM_VENUE?[[q.fh,m.fh],[q.fa,m.fa],[q.vh,m.vh],[q.va,m.va]]:[[q.fh,m.fh],[q.fa,m.fa]])){if(!x||!y||x.n<3||y.n<3){s+=0.5*SIM_F.length;k+=SIM_F.length;continue;}for(const f of SIM_F){const d=(x[f]-y[f])/sd[f];s+=Math.min(4,d*d)/4;k++;}}
 const std=k?s/k:0.5,lg=q.league&&q.league===m.league?0:1;
 return {d:2*fpd+1.5*std+0.4*lg,fpSame:fn?['result','goals','both'].filter(c=>q.fp[c]&&q.fp[c]===m.fp[c]).length:0,fn,lg:!lg};}
function wilsonLB(w,n,z=1.64){if(!n)return 0;const p=w/n,d=1+z*z/n;return (p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/d;}
// Bir sorgu maçı için en yakın K geçmiş maçı bulur ve her tür için tutma oranını verir.
export function simWon(k,h,a){const f=DT.get(k)?.f;return f?!!f(h,a):null;}
export function simQuery(I,q,{K=100,before=Infinity,types=SIM_DEFAULT,show=5}={}){
 const C=[];for(const m of I.L){if(m.t>=before)break;if(m.url===q.url)continue;const r=simDist(q,m,I.sd);C.push([r.d,m,r]);}
 C.sort((a,b)=>a[0]-b[0]);const N=C.slice(0,K),out=[];
 const TY=q.siteIds?types.filter(k=>q.siteIds.includes(k)):types;
 const S=N.slice(0,show);for(const k of TY){const f=DT.get(k)?.f;if(!f)continue;let w=0;for(const [,m] of N)if(f(m.h,m.a))w++;let wS=0;for(const [,m] of S)if(f(m.h,m.a))wS++;out.push({k,w,n:N.length,rate:N.length?w/N.length:0,lb:wilsonLB(w,N.length),wS,nS:S.length,rateS:S.length?wS/S.length:0});}
 out.sort((a,b)=>b.lb-a.lb);
 const fpSame=N.filter(x=>x[2].fn&&x[2].fpSame===x[2].fn).length,lgSame=N.filter(x=>x[2].lg).length;
 const avg=(side,f)=>{const v=N.map(x=>x[1][side]?.[f]).filter(Number.isFinite);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;};
 const nbAll={};for(const side of ['fh','fa','vh','va'])for(const f of SIM_F)nbAll[side+'.'+f]=avg(side,f);
 return {q,best:out,nbAll,neigh:N.slice(0,show).map(([d,m])=>({home:m.home,away:m.away,league:m.league,t:m.t,h:m.h,a:m.a,score:m.h+'–'+m.a,d,site:m.siteIds||[]})),fpSame,lgSame,maxD:N.length?N[N.length-1][0]:0,
  nb:{hgf:avg('fh','gf'),hga:avg('fh','ga'),agf:avg('fa','gf'),aga:avg('fa','ga')}};}
// Bugünün maçlarından sorgu nesnesi: sitenin 3 öne çıkan tahmini + skorlardan takım özellikleri
export function simTodayQueries(I,rows,now=Date.now()){return rows.filter(r=>Date.parse(r.date)>now).map(r=>{const [th,ta]=simTeams(r.url),fp={},tr={};
 for(const s of r.selections||[]){const c=simCat(s.market);if(c&&!fp[c]){fp[c]=s.market+'/'+s.predicted;tr[c]={t:s.trust,x:s.trustX,id:SIM_SITE[s.market+'/'+s.predicted]};}}
 return {url:r.url,home:r.home,away:r.away,league:r.league||'',date:r.date,t:Date.parse(r.date),th,ta,fp,tr,siteIds:Object.values(tr).map(x=>x.id).filter(Boolean),vh:simTeamFeat(I.T.get('H:'+th)),va:simTeamFeat(I.T.get('A:'+ta)),fh:simTeamFeat(I.T.get(th)),fa:simTeamFeat(I.T.get(ta))};});}
// Kuponları kurar: her maçtan en iyi tür, sonra en güvenilir maçlar
export function simPick(r,minS=0){const C=r.best.filter(x=>x.rateS*100>=minS-1e-9);if(!C.length)return null;return minS>0?[...C].sort((a,b)=>b.rateS-a.rateS||b.lb-a.lb)[0]:C[0];}
export function simCoupons(results,{size=4,count=1,minS=0}={}){const key=b=>minS>0?b.rateS*10+b.lb:b.lb;const P=results.map(r=>{const b=simPick(r,minS);return b?{r,b}:null;}).filter(Boolean).sort((x,y)=>key(y.b)-key(x.b));
 const C=[];for(let i=0;i<count;i++){const c=P.slice(i*size,(i+1)*size);if(c.length<size)break;C.push(c);}return C;}
// Geçmiş günlerde aynı yöntemi, yalnız o günden önceki veriyle dener
export function simDayQueries(I,day,tz='Europe/Istanbul'){const dk=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:tz});const Q=I.L.filter(m=>dk(m.t)===day);return {Q:Q.map(m=>({...m,siteIds:m.siteIds||[]})),start:Q.length?Math.min(...Q.map(m=>m.t)):0};}
export function simPastDays(I,n=30,tz='Europe/Istanbul'){const dk=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:tz});return [...new Set(I.L.map(m=>dk(m.t)))].sort().slice(-n);}
export async function simBacktest(I,{days=14,size=4,count=1,K=100,types=SIM_DEFAULT,show=5,minS=0,tz='Europe/Istanbul',onDay}={}){
 const dk=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:tz}),byDay=new Map();for(const m of I.L){const d=dk(m.t);if(!byDay.has(d))byDay.set(d,[]);byDay.get(d).push(m);}
 const D=[...byDay.keys()].sort().slice(-days),out=[];
 for(const d of D){const Q=byDay.get(d),start=Math.min(...Q.map(m=>m.t));const R=Q.map(m=>simQuery(I,{...m,siteIds:m.siteIds||[]},{K,before:start,types,show}));const C=simCoupons(R,{size,count,minS});
  const cs=C.map(c=>({legs:c.map(({r,b})=>{const m=r.q,f=DT.get(b.k).f;return {home:m.home,away:m.away,k:b.k,rate:b.rate,rateS:b.rateS,won:f(m.h,m.a),score:m.h+'–'+m.a};})})).map(c=>({...c,won:c.legs.every(l=>l.won)}));
  out.push({day:d,n:Q.length,coupons:cs});if(onDay)await onDay(out.length,D.length);}
 return out;}
// Başarı tablosu: sitenin bu türü verdiğinde tutma oranı + bütün maçlarda gerçekleşme oranı
export function simTypeTable(I){return DEEP_TYPES.filter(([k])=>SIM_REV[k]).map(([k,l,f])=>{let w=0;for(const m of I.L)if(f(m.h,m.a))w++;let sn=0,sw=0;for(const m of I.L){const v=m.site[k];if(v===undefined)continue;sn++;sw+=v;}
 return {k,l,all:I.L.length?w/I.L.length:0,n:I.L.length,sn,sr:sn?sw/sn:null};});}
