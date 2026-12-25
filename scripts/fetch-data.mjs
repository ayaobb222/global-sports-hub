import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, "..", "data", "sports-data.json");

const ESPN_SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports";
const ESPN_V3_BASE = "https://site.api.espn.com/apis/site/v3/sports";
const ESPN_STANDINGS_BASE = "https://site.api.espn.com/apis/v2/sports";
const SCORES365_BASE = "https://webws.365scores.com/web";

const LEAGUES = [
  { id: "eng.1", name: "英超", sport: "soccer", espnPath: "soccer/eng.1", stats365Id: "7" },
  { id: "esp.1", name: "西甲", sport: "soccer", espnPath: "soccer/esp.1", stats365Id: "11" },
  { id: "ita.1", name: "意甲", sport: "soccer", espnPath: "soccer/ita.1", stats365Id: "17" },
  { id: "ger.1", name: "德甲", sport: "soccer", espnPath: "soccer/ger.1", stats365Id: "25" },
  { id: "fra.1", name: "法甲", sport: "soccer", espnPath: "soccer/fra.1", stats365Id: "35" },
  { id: "uefa.champions", name: "欧冠", sport: "soccer", espnPath: "soccer/uefa.champions", stats365Id: "572" },
  { id: "uefa.europa", name: "欧联杯", sport: "soccer", espnPath: "soccer/uefa.europa", stats365Id: "573" },
  { id: "uefa.europa.conf", name: "欧协联", sport: "soccer", espnPath: "soccer/uefa.europa.conf" },
  { id: "chn.1", name: "中超", sport: "soccer", espnPath: "soccer/chn.1" },
  { id: "afc.champions", name: "亚冠精英", sport: "soccer", espnPath: "soccer/afc.champions" },
  { id: "jpn.1", name: "日职联", sport: "soccer", espnPath: "soccer/jpn.1" },
  { id: "ksa.1", name: "沙特联", sport: "soccer", espnPath: "soccer/ksa.1" },
  { id: "aus.1", name: "澳超", sport: "soccer", espnPath: "soccer/aus.1" },
  { id: "por.1", name: "葡超", sport: "soccer", espnPath: "soccer/por.1" },
  { id: "ned.1", name: "荷甲", sport: "soccer", espnPath: "soccer/ned.1" },
  { id: "tur.1", name: "土超", sport: "soccer", espnPath: "soccer/tur.1" },
  { id: "bel.1", name: "比甲", sport: "soccer", espnPath: "soccer/bel.1" },
  { id: "sco.1", name: "苏超", sport: "soccer", espnPath: "soccer/sco.1" },
  { id: "bra.1", name: "巴甲", sport: "soccer", espnPath: "soccer/bra.1" },
  { id: "arg.1", name: "阿甲", sport: "soccer", espnPath: "soccer/arg.1" },
  { id: "mex.1", name: "墨超", sport: "soccer", espnPath: "soccer/mex.1" },
  { id: "usa.1", name: "美职联", sport: "soccer", espnPath: "soccer/usa.1" },
  { id: "eng.2", name: "英冠", sport: "soccer", espnPath: "soccer/eng.2" },
  { id: "nba", name: "NBA", sport: "basketball", espnPath: "basketball/nba", stats365Id: "103" },
  { id: "cba", name: "CBA", sport: "basketball", provider: "365scores", scores365Id: "5911" },
  { id: "euroleague", name: "欧洲篮球", sport: "basketball", provider: "365scores", scores365Id: "569" },
  { id: "acb", name: "西篮甲", sport: "basketball", provider: "365scores", scores365Id: "14" },
  { id: "legaa", name: "意篮甲", sport: "basketball", provider: "365scores", scores365Id: "19" },
  { id: "lnb", name: "法篮甲", sport: "basketball", provider: "365scores", scores365Id: "38" },
  { id: "nbl", name: "澳篮NBL", sport: "basketball", provider: "365scores", scores365Id: "5486" },
  { id: "vtb", name: "俄篮VTB", sport: "basketball", provider: "365scores", scores365Id: "5450" },
  { id: "wnba", name: "WNBA", sport: "basketball", espnPath: "basketball/wnba" },
  { id: "ncaa", name: "NCAA男篮", sport: "basketball", espnPath: "basketball/mens-college-basketball" }
];

function formatCompactDate(d) {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
}

function getSingleDateParams(daysBack = 2, daysForward = 5) {
  const out = [];
  const now = new Date();
  for (let offset = -daysBack; offset <= daysForward; offset += 1) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() + offset);
    out.push(formatCompactDate(d));
  }
  return out;
}

function format365Date(d) {
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

function get365DateRange(daysBack = 3, daysForward = 6) {
  const now = new Date();
  const s = new Date(now); s.setUTCDate(now.getUTCDate() - daysBack);
  const e = new Date(now); e.setUTCDate(now.getUTCDate() + daysForward);
  return { start: format365Date(s), end: format365Date(e) };
}

async function fetchJson(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { "User-Agent": "GlobalSportsHubBot/2.0" } });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function translateStatusText(status, rawText, sport) {
  if (status === "final") return "已完赛";
  if (status === "upcoming") return "未开始";
  if (!rawText) return "进行中";
  let text = String(rawText).replace(/\bHalftime\b|\bHT\b/gi, "中场休息").replace(/\bEnd of (\d+)(?:st|nd|rd|th)\b/gi, "第$1节完");
  if (sport === "basketball") text = text.replace(/(\d+)(?:st|nd|rd|th)\s*(?:Qtr|Quarter)?/gi, "第$1节").replace(/\bQ([1-4])\b/gi, "第$1节").replace(/\bOT\b/gi, "加时");
  return text;
}

function normalizeScoreboard(raw, league) {
  const events = Array.isArray(raw?.events) ? raw.events : [];
  return events.filter((ev) => ev?.id).map((ev) => {
    const comp = ev.competitions?.[0] || {};
    const competitors = Array.isArray(comp.competitors) ? comp.competitors : [];
    const homeRaw = competitors.find((c) => c.homeAway === "home") || competitors[0] || {};
    const awayRaw = competitors.find((c) => c.homeAway === "away") || competitors[1] || {};
    const stateCode = comp.status?.type?.state || ev.status?.type?.state || "pre";
    const status = stateCode === "in" ? "live" : stateCode === "post" ? "final" : "upcoming";
    const rawStatus = comp.status?.type?.shortDetail || comp.status?.displayClock || ev.status?.type?.shortDetail || "";
    const mapSide = (side) => {
      const t = side.team || {};
      return {
        id: String(t.id || side.id || ""),
        name: t.displayName || t.shortDisplayName || t.name || "Unknown",
        abbr: t.abbreviation || "",
        logo: t.logo || t.logos?.[0]?.href || "",
        score: status === "upcoming" ? "-" : String(side.score ?? "0"),
        record: side.records?.[0]?.summary || "",
        winner: Boolean(side.winner),
        linescores: Array.isArray(side.linescores) ? side.linescores.map((x) => (typeof x?.value === "number" ? x.value : x?.displayValue ?? "")) : []
      };
    };
    const broadcasts = [];
    for (const b of comp.broadcasts || []) {
      for (const n of b.names || []) {
        if (n && !broadcasts.includes(n)) broadcasts.push(n);
      }
    }
    return {
      id: `${league.id}-${ev.id}`,
      leagueId: league.id,
      sport: league.sport,
      startTime: comp.date || ev.date || new Date().toISOString(),
      status,
      statusText: translateStatusText(status, rawStatus, league.sport),
      venue: comp.venue?.fullName || "",
      broadcasts,
      home: mapSide(homeRaw),
      away: mapSide(awayRaw)
    };
  });
}

function findStat(stats, names) {
  for (const n of names) {
    const hit = (stats || []).find((s) => s.name === n);
    if (hit) return hit;
  }
  return null;
}

function statNum(stats, names, fb = 0) {
  const s = findStat(stats, names);
  const n = s ? Number(s.value ?? s.displayValue) : NaN;
  return Number.isFinite(n) ? n : fb;
}

function statDisp(stats, names, fb = "-") {
  const s = findStat(stats, names);
  if (!s) return fb;
  return s.displayValue !== undefined && s.displayValue !== "" ? String(s.displayValue) : (s.value !== undefined ? String(s.value) : fb);
}

function normalizeStandings(raw, league) {
  let groupsSource = Array.isArray(raw?.children) && raw.children.length > 0
    ? raw.children
    : raw?.standings?.entries ? [{ name: `${league.name}积分榜`, standings: raw.standings }] : [];

  if (league.id === "ncaa" && groupsSource.length > 8) {
    groupsSource = groupsSource.slice(0, 8);
  }

  return groupsSource.map((grp) => {
    const entries = (grp.standings?.entries || []).map((entry, idx) => {
      const team = entry.team || {};
      const stats = entry.stats || [];
      const rank = statNum(stats, ["rank", "playoffSeed"], idx + 1) || idx + 1;
      const logo = team.logos?.[0]?.href || team.logo || "";
      if (league.sport === "soccer") {
        const gdNum = statNum(stats, ["pointDifferential"], 0);
        const gdStr = statDisp(stats, ["pointDifferential"], gdNum > 0 ? `+${gdNum}` : String(gdNum));
        return {
          rank, name: team.displayName || team.shortDisplayName || team.name || "Unknown", abbr: team.abbreviation || "", logo,
          played: statNum(stats, ["gamesPlayed"], 0), wins: statNum(stats, ["wins"], 0), draws: statNum(stats, ["ties", "draws"], 0),
          losses: statNum(stats, ["losses"], 0), gf: statNum(stats, ["pointsFor"], 0), ga: statNum(stats, ["pointsAgainst"], 0),
          gd: gdNum > 0 && !String(gdStr).startsWith("+") ? `+${gdStr}` : gdStr, points: statNum(stats, ["points"], 0), form: ""
        };
      }
      const diffRaw = statDisp(stats, ["differential", "avgPointsDiff", "pointDifferential"], "-");
      const diffNum = Number(diffRaw);
      return {
        rank, name: team.displayName || team.shortDisplayName || team.name || "Unknown", abbr: team.abbreviation || "", logo,
        wins: statNum(stats, ["wins"], 0), losses: statNum(stats, ["losses"], 0), pct: statDisp(stats, ["winPercent"], ".000"),
        gb: statDisp(stats, ["gamesBehind"], "-"), streak: statDisp(stats, ["streak"], "-"),
        diff: Number.isFinite(diffNum) && diffNum > 0 && !diffRaw.startsWith("+") ? `+${diffRaw}` : diffRaw
      };
    });
    if (league.sport === "soccer") {
      entries.sort((a, b) => b.points - a.points || Number(b.gd) - Number(a.gd) || b.gf - a.gf);
      entries.forEach((e, i) => (e.rank = i + 1));
    } else {
      entries.sort((a, b) => a.rank - b.rank || Number(b.pct) - Number(a.pct));
    }
    const gName = /Eastern/i.test(grp.name || "") ? "东部联盟" : /Western/i.test(grp.name || "") ? "西部联盟" : (grp.name || `${league.name}积分榜`);
    return { groupName: gName, entries };
  }).filter((g) => g.entries.length > 0);
}

function build365Logo(comp) {
  if (!comp?.id) return "";
  return `https://imagecache.365scores.com/image/upload/f_png,w_64,h_64,c_limit,q_auto:eco,dpr_2,d_Competitors:default1.png/v${comp.imageVersion || 1}/Competitors/${comp.id}`;
}

function normalize365Games(raw, league) {
  const out = [];
  for (const game of raw?.games || []) {
    if (!game?.id) continue;
    const sg = Number(game.statusGroup);
    const status = sg === 3 ? "live" : sg === 4 ? "final" : "upcoming";
    const hc = game.homeCompetitor || {};
    const ac = game.awayCompetitor || {};
    const hRaw = Number(hc.score); const aRaw = Number(ac.score);
    const hScore = status === "upcoming" || !Number.isFinite(hRaw) || hRaw < 0 ? "-" : String(Math.round(hRaw));
    const aScore = status === "upcoming" || !Number.isFinite(aRaw) || aRaw < 0 ? "-" : String(Math.round(aRaw));
    const hNum = Number(hScore); const aNum = Number(aScore);
    const mapSide = (comp, s, win) => ({
      id: String(comp.id || ""), name: comp.name || "Unknown", abbr: comp.symbolicName || String(comp.name || "?").slice(0, 3).toUpperCase(),
      logo: build365Logo(comp), score: s, record: "", winner: win, linescores: []
    });
    const base = String(game.shortStatusText || game.statusText || "").trim();
    const clock = String(game.gameTimeDisplay || "").trim();
    const comb = clock && !base.includes(clock) ? `${base} ${clock}`.trim() : base;
    out.push({
      id: `${league.id}-${game.id}`, leagueId: league.id, sport: league.sport,
      startTime: game.startTime || new Date().toISOString(), status,
      statusText: status === "live" ? translateStatusText("live", comb, league.sport) : status === "final" ? "已完赛" : "未开始",
      venue: game.venue?.name || "",
      home: mapSide(hc, hScore, status === "final" && Number.isFinite(hNum) && Number.isFinite(aNum) && hNum > aNum),
      away: mapSide(ac, aScore, status === "final" && Number.isFinite(hNum) && Number.isFinite(aNum) && aNum > hNum)
    });
  }
  return out.sort((a, b) => (new Date(a.startTime).getTime() || 0) - (new Date(b.startTime).getTime() || 0));
}

function normalize365Standings(raw, league) {
  const rows = raw?.standings?.[0]?.rows || [];
  if (rows.length === 0) return [];
  const entries = rows.map((row, idx) => {
    const comp = row.competitor || {};
    const wins = Number(row.gamesWon ?? 0); const losses = Number(row.gamesLost ?? 0);
    const played = Number(row.gamePlayed ?? (wins + losses));
    const strike = Number(row.strike ?? 0);
    const ratioNum = Number(row.ratio ?? 0);
    return {
      rank: Number(row.position ?? idx + 1) || idx + 1,
      name: comp.name || "Unknown", abbr: comp.symbolicName || String(comp.name || "?").slice(0, 3).toUpperCase(),
      logo: build365Logo(comp), wins, losses,
      pct: row.pct ? String(row.pct) : (played > 0 ? (wins / played).toFixed(3).replace(/^0/, "") : ".000"),
      gb: "-", streak: strike > 0 ? `W${strike}` : strike < 0 ? `L${Math.abs(strike)}` : "-",
      diff: Number.isFinite(ratioNum) ? (ratioNum > 0 ? `+${Math.round(ratioNum)}` : String(Math.round(ratioNum))) : "-"
    };
  });
  entries.sort((a, b) => a.rank - b.rank || Number(b.pct) - Number(a.pct));
  const leader = entries[0];
  if (leader) {
    entries.forEach((e) => {
      const gb = ((leader.wins - e.wins) + (e.losses - leader.losses)) / 2;
      e.gb = gb <= 0 ? "-" : gb.toFixed(1);
    });
  }
  return [{ groupName: `${league.name} 常规赛积分榜`, entries }];
}

async function aggregate365Leaders(matches, league) {
  const finals = matches.filter((m) => m.status === "final").slice(-8);
  if (finals.length === 0) return [];
  const agg = new Map();
  for (const m of finals) {
    const rawId = m.id.slice(league.id.length + 1);
    try {
      const gd = await fetchJson(`${SCORES365_BASE}/game/?appTypeId=5&langId=1&gameId=${rawId}`, 9000);
      const g = gd?.game || {};
      const membersMap = new Map((g.members || []).map((x) => [x.id, x]));
      for (const comp of [g.homeCompetitor, g.awayCompetitor]) {
        const teamName = comp?.name || "";
        for (const lm of comp?.lineups?.members || []) {
          if (!lm.hasStats) continue;
          const info = membersMap.get(lm.id) || {};
          const pName = info.name || info.shortName;
          if (!pName) continue;
          const sMap = new Map((lm.stats || []).map((s) => [s.shortName, s.value]));
          const key = `${lm.id}-${teamName}`;
          const prev = agg.get(key) || { player: pName, position: lm.position?.shortName || "", team: teamName, games: 0, pts: 0, reb: 0, ast: 0, stl: 0 };
          prev.games += 1;
          prev.pts += Number(sMap.get("Pts") || 0);
          prev.reb += Number(sMap.get("Reb") || 0);
          prev.ast += Number(sMap.get("Ast") || 0);
          prev.stl += Number(sMap.get("Stl") || 0);
          agg.set(key, prev);
        }
      }
    } catch (_) {}
  }
  const list = Array.from(agg.values()).filter((p) => p.games > 0);
  if (list.length === 0) return [];
  const makeCat = (name, field) => ({
    name,
    items: [...list].sort((a, b) => (b[field] / b.games) - (a[field] / a.games)).slice(0, 15).map((p, idx) => ({
      rank: idx + 1, player: p.player, position: p.position, team: p.team, games: p.games, value: (p[field] / p.games).toFixed(1), avatar: ""
    }))
  });
  return [makeCat("场均得分(近期)", "pts"), makeCat("场均篮板(近期)", "reb"), makeCat("场均助攻(近期)", "ast"), makeCat("场均抢断(近期)", "stl")];
}

async function fetchEspnMultiDay(league, dateList) {
  const urls = [
    `${ESPN_SITE_BASE}/${league.espnPath}/scoreboard?limit=100`,
    ...dateList.map((d) => `${ESPN_SITE_BASE}/${league.espnPath}/scoreboard?dates=${d}&limit=100`)
  ];
  const merged = new Map();
  for (let i = 0; i < urls.length; i += 4) {
    const results = await Promise.allSettled(urls.slice(i, i + 4).map((u) => fetchJson(u, 10000)));
    for (const r of results) {
      if (r.status === "fulfilled" && r.value) {
        for (const m of normalizeScoreboard(r.value, league)) merged.set(m.id, m);
      }
    }
  }
  let matches = Array.from(merged.values()).sort((a, b) => (new Date(a.startTime).getTime() || 0) - (new Date(b.startTime).getTime() || 0));
  if (league.id === "ncaa" && matches.length > 40) {
    const live = matches.filter((m) => m.status === "live");
    const up = matches.filter((m) => m.status === "upcoming").slice(0, 24);
    const fin = matches.filter((m) => m.status === "final").slice(-16);
    matches = [...live, ...up, ...fin].slice(0, 40);
  }
  return matches;
}

async function main() {
  let existing = { updatedAt: new Date().toISOString(), source: "snapshot", leagues: {} };
  try { existing = JSON.parse(await fs.readFile(DATA_PATH, "utf8")); } catch (_) {}

  const dateList = getSingleDateParams(2, 5);
  const next = { updatedAt: new Date().toISOString(), source: "live", leagues: { ...(existing.leagues || {}) } };
  let okCount = 0;

  for (const league of LEAGUES) {
    const prev = next.leagues[league.id] || { matches: [], standings: [], leaders: [] };
    const bucket = { matches: [...(prev.matches || [])], standings: [...(prev.standings || [])], leaders: [...(prev.leaders || [])] };

    if (league.provider === "365scores" && league.scores365Id) {
      const range = get365DateRange(3, 6);
      try {
        const gRaw = await fetchJson(`${SCORES365_BASE}/games/allscores/?appTypeId=5&langId=1&timezoneName=Asia/Shanghai&competitions=${league.scores365Id}&startDate=${range.start}&endDate=${range.end}`);
        const matches = normalize365Games(gRaw, league);
        if (matches.length > 0) { bucket.matches = matches; okCount += 1; }
      } catch (e) { console.warn(`[365 games] ${league.id}:`, e.message); }
      try {
        const stRaw = await fetchJson(`${SCORES365_BASE}/standings/?appTypeId=5&langId=1&competitions=${league.scores365Id}`);
        const standings = normalize365Standings(stRaw, league);
        if (standings.length > 0) { bucket.standings = standings; okCount += 1; }
      } catch (e) { console.warn(`[365 standings] ${league.id}:`, e.message); }
      if (["cba", "euroleague"].includes(league.id) && bucket.matches.length > 0) {
        const leaders = await aggregate365Leaders(bucket.matches, league);
        if (leaders.length > 0) bucket.leaders = leaders;
      }
      next.leagues[league.id] = bucket;
      continue;
    }

    try {
      const matches = await fetchEspnMultiDay(league, dateList);
      if (matches.length > 0) { bucket.matches = matches; okCount += 1; }
    } catch (e) { console.warn(`[espn games] ${league.id}:`, e.message); }
    try {
      const stRaw = await fetchJson(`${ESPN_STANDINGS_BASE}/${league.espnPath}/standings`);
      const standings = normalizeStandings(stRaw, league);
      if (standings.length > 0) { bucket.standings = standings; okCount += 1; }
    } catch (e) { console.warn(`[espn standings] ${league.id}:`, e.message); }

    if (league.id === "nba") {
      try {
        const lRaw = await fetchJson(`${ESPN_V3_BASE}/basketball/nba/leaders`);
        const map = { pointsPerGame: "场均得分", reboundsPerGame: "场均篮板", assistsPerGame: "场均助攻", stealsPerGame: "场均抢断", blocksPerGame: "场均盖帽", fieldGoalPercentage: "投篮命中率" };
        const cats = (lRaw?.leaders?.categories || []).filter((c) => map[c.name] && c.leaders?.length).map((c) => ({
          name: map[c.name],
          items: c.leaders.slice(0, 15).map((item, idx) => ({
            rank: idx + 1, player: item.athlete?.displayName || "未知球员", position: item.athlete?.position?.abbreviation || "",
            team: item.team?.displayName || "", value: item.displayValue || String(item.value ?? "-"), avatar: item.athlete?.headshot?.href || ""
          }))
        }));
        if (cats.length > 0) bucket.leaders = cats;
      } catch (e) { console.warn(`[nba leaders]:`, e.message); }
    }
    next.leagues[league.id] = bucket;
  }

  if (okCount === 0) return;
  await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
  await fs.writeFile(DATA_PATH, JSON.stringify(next, null, 2) + "\n", "utf8");
  console.log(`Updated ${DATA_PATH} (${okCount} feeds refreshed across ${LEAGUES.length} leagues).`);
}

main().catch((err) => { console.error(err); process.exit(1); });
