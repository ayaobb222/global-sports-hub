(function () {
  const LEAGUES = [
    // Football (23 top-tier & continental leagues)
    { id: "eng.1", name: "英超", fullName: "英格兰足球超级联赛", sport: "soccer", espnPath: "soccer/eng.1", stats365Id: "7", accent: "#10b981", short: "英超", zoneNote: "前4欧冠 · 5欧联 · 后3降级" },
    { id: "esp.1", name: "西甲", fullName: "西班牙足球甲级联赛", sport: "soccer", espnPath: "soccer/esp.1", stats365Id: "11", accent: "#f59e0b", short: "西甲", zoneNote: "前4欧冠 · 5欧联 · 后3降级" },
    { id: "ita.1", name: "意甲", fullName: "意大利足球甲级联赛", sport: "soccer", espnPath: "soccer/ita.1", stats365Id: "17", accent: "#3b82f6", short: "意甲", zoneNote: "前4欧冠 · 5欧联 · 后3降级" },
    { id: "ger.1", name: "德甲", fullName: "德国足球甲级联赛", sport: "soccer", espnPath: "soccer/ger.1", stats365Id: "25", accent: "#ef4444", short: "德甲", zoneNote: "前4欧冠 · 5欧联 · 后2降级" },
    { id: "fra.1", name: "法甲", fullName: "法国足球甲级联赛", sport: "soccer", espnPath: "soccer/fra.1", stats365Id: "35", accent: "#6366f1", short: "法甲", zoneNote: "前3欧冠 · 4欧联 · 后2降级" },
    { id: "uefa.champions", name: "欧冠", fullName: "欧洲冠军联赛", sport: "soccer", espnPath: "soccer/uefa.champions", stats365Id: "572", accent: "#0ea5e9", short: "欧冠", zoneNote: "前8直通16强 · 9-24名附加赛" },
    { id: "uefa.europa", name: "欧联杯", fullName: "欧足联欧洲联赛", sport: "soccer", espnPath: "soccer/uefa.europa", stats365Id: "573", accent: "#f97316", short: "欧联", zoneNote: "前8直通16强 · 9-24名附加赛" },
    { id: "uefa.europa.conf", name: "欧协联", fullName: "欧足联欧洲协会联赛", sport: "soccer", espnPath: "soccer/uefa.europa.conf", accent: "#06b6d4", short: "欧协", zoneNote: "前8直通16强 · 9-24名附加赛" },
    { id: "chn.1", name: "中超", fullName: "中国足球超级联赛", sport: "soccer", espnPath: "soccer/chn.1", accent: "#dc2626", short: "中超", zoneNote: "前2亚冠精英 · 后2降级" },
    { id: "afc.champions", name: "亚冠精英", fullName: "亚足联冠军精英联赛", sport: "soccer", espnPath: "soccer/afc.champions", accent: "#0284c7", short: "亚冠", zoneNote: "前8晋级淘汰赛" },
    { id: "jpn.1", name: "日职联", fullName: "日本职业足球甲级联赛", sport: "soccer", espnPath: "soccer/jpn.1", accent: "#e11d48", short: "J1", zoneNote: "前3亚冠 · 后3降级" },
    { id: "ksa.1", name: "沙特联", fullName: "沙特职业足球联赛", sport: "soccer", espnPath: "soccer/ksa.1", accent: "#059669", short: "沙特联", zoneNote: "前3亚冠精英 · 后3降级" },
    { id: "aus.1", name: "澳超", fullName: "澳大利亚足球超级联赛", sport: "soccer", espnPath: "soccer/aus.1", accent: "#14b8a6", short: "澳超", zoneNote: "前6晋级季后赛" },
    { id: "por.1", name: "葡超", fullName: "葡萄牙足球超级联赛", sport: "soccer", espnPath: "soccer/por.1", accent: "#16a34a", short: "葡超", zoneNote: "前2欧冠 · 3-4欧联/欧协 · 后2降级" },
    { id: "ned.1", name: "荷甲", fullName: "荷兰足球甲级联赛", sport: "soccer", espnPath: "soccer/ned.1", accent: "#ea580c", short: "荷甲", zoneNote: "前2欧冠 · 3欧冠资格 · 后2降级" },
    { id: "tur.1", name: "土超", fullName: "土耳其足球超级联赛", sport: "soccer", espnPath: "soccer/tur.1", accent: "#be123c", short: "土超", zoneNote: "前2欧冠 · 3-4欧战 · 后4降级" },
    { id: "bel.1", name: "比甲", fullName: "比利时足球甲级联赛", sport: "soccer", espnPath: "soccer/bel.1", accent: "#ca8a04", short: "比甲", zoneNote: "前6争冠组 · 7-12欧战组" },
    { id: "sco.1", name: "苏超", fullName: "苏格兰足球超级联赛", sport: "soccer", espnPath: "soccer/sco.1", accent: "#1d4ed8", short: "苏超", zoneNote: "前2欧冠资格 · 前6争冠组" },
    { id: "bra.1", name: "巴甲", fullName: "巴西足球甲级联赛", sport: "soccer", espnPath: "soccer/bra.1", accent: "#15803d", short: "巴甲", zoneNote: "前4解放者杯 · 后4降级" },
    { id: "arg.1", name: "阿甲", fullName: "阿根廷足球甲级联赛", sport: "soccer", espnPath: "soccer/arg.1", accent: "#38bdf8", short: "阿甲", zoneNote: "阿根廷顶级联赛" },
    { id: "mex.1", name: "墨超", fullName: "墨西哥足球超级联赛", sport: "soccer", espnPath: "soccer/mex.1", accent: "#10b981", short: "墨超", zoneNote: "前6直通季后赛 · 7-10附加赛" },
    { id: "usa.1", name: "美职联", fullName: "美国职业足球大联盟", sport: "soccer", espnPath: "soccer/usa.1", accent: "#2563eb", short: "MLS", zoneNote: "东西部前7直通季后赛 · 8-9名外卡" },
    { id: "eng.2", name: "英冠", fullName: "英格兰足球冠军联赛", sport: "soccer", espnPath: "soccer/eng.2", accent: "#8b5cf6", short: "英冠", zoneNote: "前2直通英超 · 3-6名升级附加赛 · 后3降级" },

    // Basketball (10 top-tier & continental leagues)
    { id: "nba", name: "NBA", fullName: "美国职业篮球联赛", sport: "basketball", espnPath: "basketball/nba", stats365Id: "103", accent: "#f97316", short: "NBA", zoneNote: "前6直通季后赛 · 7-10名附加赛" },
    { id: "cba", name: "CBA", fullName: "中国男子篮球职业联赛", sport: "basketball", provider: "365scores", scores365Id: "5911", espnPath: "", accent: "#dc2626", short: "CBA", zoneNote: "前4直通八强 · 5-12名季后赛附加赛" },
    { id: "euroleague", name: "欧洲篮球", fullName: "欧洲篮球联赛 (EuroLeague)", sport: "basketball", provider: "365scores", scores365Id: "569", espnPath: "", accent: "#0284c7", short: "欧篮", zoneNote: "前6直通季后赛 · 7-10名附加赛" },
    { id: "acb", name: "西篮甲", fullName: "西班牙篮球甲级联赛 (ACB)", sport: "basketball", provider: "365scores", scores365Id: "14", espnPath: "", accent: "#f59e0b", short: "ACB", zoneNote: "前8晋级季后赛 · 后2降级" },
    { id: "legaa", name: "意篮甲", fullName: "意大利篮球甲级联赛 (Lega A)", sport: "basketball", provider: "365scores", scores365Id: "19", espnPath: "", accent: "#3b82f6", short: "意篮", zoneNote: "前8晋级季后赛 · 后2降级" },
    { id: "lnb", name: "法篮甲", fullName: "法国篮球甲级联赛 (LNB Élite)", sport: "basketball", provider: "365scores", scores365Id: "38", espnPath: "", accent: "#6366f1", short: "法篮", zoneNote: "前8晋级季后赛 · 后2降级" },
    { id: "nbl", name: "澳篮NBL", fullName: "澳大利亚全国篮球联赛 (NBL)", sport: "basketball", provider: "365scores", scores365Id: "5486", espnPath: "", accent: "#0ea5e9", short: "NBL", zoneNote: "前6晋级季后赛" },
    { id: "vtb", name: "俄篮VTB", fullName: "VTB联合篮球联赛", sport: "basketball", provider: "365scores", scores365Id: "5450", espnPath: "", accent: "#8b5cf6", short: "VTB", zoneNote: "前8晋级季后赛" },
    { id: "wnba", name: "WNBA", fullName: "美国女子职业篮球联赛", sport: "basketball", espnPath: "basketball/wnba", accent: "#fb923c", short: "WNBA", zoneNote: "前8晋级季后赛" },
    { id: "ncaa", name: "NCAA男篮", fullName: "NCAA一级男篮联赛", sport: "basketball", espnPath: "basketball/mens-college-basketball", accent: "#ea580c", short: "NCAA", zoneNote: "全美热门高校战绩榜" }
  ];

  const TEAM_ZH_MAP = {
    // NBA (30 teams)
    "Atlanta Hawks": "亚特兰大老鹰", "Hawks": "老鹰",
    "Boston Celtics": "波士顿凯尔特人", "Celtics": "凯尔特人",
    "Brooklyn Nets": "布鲁克林篮网", "Nets": "篮网",
    "Charlotte Hornets": "夏洛特黄蜂", "Hornets": "黄蜂",
    "Chicago Bulls": "芝加哥公牛", "Bulls": "公牛",
    "Cleveland Cavaliers": "克利夫兰骑士", "Cavaliers": "骑士",
    "Dallas Mavericks": "达拉斯独行侠", "Mavericks": "独行侠",
    "Denver Nuggets": "丹佛掘金", "Nuggets": "掘金",
    "Detroit Pistons": "底特律活塞", "Pistons": "活塞",
    "Golden State Warriors": "金州勇士", "Warriors": "勇士",
    "Houston Rockets": "休斯顿火箭", "Rockets": "火箭",
    "Indiana Pacers": "印第安纳步行者", "Pacers": "步行者",
    "LA Clippers": "洛杉矶快船", "Los Angeles Clippers": "洛杉矶快船", "Clippers": "快船",
    "Los Angeles Lakers": "洛杉矶湖人", "Lakers": "湖人",
    "Memphis Grizzlies": "孟菲斯灰熊", "Grizzlies": "灰熊",
    "Miami Heat": "迈阿密热火", "Heat": "热火",
    "Milwaukee Bucks": "密尔沃基雄鹿", "Bucks": "雄鹿",
    "Minnesota Timberwolves": "明尼苏达森林狼", "Timberwolves": "森林狼",
    "New Orleans Pelicans": "新奥尔良鹈鹕", "Pelicans": "鹈鹕",
    "New York Knicks": "纽约尼克斯", "Knicks": "尼克斯",
    "Oklahoma City Thunder": "俄克拉荷马雷霆", "Thunder": "雷霆",
    "Orlando Magic": "奥兰多魔术", "Magic": "魔术",
    "Philadelphia 76ers": "费城76人", "76ers": "76人",
    "Phoenix Suns": "菲尼克斯太阳", "Suns": "太阳",
    "Portland Trail Blazers": "波特兰开拓者", "Trail Blazers": "开拓者",
    "Sacramento Kings": "萨克拉门托国王", "Kings": "国王",
    "San Antonio Spurs": "圣安东尼奥马刺", "Spurs": "马刺",
    "Toronto Raptors": "多伦多猛龙", "Raptors": "猛龙",
    "Utah Jazz": "犹他爵士", "Jazz": "爵士",
    "Washington Wizards": "华盛顿奇才", "Wizards": "奇才",

    // CBA (20 teams + aliases)
    "Liaoning Flying Leopards": "辽宁本钢", "Liaoning": "辽宁本钢",
    "Guangdong Southern Tigers": "广东东阳光", "Guangdong": "广东东阳光",
    "Zhejiang Lions": "浙江方兴渡", "Zhejiang Guangsha Lions": "浙江方兴渡",
    "Zhejiang Golden Bulls": "浙江稠州金租",
    "Xinjiang Flying Tigers": "新疆伊力特", "Xinjiang": "新疆伊力特",
    "Beijing Ducks": "北京北汽", "Beijing": "北京北汽",
    "Beijing Royal Fighters": "北京控股",
    "Shanghai Sharks": "上海久事", "Shanghai": "上海久事",
    "Shanxi Loongs": "山西汾酒", "Shanxi Brave Dragons": "山西汾酒", "Shanxi": "山西汾酒",
    "Shandong Heroes": "山东高速", "Shandong Golden Stars": "山东高速", "Shandong Hi-Speed Kirin": "山东高速", "Shandong": "山东高速",
    "Qingdao Eagles": "青岛国信制药", "Qingdao": "青岛国信制药",
    "Shenzhen Leopards": "深圳马可波罗", "Shenzhen": "深圳马可波罗",
    "Guangzhou Loong Lions": "广州朗肽海本", "Guangzhou": "广州朗肽海本",
    "Nanjing Monkey Kings": "南京头排苏酒", "Nanjing Monkey King": "南京头排苏酒", "Nanjing": "南京头排苏酒",
    "Jilin Northeast Tigers": "九台农商银行", "Jilin": "九台农商银行",
    "Tianjin Pioneers": "天津先行者", "Tianjin Gold Lions": "天津先行者", "Tianjin": "天津先行者",
    "Fujian Sturgeons": "福建晋江文旅", "Fujian": "福建晋江文旅",
    "Sichuan Blue Whales": "四川丰谷酒业", "Sichuan": "四川丰谷酒业",
    "Ningbo Rockets": "宁波町渥", "Ningbo": "宁波町渥",
    "Jiangsu Dragons": "江苏肯帝亚", "Jiangsu": "江苏肯帝亚",

    // Premier League / La Liga / Serie A / Bundesliga / Ligue 1 / UCL
    "Liverpool": "利物浦", "Arsenal": "阿森纳", "Chelsea": "切尔西",
    "Manchester City": "曼城", "Man City": "曼城",
    "Manchester United": "曼联", "Man United": "曼联",
    "Tottenham Hotspur": "热刺", "Tottenham": "热刺",
    "Newcastle United": "纽卡斯尔联", "Newcastle": "纽卡斯尔联",
    "Aston Villa": "阿斯顿维拉", "Brighton & Hove Albion": "布莱顿", "Brighton": "布莱顿",
    "Nottingham Forest": "诺丁汉森林", "Fulham": "富勒姆",
    "Bournemouth": "伯恩茅斯", "AFC Bournemouth": "伯恩茅斯",
    "Brentford": "布伦特福德", "West Ham United": "西汉姆联", "West Ham": "西汉姆联",
    "Everton": "埃弗顿", "Crystal Palace": "水晶宫",
    "Wolverhampton Wanderers": "狼队", "Wolves": "狼队",
    "Leicester City": "莱斯特城", "Ipswich Town": "伊普斯维奇", "Southampton": "南安普顿",

    "Real Madrid": "皇家马德里", "Barcelona": "巴塞罗那", "FC Barcelona": "巴塞罗那",
    "Atletico Madrid": "马德里竞技", "Atlético Madrid": "马德里竞技",
    "Athletic Club": "毕尔巴鄂竞技", "Athletic Bilbao": "毕尔巴鄂竞技",
    "Villarreal": "比利亚雷亚尔", "Real Sociedad": "皇家社会", "Real Betis": "皇家贝蒂斯",
    "Girona": "赫罗纳", "Sevilla": "塞维利亚", "Osasuna": "奥萨苏纳",
    "Mallorca": "马略卡", "Celta Vigo": "塞尔塔", "Valencia": "瓦伦西亚",
    "Rayo Vallecano": "巴列卡诺", "Getafe": "赫塔菲",

    "Inter Milan": "国际米兰", "Internazionale": "国际米兰", "AC Milan": "AC米兰",
    "Juventus": "尤文图斯", "Napoli": "那不勒斯", "Atalanta": "亚特兰大",
    "Lazio": "拉齐奥", "AS Roma": "罗马", "Roma": "罗马",
    "Fiorentina": "佛罗伦萨", "Bologna": "博洛尼亚", "Torino": "都灵",
    "Udinese": "乌迪内斯", "Como": "科莫", "Genoa": "热那亚", "Parma": "帕尔马",

    "Bayern Munich": "拜仁慕尼黑", "Bayer Leverkusen": "勒沃库森",
    "Borussia Dortmund": "多特蒙德", "RB Leipzig": "莱比锡RB",
    "Eintracht Frankfurt": "法兰克福", "VfB Stuttgart": "斯图加特",
    "SC Freiburg": "弗赖堡", "Freiburg": "弗赖堡",
    "VfL Wolfsburg": "沃尔夫斯堡", "Wolfsburg": "沃尔夫斯堡",
    "Borussia Monchengladbach": "门兴格拉德巴赫", "Borussia Mönchengladbach": "门兴格拉德巴赫",
    "Mainz 05": "美因茨", "FSV Mainz 05": "美因茨",
    "Werder Bremen": "不莱梅", "Union Berlin": "柏林联合",
    "Augsburg": "奥格斯堡", "FC Augsburg": "奥格斯堡", "TSG Hoffenheim": "霍芬海姆",

    "Paris Saint-Germain": "巴黎圣日耳曼", "PSG": "巴黎圣日耳曼",
    "AS Monaco": "摩纳哥", "Monaco": "摩纳哥",
    "Marseille": "马赛", "Olympique de Marseille": "马赛",
    "Lille": "里尔", "LOSC Lille": "里尔",
    "Lyon": "里昂", "Olympique Lyonnais": "里昂",
    "Nice": "尼斯", "OGC Nice": "尼斯",
    "Lens": "朗斯", "RC Lens": "朗斯",
    "Rennes": "雷恩", "Stade Rennais": "雷恩",
    "Brest": "布雷斯特", "Stade Brestois": "布雷斯特",
    "Strasbourg": "斯特拉斯堡", "Toulouse": "图卢兹", "Reims": "兰斯",

    // Global First-Tier Football Clubs
    "Sporting CP": "葡萄牙体育", "Benfica": "本菲卡", "SL Benfica": "本菲卡",
    "FC Porto": "波尔图", "Porto": "波尔图", "SC Braga": "布拉加", "Braga": "布拉加",
    "PSV Eindhoven": "埃因霍温", "PSV": "埃因霍温", "Feyenoord": "费耶诺德", "Ajax": "阿贾克斯", "AZ Alkmaar": "阿尔克马尔",
    "Galatasaray": "加拉塔萨雷", "Fenerbahce": "费内巴切", "Fenerbahçe": "费内巴切", "Besiktas": "贝西克塔斯",
    "Celtic": "凯尔特人", "Rangers": "格拉斯哥流浪者",
    "Club Brugge": "布鲁日", "Anderlecht": "安德莱赫特", "Red Bull Salzburg": "萨尔茨堡红牛",
    "Shakhtar Donetsk": "顿涅茨克矿工", "Dinamo Zagreb": "萨格勒布迪纳摩",
    "Vissel Kobe": "神户胜利船", "Yokohama F. Marinos": "横滨水手", "Kawasaki Frontale": "川崎前锋",
    "Urawa Red Diamonds": "浦和红钻", "Kashima Antlers": "鹿岛鹿角", "Sanfrecce Hiroshima": "广岛三箭",
    "Sydney FC": "悉尼FC", "Melbourne City": "墨尔本城", "Melbourne Victory": "墨尔本胜利", "Central Coast Mariners": "中央海岸水手",
    "Flamengo": "弗拉门戈", "Palmeiras": "帕尔梅拉斯", "Botafogo": "博塔弗戈", "São Paulo": "圣保罗", "Sao Paulo": "圣保罗", "Corinthians": "科林蒂安",
    "Boca Juniors": "博卡青年", "River Plate": "河床", "Racing Club": "竞技队",

    // CSL / Saudi / MLS / Championship
    "Shanghai Port": "上海海港", "Shanghai Shenhua": "上海申花", "Chengdu Rongcheng": "成都蓉城",
    "Beijing Guoan": "北京国安", "Shandong Taishan": "山东泰山", "Tianjin Jinmen Tiger": "天津津门虎",
    "Zhejiang Professional": "浙江队", "Zhejiang FC": "浙江队", "Henan FC": "河南队", "Henan": "河南队",
    "Changchun Yatai": "长春亚泰", "Qingdao West Coast": "青岛西海岸", "Wuhan Three Towns": "武汉三镇",
    "Qingdao Hainiu": "青岛海牛", "Shenzhen Peng City": "深圳新鹏城", "Yunnan Yukun": "云南玉昆",
    "Dalian Yingbo": "大连英博", "Meizhou Hakka": "梅州客家",

    "Al Hilal": "利雅得新月", "Al Ittihad": "吉达联合", "Al Nassr": "利雅得胜利",
    "Al Ahli": "吉达国民", "Al Ahli Saudi": "吉达国民", "Al Qadsiah": "达曼胡拜尔库迪西亚",
    "Al Shabab": "利雅得青年", "Al Ettifaq": "达曼协作", "Al Taawoun": "布赖代合作",

    "Inter Miami CF": "迈阿密国际", "LA Galaxy": "洛杉矶银河", "LAFC": "洛杉矶FC", "Los Angeles FC": "洛杉矶FC",
    "Columbus Crew": "哥伦布机员", "FC Cincinnati": "辛辛那提", "Seattle Sounders FC": "西雅图海湾人",
    "New York Red Bulls": "纽约红牛", "New York City FC": "纽约城", "Orlando City SC": "奥兰多城", "Atlanta United FC": "亚特兰大联",

    "Leeds United": "利兹联", "Sheffield United": "谢菲尔德联", "Burnley": "伯恩利",
    "Sunderland": "桑德兰", "Middlesbrough": "米德尔斯堡", "West Bromwich Albion": "西布朗",
    "Blackburn Rovers": "布莱克本", "Watford": "沃特福德", "Norwich City": "诺维奇", "Coventry City": "考文垂",

    // EuroLeague & Global Basketball
    "Real Madrid Baloncesto": "皇马男篮", "FC Barcelona Basquet": "巴萨男篮",
    "Olympiacos": "奥林匹亚科斯", "Panathinaikos": "帕纳辛奈科斯",
    "Fenerbahce Beko": "费内巴切", "Anadolu Efes": "艾菲斯",
    "Monaco Basket": "摩纳哥男篮", "Paris Basketball": "巴黎男篮",
    "Bayern Munich Basketball": "拜仁男篮", "Partizan": "贝尔格莱德游击队", "KK Partizan": "贝尔格莱德游击队",
    "Crvena Zvezda": "贝尔格莱德红星", "Maccabi Tel Aviv": "特拉维夫马卡比",
    "Valencia Basket": "瓦伦西亚男篮", "BC Dubai": "迪拜男篮", "Virtus Bologna": "博洛尼亚维图斯",
    "Zalgiris Kaunas": "考纳斯萨拉基利斯", "Hapoel Tel Aviv": "特拉维夫夏普尔",
    "Olimpia Milano": "米兰奥林匹亚", "Baskonia Vitoria": "巴斯克尼亚",
    "ASVEL Lyon-Villeurbanne": "里昂维勒班", "ASVEL Villeurbanne": "里昂维勒班",
    "Melbourne United": "墨尔本联", "Sydney Kings": "悉尼国王", "Perth Wildcats": "珀斯野猫", "Tasmania JackJumpers": "塔斯马尼亚跳蚁",

    // WNBA & NCAA
    "New York Liberty": "纽约自由人", "Minnesota Lynx": "明尼苏达山猫", "Las Vegas Aces": "拉斯维加斯王牌",
    "Connecticut Sun": "康涅狄格太阳", "Seattle Storm": "西雅图风暴", "Indiana Fever": "印第安纳狂热",
    "Phoenix Mercury": "菲尼克斯水星", "Atlanta Dream": "亚特兰大梦想",
    "Duke Blue Devils": "杜克大学", "Kansas Jayhawks": "堪萨斯大学", "UConn Huskies": "康涅狄格大学",
    "Gonzaga Bulldogs": "冈萨加大学", "North Carolina Tar Heels": "北卡罗来纳大学",
    "Kentucky Wildcats": "肯塔基大学", "Houston Cougars": "休斯顿大学", "Auburn Tigers": "奥本大学",
    "Tennessee Volunteers": "田纳西大学", "Alabama Crimson Tide": "阿拉巴马大学",
    "Iowa State Cyclones": "爱荷华州立", "Purdue Boilermakers": "普渡大学",
    "Marquette Golden Eagles": "马奎特大学", "Arizona Wildcats": "亚利桑那大学"
  };

  function getTeamDisplayName(englishName) {
    if (!englishName) return "未知球队";
    return TEAM_ZH_MAP[englishName] || englishName;
  }

  function getLeagueById(id) {
    return LEAGUES.find((l) => l.id === id) || LEAGUES[0];
  }

  const BROADCAST_PLATFORMS = {
    "CCTV5": { label: "CCTV5", url: "https://tv.cctv.com/live/cctv5/", cls: "bc-cctv" },
    "CCTV5+": { label: "CCTV5+", url: "https://tv.cctv.com/live/cctv5plus/", cls: "bc-cctv" },
    "央视频": { label: "央视频", url: "https://www.yangshipin.cn/", cls: "bc-cctv" },
    "咪咕视频": { label: "咪咕视频", url: "https://www.miguvideo.com/p/home/16ed73096e0244d1ba1034d973a020fe", cls: "bc-migu" },
    "腾讯体育": { label: "腾讯体育", url: "https://sports.qq.com/", cls: "bc-qq" },
    "爱奇艺体育": { label: "爱奇艺体育", url: "https://sports.iqiyi.com/", cls: "bc-iqiyi" },
    "Apple TV": { label: "Apple TV", url: "https://tv.apple.com/", cls: "bc-intl" }
  };

  const NBA_MARQUEE = /Lakers|Warriors|Celtics|Nuggets|Knicks|Spurs|Mavericks|Thunder|Cavaliers|Bucks|Heat|76ers|Suns|Rockets/i;
  const EPL_BIG6 = /Liverpool|Arsenal|Manchester City|Chelsea|Manchester United|Tottenham/i;

  function getMatchBroadcasts(match, league) {
    const lid = league?.id || match?.leagueId || "";
    const intl = Array.isArray(match?.broadcasts) ? match.broadcasts.filter(Boolean) : [];
    const teamsText = `${match?.home?.name || ""} ${match?.away?.name || ""}`;
    let names = [];

    if (lid === "cba") {
      names = ["CCTV5", "CCTV5+", "咪咕视频", "央视频"];
    } else if (lid === "nba") {
      const hasNational = intl.some((b) => /\b(ABC|ESPN|TNT)\b/i.test(b));
      names = (hasNational || NBA_MARQUEE.test(teamsText))
        ? ["CCTV5", "腾讯体育", "咪咕视频"]
        : ["腾讯体育", "咪咕视频"];
    } else if (lid === "eng.1") {
      names = EPL_BIG6.test(teamsText)
        ? ["CCTV5", "咪咕视频", "爱奇艺体育"]
        : ["咪咕视频", "爱奇艺体育"];
    } else if (lid === "esp.1") {
      names = ["CCTV5", "咪咕视频", "爱奇艺体育"];
    } else if (lid === "ita.1") {
      names = ["CCTV5+", "咪咕视频"];
    } else if (lid === "ger.1") {
      names = ["CCTV5", "咪咕视频"];
    } else if (lid === "fra.1") {
      names = ["咪咕视频", "央视频"];
    } else if (["uefa.champions", "uefa.europa", "uefa.europa.conf"].includes(lid)) {
      names = ["CCTV5", "爱奇艺体育", "咪咕视频"];
    } else if (lid === "chn.1") {
      names = ["咪咕视频", "CCTV5+", "央视频"];
    } else if (lid === "afc.champions") {
      names = ["CCTV5", "咪咕视频", "爱奇艺体育"];
    } else if (lid === "usa.1") {
      names = ["Apple TV", "咪咕视频"];
    } else if (["wnba", "ncaa"].includes(lid)) {
      names = ["腾讯体育", "咪咕视频"];
    } else if (lid === "euroleague") {
      names = ["咪咕视频", "央视频"];
    } else {
      names = ["咪咕视频"];
    }

    const domestic = names.map((k) => BROADCAST_PLATFORMS[k]).filter(Boolean);
    return { domestic, intl };
  }

  window.SPORTS_CONFIG = {
    LEAGUES,
    TEAM_ZH_MAP,
    BROADCAST_PLATFORMS,
    getTeamDisplayName,
    getLeagueById,
    getMatchBroadcasts
  };
})();
