import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_PATH = path.resolve(__dirname, "..", "data", "sports-data.json");

const ESPN_SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports";
const ESPN_STANDINGS_BASE = "https://site.api.espn.com/apis/v2/sports";

const LEAGUES = [
  { id: "eng.1", name: "英超", sport: "soccer", espnPath: "soccer/eng.1" },
  { id: "esp.1", name: "西甲", sport: "soccer", espnPath: "soccer/esp.1" },
  { id: "ita.1", name: "意甲", sport: "soccer", espnPath: "soccer/ita.1" },
  { id: "ger.1", name: "德甲", sport: "soccer", espnPath: "soccer/ger.1" },
  { id: "fra.1", name: "法甲", sport: "soccer", espnPath: "soccer/fra.1" },
  { id: "uefa.champions", name: "欧冠", sport: "soccer", espnPath: "soccer/uefa.champions" },
  { id: "nba", name: "NBA", sport: "basketball", espnPath: "basketball/nba" },
  { id: "ncaa", name: "NCAA男篮", sport: "basketball", espnPath: "basketball/mens-college-basketball" }
];

function formatCompactDate(d) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function getDateWindowParam() {
  const now = new Date();
  const start = new Date(now);
  start.setUTCDate(now.getUTCDate() - 1);
  const end = new Date(now);
  end.setUTCDate(now.getUTCDate() + 2);
  return `${formatCompactDate(start)}-${formatCompactDate(end)}`;
}

async function fetchJson(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "GlobalSportsHubBot/1.0" }
    });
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

async function main() {
  let existing = { updatedAt: new Date().toISOString(), source: "snapshot", leagues: {} };
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    existing = JSON.parse(raw);
  } catch (_) {
    // ignore missing existing file
  }

  const dateWindow = getDateWindowParam();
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

    try {
      const sbRaw = await fetchJson(`${ESPN_SITE_BASE}/${league.espnPath}/scoreboard?dates=${dateWindow}`);
      const matches = normalizeScoreboard(sbRaw, league);
      if (matches.length > 0) {
        nextBucket.matches = matches;
        okCount += 1;
      }
      console.log(`[scoreboard] ${league.id}: ${matches.length} matches`);
    } catch (err) {
      console.warn(`[scoreboard] ${league.id} failed:`, err.message);
    }

    try {
      const stRaw = await fetchJson(`${ESPN_STANDINGS_BASE}/${league.espnPath}/standings`);
      const standings = normalizeStandings(stRaw, league);
      if (standings.length > 0) {
        nextBucket.standings = standings;
        okCount += 1;
      }
      console.log(`[standings] ${league.id}: ${standings.length} groups`);
    } catch (err) {
      console.warn(`[standings] ${league.id} failed:`, err.message);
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
