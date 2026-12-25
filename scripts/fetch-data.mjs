import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, "..", "data", "sports-data.json");

const ESPN_SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports";
const ESPN_STANDINGS_BASE = "https://site.api.espn.com/apis/v2/sports";
const SCORES365_BASE = "https://webws.365scores.com/web";

const LEAGUES = [
  { id: "eng.1", name: "英超", sport: "soccer", espnPath: "soccer/eng.1" },
  { id: "esp.1", name: "西甲", sport: "soccer", espnPath: "soccer/esp.1" },
  { id: "ita.1", name: "意甲", sport: "soccer", espnPath: "soccer/ita.1" },
  { id: "ger.1", name: "德甲", sport: "soccer", espnPath: "soccer/ger.1" },
  { id: "fra.1", name: "法甲", sport: "soccer", espnPath: "soccer/fra.1" },
  { id: "uefa.champions", name: "欧冠", sport: "soccer", espnPath: "soccer/uefa.champions" },
  { id: "uefa.europa", name: "欧联杯", sport: "soccer", espnPath: "soccer/uefa.europa" },
  { id: "chn.1", name: "中超", sport: "soccer", espnPath: "soccer/chn.1" },
  { id: "ksa.1", name: "沙特联", sport: "soccer", espnPath: "soccer/ksa.1" },
  { id: "usa.1", name: "美职联", sport: "soccer", espnPath: "soccer/usa.1" },
  { id: "eng.2", name: "英冠", sport: "soccer", espnPath: "soccer/eng.2" },
  { id: "nba", name: "NBA", sport: "basketball", espnPath: "basketball/nba" },
  { id: "cba", name: "CBA", sport: "basketball", provider: "365scores", scores365Id: "5911" },
  { id: "euroleague", name: "欧洲篮球", sport: "basketball", provider: "365scores", scores365Id: "569" },
  { id: "wnba", name: "WNBA", sport: "basketball", espnPath: "basketball/wnba" },
  { id: "ncaa", name: "NCAA男篮", sport: "basketball", espnPath: "basketball/mens-college-basketball" }
];

function formatCompactDate(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function getSingleDateParams(daysBack = 3, daysForward = 6) {
  const out = [];
  const now = new Date();
  for (let offset = -daysBack; offset <= daysForward; offset += 1) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() + offset);
    out.push(formatCompactDate(d));
  }
  return out;
}

async function fetchJson(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "GlobalSportsHubBot/1.1" }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTsdbJson(suffix) {
  let lastErr;
  for (const base of TSDB_BASES) {
    try {
      return await fetchJson(`${base}/${suffix}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("TheSportsDB fetch failed");
}

function translateStatusText(status, rawText, sport) {
  if (status === "final") return "已完赛";
  if (status === "upcoming") return "未开始";
  if (!rawText) return "进行中";
  let text = String(rawText);
  text = text.replace(/\bHalftime\b|\bHT\b/gi, "中场休息");
  text = text.replace(/\bEnd of (\d+)(?:st|nd|rd|th)\b/gi, "第$1节完");
  if (sport === "basketball") {
    text = text.replace(/(\d+)(?:st|nd|rd|th)\s*(?:Qtr|Quarter)?/gi, "第$1节");
    text = text.replace(/\bOT\b/gi, "加时");
  }
  return text;
}

function normalizeScoreboard(raw, league) {
  const events = Array.isArray(raw?.events) ? raw.events : [];
  const seen = new Set();
  const out = [];

  for (const ev of events) {
    const uid = `${league.id}-${ev.id}`;
    if (!ev.id || seen.has(uid)) continue;
    seen.add(uid);

    const comp = ev.competitions?.[0] || {};
    const competitors = Array.isArray(comp.competitors) ? comp.competitors : [];
    const homeRaw = competitors.find((c) => c.homeAway === "home") || competitors[0] || {};
    const awayRaw = competitors.find((c) => c.homeAway === "away") || competitors[1] || {};
    const stateCode = comp.status?.type?.state || ev.status?.type?.state || "pre";
    const status = stateCode === "in" ? "live" : stateCode === "post" ? "final" : "upcoming";
    const rawStatusText = comp.status?.type?.shortDetail || comp.status?.displayClock || ev.status?.type?.shortDetail || "";

    const mapSide = (side) => {
      const t = side.team || {};
      const linescores = Array.isArray(side.linescores)
        ? side.linescores.map((x) => (typeof x?.value === "number" ? x.value : x?.displayValue ?? ""))
        : [];
      return {
        id: String(t.id || side.id || ""),
        name: t.displayName || t.shortDisplayName || t.name || "Unknown",
        abbr: t.abbreviation || "",
        logo: t.logo || t.logos?.[0]?.href || "",
        score: status === "upcoming" ? "-" : String(side.score ?? "0"),
        record: side.records?.[0]?.summary || "",
        winner: Boolean(side.winner),
        linescores
      };
    };

    out.push({
      id: uid,
      leagueId: league.id,
      sport: league.sport,
      startTime: comp.date || ev.date || new Date().toISOString(),
      status,
      statusText: translateStatusText(status, rawStatusText, league.sport),
      venue: comp.venue?.fullName || "",
      home: mapSide(homeRaw),
      away: mapSide(awayRaw)
    });
  }
  return out;
}

function findStat(stats, names) {
  if (!Array.isArray(stats)) return null;
  for (const name of names) {
    const hit = stats.find((s) => s.name === name);
    if (hit) return hit;
  }
  return null;
}

function statDisplay(stats, names, fallback = "-") {
  const s = findStat(stats, names);
  if (!s) return fallback;
  if (s.displayValue !== undefined && s.displayValue !== "") return String(s.displayValue);
  if (s.value !== undefined) return String(s.value);
  return fallback;
}

function statNumber(stats, names, fallback = 0) {
  const s = findStat(stats, names);
  if (!s) return fallback;
  const n = Number(s.value ?? s.displayValue);
  return Number.isFinite(n) ? n : fallback;
}

function translateGroupName(name, league) {
  const raw = String(name || "");
  if (/Eastern/i.test(raw)) return "东部联盟";
  if (/Western/i.test(raw)) return "西部联盟";
  return raw || `${league.name}积分榜`;
}

function normalizeStandings(raw, league) {
  const groupsSource =
    Array.isArray(raw?.children) && raw.children.length > 0
      ? raw.children
      : raw?.standings?.entries
        ? [{ name: `${league.name}积分榜`, standings: raw.standings }]
        : [];

  return groupsSource
    .map((grp) => {
      const entriesRaw = Array.isArray(grp.standings?.entries) ? grp.standings.entries : [];
      const entries = entriesRaw.map((entry, idx) => {
        const team = entry.team || {};
        const stats = entry.stats || [];
        const rank = statNumber(stats, ["rank", "playoffSeed"], idx + 1) || idx + 1;
        const logo = team.logos?.[0]?.href || team.logo || "";

        if (league.sport === "soccer") {
          const gdNum = statNumber(stats, ["pointDifferential"], 0);
          const gdStr = statDisplay(stats, ["pointDifferential"], gdNum > 0 ? `+${gdNum}` : String(gdNum));
          return {
            rank,
            name: team.displayName || team.shortDisplayName || team.name || "Unknown",
            abbr: team.abbreviation || "",
            logo,
            played: statNumber(stats, ["gamesPlayed"], 0),
            wins: statNumber(stats, ["wins"], 0),
            draws: statNumber(stats, ["ties", "draws"], 0),
            losses: statNumber(stats, ["losses"], 0),
            gf: statNumber(stats, ["pointsFor"], 0),
            ga: statNumber(stats, ["pointsAgainst"], 0),
            gd: gdNum > 0 && !String(gdStr).startsWith("+") ? `+${gdStr}` : gdStr,
            points: statNumber(stats, ["points"], 0),
            form: ""
          };
        }

        const diffRaw = statDisplay(stats, ["differential", "avgPointsDiff", "pointDifferential"], "-");
        const diffNum = Number(diffRaw);
        const diff = Number.isFinite(diffNum) && diffNum > 0 && !diffRaw.startsWith("+") ? `+${diffRaw}` : diffRaw;
        return {
          rank,
          name: team.displayName || team.shortDisplayName || team.name || "Unknown",
          abbr: team.abbreviation || "",
          logo,
          wins: statNumber(stats, ["wins"], 0),
          losses: statNumber(stats, ["losses"], 0),
          pct: statDisplay(stats, ["winPercent"], ".000"),
          gb: statDisplay(stats, ["gamesBehind"], "-"),
          streak: statDisplay(stats, ["streak"], "-"),
          diff
        };
      });

      if (league.sport === "soccer") {
        entries.sort((a, b) => b.points - a.points || Number(b.gd) - Number(a.gd) || b.gf - a.gf);
        entries.forEach((e, i) => (e.rank = i + 1));
      } else {
        entries.sort((a, b) => a.rank - b.rank || Number(b.pct) - Number(a.pct));
        entries.forEach((e, i) => {
          if (!e.rank || e.rank < 1) e.rank = i + 1;
        });
      }

      return { groupName: translateGroupName(grp.name, league), entries };
    })
    .filter((g) => g.entries.length > 0);
}

function normalizeTsdbEvents(rawEvents, league) {
  const events = Array.isArray(rawEvents) ? rawEvents : [];
  const seen = new Set();
  const out = [];

  for (const ev of events) {
    if (!ev || !ev.idEvent) continue;
    const uid = `${league.id}-${ev.idEvent}`;
    if (seen.has(uid)) continue;
    seen.add(uid);

    const hasHomeScore = ev.intHomeScore !== null && ev.intHomeScore !== undefined && ev.intHomeScore !== "";
    const hasAwayScore = ev.intAwayScore !== null && ev.intAwayScore !== undefined && ev.intAwayScore !== "";
    const rawStatus = String(ev.strStatus || "").trim();
    let status = "upcoming";
    if (/^(FT|AOT|Match Finished|Finished)$/i.test(rawStatus)) {
      status = "final";
    } else if (/^(Q[1-4]|HT|OT|Live|In Play|1H|2H)$/i.test(rawStatus)) {
      status = "live";
    } else if (hasHomeScore && hasAwayScore && !/NS|Not Started|TBD/i.test(rawStatus)) {
      status = "final";
    }

    const hScore = status === "upcoming" ? "-" : String(ev.intHomeScore ?? "0");
    const aScore = status === "upcoming" ? "-" : String(ev.intAwayScore ?? "0");
    const hNum = Number(hScore);
    const aNum = Number(aScore);
    const datePart = ev.dateEvent || new Date().toISOString().slice(0, 10);
    const rawTime = String(ev.strTime || "11:35:00").trim();
    const timePart = /^\d{2}:\d{2}(:\d{2})?$/.test(rawTime)
      ? (rawTime.length === 5 ? `${rawTime}:00` : rawTime)
      : "11:35:00";
    const startTime = ev.strTimestamp
      ? (ev.strTimestamp.endsWith("Z") ? ev.strTimestamp : `${ev.strTimestamp}Z`)
      : `${datePart}T${timePart}Z`;

    const abbrFromName = (name) =>
      String(name || "?")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 3)
        .map((w) => w[0])
        .join("")
        .toUpperCase();

    out.push({
      id: uid,
      leagueId: league.id,
      sport: league.sport,
      startTime,
      status,
      statusText: translateStatusText(status, rawStatus, league.sport),
      venue: ev.strVenue || "",
      home: {
        id: String(ev.idHomeTeam || ""),
        name: ev.strHomeTeam || "Unknown",
        abbr: abbrFromName(ev.strHomeTeam),
        logo: ev.strHomeTeamBadge || "",
        score: hScore,
        record: "",
        winner: status === "final" && Number.isFinite(hNum) && Number.isFinite(aNum) && hNum > aNum,
        linescores: []
      },
      away: {
        id: String(ev.idAwayTeam || ""),
        name: ev.strAwayTeam || "Unknown",
        abbr: abbrFromName(ev.strAwayTeam),
        logo: ev.strAwayTeamBadge || "",
        score: aScore,
        record: "",
        winner: status === "final" && Number.isFinite(hNum) && Number.isFinite(aNum) && aNum > hNum,
        linescores: []
      }
    });
  }
  return out;
}

function normalizeTsdbStandings(rawTable, league) {
  const table = Array.isArray(rawTable) ? rawTable : [];
  if (table.length === 0) return [];
  const entries = table.map((row, idx) => {
    const wins = Number(row.intWin ?? 0);
    const losses = Number(row.intLoss ?? 0);
    const played = Number(row.intPlayed ?? (wins + losses));
    const pctVal = played > 0 ? (wins / played).toFixed(3).replace(/^0/, "") : ".000";
    const diffNum = Number(row.intGoalDifference ?? (Number(row.intGoalsFor ?? 0) - Number(row.intGoalsAgainst ?? 0)));
    const diff = Number.isFinite(diffNum) ? (diffNum > 0 ? `+${diffNum}` : String(diffNum)) : "-";
    return {
      rank: Number(row.intRank ?? idx + 1) || idx + 1,
      name: row.strTeam || "Unknown",
      abbr: String(row.strTeam || "?").slice(0, 3).toUpperCase(),
      logo: row.strBadge || "",
      wins,
      losses,
      pct: pctVal,
      gb: "-",
      streak: row.strForm || "-",
      diff
    };
  });
  entries.sort((a, b) => a.rank - b.rank || Number(b.pct) - Number(a.pct));
  entries.forEach((e, i) => {
    if (!e.rank || e.rank < 1) e.rank = i + 1;
  });
  const leader = entries[0];
  if (leader) {
    entries.forEach((e) => {
      const gb = ((leader.wins - e.wins) + (e.losses - leader.losses)) / 2;
      e.gb = gb <= 0 ? "-" : gb.toFixed(1);
    });
  }
  return [{ groupName: `${league.name} 常规赛积分榜`, entries }];
}

function format365Date(d) {
  const day = String(d.getUTCDate()).padStart(2, "0");
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const y = d.getUTCFullYear();
  return `${day}/${m}/${y}`;
}

function get365DateRange(daysBack = 3, daysForward = 6) {
  const now = new Date();
  const start = new Date(now);
  start.setUTCDate(now.getUTCDate() - daysBack);
  const end = new Date(now);
  end.setUTCDate(now.getUTCDate() + daysForward);
  return { start: format365Date(start), end: format365Date(end) };
}

function build365Logo(comp) {
  if (!comp || !comp.id) return "";
  const ver = comp.imageVersion || 1;
  return `https://imagecache.365scores.com/image/upload/f_png,w_64,h_64,c_limit,q_auto:eco,dpr_2,d_Competitors:default1.png/v${ver}/Competitors/${comp.id}`;
}

function normalize365Games(raw, league) {
  const games = Array.isArray(raw?.games) ? raw.games : [];
  const out = [];
  for (const game of games) {
    if (!game || !game.id) continue;
    const sg = Number(game.statusGroup);
    const status = sg === 3 ? "live" : sg === 4 ? "final" : "upcoming";
    const homeComp = game.homeCompetitor || {};
    const awayComp = game.awayCompetitor || {};
    const hRaw = Number(homeComp.score);
    const aRaw = Number(awayComp.score);
    const hScore = status === "upcoming" || !Number.isFinite(hRaw) || hRaw < 0 ? "-" : String(Math.round(hRaw));
    const aScore = status === "upcoming" || !Number.isFinite(aRaw) || aRaw < 0 ? "-" : String(Math.round(aRaw));
    const hNum = Number(hScore);
    const aNum = Number(aScore);

    const mapSide = (comp, scoreStr, isWinner) => ({
      id: String(comp.id || ""),
      name: comp.name || "Unknown",
      abbr: comp.symbolicName || String(comp.name || "?").slice(0, 3).toUpperCase(),
      logo: build365Logo(comp),
      score: scoreStr,
      record: "",
      winner: isWinner,
      linescores: []
    });

    const baseStatus = String(game.shortStatusText || game.statusText || "").trim();
    const clock = String(game.gameTimeDisplay || "").trim();
    const combined = clock && !baseStatus.includes(clock) ? `${baseStatus} ${clock}`.trim() : baseStatus;
    const statusText =
      status === "live"
        ? translateStatusText("live", combined, league.sport).replace(/\bQ([1-4])\b/gi, "第$1节")
        : status === "final"
          ? "已完赛"
          : "未开始";

    out.push({
      id: `${league.id}-${game.id}`,
      leagueId: league.id,
      sport: league.sport,
      startTime: game.startTime || new Date().toISOString(),
      status,
      statusText,
      venue: game.venue?.name || "",
      home: mapSide(homeComp, hScore, status === "final" && Number.isFinite(hNum) && Number.isFinite(aNum) && hNum > aNum),
      away: mapSide(awayComp, aScore, status === "final" && Number.isFinite(hNum) && Number.isFinite(aNum) && aNum > hNum)
    });
  }
  return out.sort((a, b) => (new Date(a.startTime).getTime() || 0) - (new Date(b.startTime).getTime() || 0));
}

function normalize365Standings(raw, league) {
  const rows = Array.isArray(raw?.standings?.[0]?.rows) ? raw.standings[0].rows : [];
  if (rows.length === 0) return [];
  const entries = rows.map((row, idx) => {
    const comp = row.competitor || {};
    const wins = Number(row.gamesWon ?? 0);
    const losses = Number(row.gamesLost ?? 0);
    const played = Number(row.gamePlayed ?? (wins + losses));
    const pct = row.pct ? String(row.pct) : (played > 0 ? (wins / played).toFixed(3).replace(/^0/, "") : ".000");
    const strike = Number(row.strike ?? 0);
    const streak = strike > 0 ? `W${strike}` : strike < 0 ? `L${Math.abs(strike)}` : "-";
    const ratioNum = Number(row.ratio ?? 0);
    const diff = Number.isFinite(ratioNum)
      ? (ratioNum > 0 ? `+${Math.round(ratioNum)}` : String(Math.round(ratioNum)))
      : "-";
    return {
      rank: Number(row.position ?? idx + 1) || idx + 1,
      name: comp.name || "Unknown",
      abbr: comp.symbolicName || String(comp.name || "?").slice(0, 3).toUpperCase(),
      logo: build365Logo(comp),
      wins,
      losses,
      pct,
      gb: "-",
      streak,
      diff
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

async function fetchEspnMultiDay(league, dateList) {
  const urls = [
    `${ESPN_SITE_BASE}/${league.espnPath}/scoreboard?limit=100`,
    ...dateList.map((d) => `${ESPN_SITE_BASE}/${league.espnPath}/scoreboard?dates=${d}&limit=100`)
  ];
  const merged = new Map();
  let successCalls = 0;

  for (let i = 0; i < urls.length; i += 4) {
    const batch = urls.slice(i, i + 4);
    const results = await Promise.allSettled(batch.map((u) => fetchJson(u)));
    for (const r of results) {
      if (r.status === "fulfilled" && r.value) {
        successCalls += 1;
        for (const m of normalizeScoreboard(r.value, league)) {
          merged.set(m.id, m);
        }
      }
    }
  }

  const matches = Array.from(merged.values()).sort(
    (a, b) => (new Date(a.startTime).getTime() || 0) - (new Date(b.startTime).getTime() || 0)
  );
  return { matches, successCalls };
}

async function main() {
  let existing = { updatedAt: new Date().toISOString(), source: "snapshot", leagues: {} };
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    existing = JSON.parse(raw);
  } catch (_) {
    // ignore missing existing file
  }

  const dateList = getSingleDateParams(3, 6);
  const next = {
    updatedAt: new Date().toISOString(),
    source: "live",
    leagues: { ...(existing.leagues || {}) }
  };

  let okCount = 0;

  for (const league of LEAGUES) {
    const prevBucket = next.leagues[league.id] || { matches: [], standings: [] };
    const nextBucket = {
      matches: [...(prevBucket.matches || [])],
      standings: [...(prevBucket.standings || [])]
    };

    if (league.provider === "365scores" && league.scores365Id) {
      const range = get365DateRange(3, 6);
      try {
        const gRaw = await fetchJson(
          `${SCORES365_BASE}/games/allscores/?appTypeId=5&langId=1&timezoneName=Asia/Shanghai&competitions=${league.scores365Id}&startDate=${range.start}&endDate=${range.end}`
        );
        const matches = normalize365Games(gRaw, league);
        if (matches.length > 0) {
          nextBucket.matches = matches;
          okCount += 1;
        }
        console.log(`[365scores games] ${league.id}: ${matches.length} matches`);
      } catch (err) {
        console.warn(`[365scores games] ${league.id} failed:`, err.message);
      }

      try {
        const stRaw = await fetchJson(
          `${SCORES365_BASE}/standings/?appTypeId=5&langId=1&competitions=${league.scores365Id}`
        );
        const standings = normalize365Standings(stRaw, league);
        if (standings.length > 0) {
          nextBucket.standings = standings;
          okCount += 1;
        }
        console.log(`[365scores standings] ${league.id}: ${standings.length} groups`);
      } catch (err) {
        console.warn(`[365scores standings] ${league.id} failed:`, err.message);
      }

      next.leagues[league.id] = nextBucket;
      continue;
    }

    try {
      const { matches, successCalls } = await fetchEspnMultiDay(league, dateList);
      if (matches.length > 0) {
        nextBucket.matches = matches;
        okCount += 1;
      }
      console.log(`[espn scoreboard] ${league.id}: ${matches.length} matches (${successCalls}/${dateList.length + 1} calls ok)`);
    } catch (err) {
      console.warn(`[espn scoreboard] ${league.id} failed:`, err.message);
    }

    try {
      const stRaw = await fetchJson(`${ESPN_STANDINGS_BASE}/${league.espnPath}/standings`);
      const standings = normalizeStandings(stRaw, league);
      if (standings.length > 0) {
        nextBucket.standings = standings;
        okCount += 1;
      }
      console.log(`[espn standings] ${league.id}: ${standings.length} groups`);
    } catch (err) {
      console.warn(`[espn standings] ${league.id} failed:`, err.message);
    }

    next.leagues[league.id] = nextBucket;
  }

  if (okCount === 0) {
    console.warn("No live endpoints succeeded; keeping existing snapshot intact.");
    return;
  }

  await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
  await fs.writeFile(DATA_PATH, JSON.stringify(next, null, 2) + "\n", "utf8");
  console.log(`Updated ${DATA_PATH} successfully (${okCount} feeds refreshed).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
