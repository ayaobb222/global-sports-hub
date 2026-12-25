(function () {
  const { LEAGUES, getTeamDisplayName, getLeagueById, getMatchBroadcasts } = window.SPORTS_CONFIG;
  const getPlayerZh = (name) => (window.PLAYER_ZH ? window.PLAYER_ZH.getPlayerDisplayName(name) : (name || "未知球员"));
  const ESPN_SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports";
  const ESPN_V3_BASE = "https://site.api.espn.com/apis/site/v3/sports";
  const ESPN_STANDINGS_BASE = "https://site.api.espn.com/apis/v2/sports";
  const SCORES365_BASE = "https://webws.365scores.com/web";
  const THEME_KEY = "gsh-theme";

  const STAT_LABEL_ZH = {
    "possessionPct": "控球率",
    "totalShots": "总射门",
    "shotsOnTarget": "射正",
    "wonCorners": "角球",
    "foulsCommitted": "犯规",
    "yellowCards": "黄牌",
    "redCards": "红牌",
    "offsides": "越位",
    "saves": "扑救",
    "accuratePasses": "精准传球",
    "passPct": "传球成功率",
    "fieldGoalsMade-fieldGoalsAttempted": "投篮",
    "fieldGoalPct": "投篮命中率",
    "threePointFieldGoalsMade-threePointFieldGoalsAttempted": "三分球",
    "threePointFieldGoalPct": "三分命中率",
    "freeThrowsMade-freeThrowsAttempted": "罚球",
    "freeThrowPct": "罚球命中率",
    "totalRebounds": "总篮板",
    "offensiveRebounds": "前场篮板",
    "defensiveRebounds": "后场篮板",
    "assists": "助攻",
    "steals": "抢断",
    "blocks": "盖帽",
    "totalTurnovers": "失误",
    "turnovers": "失误",
    "fouls": "犯规",
    "pointsInPaint": "内线得分",
    "fastBreakPoints": "快攻得分"
  };

  const state = {
    data: cloneData(window.FALLBACK_SPORTS_DATA || { updatedAt: new Date().toISOString(), source: "snapshot", leagues: {} }),
    dataSource: "snapshot",
    sport: "all",
    leagueId: "all",
    status: "all",
    search: "",
    dateFilter: "",
    sideMode: "standings", // "standings" | "players" | "teams"
    standingsLeagueId: "eng.1",
    standingsGroupIdx: 0,
    playerStatIdx: 0,
    teamStatKey: "",
    activeMatch: null,
    activeModalTab: "overview",
    matchDetailCache: {},
    leadersCache: {},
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
    sideModeTabs: document.getElementById("sideModeTabs"),
    standingsView: document.getElementById("standingsView"),
    standingsGroupTabs: document.getElementById("standingsGroupTabs"),
    standingsZoneLegend: document.getElementById("standingsZoneLegend"),
    standingsTableWrap: document.getElementById("standingsTableWrap"),
    playersView: document.getElementById("playersView"),
    playerStatTabs: document.getElementById("playerStatTabs"),
    playersTableWrap: document.getElementById("playersTableWrap"),
    teamsView: document.getElementById("teamsView"),
    teamStatTabs: document.getElementById("teamStatTabs"),
    teamsTableWrap: document.getElementById("teamsTableWrap"),
    timezoneNote: document.getElementById("timezoneNote"),
    matchModal: document.getElementById("matchModal"),
    modalLeagueBadge: document.getElementById("modalLeagueBadge"),
    modalTitle: document.getElementById("modalTitle"),
    modalCloseBtn: document.getElementById("modalCloseBtn"),
    modalTabs: document.getElementById("modalTabs"),
    modalBody: document.getElementById("modalBody"),
    teamModal: document.getElementById("teamModal"),
    teamModalBadge: document.getElementById("teamModalBadge"),
    teamModalTitle: document.getElementById("teamModalTitle"),
    teamModalCloseBtn: document.getElementById("teamModalCloseBtn"),
    teamModalBody: document.getElementById("teamModalBody")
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

  async function fetchWithTimeout(url, ms = 6000) {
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
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function toEspnDateParam(dateStr) {
    return String(dateStr || "").replace(/-/g, "");
  }

  function formatMatchTime(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "待定";
    return d.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function formatFullLocalTime(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "时间待定";
    return d.toLocaleString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  }

  function formatUtcTime(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }

  function formatUpdatedAt(isoStr) {
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return "刚刚";
    return d.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  }

  function getMonogram(abbr, name) {
    return (abbr || name || "?").trim().slice(0, 3).toUpperCase();
  }

  function renderLogoHtml(logo, abbr, name) {
    const mono = escapeHtml(getMonogram(abbr, name));
    if (!logo) return `<span class="team-monogram" aria-hidden="true">${mono}</span>`;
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
      text = text.replace(/\bQ([1-4])\b/gi, "第$1节");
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
        return {
          id: String(t.id || side.id || ""),
          name: t.displayName || t.shortDisplayName || t.name || "Unknown",
          abbr: t.abbreviation || "",
          logo: t.logo || t.logos?.[0]?.href || "",
          score: status === "upcoming" ? "-" : String(side.score ?? "0"),
          record: side.records?.[0]?.summary || "",
          winner: Boolean(side.winner),
          linescores: ls
        };
      };
      const broadcasts = [];
      for (const b of comp.broadcasts || []) {
        for (const n of b.names || []) {
          if (n && !broadcasts.includes(n)) broadcasts.push(n);
        }
      }
      return {
        id: `${league.id}-${ev.id || Math.random().toString(36).slice(2)}`,
        leagueId: league.id,
        sport: league.sport,
        startTime: comp.date || ev.date || new Date().toISOString(),
        status,
        statusText: translateStatusText(status, rawStatusText, league.sport),
        venue: comp.venue?.fullName || "",
        broadcasts,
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
    return raw || `${league.name}积分榜`;
  }

  function normalizeEspnStandings(raw, league) {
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
            diff: Number.isFinite(diffNum) && diffNum > 0 && !diffRaw.startsWith("+") ? `+${diffRaw}` : diffRaw
          };
        });
        if (league.sport === "soccer") {
          entries.sort((a, b) => b.points - a.points || Number(b.gd) - Number(a.gd) || b.gf - a.gf);
          entries.forEach((e, i) => (e.rank = i + 1));
        } else {
          entries.sort((a, b) => a.rank - b.rank || Number(b.pct) - Number(a.pct));
        }
        return { groupName: translateGroupName(grp.name, league), entries };
      })
      .filter((g) => g.entries.length > 0);
  }

  function format365Date(dateObj) {
    return `${String(dateObj.getDate()).padStart(2, "0")}/${String(dateObj.getMonth() + 1).padStart(2, "0")}/${dateObj.getFullYear()}`;
  }

  function to365DateRange(dateStr = "") {
    if (dateStr) {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const f = `${parts[2]}/${parts[1]}/${parts[0]}`;
        return { start: f, end: f };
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
    return `https://imagecache.365scores.com/image/upload/f_png,w_64,h_64,c_limit,q_auto:eco,dpr_2,d_Competitors:default1.png/v${comp.imageVersion || 1}/Competitors/${comp.id}`;
  }

  function normalize365Games(raw, league) {
    const games = Array.isArray(raw?.games) ? raw.games : [];
    const out = [];
    for (const game of games) {
      if (!game || !game.id) continue;
      const sg = Number(game.statusGroup);
      const status = sg === 3 ? "live" : sg === 4 ? "final" : "upcoming";
      const hc = game.homeCompetitor || {};
      const ac = game.awayCompetitor || {};
      const hRaw = Number(hc.score);
      const aRaw = Number(ac.score);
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
      const base = String(game.shortStatusText || game.statusText || "").trim();
      const clock = String(game.gameTimeDisplay || "").trim();
      const combined = clock && !base.includes(clock) ? `${base} ${clock}`.trim() : base;
      out.push({
        id: `${league.id}-${game.id}`,
        leagueId: league.id,
        sport: league.sport,
        startTime: game.startTime || new Date().toISOString(),
        status,
        statusText: status === "live" ? translateStatusText("live", combined, league.sport) : status === "final" ? "已完赛" : "未开始",
        venue: game.venue?.name || "",
        home: mapSide(hc, hScore, status === "final" && Number.isFinite(hNum) && Number.isFinite(aNum) && hNum > aNum),
        away: mapSide(ac, aScore, status === "final" && Number.isFinite(hNum) && Number.isFinite(aNum) && aNum > hNum)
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

  function getRollingDateParams(daysBack = 0, daysForward = 1) {
    const out = [];
    const now = new Date();
    for (let offset = -daysBack; offset <= daysForward; offset += 1) {
      const d = new Date(now);
      d.setDate(now.getDate() + offset);
      out.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`);
    }
    return out;
  }

  async function fetchLiveForLeagues(dateStr = "") {
    let anySuccess = false;
    const rollingDates = dateStr ? [toEspnDateParam(dateStr)] : getRollingDateParams(0, 1);

    // Run in gentle batches of 8 so 33 leagues don't overwhelm browser sockets
    for (let i = 0; i < LEAGUES.length; i += 8) {
      const batch = LEAGUES.slice(i, i + 8);
      await Promise.allSettled(
        batch.map(async (league) => {
          if (!state.data.leagues[league.id]) {
            state.data.leagues[league.id] = { matches: [], standings: [] };
          }
          if (league.provider === "365scores" && league.scores365Id) {
            const range = to365DateRange(dateStr);
            const gUrl = `${SCORES365_BASE}/games/allscores/?appTypeId=5&langId=1&timezoneName=Asia/Shanghai&competitions=${league.scores365Id}&startDate=${range.start}&endDate=${range.end}`;
            const stUrl = `${SCORES365_BASE}/standings/?appTypeId=5&langId=1&competitions=${league.scores365Id}`;
            const [gRes, stRes] = await Promise.allSettled([
              fetchWithTimeout(gUrl, 6000),
              dateStr ? Promise.resolve(null) : fetchWithTimeout(stUrl, 6000)
            ]);
            if (gRes.status === "fulfilled" && gRes.value) {
              const matches = normalize365Games(gRes.value, league);
              if (matches.length > 0) {
                const map = new Map((state.data.leagues[league.id].matches || []).map((m) => [m.id, m]));
                matches.forEach((m) => map.set(m.id, m));
                state.data.leagues[league.id].matches = Array.from(map.values());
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
          const sbResults = await Promise.allSettled(sbUrls.map((u) => fetchWithTimeout(u, 5500)));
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
        })
      );
    }

    if (anySuccess) {
      state.data.updatedAt = new Date().toISOString();
      state.dataSource = "live";
      state.lastLiveOk = true;
    }
    return anySuccess;
  }

  async function loadSnapshotFile() {
    if (window.location.protocol === "file:") return false;
    try {
      const json = await fetchWithTimeout("./data/sports-data.json", 6000);
      if (json && json.leagues && Object.keys(json.leagues).length > 0) {
        state.data = json;
        state.dataSource = json.source === "live" ? "cloud" : "snapshot";
        return true;
      }
    } catch (_) {
      // keep fallback
    }
    return false;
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

  function getAllMatches() {
    const out = [];
    for (const league of LEAGUES) {
      const bucket = state.data.leagues?.[league.id];
      if (!bucket || !Array.isArray(bucket.matches)) continue;
      for (const m of bucket.matches) out.push({ ...m, leagueId: league.id, sport: league.sport });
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
          const bc = getMatchBroadcasts(m, league);
          const bcNames = [...bc.domestic.map((d) => d.label), ...bc.intl];
          const hay = [m.home.name, getTeamDisplayName(m.home.name), m.home.abbr, m.away.name, getTeamDisplayName(m.away.name), m.away.abbr, m.venue, league.name, league.fullName, ...bcNames].join(" ").toLowerCase();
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
    const c = { total: matches.length, live: 0, upcoming: 0, final: 0 };
    for (const m of matches) c[m.status] = (c[m.status] || 0) + 1;
    els.kpiTotal.textContent = String(c.total);
    els.kpiLive.textContent = String(c.live);
    els.kpiUpcoming.textContent = String(c.upcoming);
    els.kpiFinal.textContent = String(c.final);
  }

  function renderLeagueTabs() {
    const allMatches = getAllMatches();
    const visibleLeagues = LEAGUES.filter((l) => state.sport === "all" || l.sport === state.sport);
    const totalCount = allMatches.filter((m) => state.sport === "all" || m.sport === state.sport).length;

    const tabsHtml = [
      `<button type="button" class="league-tab ${state.leagueId === "all" ? "active" : ""}" data-league="all" style="--league-accent: var(--info);">
        <span class="league-dot"></span><span>全部热门</span><span class="league-count">${totalCount}</span>
      </button>`
    ];
    for (const league of visibleLeagues) {
      const count = allMatches.filter((m) => m.leagueId === league.id).length;
      tabsHtml.push(
        `<button type="button" class="league-tab ${state.leagueId === league.id ? "active" : ""}" data-league="${escapeHtml(league.id)}" style="--league-accent: ${escapeHtml(league.accent)};">
          <span class="league-dot"></span><span>${escapeHtml(league.name)}</span><span class="league-count">${count}</span>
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
          state.playerStatIdx = 0;
          state.teamStatKey = "";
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
          <div class="match-list">${list.map((m) => renderMatchCard(m)).join("")}</div>
        </div>
      `);
    }
    els.matchesContainer.innerHTML = html.join("");
    attachLogoFallbacks(els.matchesContainer);
    els.matchesContainer.querySelectorAll(".match-card").forEach((card) => {
      card.addEventListener("click", () => {
        const match = filtered.find((item) => item.id === card.dataset.matchId);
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

    const league = getLeagueById(m.leagueId);
    const bc = getMatchBroadcasts(m, league);
    const bcPillsHtml = [
      ...bc.domestic.slice(0, 3).map((p) => `<span class="bc-pill ${escapeHtml(p.cls)}">${p.label === "CCTV5" || p.label === "CCTV5+" ? "📺 " : ""}${escapeHtml(p.label)}</span>`),
      ...bc.intl.slice(0, 1).map((ch) => `<span class="bc-pill bc-intl">${escapeHtml(ch)}</span>`)
    ].join("");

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
        ${bcPillsHtml ? `<div class="match-broadcasts">${bcPillsHtml}</div>` : ""}
        <div class="match-card-footer">
          <span class="match-venue">${escapeHtml(m.venue || "待定场馆")}</span>
          <span class="match-detail-hint">球队/球员统计 ›</span>
        </div>
      </button>
    `;
  }

  function populateStandingsSelect() {
    els.standingsLeagueSelect.innerHTML = LEAGUES.map(
      (l) => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}（${escapeHtml(l.sport === "soccer" ? "足" : "篮")}）</option>`
    ).join("");
    els.standingsLeagueSelect.value = state.standingsLeagueId;
  }

  function getRowZoneClass(league, rank, total) {
    if (["nba", "euroleague"].includes(league.id)) return rank <= 6 ? "zone-top" : rank <= 10 ? "zone-mid" : "";
    if (["acb", "legaa", "lnb", "vtb"].includes(league.id)) return rank <= 8 ? "zone-top" : (total >= 14 && rank > total - 2 ? "zone-low" : "");
    if (league.id === "nbl") return rank <= 6 ? "zone-top" : "";
    if (league.id === "wnba") return rank <= 8 ? "zone-top" : "";
    if (league.id === "cba") return rank <= 4 ? "zone-top" : rank <= 12 ? "zone-mid" : "";
    if (league.id === "ncaa") return rank <= 4 ? "zone-top" : "";
    if (["uefa.champions", "uefa.europa", "uefa.europa.conf"].includes(league.id)) return rank <= 8 ? "zone-top" : rank <= 24 ? "zone-mid" : "";
    if (league.id === "afc.champions") return rank <= 8 ? "zone-top" : "";
    if (league.id === "chn.1") return rank <= 2 ? "zone-top" : (total >= 12 && rank > total - 2 ? "zone-low" : "");
    if (league.id === "jpn.1") return rank <= 3 ? "zone-top" : (total >= 14 && rank > total - 3 ? "zone-low" : "");
    if (league.id === "ksa.1") return rank <= 3 ? "zone-top" : (total >= 12 && rank > total - 3 ? "zone-low" : "");
    if (league.id === "aus.1") return rank <= 6 ? "zone-top" : "";
    if (["por.1", "ned.1"].includes(league.id)) return rank <= 2 ? "zone-top" : rank <= 4 ? "zone-mid" : (total >= 14 && rank > total - 2 ? "zone-low" : "");
    if (league.id === "tur.1") return rank <= 2 ? "zone-top" : rank <= 4 ? "zone-mid" : (total >= 14 && rank > total - 4 ? "zone-low" : "");
    if (["bel.1", "sco.1"].includes(league.id)) return rank <= 2 ? "zone-top" : rank <= 6 ? "zone-mid" : "";
    if (league.id === "bra.1") return rank <= 4 ? "zone-top" : (total >= 16 && rank > total - 4 ? "zone-low" : "");
    if (league.id === "mex.1") return rank <= 6 ? "zone-top" : rank <= 10 ? "zone-mid" : "";
    if (league.id === "usa.1") return rank <= 7 ? "zone-top" : rank <= 9 ? "zone-mid" : "";
    if (league.id === "eng.2") return rank <= 2 ? "zone-top" : rank <= 6 ? "zone-mid" : (total >= 18 && rank > total - 3 ? "zone-low" : "");
    if (["fra.1", "ger.1"].includes(league.id)) return rank <= (league.id === "fra.1" ? 3 : 4) ? "zone-top" : rank === (league.id === "fra.1" ? 4 : 5) ? "zone-mid" : (total >= 15 && rank > total - 2 ? "zone-low" : "");
    if (rank <= 4) return "zone-top";
    if (rank === 5) return "zone-mid";
    if (total >= 15 && rank > total - 3) return "zone-low";
    return "";
  }

  function renderFormChips(form) {
    if (!form) return "-";
    return `<span class="form-chips">${String(form).slice(-5).split("").map((ch) => `<span class="form-chip form-${escapeHtml(ch)}">${escapeHtml(ch)}</span>`).join("")}</span>`;
  }

  function renderSidePanel() {
    els.standingsView.classList.toggle("hidden", state.sideMode !== "standings");
    els.playersView.classList.toggle("hidden", state.sideMode !== "players");
    els.teamsView.classList.toggle("hidden", state.sideMode !== "teams");
    els.sideModeTabs.querySelectorAll(".side-mode-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === state.sideMode);
    });

    if (state.sideMode === "standings") renderStandings();
    else if (state.sideMode === "players") renderPlayersPanel();
    else renderTeamsPanel();
  }

  function renderStandings() {
    const league = getLeagueById(state.standingsLeagueId);
    const groups = state.data.leagues?.[league.id]?.standings || [];
    els.standingsZoneLegend.textContent = league.zoneNote || "";

    if (groups.length > 1) {
      if (state.standingsGroupIdx >= groups.length) state.standingsGroupIdx = 0;
      els.standingsGroupTabs.classList.remove("hidden");
      els.standingsGroupTabs.innerHTML = groups.map(
        (g, idx) => `<button type="button" class="group-tab ${idx === state.standingsGroupIdx ? "active" : ""}" data-group-idx="${idx}">${escapeHtml(g.groupName)}</button>`
      ).join("");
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
          <thead><tr><th class="col-rank">#</th><th class="col-team">球队</th><th>赛</th><th>胜/平/负</th><th>净胜</th><th>积分</th>${hasForm ? "<th>近况</th>" : ""}</tr></thead>
          <tbody>
            ${entries.map((e, i) => {
              const zh = getTeamDisplayName(e.name);
              return `<tr class="${getRowZoneClass(league, e.rank, entries.length)}" data-entry-idx="${i}">
                <td class="col-rank">${escapeHtml(e.rank)}</td>
                <td class="col-team"><div class="table-team-cell">${renderLogoHtml(e.logo, e.abbr, zh)}<span class="table-team-name" title="${escapeHtml(e.name)}">${escapeHtml(zh)}</span></div></td>
                <td>${escapeHtml(e.played)}</td>
                <td>${escapeHtml(e.wins)}/${escapeHtml(e.draws)}/${escapeHtml(e.losses)}</td>
                <td>${escapeHtml(e.gd)}</td>
                <td class="col-pts">${escapeHtml(e.points)}</td>
                ${hasForm ? `<td>${renderFormChips(e.form)}</td>` : ""}
              </tr>`;
            }).join("")}
          </tbody>
        </table>`;
    } else {
      els.standingsTableWrap.innerHTML = `
        <table class="standings-table">
          <thead><tr><th class="col-rank">#</th><th class="col-team">球队</th><th>胜-负</th><th>胜率</th><th>胜差</th><th>连胜/负</th><th>分差</th></tr></thead>
          <tbody>
            ${entries.map((e, i) => {
              const zh = getTeamDisplayName(e.name);
              return `<tr class="${getRowZoneClass(league, e.rank, entries.length)}" data-entry-idx="${i}">
                <td class="col-rank">${escapeHtml(e.rank)}</td>
                <td class="col-team"><div class="table-team-cell">${renderLogoHtml(e.logo, e.abbr, zh)}<span class="table-team-name" title="${escapeHtml(e.name)}">${escapeHtml(zh)}</span></div></td>
                <td class="col-pts">${escapeHtml(e.wins)}-${escapeHtml(e.losses)}</td>
                <td>${escapeHtml(e.pct)}</td>
                <td>${escapeHtml(e.gb)}</td>
                <td>${escapeHtml(e.streak)}</td>
                <td>${escapeHtml(e.diff)}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>`;
    }
    attachLogoFallbacks(els.standingsTableWrap);
    els.standingsTableWrap.querySelectorAll("tbody tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const entry = entries[Number(tr.dataset.entryIdx)];
        if (entry) openTeamModal(league, entry);
      });
    });
  }

  async function ensureLeadersLoaded(league) {
    const seeded = state.data.leagues?.[league.id]?.leaders;
    if (Array.isArray(seeded) && seeded.length > 0) return seeded;
    if (state.leadersCache[league.id]) return state.leadersCache[league.id];

    if (league.id === "nba") {
      try {
        const raw = await fetchWithTimeout(`${ESPN_V3_BASE}/basketball/nba/leaders`, 6000);
        const labelMap = { pointsPerGame: "场均得分", reboundsPerGame: "场均篮板", assistsPerGame: "场均助攻", stealsPerGame: "场均抢断", blocksPerGame: "场均盖帽", fieldGoalPercentage: "投篮命中率" };
        const cats = (raw?.leaders?.categories || [])
          .filter((c) => labelMap[c.name] && Array.isArray(c.leaders) && c.leaders.length > 0)
          .map((c) => ({
            name: labelMap[c.name],
            items: c.leaders.slice(0, 15).map((item, idx) => ({
              rank: idx + 1,
              player: item.athlete?.displayName || "未知球员",
              position: item.athlete?.position?.abbreviation || "",
              team: item.team?.displayName || "",
              value: item.displayValue || String(item.value ?? "-"),
              avatar: item.athlete?.headshot?.href || ""
            }))
          }));
        if (cats.length > 0) {
          state.leadersCache[league.id] = cats;
          return cats;
        }
      } catch (_) {}
    }

    if (league.stats365Id) {
      try {
        const raw = await fetchWithTimeout(`${SCORES365_BASE}/stats/?appTypeId=5&langId=1&competitions=${league.stats365Id}`, 6000);
        const compMap = new Map((raw?.competitors || []).map((c) => [c.id, c.name]));
        const ath = raw?.stats?.athletesStats;
        const list = Array.isArray(ath) ? ath : [];
        const cats = list
          .filter((s) => Array.isArray(s.rows) && s.rows.length > 0)
          .slice(0, 5)
          .map((s) => ({
            name: s.name || "统计榜",
            items: s.rows.slice(0, 15).map((r, idx) => ({
              rank: idx + 1,
              player: r.entity?.name || "未知球员",
              position: r.entity?.positionShortName || "",
              team: compMap.get(r.entity?.competitorId) || "",
              value: r.stats?.[0]?.value ?? "-",
              avatar: ""
            }))
          }));
        if (cats.length > 0) {
          state.leadersCache[league.id] = cats;
          return cats;
        }
      } catch (_) {}
    }
    return [];
  }

  function renderPlayersPanel() {
    const league = getLeagueById(state.standingsLeagueId);
    const cached = state.data.leagues?.[league.id]?.leaders || state.leadersCache[league.id];

    if (!cached) {
      els.playerStatTabs.innerHTML = "";
      els.playersTableWrap.innerHTML = `<div class="loading-hint">正在加载 ${escapeHtml(league.name)} 球员数据榜...</div>`;
      ensureLeadersLoaded(league).then((cats) => {
        if (state.standingsLeagueId !== league.id || state.sideMode !== "players") return;
        if (cats.length === 0) {
          els.playersTableWrap.innerHTML = `<div class="empty-state"><p>${escapeHtml(league.name)} 暂无赛季球员总榜，可直接点击任意比赛卡片查看该场完整球员技术统计。</p></div>`;
          return;
        }
        renderPlayersTable(cats);
      });
      return;
    }

    if (cached.length === 0) {
      els.playerStatTabs.innerHTML = "";
      els.playersTableWrap.innerHTML = `<div class="empty-state"><p>${escapeHtml(league.name)} 暂无赛季球员总榜，可直接点击任意比赛卡片查看该场完整球员技术统计。</p></div>`;
      return;
    }
    renderPlayersTable(cached);
  }

  function renderPlayersTable(cats) {
    if (state.playerStatIdx >= cats.length) state.playerStatIdx = 0;
    els.playerStatTabs.innerHTML = cats
      .map((c, idx) => `<button type="button" class="stat-cat-btn ${idx === state.playerStatIdx ? "active" : ""}" data-idx="${idx}">${escapeHtml(c.name)}</button>`)
      .join("");
    els.playerStatTabs.querySelectorAll(".stat-cat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.playerStatIdx = Number(btn.dataset.idx);
        renderPlayersTable(cats);
      });
    });

    const active = cats[state.playerStatIdx];
    els.playersTableWrap.innerHTML = `
      <table class="standings-table">
        <thead><tr><th class="col-rank">#</th><th class="col-team">球员 / 球队</th><th>${escapeHtml(active.name)}</th></tr></thead>
        <tbody>
          ${active.items.map((p) => {
            const teamZh = getTeamDisplayName(p.team);
            const playerZh = getPlayerZh(p.player);
            return `<tr>
              <td class="col-rank ${p.rank <= 3 ? "zone-top" : ""}">${escapeHtml(p.rank)}</td>
              <td class="col-team">
                <div class="table-team-cell">
                  ${renderLogoHtml(p.avatar, p.player.slice(0, 2), playerZh)}
                  <div class="player-name-cell">
                    <span class="table-team-name" title="${escapeHtml(p.player)}">${escapeHtml(playerZh)}</span>
                    <span class="player-sub">${escapeHtml(teamZh)}${p.position ? ` · ${escapeHtml(p.position)}` : ""}${p.games ? ` · ${escapeHtml(p.games)}场` : ""}</span>
                  </div>
                </div>
              </td>
              <td class="col-pts">${escapeHtml(p.value)}</td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>`;
    attachLogoFallbacks(els.playersTableWrap);
  }

  function renderTeamsPanel() {
    const league = getLeagueById(state.standingsLeagueId);
    const groups = state.data.leagues?.[league.id]?.standings || [];
    const allTeams = groups.flatMap((g) => g.entries || []);
    if (allTeams.length === 0) {
      els.teamStatTabs.innerHTML = "";
      els.teamsTableWrap.innerHTML = `<div class="empty-state"><p>暂无该联赛球队数据</p></div>`;
      return;
    }

    const metrics = league.sport === "soccer"
      ? [
          { key: "gpg", label: "场均进球", val: (t) => (t.played > 0 ? t.gf / t.played : 0), fmt: (v) => v.toFixed(2), desc: true },
          { key: "gapg", label: "防守(场均失)", val: (t) => (t.played > 0 ? t.ga / t.played : 99), fmt: (v) => v.toFixed(2), desc: false },
          { key: "gd", label: "净胜球", val: (t) => Number(String(t.gd).replace("+", "")) || 0, fmt: (v) => (v > 0 ? `+${v}` : String(v)), desc: true },
          { key: "winPct", label: "胜率", val: (t) => (t.played > 0 ? (t.wins / t.played) * 100 : 0), fmt: (v) => `${v.toFixed(1)}%`, desc: true }
        ]
      : [
          { key: "pct", label: "胜率", val: (t) => (Number(t.pct) || 0) * 100, fmt: (v) => `${v.toFixed(1)}%`, desc: true },
          { key: "diff", label: "净胜分/分差", val: (t) => Number(String(t.diff).replace("+", "")) || 0, fmt: (v) => (v > 0 ? `+${v}` : String(v)), desc: true },
          { key: "wins", label: "总胜场", val: (t) => Number(t.wins) || 0, fmt: (v) => String(v), desc: true },
          { key: "streak", label: "连胜榜", val: (t) => (String(t.streak).startsWith("W") ? Number(String(t.streak).slice(1)) : -Number(String(t.streak).slice(1) || 0)), fmt: (_, t) => t.streak || "-", desc: true }
        ];

    if (!metrics.some((m) => m.key === state.teamStatKey)) state.teamStatKey = metrics[0].key;
    const metric = metrics.find((m) => m.key === state.teamStatKey);

    els.teamStatTabs.innerHTML = metrics
      .map((m) => `<button type="button" class="stat-cat-btn ${m.key === metric.key ? "active" : ""}" data-key="${m.key}">${escapeHtml(m.label)}</button>`)
      .join("");
    els.teamStatTabs.querySelectorAll(".stat-cat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.teamStatKey = btn.dataset.key;
        renderTeamsPanel();
      });
    });

    const ranked = allTeams
      .map((t) => ({ team: t, num: metric.val(t) }))
      .sort((a, b) => (metric.desc ? b.num - a.num : a.num - b.num))
      .slice(0, 20);

    const maxAbs = Math.max(...ranked.map((r) => Math.abs(r.num)), 1);
    els.teamsTableWrap.innerHTML = `
      <table class="standings-table">
        <thead><tr><th class="col-rank">#</th><th class="col-team">球队</th><th>${escapeHtml(metric.label)}</th></tr></thead>
        <tbody>
          ${ranked.map((r, idx) => {
            const zh = getTeamDisplayName(r.team.name);
            const pctWidth = Math.max(8, Math.min(100, (Math.abs(r.num) / maxAbs) * 100));
            return `<tr data-entry-idx="${idx}">
              <td class="col-rank ${idx < 3 ? "zone-top" : ""}">${idx + 1}</td>
              <td class="col-team"><div class="table-team-cell">${renderLogoHtml(r.team.logo, r.team.abbr, zh)}<span class="table-team-name">${escapeHtml(zh)}</span></div></td>
              <td class="col-pts">
                <span class="team-bar-track"><span class="team-bar-fill" style="width:${pctWidth.toFixed(0)}%;"></span></span>
                ${escapeHtml(metric.fmt(r.num, r.team))}
              </td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>`;
    attachLogoFallbacks(els.teamsTableWrap);
    els.teamsTableWrap.querySelectorAll("tbody tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        const picked = ranked[Number(tr.dataset.entryIdx)];
        if (picked) openTeamModal(league, picked.team);
      });
    });
  }

  function openTeamModal(league, entry) {
    const zh = getTeamDisplayName(entry.name);
    els.teamModalBadge.textContent = `${league.name} · 球队档案`;
    els.teamModalTitle.textContent = zh;

    const kpis = league.sport === "soccer"
      ? [
          { label: "排名", value: `#${entry.rank}` },
          { label: "积分", value: entry.points },
          { label: "胜 / 平 / 负", value: `${entry.wins}/${entry.draws}/${entry.losses}` },
          { label: "场均进球", value: entry.played > 0 ? (entry.gf / entry.played).toFixed(2) : "-" },
          { label: "场均失球", value: entry.played > 0 ? (entry.ga / entry.played).toFixed(2) : "-" },
          { label: "净胜球", value: entry.gd }
        ]
      : [
          { label: "排名", value: `#${entry.rank}` },
          { label: "战绩", value: `${entry.wins}-${entry.losses}` },
          { label: "胜率", value: entry.pct },
          { label: "胜差", value: entry.gb },
          { label: "连胜/负", value: entry.streak },
          { label: "净胜分/分差", value: entry.diff }
        ];

    const needle = entry.name.toLowerCase();
    const teamMatches = getAllMatches()
      .filter((m) => m.leagueId === league.id && (m.home.name.toLowerCase() === needle || m.away.name.toLowerCase() === needle))
      .sort((a, b) => (new Date(a.startTime).getTime() || 0) - (new Date(b.startTime).getTime() || 0));

    els.teamModalBody.innerHTML = `
      <div class="team-profile-head">
        <div class="team-profile-id">
          ${renderLogoHtml(entry.logo, entry.abbr, zh)}
          <div>
            <div style="font-size:1.1rem;font-weight:800;">${escapeHtml(zh)}</div>
            <div class="player-sub">${escapeHtml(entry.name)} · ${escapeHtml(league.fullName)}</div>
          </div>
        </div>
        <button type="button" id="filterTeamMatchesBtn" class="btn-primary">在赛程列表筛选该队</button>
      </div>
      <div class="team-profile-stats">
        ${kpis.map((k) => `<div class="team-stat-box"><span>${escapeHtml(k.label)}</span><strong>${escapeHtml(k.value)}</strong></div>`).join("")}
      </div>
      <h4 class="boxscore-title">近期 / 即将开赛（${teamMatches.length} 场）</h4>
      <div class="team-matches-list">
        ${teamMatches.length > 0
          ? teamMatches.map((m) => renderMatchCard(m)).join("")
          : `<div class="empty-state"><p>当前 10 天赛程窗口内暂无该队比赛</p></div>`}
      </div>
    `;
    attachLogoFallbacks(els.teamModalBody);
    const filterBtn = document.getElementById("filterTeamMatchesBtn");
    if (filterBtn) {
      filterBtn.addEventListener("click", () => {
        state.search = zh;
        els.searchInput.value = zh;
        els.clearSearchBtn.classList.remove("hidden");
        state.dateFilter = "";
        els.datePicker.value = "";
        els.allDatesBtn.classList.add("active");
        state.leagueId = league.id;
        closeTeamModal();
        renderAll();
      });
    }
    els.teamModalBody.querySelectorAll(".match-card").forEach((card) => {
      card.addEventListener("click", () => {
        const picked = teamMatches.find((m) => m.id === card.dataset.matchId);
        if (picked) {
          closeTeamModal();
          openMatchModal(picked);
        }
      });
    });
    els.teamModal.classList.remove("hidden");
  }

  function closeTeamModal() {
    els.teamModal.classList.add("hidden");
  }

  function parseEspnMatchDetail(raw, match) {
    const teamStats = [];
    const bt = raw?.boxscore?.teams || [];
    if (bt.length >= 2) {
      const hStats = bt[0]?.statistics || [];
      const aStats = bt[1]?.statistics || [];
      const hMap = new Map(hStats.map((s) => [s.name, s]));
      const aMap = new Map(aStats.map((s) => [s.name, s]));
      for (const s of hStats) {
        const other = aMap.get(s.name);
        if (!other) continue;
        teamStats.push({
          label: STAT_LABEL_ZH[s.name] || s.label || s.name,
          homeVal: s.displayValue ?? "-",
          awayVal: other.displayValue ?? "-"
        });
      }
      if (teamStats.length === 0 && hMap.size === 0 && aStats.length > 0) {
        // fallback empty
      }
    }

    const playerGroups = [];
    const bp = raw?.boxscore?.players || [];
    for (const side of bp) {
      const statBlock = side?.statistics?.[0];
      if (!statBlock || !Array.isArray(statBlock.athletes)) continue;
      const labels = statBlock.labels || [];
      const rows = statBlock.athletes.map((a) => ({
        name: a.athlete?.displayName || a.athlete?.shortName || "未知球员",
        starter: Boolean(a.starter),
        values: a.stats || []
      }));
      playerGroups.push({
        teamName: getTeamDisplayName(side.team?.displayName || ""),
        labels,
        rows
      });
    }

    const keyEvents = (raw?.keyEvents || []).slice(0, 25).map((ev) => ({
      minute: ev.clock?.displayValue || "",
      type: ev.type?.text || "",
      text: ev.shortText || ev.text || ""
    }));

    const rosters = (raw?.rosters || []).map((r) => ({
      teamName: getTeamDisplayName(r.team?.displayName || ""),
      players: (r.roster || []).slice(0, 22).map((p) => ({
        jersey: p.jersey || "-",
        name: p.athlete?.displayName || "未知球员",
        position: p.position?.abbreviation || "",
        starter: Boolean(p.starter)
      }))
    }));

    const homeLS = (raw?.header?.competitions?.[0]?.competitors?.find((c) => c.homeAway === "home")?.linescores || []).map((x) => x.displayValue ?? "");
    const awayLS = (raw?.header?.competitions?.[0]?.competitors?.find((c) => c.homeAway === "away")?.linescores || []).map((x) => x.displayValue ?? "");

    return { teamStats, playerGroups, keyEvents, rosters, homeLS, awayLS };
  }

  function parse365MatchDetail(raw) {
    const game = raw?.game || {};
    const membersMap = new Map((game.members || []).map((m) => [m.id, m]));
    const stages = (game.stages || []).filter((s) => /^(Q[1-4]|OT)/i.test(String(s.name || "")));
    const homeLS = stages.map((s) => (s.homeCompetitorScore >= 0 ? Math.round(s.homeCompetitorScore) : "-"));
    const awayLS = stages.map((s) => (s.awayCompetitorScore >= 0 ? Math.round(s.awayCompetitorScore) : "-"));

    const buildGroup = (comp) => {
      const luMembers = comp?.lineups?.members || [];
      if (luMembers.length === 0) return null;
      const keepShorts = ["Min", "Pts", "Reb", "Ast", "Stl", "Blk", "FG", "3PT", "FT", "TO", "PF"];
      const rows = [];
      const totals = { fgM: 0, fgA: 0, t3M: 0, t3A: 0, ftM: 0, ftA: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, pf: 0 };
      const addPair = (str, kM, kA) => {
        const m = String(str || "").match(/^(\d+)\/(\d+)$/);
        if (m) {
          totals[kM] += Number(m[1]);
          totals[kA] += Number(m[2]);
        }
      };

      for (const m of luMembers) {
        const info = membersMap.get(m.id) || {};
        const sMap = new Map((m.stats || []).map((s) => [s.shortName, s.value]));
        if (m.hasStats) {
          addPair(sMap.get("FG"), "fgM", "fgA");
          addPair(sMap.get("3PT"), "t3M", "t3A");
          addPair(sMap.get("FT"), "ftM", "ftA");
          totals.reb += Number(sMap.get("Reb") || 0);
          totals.ast += Number(sMap.get("Ast") || 0);
          totals.stl += Number(sMap.get("Stl") || 0);
          totals.blk += Number(sMap.get("Blk") || 0);
          totals.to += Number(sMap.get("TO") || 0);
          totals.pf += Number(sMap.get("PF") || 0);
        }
        rows.push({
          name: info.name || info.shortName || "未知球员",
          starter: m.status === 1,
          ptsNum: Number(sMap.get("Pts") || 0),
          values: keepShorts.map((k) => sMap.get(k) ?? "-")
        });
      }
      rows.sort((a, b) => b.ptsNum - a.ptsNum);
      return {
        teamName: getTeamDisplayName(comp?.name || ""),
        labels: ["时间", "得分", "篮板", "助攻", "抢断", "盖帽", "投篮", "三分", "罚球", "失误", "犯规"],
        rows,
        totals
      };
    };

    const hGrp = buildGroup(game.homeCompetitor);
    const aGrp = buildGroup(game.awayCompetitor);
    const playerGroups = [hGrp, aGrp].filter(Boolean);
    const teamStats = [];
    if (hGrp && aGrp) {
      const pct = (m, a) => (a > 0 ? `${((m / a) * 100).toFixed(1)}%` : "-");
      const ht = hGrp.totals;
      const at = aGrp.totals;
      teamStats.push(
        { label: "投篮", homeVal: `${ht.fgM}-${ht.fgA}`, awayVal: `${at.fgM}-${at.fgA}` },
        { label: "投篮命中率", homeVal: pct(ht.fgM, ht.fgA), awayVal: pct(at.fgM, at.fgA) },
        { label: "三分球", homeVal: `${ht.t3M}-${ht.t3A}`, awayVal: `${at.t3M}-${at.t3A}` },
        { label: "三分命中率", homeVal: pct(ht.t3M, ht.t3A), awayVal: pct(at.t3M, at.t3A) },
        { label: "罚球", homeVal: `${ht.ftM}-${ht.ftA}`, awayVal: `${at.ftM}-${at.ftA}` },
        { label: "罚球命中率", homeVal: pct(ht.ftM, ht.ftA), awayVal: pct(at.ftM, at.ftA) },
        { label: "篮板", homeVal: String(ht.reb), awayVal: String(at.reb) },
        { label: "助攻", homeVal: String(ht.ast), awayVal: String(at.ast) },
        { label: "抢断", homeVal: String(ht.stl), awayVal: String(at.stl) },
        { label: "盖帽", homeVal: String(ht.blk), awayVal: String(at.blk) },
        { label: "失误", homeVal: String(ht.to), awayVal: String(at.to) },
        { label: "犯规", homeVal: String(ht.pf), awayVal: String(at.pf) }
      );
    }

    return { teamStats, playerGroups, keyEvents: [], rosters: [], homeLS, awayLS };
  }

  async function fetchMatchDetail(match) {
    if (state.matchDetailCache[match.id]) return state.matchDetailCache[match.id];
    const league = getLeagueById(match.leagueId);
    const rawId = match.id.slice(league.id.length + 1);
    let detail = null;
    try {
      if (league.provider === "365scores") {
        const raw = await fetchWithTimeout(`${SCORES365_BASE}/game/?appTypeId=5&langId=1&gameId=${rawId}`, 6500);
        detail = parse365MatchDetail(raw);
      } else if (league.espnPath) {
        const raw = await fetchWithTimeout(`${ESPN_SITE_BASE}/${league.espnPath}/summary?event=${rawId}`, 6500);
        detail = parseEspnMatchDetail(raw, match);
      }
    } catch (_) {
      detail = { teamStats: [], playerGroups: [], keyEvents: [], rosters: [], homeLS: [], awayLS: [], failed: true };
    }
    if (detail) state.matchDetailCache[match.id] = detail;
    return detail;
  }

  function renderMatchModalContent() {
    const match = state.activeMatch;
    if (!match) return;
    const league = getLeagueById(match.leagueId);
    const homeZh = getTeamDisplayName(match.home.name);
    const awayZh = getTeamDisplayName(match.away.name);
    const detail = state.matchDetailCache[match.id] || null;

    els.modalTabs.querySelectorAll(".modal-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === state.activeModalTab);
    });

    if (state.activeModalTab === "overview") {
      const statusClass = match.status === "live" ? "status-live" : match.status === "final" ? "status-final" : "status-upcoming";
      const hLS = (detail?.homeLS?.length ? detail.homeLS : match.home.linescores) || [];
      const aLS = (detail?.awayLS?.length ? detail.awayLS : match.away.linescores) || [];
      let linescoreHtml = "";
      if (hLS.length > 0 || aLS.length > 0) {
        const cols = Math.max(hLS.length, aLS.length);
        const labels = Array.from({ length: cols }, (_, i) =>
          match.sport === "soccer" ? (i === 0 ? "上半场" : i === 1 ? "下半场" : `加时${i - 1}`) : i < 4 ? `第${i + 1}节` : `OT${i - 3}`
        );
        linescoreHtml = `
          <table class="modal-linescore-table">
            <thead><tr><th>球队</th>${labels.map((lb) => `<th>${escapeHtml(lb)}</th>`).join("")}<th>总分</th></tr></thead>
            <tbody>
              <tr><td>${escapeHtml(homeZh)}</td>${labels.map((_, i) => `<td>${escapeHtml(hLS[i] ?? "-")}</td>`).join("")}<td><strong>${escapeHtml(match.home.score)}</strong></td></tr>
              <tr><td>${escapeHtml(awayZh)}</td>${labels.map((_, i) => `<td>${escapeHtml(aLS[i] ?? "-")}</td>`).join("")}<td><strong>${escapeHtml(match.away.score)}</strong></td></tr>
            </tbody>
          </table>`;
      }

      const eventsHtml = detail?.keyEvents?.length
        ? `<h4 class="boxscore-title">关键事件时间线</h4><div class="key-events-list">${detail.keyEvents.map((ev) => `<div class="key-event-item"><span class="key-event-min">${escapeHtml(ev.minute)}</span><span>${escapeHtml(ev.text || ev.type)}</span></div>`).join("")}</div>`
        : "";

      const bc = getMatchBroadcasts(match, league);
      const bcLinksHtml = `
        <div class="modal-broadcast-box">
          <div class="modal-broadcast-title">📺 观看渠道 / 播放源</div>
          <div class="modal-broadcast-links">
            ${bc.domestic.map((p) => `<a class="bc-link-btn ${escapeHtml(p.cls)}" href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${p.label === "CCTV5" || p.label === "CCTV5+" ? "📺 " : "▶ "}${escapeHtml(p.label)} ↗</a>`).join("")}
            ${bc.intl.map((ch) => `<span class="bc-pill bc-intl" style="padding:6px 10px;font-size:0.76rem;">海外转播: ${escapeHtml(ch)}</span>`).join("")}
          </div>
          <p class="bc-disclaimer">注：具体场次直播排播以 CCTV5、咪咕、腾讯、爱奇艺等平台赛前最新节目单为准。</p>
        </div>
      `;

      els.modalBody.innerHTML = `
        <div class="modal-scoreboard">
          <div class="modal-team">${renderLogoHtml(match.home.logo, match.home.abbr, homeZh)}<span class="modal-team-name">${escapeHtml(homeZh)}</span><span class="modal-team-sub">主队${match.home.record ? ` · ${escapeHtml(match.home.record)}` : ""}</span></div>
          <div class="modal-score-center">
            <span class="match-status-badge ${statusClass}">${match.status === "live" ? '<span class="pulse-dot"></span>' : ""}<span>${escapeHtml(match.statusText)}</span></span>
            <span class="modal-score-numbers">${escapeHtml(match.home.score)} : ${escapeHtml(match.away.score)}</span>
          </div>
          <div class="modal-team">${renderLogoHtml(match.away.logo, match.away.abbr, awayZh)}<span class="modal-team-name">${escapeHtml(awayZh)}</span><span class="modal-team-sub">客队${match.away.record ? ` · ${escapeHtml(match.away.record)}` : ""}</span></div>
        </div>
        ${bcLinksHtml}
        ${linescoreHtml}
        ${eventsHtml}
        <div class="modal-meta-list">
          <div class="modal-meta-item"><span class="modal-meta-label">本地开赛时间</span><span class="modal-meta-value tabular">${escapeHtml(formatFullLocalTime(match.startTime))}</span></div>
          <div class="modal-meta-item"><span class="modal-meta-label">UTC 时间</span><span class="modal-meta-value tabular">${escapeHtml(formatUtcTime(match.startTime))}</span></div>
          <div class="modal-meta-item"><span class="modal-meta-label">比赛场地</span><span class="modal-meta-value">${escapeHtml(match.venue || "待定场馆")}</span></div>
          <div class="modal-meta-item"><span class="modal-meta-label">赛事类型</span><span class="modal-meta-value">${match.sport === "soccer" ? "⚽ 足球" : "🏀 篮球"} · ${escapeHtml(league.name)}</span></div>
        </div>
      `;
    } else if (state.activeModalTab === "teamStats") {
      if (!detail) {
        els.modalBody.innerHTML = `<div class="loading-hint">正在加载实时球队技术统计...</div>`;
      } else if (detail.teamStats.length === 0) {
        els.modalBody.innerHTML = `<div class="empty-state"><p>本场比赛暂无球队技术统计（未开赛或接口未提供）。</p></div>`;
      } else {
        const parseNum = (v) => {
          const m = String(v).match(/[\d.]+/);
          return m ? Number(m[0]) : 0;
        };
        els.modalBody.innerHTML = `
          <div style="display:flex;justify-content:space-between;font-weight:700;font-size:0.86rem;margin-bottom:12px;">
            <span style="color:var(--soccer);">${escapeHtml(homeZh)}</span>
            <span style="color:var(--basketball);">${escapeHtml(awayZh)}</span>
          </div>
          <div class="stat-compare-list">
            ${detail.teamStats.map((s) => {
              const hn = parseNum(s.homeVal);
              const an = parseNum(s.awayVal);
              const total = hn + an || 1;
              const hp = Math.round((hn / total) * 100);
              const ap = 100 - hp;
              return `
                <div class="stat-compare-row">
                  <div class="stat-compare-labels">
                    <span class="stat-val-home">${escapeHtml(s.homeVal)}</span>
                    <span class="stat-label-mid">${escapeHtml(s.label)}</span>
                    <span class="stat-val-away">${escapeHtml(s.awayVal)}</span>
                  </div>
                  <div class="stat-compare-bars">
                    <div class="stat-bar-half home"><span style="width:${hp}%;"></span></div>
                    <div class="stat-bar-half away"><span style="width:${ap}%;"></span></div>
                  </div>
                </div>`;
            }).join("")}
          </div>`;
      }
    } else if (state.activeModalTab === "playerStats") {
      if (!detail) {
        els.modalBody.innerHTML = `<div class="loading-hint">正在加载完整球员技术统计...</div>`;
      } else if (detail.playerGroups.length > 0) {
        els.modalBody.innerHTML = detail.playerGroups.map((g) => `
          <div class="boxscore-section">
            <h4 class="boxscore-title">${escapeHtml(g.teamName)} · 球员技术统计</h4>
            <div class="boxscore-wrap">
              <table class="boxscore-table">
                <thead><tr><th>球员</th>${g.labels.map((lb) => `<th>${escapeHtml(lb)}</th>`).join("")}</tr></thead>
                <tbody>
                  ${g.rows.map((r) => `
                    <tr>
                      <td title="${escapeHtml(r.name)}">${escapeHtml(getPlayerZh(r.name))}${r.starter ? '<span class="starter-tag">先发</span>' : ""}</td>
                      ${r.values.map((v) => `<td>${escapeHtml(v)}</td>`).join("")}
                    </tr>`).join("")}
                </tbody>
              </table>
            </div>
          </div>`).join("");
      } else if (detail.rosters.length > 0) {
        els.modalBody.innerHTML = detail.rosters.map((r) => `
          <div class="boxscore-section">
            <h4 class="boxscore-title">${escapeHtml(r.teamName)} · 比赛阵容</h4>
            <div class="boxscore-wrap">
              <table class="boxscore-table">
                <thead><tr><th>球员</th><th>号码</th><th>位置</th><th>状态</th></tr></thead>
                <tbody>
                  ${r.players.map((p) => `<tr><td title="${escapeHtml(p.name)}">${escapeHtml(getPlayerZh(p.name))}</td><td>${escapeHtml(p.jersey)}</td><td>${escapeHtml(p.position)}</td><td>${p.starter ? '<span class="starter-tag">先发</span>' : "替补"}</td></tr>`).join("")}
                </tbody>
              </table>
            </div>
          </div>`).join("");
      } else {
        els.modalBody.innerHTML = `<div class="empty-state"><p>本场比赛暂无球员数据（未开赛或接口未提供）。</p></div>`;
      }
    }
    attachLogoFallbacks(els.modalBody);
  }

  function openMatchModal(match) {
    const league = getLeagueById(match.leagueId);
    state.activeMatch = match;
    state.activeModalTab = "overview";
    els.modalLeagueBadge.textContent = `${league.name} · ${league.fullName}`;
    els.modalTitle.textContent = `${getTeamDisplayName(match.home.name)} vs ${getTeamDisplayName(match.away.name)}`;
    renderMatchModalContent();
    els.matchModal.classList.remove("hidden");

    fetchMatchDetail(match).then(() => {
      if (state.activeMatch && state.activeMatch.id === match.id) {
        renderMatchModalContent();
      }
    });
  }

  function closeMatchModal() {
    els.matchModal.classList.add("hidden");
    state.activeMatch = null;
  }

  function syncSportAndStatusButtons() {
    document.querySelectorAll(".sport-pill").forEach((b) => b.classList.toggle("active", b.dataset.sport === state.sport));
    document.querySelectorAll(".filter-pill").forEach((b) => b.classList.toggle("active", b.dataset.status === state.status));
  }

  function shiftDate(baseDateStr, deltaDays) {
    const base = baseDateStr ? new Date(`${baseDateStr}T00:00:00`) : new Date();
    base.setDate(base.getDate() + deltaDays);
    return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(base.getDate()).padStart(2, "0")}`;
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
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
  }

  function restartAutoRefresh() {
    if (state.refreshTimer) clearInterval(state.refreshTimer);
    if (!state.autoRefresh) return;
    state.refreshTimer = setInterval(() => loadAllData(true), 60000);
  }

  function renderAll() {
    updateStatusBar();
    renderLeagueTabs();
    const filtered = getFilteredMatches();
    renderKpis(filtered);
    renderMatches(filtered);
    renderSidePanel();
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

    els.sideModeTabs.querySelectorAll(".side-mode-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sideMode = btn.dataset.mode;
        renderSidePanel();
      });
    });

    els.modalTabs.querySelectorAll(".modal-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeModalTab = btn.dataset.tab;
        renderMatchModalContent();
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
      state.playerStatIdx = 0;
      state.teamStatKey = "";
      renderSidePanel();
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
      applyTheme((document.documentElement.getAttribute("data-theme") || "dark") === "dark" ? "light" : "dark");
    });

    els.modalCloseBtn.addEventListener("click", closeMatchModal);
    els.matchModal.addEventListener("click", (e) => { if (e.target === els.matchModal) closeMatchModal(); });
    els.teamModalCloseBtn.addEventListener("click", closeTeamModal);
    els.teamModal.addEventListener("click", (e) => { if (e.target === els.teamModal) closeTeamModal(); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!els.matchModal.classList.contains("hidden")) closeMatchModal();
        if (!els.teamModal.classList.contains("hidden")) closeTeamModal();
      }
    });
  }

  function init() {
    let savedTheme = "dark";
    try { savedTheme = localStorage.getItem(THEME_KEY) || "dark"; } catch (_) {}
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
