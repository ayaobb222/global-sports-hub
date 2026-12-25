(function () {
  const { LEAGUES, getTeamDisplayName, getLeagueById } = window.SPORTS_CONFIG;
  const ESPN_SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports";
  const ESPN_STANDINGS_BASE = "https://site.api.espn.com/apis/v2/sports";
  const SCORES365_BASE = "https://webws.365scores.com/web";
  const THEME_KEY = "gsh-theme";

  const state = {
    data: cloneData(window.FALLBACK_SPORTS_DATA || { updatedAt: new Date().toISOString(), source: "snapshot", leagues: {} }),
    dataSource: "snapshot", // "live" | "cloud" | "snapshot"
    sport: "all", // "all" | "soccer" | "basketball"
    leagueId: "all", // "all" | league.id
    status: "all", // "all" | "live" | "upcoming" | "final"
    search: "",
    dateFilter: "", // "" means all dates
    standingsLeagueId: "eng.1",
    standingsGroupIdx: 0,
    autoRefresh: true,
    refreshTimer: null,
    isLoading: false,
    lastLiveOk: false
  };

  const els = {
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    refreshBtn: document.getElementById("refreshBtn"),
    themeToggle: document.getElementById("themeToggle"),
    dataSourceBadge: document.getElementById("dataSourceBadge"),
    lastUpdated: document.getElementById("lastUpdated"),
    autoRefreshToggle: document.getElementById("autoRefreshToggle"),
    kpiTotal: document.getElementById("kpiTotal"),
    kpiLive: document.getElementById("kpiLive"),
    kpiUpcoming: document.getElementById("kpiUpcoming"),
    kpiFinal: document.getElementById("kpiFinal"),
    leagueTabs: document.getElementById("leagueTabs"),
    prevDayBtn: document.getElementById("prevDayBtn"),
    nextDayBtn: document.getElementById("nextDayBtn"),
    todayBtn: document.getElementById("todayBtn"),
    datePicker: document.getElementById("datePicker"),
    allDatesBtn: document.getElementById("allDatesBtn"),
    matchesContainer: document.getElementById("matchesContainer"),
    standingsLeagueSelect: document.getElementById("standingsLeagueSelect"),
    standingsGroupTabs: document.getElementById("standingsGroupTabs"),
    standingsZoneLegend: document.getElementById("standingsZoneLegend"),
    standingsTableWrap: document.getElementById("standingsTableWrap"),
    timezoneNote: document.getElementById("timezoneNote"),
    matchModal: document.getElementById("matchModal"),
    modalLeagueBadge: document.getElementById("modalLeagueBadge"),
    modalTitle: document.getElementById("modalTitle"),
    modalCloseBtn: document.getElementById("modalCloseBtn"),
    modalBody: document.getElementById("modalBody")
  };

  function cloneData(obj) {
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (_) {
      return { updatedAt: new Date().toISOString(), source: "snapshot", leagues: {} };
    }
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function fetchWithTimeout(url, ms = 5000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function toLocalDateStr(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function toEspnDateParam(dateStr) {
    return String(dateStr || "").replace(/-/g, "");
  }

  function formatMatchTime(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "待定";
    return d.toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
  }

  function formatFullLocalTime(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "时间待定";
    return d.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
  }

  function formatUtcTime(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }

  function formatUpdatedAt(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "刚刚";
    return d.toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
  }

  function getMonogram(abbr, name) {
    const source = (abbr || name || "?").trim();
    return source.slice(0, 3).toUpperCase();
  }

  function renderLogoHtml(logo, abbr, name) {
    const mono = escapeHtml(getMonogram(abbr, name));
    if (!logo) {
      return `<span class="team-monogram" aria-hidden="true">${mono}</span>`;
    }
    return `<img class="team-logo" src="${escapeHtml(logo)}" alt="${escapeHtml(name)}" loading="lazy" data-mono="${mono}" />`;
  }

  function attachLogoFallbacks(root) {
    if (!root) return;
    root.querySelectorAll("img.team-logo").forEach((img) => {
      if (img.dataset.boundError) return;
      img.dataset.boundError = "1";
      img.addEventListener("error", () => {
        const span = document.createElement("span");
        span.className = "team-monogram";
        span.setAttribute("aria-hidden", "true");
        span.textContent = img.dataset.mono || "?";
        img.replaceWith(span);
      });
    });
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

  function normalizeEspnScoreboard(raw, league) {
    const events = Array.isArray(raw?.events) ? raw.events : [];
    return events.map((ev) => {
      const comp = ev.competitions?.[0] || {};
      const competitors = Array.isArray(comp.competitors) ? comp.competitors : [];
      const homeRaw = competitors.find((c) => c.homeAway === "home") || competitors[0] || {};
      const awayRaw = competitors.find((c) => c.homeAway === "away") || competitors[1] || {};
      const stateCode = comp.status?.type?.state || ev.status?.type?.state || "pre";
      const status = stateCode === "in" ? "live" : stateCode === "post" ? "final" : "upcoming";
      const rawStatusText = comp.status?.type?.shortDetail || comp.status?.displayClock || ev.status?.type?.shortDetail || "";
      const mapSide = (side) => {
        const t = side.team || {};
        const ls = Array.isArray(side.linescores)
          ? side.linescores.map((item) => (typeof item?.value === "number" ? item.value : item?.displayValue ?? ""))
          : [];
        const scoreVal = status === "upcoming" ? "-" : String(side.score ?? "0");
        return {
          id: String(t.id || side.id || ""),
          name: t.displayName || t.shortDisplayName || t.name || "Unknown",
          abbr: t.abbreviation || "",
          logo: t.logo || t.logos?.[0]?.href || "",
          score: scoreVal,
          record: side.records?.[0]?.summary || "",
          winner: Boolean(side.winner),
          linescores: ls
        };
      };
      return {
        id: `${league.id}-${ev.id || Math.random().toString(36).slice(2)}`,
        leagueId: league.id,
        sport: league.sport,
        startTime: comp.date || ev.date || new Date().toISOString(),
        status,
        statusText: translateStatusText(status, rawStatusText, league.sport),
        venue: comp.venue?.fullName || "",
        home: mapSide(homeRaw),
        away: mapSide(awayRaw)
      };
    });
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
    if (raw) return raw;
    return `${league.name}积分榜`;
  }

  function normalizeEspnStandings(raw, league) {
    const groupsSource =
      Array.isArray(raw?.children) && raw.children.length > 0
        ? raw.children
        : raw?.standings?.entries
          ? [{ name: `${league.name}积分榜`, standings: raw.standings }]
          : [];

    const groups = groupsSource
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

        return {
          groupName: translateGroupName(grp.name, league),
          entries
        };
      })
      .filter((g) => g.entries.length > 0);

    return groups;
  }

  function updateStatusBar() {
    const badge = els.dataSourceBadge;
    badge.className = "source-badge";
    if (state.dataSource === "live") {
      badge.classList.add("source-live");
      badge.textContent = "● 实时数据";
    } else if (state.dataSource === "cloud") {
      badge.classList.add("source-cloud");
      badge.textContent = "● 云端同步";
    } else {
      badge.classList.add("source-snapshot");
      badge.textContent = "● 本地快照";
    }
    els.lastUpdated.textContent = `更新时间：${formatUpdatedAt(state.data.updatedAt)}`;
  }

  async function loadSnapshotFile() {
    if (window.location.protocol === "file:") return false;
    try {
      const json = await fetchWithTimeout("./data/sports-data.json", 4000);
      if (json && json.leagues && Object.keys(json.leagues).length > 0) {
        state.data = json;
        state.dataSource = json.source === "live" ? "cloud" : "snapshot";
        return true;
      }
    } catch (_) {
      // Ignore silently and keep fallback data
    }
    return false;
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
      const datePart = ev.dateEvent || toLocalDateStr(new Date().toISOString());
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

  function format365Date(dateObj) {
    const d = String(dateObj.getDate()).padStart(2, "0");
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const y = dateObj.getFullYear();
    return `${d}/${m}/${y}`;
  }

  function to365DateRange(dateStr = "") {
    if (dateStr) {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const formatted = `${parts[2]}/${parts[1]}/${parts[0]}`;
        return { start: formatted, end: formatted };
      }
    }
    const now = new Date();
    const start = new Date(now);
    start.setDate(now.getDate() - 3);
    const end = new Date(now);
    end.setDate(now.getDate() + 6);
    return { start: format365Date(start), end: format365Date(end) };
  }

  function build365Logo(comp) {
    if (!comp || !comp.id) return "";
    const ver = comp.imageVersion || 1;
    return `https://imagecache.365scores.com/image/upload/f_png,w_64,h_64,c_limit,q_auto:eco,dpr_2,d_Competitors:default1.png/v${ver}/Competitors/${comp.id}`;
  }

  function format365LiveStatus(game, sport) {
    const base = String(game.shortStatusText || game.statusText || "").trim();
    const clock = String(game.gameTimeDisplay || "").trim();
    const combined = clock && !base.includes(clock) ? `${base} ${clock}`.trim() : base;
    return translateStatusText("live", combined, sport).replace(/\bQ([1-4])\b/gi, "第$1节");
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

      const statusText =
        status === "live"
          ? format365LiveStatus(game, league.sport)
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

  function getRollingDateParams(daysBack = 1, daysForward = 3) {
    const out = [];
    const now = new Date();
    for (let offset = -daysBack; offset <= daysForward; offset += 1) {
      const d = new Date(now);
      d.setDate(now.getDate() + offset);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      out.push(`${y}${m}${day}`);
    }
    return out;
  }

  async function fetchLiveForLeagues(dateStr = "") {
    let anySuccess = false;
    const rollingDates = dateStr ? [toEspnDateParam(dateStr)] : getRollingDateParams(0, 2);

    await Promise.allSettled(
      LEAGUES.map(async (league) => {
        if (!state.data.leagues[league.id]) {
          state.data.leagues[league.id] = { matches: [], standings: [] };
        }

        if (league.provider === "365scores" && league.scores365Id) {
          const range = to365DateRange(dateStr);
          const gamesUrl = `${SCORES365_BASE}/games/allscores/?appTypeId=5&langId=1&timezoneName=Asia/Shanghai&competitions=${league.scores365Id}&startDate=${range.start}&endDate=${range.end}`;
          const stUrl = `${SCORES365_BASE}/standings/?appTypeId=5&langId=1&competitions=${league.scores365Id}`;

          const [gamesRes, stRes] = await Promise.allSettled([
            fetchWithTimeout(gamesUrl, 6000),
            dateStr ? Promise.resolve(null) : fetchWithTimeout(stUrl, 6000)
          ]);

          if (gamesRes.status === "fulfilled" && gamesRes.value) {
            const matches = normalize365Games(gamesRes.value, league);
            if (matches.length > 0) {
              if (dateStr) {
                const mergedMap = new Map((state.data.leagues[league.id].matches || []).map((m) => [m.id, m]));
                matches.forEach((m) => mergedMap.set(m.id, m));
                state.data.leagues[league.id].matches = Array.from(mergedMap.values());
              } else {
                state.data.leagues[league.id].matches = matches;
              }
              anySuccess = true;
            }
          }

          if (!dateStr && stRes.status === "fulfilled" && stRes.value) {
            const standings = normalize365Standings(stRes.value, league);
            if (standings.length > 0) {
              state.data.leagues[league.id].standings = standings;
              anySuccess = true;
            }
          }
          return;
        }

        const sbUrls = [
          ...(dateStr ? [] : [`${ESPN_SITE_BASE}/${league.espnPath}/scoreboard?limit=100`]),
          ...rollingDates.map((d) => `${ESPN_SITE_BASE}/${league.espnPath}/scoreboard?dates=${d}&limit=100`)
        ];
        const stUrl = `${ESPN_STANDINGS_BASE}/${league.espnPath}/standings`;

        const [sbResults, stRes] = await Promise.all([
          Promise.allSettled(sbUrls.map((u) => fetchWithTimeout(u, 5000))),
          dateStr ? Promise.resolve({ status: "rejected" }) : fetchWithTimeout(stUrl, 5000).then((value) => ({ status: "fulfilled", value }), (reason) => ({ status: "rejected", reason }))
        ]);

        const mergedMap = new Map((state.data.leagues[league.id].matches || []).map((m) => [m.id, m]));
        let gotMatch = false;
        for (const r of sbResults) {
          if (r.status === "fulfilled" && r.value) {
            const matches = normalizeEspnScoreboard(r.value, league);
            if (matches.length > 0) {
              matches.forEach((m) => mergedMap.set(m.id, m));
              gotMatch = true;
            }
          }
        }
        if (gotMatch) {
          state.data.leagues[league.id].matches = Array.from(mergedMap.values());
          anySuccess = true;
        }

        if (!dateStr && stRes.status === "fulfilled" && stRes.value) {
          const standings = normalizeEspnStandings(stRes.value, league);
          if (standings.length > 0) {
            state.data.leagues[league.id].standings = standings;
            anySuccess = true;
          }
        }
      })
    );

    if (anySuccess) {
      state.data.updatedAt = new Date().toISOString();
      state.dataSource = "live";
      state.lastLiveOk = true;
    }
    return anySuccess;
  }

  async function loadAllData(forceLive = false) {
    if (state.isLoading) return;
    state.isLoading = true;
    els.refreshBtn.classList.add("spinning");

    try {
      if (!forceLive) {
        await loadSnapshotFile();
        renderAll();
      }
      await fetchLiveForLeagues(state.dateFilter || "");
      renderAll();
    } finally {
      state.isLoading = false;
      els.refreshBtn.classList.remove("spinning");
    }
  }

  function getAllMatches() {
    const out = [];
    for (const league of LEAGUES) {
      const bucket = state.data.leagues?.[league.id];
      if (!bucket || !Array.isArray(bucket.matches)) continue;
      for (const m of bucket.matches) {
        out.push({ ...m, leagueId: league.id, sport: league.sport });
      }
    }
    return out;
  }

  function getFilteredMatches() {
    const q = state.search.trim().toLowerCase();
    return getAllMatches()
      .filter((m) => {
        if (state.sport !== "all" && m.sport !== state.sport) return false;
        if (state.leagueId !== "all" && m.leagueId !== state.leagueId) return false;
        if (state.status !== "all" && m.status !== state.status) return false;
        if (state.dateFilter && toLocalDateStr(m.startTime) !== state.dateFilter) return false;
        if (q) {
          const league = getLeagueById(m.leagueId);
          const hay = [
            m.home.name,
            getTeamDisplayName(m.home.name),
            m.home.abbr,
            m.away.name,
            getTeamDisplayName(m.away.name),
            m.away.abbr,
            m.venue,
            league.name,
            league.fullName
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const order = { live: 0, upcoming: 1, final: 2 };
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        const ta = new Date(a.startTime).getTime() || 0;
        const tb = new Date(b.startTime).getTime() || 0;
        return a.status === "final" ? tb - ta : ta - tb;
      });
  }

  function renderKpis(matches) {
    const counts = { total: matches.length, live: 0, upcoming: 0, final: 0 };
    for (const m of matches) {
      if (m.status === "live") counts.live += 1;
      else if (m.status === "upcoming") counts.upcoming += 1;
      else if (m.status === "final") counts.final += 1;
    }
    els.kpiTotal.textContent = String(counts.total);
    els.kpiLive.textContent = String(counts.live);
    els.kpiUpcoming.textContent = String(counts.upcoming);
    els.kpiFinal.textContent = String(counts.final);
  }

  function renderLeagueTabs() {
    const allMatches = getAllMatches();
    const visibleLeagues = LEAGUES.filter((l) => state.sport === "all" || l.sport === state.sport);
    const totalCount = allMatches.filter((m) => state.sport === "all" || m.sport === state.sport).length;

    const tabsHtml = [
      `<button type="button" class="league-tab ${state.leagueId === "all" ? "active" : ""}" data-league="all" style="--league-accent: var(--info);">
        <span class="league-dot"></span>
        <span>全部热门</span>
        <span class="league-count">${totalCount}</span>
      </button>`
    ];

    for (const league of visibleLeagues) {
      const count = allMatches.filter((m) => m.leagueId === league.id).length;
      const active = state.leagueId === league.id ? "active" : "";
      tabsHtml.push(
        `<button type="button" class="league-tab ${active}" data-league="${escapeHtml(league.id)}" style="--league-accent: ${escapeHtml(league.accent)};">
          <span class="league-dot"></span>
          <span>${escapeHtml(league.name)}</span>
          <span class="league-count">${count}</span>
        </button>`
      );
    }

    els.leagueTabs.innerHTML = tabsHtml.join("");
    els.leagueTabs.querySelectorAll(".league-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lid = btn.dataset.league;
        state.leagueId = lid;
        if (lid !== "all") {
          state.standingsLeagueId = lid;
          state.standingsGroupIdx = 0;
          els.standingsLeagueSelect.value = lid;
        }
        renderAll();
      });
    });
  }

  function renderMatches(filtered) {
    if (filtered.length === 0) {
      const hasDate = Boolean(state.dateFilter);
      els.matchesContainer.innerHTML = `
        <div class="empty-state">
          <p>${hasDate ? `所选日期（${escapeHtml(state.dateFilter)}）暂无符合条件的比赛。` : "没有找到符合筛选条件的比赛。"}</p>
          <button type="button" id="resetFiltersBtn" class="btn-primary">${hasDate ? "显示全部日期" : "重置筛选条件"}</button>
        </div>
      `;
      const resetBtn = document.getElementById("resetFiltersBtn");
      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          if (hasDate) {
            state.dateFilter = "";
            els.datePicker.value = "";
            els.allDatesBtn.classList.add("active");
          } else {
            state.sport = "all";
            state.leagueId = "all";
            state.status = "all";
            state.search = "";
            els.searchInput.value = "";
            els.clearSearchBtn.classList.add("hidden");
            syncSportAndStatusButtons();
          }
          renderAll();
        });
      }
      return;
    }

    const grouped = new Map();
    for (const m of filtered) {
      if (!grouped.has(m.leagueId)) grouped.set(m.leagueId, []);
      grouped.get(m.leagueId).push(m);
    }

    const html = [];
    for (const league of LEAGUES) {
      const list = grouped.get(league.id);
      if (!list || list.length === 0) continue;
      html.push(`
        <div class="league-group">
          <div class="league-group-header">
            <div class="league-group-title">
              <span class="league-dot" style="background: ${escapeHtml(league.accent)};"></span>
              <span>${escapeHtml(league.name)} · ${escapeHtml(league.fullName)}</span>
            </div>
            <span class="league-group-meta">${list.length} 场</span>
          </div>
          <div class="match-list">
            ${list.map((m) => renderMatchCard(m)).join("")}
          </div>
        </div>
      `);
    }

    els.matchesContainer.innerHTML = html.join("");
    attachLogoFallbacks(els.matchesContainer);
    els.matchesContainer.querySelectorAll(".match-card").forEach((card) => {
      card.addEventListener("click", () => {
        const matchId = card.dataset.matchId;
        const match = filtered.find((item) => item.id === matchId);
        if (match) openMatchModal(match);
      });
    });
  }

  function renderMatchCard(m) {
    const isLive = m.status === "live";
    const statusClass = isLive ? "status-live" : m.status === "final" ? "status-final" : "status-upcoming";
    const homeZh = getTeamDisplayName(m.home.name);
    const awayZh = getTeamDisplayName(m.away.name);
    const homeSub = homeZh !== m.home.name ? m.home.name : m.home.record || m.home.abbr;
    const awaySub = awayZh !== m.away.name ? m.away.name : m.away.record || m.away.abbr;

    const homeRowCls = m.status === "final" ? (m.home.winner ? "is-winner" : m.away.winner ? "is-loser" : "") : "";
    const awayRowCls = m.status === "final" ? (m.away.winner ? "is-winner" : m.home.winner ? "is-loser" : "") : "";

    return `
      <button type="button" class="match-card ${isLive ? "is-live" : ""}" data-match-id="${escapeHtml(m.id)}">
        <div class="match-card-top">
          <span class="match-time">${escapeHtml(formatMatchTime(m.startTime))}</span>
          <span class="match-status-badge ${statusClass}">
            ${isLive ? '<span class="pulse-dot"></span>' : ""}
            <span>${escapeHtml(m.statusText)}</span>
          </span>
        </div>
        <div class="match-teams">
          <div class="team-row ${homeRowCls}">
            <div class="team-identity">
              ${renderLogoHtml(m.home.logo, m.home.abbr, homeZh)}
              <div class="team-name-wrap">
                <span class="team-name">${escapeHtml(homeZh)}</span>
                <span class="team-sub">${escapeHtml(homeSub)}${m.home.record && homeZh !== m.home.name ? ` · ${escapeHtml(m.home.record)}` : ""}</span>
              </div>
            </div>
            <span class="team-score">${escapeHtml(m.home.score)}</span>
          </div>
          <div class="team-row ${awayRowCls}">
            <div class="team-identity">
              ${renderLogoHtml(m.away.logo, m.away.abbr, awayZh)}
              <div class="team-name-wrap">
                <span class="team-name">${escapeHtml(awayZh)}</span>
                <span class="team-sub">${escapeHtml(awaySub)}${m.away.record && awayZh !== m.away.name ? ` · ${escapeHtml(m.away.record)}` : ""}</span>
              </div>
            </div>
            <span class="team-score">${escapeHtml(m.away.score)}</span>
          </div>
        </div>
        <div class="match-card-footer">
          <span class="match-venue">${escapeHtml(m.venue || "待定场馆")}</span>
          <span class="match-detail-hint">详情 ›</span>
        </div>
      </button>
    `;
  }

  function populateStandingsSelect() {
    els.standingsLeagueSelect.innerHTML = LEAGUES.map(
      (l) => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}（${escapeHtml(l.sport === "soccer" ? "足球" : "篮球")}）</option>`
    ).join("");
    els.standingsLeagueSelect.value = state.standingsLeagueId;
  }

  function renderFormChips(form) {
    if (!form) return "-";
    return `<span class="form-chips">${String(form)
      .slice(-5)
      .split("")
      .map((ch) => `<span class="form-chip form-${escapeHtml(ch)}">${escapeHtml(ch)}</span>`)
      .join("")}</span>`;
  }

  function getRowZoneClass(league, rank, total) {
    if (league.id === "nba" || league.id === "euroleague") {
      if (rank <= 6) return "zone-top";
      if (rank <= 10) return "zone-mid";
      return "";
    }
    if (league.id === "wnba") {
      return rank <= 8 ? "zone-top" : "";
    }
    if (league.id === "cba") {
      if (rank <= 4) return "zone-top";
      if (rank <= 12) return "zone-mid";
      return "";
    }
    if (league.id === "ncaa") {
      return rank <= 4 ? "zone-top" : "";
    }
    if (league.id === "uefa.champions" || league.id === "uefa.europa") {
      if (rank <= 8) return "zone-top";
      if (rank <= 24) return "zone-mid";
      return "";
    }
    if (league.id === "chn.1") {
      if (rank <= 2) return "zone-top";
      if (total >= 12 && rank > total - 2) return "zone-low";
      return "";
    }
    if (league.id === "ksa.1") {
      if (rank <= 3) return "zone-top";
      if (total >= 12 && rank > total - 3) return "zone-low";
      return "";
    }
    if (league.id === "usa.1") {
      if (rank <= 7) return "zone-top";
      if (rank <= 9) return "zone-mid";
      return "";
    }
    if (league.id === "eng.2") {
      if (rank <= 2) return "zone-top";
      if (rank <= 6) return "zone-mid";
      if (total >= 18 && rank > total - 3) return "zone-low";
      return "";
    }
    if (league.id === "fra.1") {
      if (rank <= 3) return "zone-top";
      if (rank === 4) return "zone-mid";
      if (total >= 15 && rank > total - 2) return "zone-low";
      return "";
    }
    if (league.id === "ger.1") {
      if (rank <= 4) return "zone-top";
      if (rank === 5) return "zone-mid";
      if (total >= 15 && rank > total - 2) return "zone-low";
      return "";
    }
    // EPL / La Liga / Serie A
    if (rank <= 4) return "zone-top";
    if (rank === 5) return "zone-mid";
    if (total >= 15 && rank > total - 3) return "zone-low";
    return "";
  }

  function renderStandings() {
    const league = getLeagueById(state.standingsLeagueId);
    const groups = state.data.leagues?.[league.id]?.standings || [];
    els.standingsZoneLegend.textContent = league.zoneNote || "";

    if (groups.length > 1) {
      if (state.standingsGroupIdx >= groups.length) state.standingsGroupIdx = 0;
      els.standingsGroupTabs.classList.remove("hidden");
      els.standingsGroupTabs.innerHTML = groups
        .map(
          (g, idx) =>
            `<button type="button" class="group-tab ${idx === state.standingsGroupIdx ? "active" : ""}" data-group-idx="${idx}">${escapeHtml(g.groupName)}</button>`
        )
        .join("");
      els.standingsGroupTabs.querySelectorAll(".group-tab").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.standingsGroupIdx = Number(btn.dataset.groupIdx);
          renderStandings();
        });
      });
    } else {
      state.standingsGroupIdx = 0;
      els.standingsGroupTabs.classList.add("hidden");
      els.standingsGroupTabs.innerHTML = "";
    }

    const activeGroup = groups[state.standingsGroupIdx];
    if (!activeGroup || !Array.isArray(activeGroup.entries) || activeGroup.entries.length === 0) {
      els.standingsTableWrap.innerHTML = `<div class="empty-state"><p>暂无该联赛积分榜数据</p></div>`;
      return;
    }

    const entries = activeGroup.entries;
    if (league.sport === "soccer") {
      const hasForm = entries.some((e) => e.form);
      els.standingsTableWrap.innerHTML = `
        <table class="standings-table">
          <thead>
            <tr>
              <th class="col-rank">#</th>
              <th class="col-team">球队</th>
              <th>赛</th>
              <th>胜/平/负</th>
              <th>净胜</th>
              <th>积分</th>
              ${hasForm ? "<th>近况</th>" : ""}
            </tr>
          </thead>
          <tbody>
            ${entries
              .map((e) => {
                const zh = getTeamDisplayName(e.name);
                const zone = getRowZoneClass(league, e.rank, entries.length);
                return `
                  <tr class="${zone}" data-team-query="${escapeHtml(zh)}">
                    <td class="col-rank">${escapeHtml(e.rank)}</td>
                    <td class="col-team">
                      <div class="table-team-cell">
                        ${renderLogoHtml(e.logo, e.abbr, zh)}
                        <span class="table-team-name" title="${escapeHtml(e.name)}">${escapeHtml(zh)}</span>
                      </div>
                    </td>
                    <td>${escapeHtml(e.played)}</td>
                    <td>${escapeHtml(e.wins)}/${escapeHtml(e.draws)}/${escapeHtml(e.losses)}</td>
                    <td>${escapeHtml(e.gd)}</td>
                    <td class="col-pts">${escapeHtml(e.points)}</td>
                    ${hasForm ? `<td>${renderFormChips(e.form)}</td>` : ""}
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      `;
    } else {
      els.standingsTableWrap.innerHTML = `
        <table class="standings-table">
          <thead>
            <tr>
              <th class="col-rank">#</th>
              <th class="col-team">球队</th>
              <th>胜-负</th>
              <th>胜率</th>
              <th>胜差</th>
              <th>连胜/负</th>
              <th>分差</th>
            </tr>
          </thead>
          <tbody>
            ${entries
              .map((e) => {
                const zh = getTeamDisplayName(e.name);
                const zone = getRowZoneClass(league, e.rank, entries.length);
                return `
                  <tr class="${zone}" data-team-query="${escapeHtml(zh)}">
                    <td class="col-rank">${escapeHtml(e.rank)}</td>
                    <td class="col-team">
                      <div class="table-team-cell">
                        ${renderLogoHtml(e.logo, e.abbr, zh)}
                        <span class="table-team-name" title="${escapeHtml(e.name)}">${escapeHtml(zh)}</span>
                      </div>
                    </td>
                    <td class="col-pts">${escapeHtml(e.wins)}-${escapeHtml(e.losses)}</td>
                    <td>${escapeHtml(e.pct)}</td>
                    <td>${escapeHtml(e.gb)}</td>
                    <td>${escapeHtml(e.streak)}</td>
                    <td>${escapeHtml(e.diff)}</td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      `;
    }

    attachLogoFallbacks(els.standingsTableWrap);
    els.standingsTableWrap.querySelectorAll("tbody tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const query = tr.dataset.teamQuery || "";
        state.search = query;
        els.searchInput.value = query;
        els.clearSearchBtn.classList.toggle("hidden", !query);
        state.dateFilter = "";
        els.datePicker.value = "";
        els.allDatesBtn.classList.add("active");
        renderAll();
      });
    });
  }

  function openMatchModal(match) {
    const league = getLeagueById(match.leagueId);
    const homeZh = getTeamDisplayName(match.home.name);
    const awayZh = getTeamDisplayName(match.away.name);
    const statusClass = match.status === "live" ? "status-live" : match.status === "final" ? "status-final" : "status-upcoming";

    els.modalLeagueBadge.textContent = `${league.name} · ${league.fullName}`;
    els.modalTitle.textContent = `${homeZh} vs ${awayZh}`;

    const hasLinescores =
      (Array.isArray(match.home.linescores) && match.home.linescores.length > 0) ||
      (Array.isArray(match.away.linescores) && match.away.linescores.length > 0);

    let linescoreHtml = "";
    if (hasLinescores) {
      const cols = Math.max(match.home.linescores.length, match.away.linescores.length);
      const labels = Array.from({ length: cols }, (_, i) =>
        match.sport === "soccer" ? (i === 0 ? "上半场" : i === 1 ? "下半场" : `加时${i - 1}`) : i < 4 ? `第${i + 1}节` : `OT${i - 3}`
      );
      linescoreHtml = `
        <table class="modal-linescore-table">
          <thead>
            <tr>
              <th>球队</th>
              ${labels.map((lb) => `<th>${escapeHtml(lb)}</th>`).join("")}
              <th>总分</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>${escapeHtml(homeZh)}</td>
              ${labels.map((_, i) => `<td>${escapeHtml(match.home.linescores[i] ?? "-")}</td>`).join("")}
              <td><strong>${escapeHtml(match.home.score)}</strong></td>
            </tr>
            <tr>
              <td>${escapeHtml(awayZh)}</td>
              ${labels.map((_, i) => `<td>${escapeHtml(match.away.linescores[i] ?? "-")}</td>`).join("")}
              <td><strong>${escapeHtml(match.away.score)}</strong></td>
            </tr>
          </tbody>
        </table>
      `;
    }

    els.modalBody.innerHTML = `
      <div class="modal-scoreboard">
        <div class="modal-team">
          ${renderLogoHtml(match.home.logo, match.home.abbr, homeZh)}
          <span class="modal-team-name">${escapeHtml(homeZh)}</span>
          <span class="modal-team-sub">主队${match.home.record ? ` · ${escapeHtml(match.home.record)}` : ""}</span>
        </div>
        <div class="modal-score-center">
          <span class="match-status-badge ${statusClass}">
            ${match.status === "live" ? '<span class="pulse-dot"></span>' : ""}
            <span>${escapeHtml(match.statusText)}</span>
          </span>
          <span class="modal-score-numbers">${escapeHtml(match.home.score)} : ${escapeHtml(match.away.score)}</span>
        </div>
        <div class="modal-team">
          ${renderLogoHtml(match.away.logo, match.away.abbr, awayZh)}
          <span class="modal-team-name">${escapeHtml(awayZh)}</span>
          <span class="modal-team-sub">客队${match.away.record ? ` · ${escapeHtml(match.away.record)}` : ""}</span>
        </div>
      </div>
      ${linescoreHtml}
      <div class="modal-meta-list">
        <div class="modal-meta-item">
          <span class="modal-meta-label">本地开赛时间</span>
          <span class="modal-meta-value tabular">${escapeHtml(formatFullLocalTime(match.startTime))}</span>
        </div>
        <div class="modal-meta-item">
          <span class="modal-meta-label">UTC 时间</span>
          <span class="modal-meta-value tabular">${escapeHtml(formatUtcTime(match.startTime))}</span>
        </div>
        <div class="modal-meta-item">
          <span class="modal-meta-label">比赛场地</span>
          <span class="modal-meta-value">${escapeHtml(match.venue || "待定场馆")}</span>
        </div>
        <div class="modal-meta-item">
          <span class="modal-meta-label">赛事类型</span>
          <span class="modal-meta-value">${match.sport === "soccer" ? "⚽ 足球" : "🏀 篮球"} · ${escapeHtml(league.name)}</span>
        </div>
      </div>
    `;

    attachLogoFallbacks(els.modalBody);
    els.matchModal.classList.remove("hidden");
  }

  function closeMatchModal() {
    els.matchModal.classList.add("hidden");
  }

  function syncSportAndStatusButtons() {
    document.querySelectorAll(".sport-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.sport === state.sport);
    });
    document.querySelectorAll(".filter-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.status === state.status);
    });
  }

  function shiftDate(baseDateStr, deltaDays) {
    const base = baseDateStr ? new Date(`${baseDateStr}T00:00:00`) : new Date();
    base.setDate(base.getDate() + deltaDays);
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, "0");
    const d = String(base.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function applyDateFilter(dateStr) {
    state.dateFilter = dateStr;
    els.datePicker.value = dateStr;
    els.allDatesBtn.classList.toggle("active", !dateStr);
    renderAll();
    if (dateStr && state.lastLiveOk) {
      fetchLiveForLeagues(dateStr).then(() => renderAll());
    }
  }

  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (_) {
      // ignore storage errors
    }
  }

  function restartAutoRefresh() {
    if (state.refreshTimer) clearInterval(state.refreshTimer);
    if (!state.autoRefresh) return;
    state.refreshTimer = setInterval(() => {
      loadAllData(true);
    }, 60000);
  }

  function renderAll() {
    updateStatusBar();
    renderLeagueTabs();
    const filtered = getFilteredMatches();
    renderKpis(filtered);
    renderMatches(filtered);
    renderStandings();
  }

  function bindEvents() {
    document.querySelectorAll(".sport-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sport = btn.dataset.sport;
        state.leagueId = "all";
        if (state.sport === "soccer" && getLeagueById(state.standingsLeagueId).sport !== "soccer") {
          state.standingsLeagueId = "eng.1";
          els.standingsLeagueSelect.value = "eng.1";
        } else if (state.sport === "basketball" && getLeagueById(state.standingsLeagueId).sport !== "basketball") {
          state.standingsLeagueId = "nba";
          els.standingsLeagueSelect.value = "nba";
        }
        syncSportAndStatusButtons();
        renderAll();
      });
    });

    document.querySelectorAll(".filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.status = btn.dataset.status;
        syncSportAndStatusButtons();
        renderAll();
      });
    });

    els.searchInput.addEventListener("input", () => {
      state.search = els.searchInput.value;
      els.clearSearchBtn.classList.toggle("hidden", !state.search);
      renderAll();
    });

    els.clearSearchBtn.addEventListener("click", () => {
      state.search = "";
      els.searchInput.value = "";
      els.clearSearchBtn.classList.add("hidden");
      renderAll();
    });

    els.standingsLeagueSelect.addEventListener("change", () => {
      state.standingsLeagueId = els.standingsLeagueSelect.value;
      state.standingsGroupIdx = 0;
      renderStandings();
    });

    els.datePicker.addEventListener("change", () => applyDateFilter(els.datePicker.value));
    els.prevDayBtn.addEventListener("click", () => applyDateFilter(shiftDate(state.dateFilter, -1)));
    els.nextDayBtn.addEventListener("click", () => applyDateFilter(shiftDate(state.dateFilter, 1)));
    els.todayBtn.addEventListener("click", () => applyDateFilter(toLocalDateStr(new Date().toISOString())));
    els.allDatesBtn.addEventListener("click", () => applyDateFilter(""));

    els.refreshBtn.addEventListener("click", () => loadAllData(true));

    els.autoRefreshToggle.addEventListener("change", () => {
      state.autoRefresh = els.autoRefreshToggle.checked;
      restartAutoRefresh();
    });

    els.themeToggle.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") || "dark";
      applyTheme(current === "dark" ? "light" : "dark");
    });

    els.modalCloseBtn.addEventListener("click", closeMatchModal);
    els.matchModal.addEventListener("click", (e) => {
      if (e.target === els.matchModal) closeMatchModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !els.matchModal.classList.contains("hidden")) {
        closeMatchModal();
      }
    });
  }

  function init() {
    let savedTheme = "dark";
    try {
      savedTheme = localStorage.getItem(THEME_KEY) || "dark";
    } catch (_) {
      // ignore
    }
    applyTheme(savedTheme);

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "本地时区";
    els.timezoneNote.textContent = `时间已自动转换为本地时区（${tz}）`;

    populateStandingsSelect();
    bindEvents();
    renderAll();
    restartAutoRefresh();
    loadAllData(false);
  }

  init();
})();
