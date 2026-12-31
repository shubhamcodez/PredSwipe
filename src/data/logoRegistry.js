/**
 * PredSwipe Deterministic Logo & Category Visual Registry
 *
 * Pure, zero-I/O resolver mapping live Kalshi tickers, head-to-head sports matchups,
 * crypto assets, equities, frontier AI labs, macro indicators, and auth providers
 * to byte-verified local assets in `./assets/logos/...`.
 *
 * Relative `./assets/logos/...` paths guarantee identical rendering across:
 *   - Vite dev & preview (`http://localhost:3000`)
 *   - Electron desktop (`file://`)
 *   - Capacitor Android & iOS (`https://localhost`)
 */

const LOGO_BASE_PATH = './assets/logos';

const defineAsset = (key, file, label, shortLabel, accentColor, category) =>
  Object.freeze({
    key,
    src: `${LOGO_BASE_PATH}/${file}`,
    label,
    shortLabel,
    accentColor,
    category,
  });

export const LOGO_ASSETS = Object.freeze({
  // --- Football (Soccer) Clubs & Leagues ---
  arsenal: defineAsset('arsenal', 'arsenal.png', 'Arsenal', 'ARS', '#EF0107', 'football'),
  real_madrid: defineAsset('real_madrid', 'real_madrid.png', 'Real Madrid', 'RMA', '#FEBE10', 'football'),
  man_city: defineAsset('man_city', 'man_city.png', 'Manchester City', 'MCI', '#6CABDD', 'football'),
  liverpool: defineAsset('liverpool', 'liverpool.png', 'Liverpool', 'LIV', '#C8102E', 'football'),
  barcelona: defineAsset('barcelona', 'barcelona.png', 'FC Barcelona', 'BAR', '#A50044', 'football'),
  bayern: defineAsset('bayern', 'bayern.png', 'Bayern Munich', 'BAY', '#DC052D', 'football'),
  psg: defineAsset('psg', 'psg.png', 'Paris Saint-Germain', 'PSG', '#004170', 'football'),
  chelsea: defineAsset('chelsea', 'chelsea.png', 'Chelsea', 'CHE', '#034694', 'football'),
  man_utd: defineAsset('man_utd', 'man_utd.png', 'Manchester United', 'MUN', '#DA291C', 'football'),
  inter_milan: defineAsset('inter_milan', 'inter_milan.png', 'Inter Milan', 'INT', '#010E80', 'football'),
  ac_milan: defineAsset('ac_milan', 'ac_milan.png', 'AC Milan', 'ACM', '#FB090B', 'football'),
  tottenham: defineAsset('tottenham', 'tottenham.png', 'Tottenham Hotspur', 'TOT', '#E2E8F0', 'football'),
  dortmund: defineAsset('dortmund', 'dortmund.png', 'Borussia Dortmund', 'BVB', '#FDE100', 'football'),
  juventus: defineAsset('juventus', 'juventus.png', 'Juventus', 'JUV', '#F8FAFC', 'football'),
  atletico: defineAsset('atletico', 'atletico.png', 'Atletico Madrid', 'ATM', '#CB3524', 'football'),
  newcastle: defineAsset('newcastle', 'newcastle.png', 'Newcastle United', 'NEW', '#38BDF8', 'football'),
  aston_villa: defineAsset('aston_villa', 'aston_villa.png', 'Aston Villa', 'AVL', '#95BFE5', 'football'),
  brighton: defineAsset('brighton', 'brighton.png', 'Brighton & Hove Albion', 'BHA', '#0057B8', 'football'),
  west_ham: defineAsset('west_ham', 'west_ham.png', 'West Ham United', 'WHU', '#7A263A', 'football'),
  everton: defineAsset('everton', 'everton.png', 'Everton', 'EVE', '#003399', 'football'),
  fulham: defineAsset('fulham', 'fulham.png', 'Fulham', 'FUL', '#E2E8F0', 'football'),
  crystal_palace: defineAsset('crystal_palace', 'crystal_palace.png', 'Crystal Palace', 'CRY', '#1B458F', 'football'),
  brentford: defineAsset('brentford', 'brentford.png', 'Brentford', 'BRE', '#E30613', 'football'),
  wolves: defineAsset('wolves', 'wolves.png', 'Wolverhampton Wanderers', 'WOL', '#FDB913', 'football'),
  bournemouth: defineAsset('bournemouth', 'bournemouth.png', 'AFC Bournemouth', 'BOU', '#DA291C', 'football'),
  nottingham_forest: defineAsset('nottingham_forest', 'nottingham_forest.png', 'Nottingham Forest', 'NFO', '#DD0000', 'football'),
  leeds: defineAsset('leeds', 'leeds.png', 'Leeds United', 'LEE', '#FFCD00', 'football'),
  sunderland: defineAsset('sunderland', 'sunderland.png', 'Sunderland', 'SUN', '#EB172B', 'football'),
  ipswich: defineAsset('ipswich', 'ipswich.png', 'Ipswich Town', 'IPS', '#3A64A3', 'football'),
  coventry: defineAsset('coventry', 'coventry.png', 'Coventry City', 'COV', '#059DF4', 'football'),
  hull: defineAsset('hull', 'hull.png', 'Hull City', 'HUL', '#F5A12D', 'football'),
  premier_league: defineAsset('premier_league', 'premier_league.png', 'Premier League', 'EPL', '#A855F7', 'football'),
  ucl: defineAsset('ucl', 'ucl.png', 'UEFA Champions League', 'UCL', '#38BDF8', 'football'),
  mls: defineAsset('mls', 'mls.png', 'Major League Soccer', 'MLS', '#EF4444', 'football'),
  fifa: defineAsset('fifa', 'fifa.png', 'FIFA World Cup', 'FIFA', '#F59E0B', 'football'),
  laliga: defineAsset('laliga', 'laliga.png', 'LaLiga', 'LALIGA', '#FF4B44', 'football'),

  // --- Basketball (All 30 NBA Teams + NBA League) ---
  lakers: defineAsset('lakers', 'lakers.png', 'Los Angeles Lakers', 'LAL', '#FDB927', 'basketball'),
  celtics: defineAsset('celtics', 'celtics.png', 'Boston Celtics', 'BOS', '#007A33', 'basketball'),
  warriors: defineAsset('warriors', 'warriors.png', 'Golden State Warriors', 'GSW', '#1D428A', 'basketball'),
  nuggets: defineAsset('nuggets', 'nuggets.png', 'Denver Nuggets', 'DEN', '#FEC524', 'basketball'),
  mavericks: defineAsset('mavericks', 'mavericks.png', 'Dallas Mavericks', 'DAL', '#00538C', 'basketball'),
  bucks: defineAsset('bucks', 'bucks.png', 'Milwaukee Bucks', 'MIL', '#00471B', 'basketball'),
  knicks: defineAsset('knicks', 'knicks.png', 'New York Knicks', 'NYK', '#F58426', 'basketball'),
  heat: defineAsset('heat', 'heat.png', 'Miami Heat', 'MIA', '#98002E', 'basketball'),
  suns: defineAsset('suns', 'suns.png', 'Phoenix Suns', 'PHX', '#E56020', 'basketball'),
  thunder: defineAsset('thunder', 'thunder.png', 'Oklahoma City Thunder', 'OKC', '#007AC1', 'basketball'),
  cavaliers: defineAsset('cavaliers', 'cavaliers.png', 'Cleveland Cavaliers', 'CLE', '#860038', 'basketball'),
  spurs: defineAsset('spurs', 'spurs.png', 'San Antonio Spurs', 'SAS', '#C4CED4', 'basketball'),
  bulls: defineAsset('bulls', 'bulls.png', 'Chicago Bulls', 'CHI', '#CE1141', 'basketball'),
  sixers: defineAsset('sixers', 'sixers.png', 'Philadelphia 76ers', 'PHI', '#006BB6', 'basketball'),
  clippers: defineAsset('clippers', 'clippers.png', 'LA Clippers', 'LAC', '#C8102E', 'basketball'),
  timberwolves: defineAsset('timberwolves', 'timberwolves.png', 'Minnesota Timberwolves', 'MIN', '#236192', 'basketball'),
  rockets: defineAsset('rockets', 'rockets.png', 'Houston Rockets', 'HOU', '#CE1141', 'basketball'),
  pacers: defineAsset('pacers', 'pacers.png', 'Indiana Pacers', 'IND', '#FDBB30', 'basketball'),
  grizzlies: defineAsset('grizzlies', 'grizzlies.png', 'Memphis Grizzlies', 'MEM', '#5D76A9', 'basketball'),
  kings: defineAsset('kings', 'kings.png', 'Sacramento Kings', 'SAC', '#5A2D81', 'basketball'),
  hawks: defineAsset('hawks', 'hawks.png', 'Atlanta Hawks', 'ATL', '#E03A3E', 'basketball'),
  nets: defineAsset('nets', 'nets.png', 'Brooklyn Nets', 'BKN', '#E2E8F0', 'basketball'),
  magic: defineAsset('magic', 'magic.png', 'Orlando Magic', 'ORL', '#0077C0', 'basketball'),
  pistons: defineAsset('pistons', 'pistons.png', 'Detroit Pistons', 'DET', '#C8102E', 'basketball'),
  raptors: defineAsset('raptors', 'raptors.png', 'Toronto Raptors', 'TOR', '#CE1141', 'basketball'),
  pelicans: defineAsset('pelicans', 'pelicans.png', 'New Orleans Pelicans', 'NOP', '#85714D', 'basketball'),
  blazers: defineAsset('blazers', 'blazers.png', 'Portland Trail Blazers', 'POR', '#E03A3E', 'basketball'),
  jazz: defineAsset('jazz', 'jazz.png', 'Utah Jazz', 'UTA', '#F9A01B', 'basketball'),
  hornets: defineAsset('hornets', 'hornets.png', 'Charlotte Hornets', 'CHA', '#00788C', 'basketball'),
  wizards: defineAsset('wizards', 'wizards.png', 'Washington Wizards', 'WAS', '#E31837', 'basketball'),
  nba: defineAsset('nba', 'nba.png', 'NBA', 'NBA', '#F97316', 'basketball'),

  // --- NFL (All 32 NFL Teams + NFL League) ---
  chiefs: defineAsset('chiefs', 'chiefs.png', 'Kansas City Chiefs', 'KC', '#E31837', 'nfl'),
  '49ers': defineAsset('49ers', '49ers.png', 'San Francisco 49ers', 'SF', '#AA0000', 'nfl'),
  eagles: defineAsset('eagles', 'eagles.png', 'Philadelphia Eagles', 'PHI', '#004C54', 'nfl'),
  bills: defineAsset('bills', 'bills.png', 'Buffalo Bills', 'BUF', '#00338D', 'nfl'),
  ravens: defineAsset('ravens', 'ravens.png', 'Baltimore Ravens', 'BAL', '#241773', 'nfl'),
  lions: defineAsset('lions', 'lions.png', 'Detroit Lions', 'DET', '#0076B6', 'nfl'),
  cowboys: defineAsset('cowboys', 'cowboys.png', 'Dallas Cowboys', 'DAL', '#003594', 'nfl'),
  packers: defineAsset('packers', 'packers.png', 'Green Bay Packers', 'GB', '#FFB612', 'nfl'),
  bengals: defineAsset('bengals', 'bengals.png', 'Cincinnati Bengals', 'CIN', '#FB4F14', 'nfl'),
  texans: defineAsset('texans', 'texans.png', 'Houston Texans', 'HOU', '#A71930', 'nfl'),
  steelers: defineAsset('steelers', 'steelers.png', 'Pittsburgh Steelers', 'PIT', '#FFB612', 'nfl'),
  vikings: defineAsset('vikings', 'vikings.png', 'Minnesota Vikings', 'MIN', '#4F2683', 'nfl'),
  rams: defineAsset('rams', 'rams.png', 'Los Angeles Rams', 'LAR', '#FFA300', 'nfl'),
  bears: defineAsset('bears', 'bears.png', 'Chicago Bears', 'CHI', '#C83803', 'nfl'),
  browns: defineAsset('browns', 'browns.png', 'Cleveland Browns', 'CLE', '#FF3C00', 'nfl'),
  buccaneers: defineAsset('buccaneers', 'buccaneers.png', 'Tampa Bay Buccaneers', 'TB', '#D50A0A', 'nfl'),
  cardinals: defineAsset('cardinals', 'cardinals.png', 'Arizona Cardinals', 'ARI', '#97233F', 'nfl'),
  chargers: defineAsset('chargers', 'chargers.png', 'Los Angeles Chargers', 'LAC', '#0080C6', 'nfl'),
  colts: defineAsset('colts', 'colts.png', 'Indianapolis Colts', 'IND', '#002C5F', 'nfl'),
  commanders: defineAsset('commanders', 'commanders.png', 'Washington Commanders', 'WAS', '#5A1414', 'nfl'),
  broncos: defineAsset('broncos', 'broncos.png', 'Denver Broncos', 'DEN', '#FB4F14', 'nfl'),
  dolphins: defineAsset('dolphins', 'dolphins.png', 'Miami Dolphins', 'MIA', '#008E97', 'nfl'),
  falcons: defineAsset('falcons', 'falcons.png', 'Atlanta Falcons', 'ATL', '#A71930', 'nfl'),
  giants: defineAsset('giants', 'giants.png', 'New York Giants', 'NYG', '#0B2265', 'nfl'),
  jaguars: defineAsset('jaguars', 'jaguars.png', 'Jacksonville Jaguars', 'JAX', '#006778', 'nfl'),
  jets: defineAsset('jets', 'jets.png', 'New York Jets', 'NYJ', '#125740', 'nfl'),
  panthers: defineAsset('panthers', 'panthers.png', 'Carolina Panthers', 'CAR', '#0085CA', 'nfl'),
  patriots: defineAsset('patriots', 'patriots.png', 'New England Patriots', 'NE', '#C60C30', 'nfl'),
  raiders: defineAsset('raiders', 'raiders.png', 'Las Vegas Raiders', 'LV', '#A5ACAF', 'nfl'),
  saints: defineAsset('saints', 'saints.png', 'New Orleans Saints', 'NO', '#D3BC8D', 'nfl'),
  seahawks: defineAsset('seahawks', 'seahawks.png', 'Seattle Seahawks', 'SEA', '#69BE28', 'nfl'),
  titans: defineAsset('titans', 'titans.png', 'Tennessee Titans', 'TEN', '#4B92DB', 'nfl'),
  nfl: defineAsset('nfl', 'nfl.png', 'NFL', 'NFL', '#EF4444', 'nfl'),

  // --- Motorsport, Tennis & Combat ---
  f1: defineAsset('f1', 'f1.png', 'Formula 1', 'F1', '#E10600', 'motorsport'),
  ferrari: defineAsset('ferrari', 'ferrari.svg', 'Scuderia Ferrari', 'FER', '#DC0000', 'motorsport'),
  red_bull: defineAsset('red_bull', 'red_bull.svg', 'Red Bull Racing', 'RBR', '#FFCC00', 'motorsport'),
  mclaren: defineAsset('mclaren', 'mclaren.svg', 'McLaren Racing', 'MCL', '#FF8000', 'motorsport'),
  atp: defineAsset('atp', 'atp.png', 'ATP & WTA Tennis', 'ATP', '#84CC16', 'tennis'),
  ufc: defineAsset('ufc', 'ufc.png', 'UFC', 'UFC', '#D20A0A', 'culture'),

  // --- Crypto & Web3 ---
  btc: defineAsset('btc', 'btc.svg', 'Bitcoin', 'BTC', '#F7931A', 'crypto'),
  eth: defineAsset('eth', 'eth.svg', 'Ethereum', 'ETH', '#627EEA', 'crypto'),
  sol: defineAsset('sol', 'sol.svg', 'Solana', 'SOL', '#14F195', 'crypto'),
  xrp: defineAsset('xrp', 'xrp.svg', 'XRP', 'XRP', '#38BDF8', 'crypto'),
  doge: defineAsset('doge', 'doge.svg', 'Dogecoin', 'DOGE', '#C2A633', 'crypto'),
  ada: defineAsset('ada', 'ada.svg', 'Cardano', 'ADA', '#3B82F6', 'crypto'),
  avax: defineAsset('avax', 'avax.svg', 'Avalanche', 'AVAX', '#E84142', 'crypto'),
  link: defineAsset('link', 'link.svg', 'Chainlink', 'LINK', '#2A5ADA', 'crypto'),
  coinbase: defineAsset('coinbase', 'coinbase.svg', 'Coinbase', 'COIN', '#0052FF', 'crypto'),

  // --- Stocks, AI/Tech, Auth Brands & Macro/Category Emblems ---
  nvidia: defineAsset('nvidia', 'nvidia.svg', 'NVIDIA', 'NVDA', '#76B900', 'stocks'),
  apple: defineAsset('apple', 'apple.svg', 'Apple', 'AAPL', '#F5F5F7', 'stocks'),
  tesla: defineAsset('tesla', 'tesla.svg', 'Tesla', 'TSLA', '#E82127', 'stocks'),
  microsoft: defineAsset('microsoft', 'microsoft.svg', 'Microsoft', 'MSFT', '#00A4EF', 'stocks'),
  google: defineAsset('google', 'google.svg', 'Google', 'GOOG', '#4285F4', 'stocks'),
  meta: defineAsset('meta', 'meta.svg', 'Meta', 'META', '#0081FB', 'stocks'),
  amazon: defineAsset('amazon', 'amazon.svg', 'Amazon', 'AMZN', '#FF9900', 'stocks'),
  netflix: defineAsset('netflix', 'netflix.svg', 'Netflix', 'NFLX', '#E50914', 'stocks'),
  openai: defineAsset('openai', 'openai.svg', 'OpenAI', 'OAI', '#10A37F', 'ai_tech'),
  claude: defineAsset('claude', 'claude.svg', 'Claude / Anthropic', 'ANTH', '#D97757', 'ai_tech'),
  spacex: defineAsset('spacex', 'spacex.svg', 'SpaceX', 'SPX', '#F8FAFC', 'ai_tech'),
  xai: defineAsset('xai', 'xai.svg', 'xAI / Grok', 'XAI', '#F8FAFC', 'ai_tech'),
  kalshi: defineAsset('kalshi', 'kalshi.png', 'Kalshi', 'KALSHI', '#00D26A', 'macro'),
  fed: defineAsset('fed', 'fed.svg', 'Federal Reserve', 'FED', '#F59E0B', 'macro'),
  sp500: defineAsset('sp500', 'sp500.svg', 'S&P 500', 'SPX', '#10B981', 'stocks'),
  politics: defineAsset('politics', 'politics.svg', 'Global Politics', 'POL', '#3B82F6', 'politics'),
  culture: defineAsset('culture', 'culture.svg', 'Culture & Awards', 'CUL', '#EC4899', 'culture'),
  trending: defineAsset('trending', 'trending.svg', 'Trending Markets', 'HOT', '#38BDF8', 'trending'),
});

const LOGO_KEY_ALIASES = Object.freeze({
  bitcoin: 'btc',
  ethereum: 'eth',
  solana: 'sol',
  ripple: 'xrp',
  dogecoin: 'doge',
  cardano: 'ada',
  avalanche: 'avax',
  chainlink: 'link',
  niners: '49ers',
  sf49ers: '49ers',
  sixers: 'sixers',
  '76ers': 'sixers',
  manchester_city: 'man_city',
  manchester_united: 'man_utd',
  bayern_munich: 'bayern',
  borussia_dortmund: 'dortmund',
  atletico_madrid: 'atletico',
  tottenham_hotspur: 'tottenham',
  epl: 'premier_league',
  champions_league: 'ucl',
  formula1: 'f1',
  formula_1: 'f1',
  redbull: 'red_bull',
  tennis: 'atp',
  wta: 'atp',
  nvda: 'nvidia',
  aapl: 'apple',
  tsla: 'tesla',
  msft: 'microsoft',
  goog: 'google',
  googl: 'google',
  alphabet: 'google',
  amzn: 'amazon',
  nflx: 'netflix',
  anthropic: 'claude',
  grok: 'xai',
  fomc: 'fed',
  spx: 'sp500',
  random: 'trending',
});

export function getLogoAsset(key) {
  if (!key || typeof key !== 'string') {
    return LOGO_ASSETS.trending;
  }
  const normalized = key.trim().toLowerCase();
  if (LOGO_ASSETS[normalized]) {
    return LOGO_ASSETS[normalized];
  }
  const mapped = LOGO_KEY_ALIASES[normalized];
  return (mapped && LOGO_ASSETS[mapped]) || LOGO_ASSETS.trending;
}

export const AUTH_BRAND_LOGOS = Object.freeze({
  google: LOGO_ASSETS.google,
  kalshi: LOGO_ASSETS.kalshi,
  apple: LOGO_ASSETS.apple,
  coinbase: LOGO_ASSETS.coinbase,
});

export const CORE_CATEGORIES = Object.freeze([
  'football',
  'basketball',
  'nfl',
  'tennis',
  'motorsport',
  'crypto',
  'stocks',
  'macro',
  'ai_tech',
  'politics',
  'culture',
]);

export const PREDSWIPE_CATEGORY_ORDER = Object.freeze([
  'trending',
  ...CORE_CATEGORIES,
  'random',
]);

const buildCategoryVisual = ({
  id,
  name,
  subtitle,
  badgeText,
  heroKey,
  heroLogoKeys,
  accentColor,
  accentGradient,
  glowColor,
}) => {
  const heroLogo = LOGO_ASSETS[heroKey];
  const heroLogos = Object.freeze(heroLogoKeys.map((k) => LOGO_ASSETS[k]));
  return Object.freeze({
    id,
    name,
    label: name,
    subtitle,
    description: subtitle,
    badgeText,
    heroLogo,
    heroSrc: heroLogo.src,
    heroLogos,
    accentColor,
    accentGradient,
    glowColor,
  });
};

export const CATEGORY_VISUALS = Object.freeze({
  trending: buildCategoryVisual({
    id: 'trending',
    name: 'Trending',
    subtitle: 'Highest-velocity live markets right now',
    badgeText: 'TRENDING LIVE',
    heroKey: 'trending',
    heroLogoKeys: ['btc', 'lakers', 'nvidia', 'real_madrid'],
    accentColor: '#38BDF8',
    accentGradient: 'linear-gradient(135deg, #0EA5E9 0%, #6366F1 52%, #10B981 100%)',
    glowColor: 'rgba(56, 189, 248, 0.32)',
  }),
  football: buildCategoryVisual({
    id: 'football',
    name: 'Football',
    subtitle: 'Premier League, Champions League & World Cup',
    badgeText: 'FOOTBALL',
    heroKey: 'premier_league',
    heroLogoKeys: ['premier_league', 'ucl', 'real_madrid', 'arsenal'],
    accentColor: '#10B981',
    accentGradient: 'linear-gradient(135deg, #059669 0%, #10B981 55%, #38BDF8 100%)',
    glowColor: 'rgba(16, 185, 129, 0.32)',
  }),
  basketball: buildCategoryVisual({
    id: 'basketball',
    name: 'Basketball',
    subtitle: 'NBA matchups, playoffs & player props',
    badgeText: 'NBA • BASKETBALL',
    heroKey: 'nba',
    heroLogoKeys: ['nba', 'lakers', 'celtics', 'warriors'],
    accentColor: '#F97316',
    accentGradient: 'linear-gradient(135deg, #EA580C 0%, #F97316 55%, #FACC15 100%)',
    glowColor: 'rgba(249, 115, 22, 0.32)',
  }),
  nfl: buildCategoryVisual({
    id: 'nfl',
    name: 'NFL',
    subtitle: 'Sunday kickoffs, playoffs & Super Bowl',
    badgeText: 'NFL • FOOTBALL',
    heroKey: 'nfl',
    heroLogoKeys: ['nfl', 'chiefs', '49ers', 'eagles'],
    accentColor: '#EF4444',
    accentGradient: 'linear-gradient(135deg, #B91C1C 0%, #EF4444 55%, #F59E0B 100%)',
    glowColor: 'rgba(239, 68, 68, 0.32)',
  }),
  tennis: buildCategoryVisual({
    id: 'tennis',
    name: 'Tennis',
    subtitle: 'ATP, WTA tours & Grand Slam finals',
    badgeText: 'ATP • WTA TENNIS',
    heroKey: 'atp',
    heroLogoKeys: ['atp', 'fifa', 'ucl'],
    accentColor: '#84CC16',
    accentGradient: 'linear-gradient(135deg, #4D7C0F 0%, #84CC16 55%, #22D3EE 100%)',
    glowColor: 'rgba(132, 204, 22, 0.32)',
  }),
  motorsport: buildCategoryVisual({
    id: 'motorsport',
    name: 'Motorsport',
    subtitle: 'Formula 1 Grands Prix & constructors',
    badgeText: 'FORMULA 1',
    heroKey: 'f1',
    heroLogoKeys: ['f1', 'ferrari', 'red_bull', 'mclaren'],
    accentColor: '#E10600',
    accentGradient: 'linear-gradient(135deg, #991B1B 0%, #E10600 55%, #FF8000 100%)',
    glowColor: 'rgba(225, 6, 0, 0.32)',
  }),
  crypto: buildCategoryVisual({
    id: 'crypto',
    name: 'Crypto',
    subtitle: 'Bitcoin, Ethereum, Solana & token milestones',
    badgeText: 'CRYPTO • WEB3',
    heroKey: 'btc',
    heroLogoKeys: ['btc', 'eth', 'sol', 'coinbase'],
    accentColor: '#F7931A',
    accentGradient: 'linear-gradient(135deg, #D97706 0%, #F7931A 52%, #627EEA 100%)',
    glowColor: 'rgba(247, 147, 26, 0.32)',
  }),
  stocks: buildCategoryVisual({
    id: 'stocks',
    name: 'Stocks',
    subtitle: 'Mega-cap tech, S&P 500 & earnings beats',
    badgeText: 'EQUITIES • WALL ST',
    heroKey: 'sp500',
    heroLogoKeys: ['nvidia', 'apple', 'tesla', 'microsoft'],
    accentColor: '#06B6D4',
    accentGradient: 'linear-gradient(135deg, #0284C7 0%, #06B6D4 55%, #10B981 100%)',
    glowColor: 'rgba(6, 182, 212, 0.32)',
  }),
  macro: buildCategoryVisual({
    id: 'macro',
    name: 'Macro & Fed',
    subtitle: 'FOMC rate decisions, CPI inflation & GDP',
    badgeText: 'FOMC • MACRO',
    heroKey: 'fed',
    heroLogoKeys: ['fed', 'sp500', 'kalshi'],
    accentColor: '#F59E0B',
    accentGradient: 'linear-gradient(135deg, #0F766E 0%, #14B8A6 50%, #F59E0B 100%)',
    glowColor: 'rgba(245, 158, 11, 0.32)',
  }),
  ai_tech: buildCategoryVisual({
    id: 'ai_tech',
    name: 'AI & Space',
    subtitle: 'OpenAI, Claude, Grok, Nvidia & Starship',
    badgeText: 'FRONTIER AI & SPACE',
    heroKey: 'openai',
    heroLogoKeys: ['openai', 'claude', 'xai', 'spacex'],
    accentColor: '#10A37F',
    accentGradient: 'linear-gradient(135deg, #0D9488 0%, #10A37F 52%, #6366F1 100%)',
    glowColor: 'rgba(16, 163, 127, 0.32)',
  }),
  politics: buildCategoryVisual({
    id: 'politics',
    name: 'Politics',
    subtitle: 'Presidential races, Congress & world leaders',
    badgeText: 'ELECTIONS & POLICY',
    heroKey: 'politics',
    heroLogoKeys: ['politics', 'fed', 'kalshi'],
    accentColor: '#3B82F6',
    accentGradient: 'linear-gradient(135deg, #1D4ED8 0%, #3B82F6 52%, #EF4444 100%)',
    glowColor: 'rgba(59, 130, 246, 0.32)',
  }),
  culture: buildCategoryVisual({
    id: 'culture',
    name: 'Culture',
    subtitle: 'Oscars, Grammys, box office & UFC',
    badgeText: 'CULTURE & ENTERTAINMENT',
    heroKey: 'culture',
    heroLogoKeys: ['culture', 'netflix', 'ufc', 'apple'],
    accentColor: '#EC4899',
    accentGradient: 'linear-gradient(135deg, #9333EA 0%, #EC4899 55%, #F59E0B 100%)',
    glowColor: 'rgba(236, 72, 153, 0.32)',
  }),
  random: buildCategoryVisual({
    id: 'random',
    name: 'Random Mix',
    subtitle: 'High-conviction mix across all categories',
    badgeText: 'SURPRISE MIX',
    heroKey: 'trending',
    heroLogoKeys: ['btc', 'chiefs', 'arsenal', 'openai'],
    accentColor: '#A855F7',
    accentGradient: 'linear-gradient(135deg, #7C3AED 0%, #EC4899 52%, #06B6D4 100%)',
    glowColor: 'rgba(168, 85, 247, 0.32)',
  }),
});

// --- Sport-Scoped Kalshi Ticker Code Maps ---

const NBA_CODE_MAP = Object.freeze({
  ATL: 'hawks',
  BKN: 'nets',
  BRK: 'nets',
  BOS: 'celtics',
  CHA: 'hornets',
  CHI: 'bulls',
  CLE: 'cavaliers',
  DAL: 'mavericks',
  DEN: 'nuggets',
  DET: 'pistons',
  GSW: 'warriors',
  GS: 'warriors',
  HOU: 'rockets',
  IND: 'pacers',
  LAC: 'clippers',
  LAL: 'lakers',
  MEM: 'grizzlies',
  MIA: 'heat',
  MIL: 'bucks',
  MIN: 'timberwolves',
  NOP: 'pelicans',
  NO: 'pelicans',
  NYK: 'knicks',
  NY: 'knicks',
  OKC: 'thunder',
  ORL: 'magic',
  PHI: 'sixers',
  PHX: 'suns',
  PHO: 'suns',
  POR: 'blazers',
  SAC: 'kings',
  SAS: 'spurs',
  SA: 'spurs',
  TOR: 'raptors',
  UTA: 'jazz',
  UTAH: 'jazz',
  WAS: 'wizards',
  WSH: 'wizards',
});

const NFL_CODE_MAP = Object.freeze({
  ARI: 'cardinals',
  ATL: 'falcons',
  BAL: 'ravens',
  BUF: 'bills',
  CAR: 'panthers',
  CHI: 'bears',
  CIN: 'bengals',
  CLE: 'browns',
  DAL: 'cowboys',
  DEN: 'broncos',
  DET: 'lions',
  GB: 'packers',
  GNB: 'packers',
  HOU: 'texans',
  IND: 'colts',
  JAX: 'jaguars',
  JAC: 'jaguars',
  KC: 'chiefs',
  KAN: 'chiefs',
  LAC: 'chargers',
  LAR: 'rams',
  LA: 'rams',
  LV: 'raiders',
  LVR: 'raiders',
  MIA: 'dolphins',
  MIN: 'vikings',
  NE: 'patriots',
  NEP: 'patriots',
  NO: 'saints',
  NOS: 'saints',
  NYG: 'giants',
  NYJ: 'jets',
  PHI: 'eagles',
  PIT: 'steelers',
  SEA: 'seahawks',
  SF: '49ers',
  SFO: '49ers',
  TB: 'buccaneers',
  TAM: 'buccaneers',
  TEN: 'titans',
  WAS: 'commanders',
  WSH: 'commanders',
});

const SOCCER_CODE_MAP = Object.freeze({
  ARS: 'arsenal',
  RMA: 'real_madrid',
  MCI: 'man_city',
  MNC: 'man_city',
  LIV: 'liverpool',
  LFC: 'liverpool',
  BAR: 'barcelona',
  FCB: 'barcelona',
  BAY: 'bayern',
  BMU: 'bayern',
  PSG: 'psg',
  CHE: 'chelsea',
  CFC: 'chelsea',
  MUN: 'man_utd',
  MAN: 'man_utd',
  INT: 'inter_milan',
  ACM: 'ac_milan',
  MIL: 'ac_milan',
  TOT: 'tottenham',
  THFC: 'tottenham',
  BVB: 'dortmund',
  DOR: 'dortmund',
  JUV: 'juventus',
  ATM: 'atletico',
  NEW: 'newcastle',
  NWC: 'newcastle',
  AVL: 'aston_villa',
  BHA: 'brighton',
  BRI: 'brighton',
  WHU: 'west_ham',
  EVE: 'everton',
  FUL: 'fulham',
  CRY: 'crystal_palace',
  PAL: 'crystal_palace',
  BRE: 'brentford',
  WOL: 'wolves',
  BOU: 'bournemouth',
  NFO: 'nottingham_forest',
  NOT: 'nottingham_forest',
  LEE: 'leeds',
  SUN: 'sunderland',
  IPS: 'ipswich',
  COV: 'coventry',
  HUL: 'hull',
});

// --- Ticker Prefix Classifiers ---

const TICKER_CATEGORY_PREFIXES = [
  ['nfl', ['KXNFL', 'KXSB', 'KXSUPERBOWL', 'KXNCAAF', 'KXCFB']],
  ['basketball', ['KXNBA', 'KXWNBA', 'KXNCAAB', 'KXMARCHMADNESS', 'KXEUROLEAGUE', 'KXCBB']],
  [
    'football',
    [
      'KXEPL',
      'KXUCL',
      'KXLALIGA',
      'KXSERIEA',
      'KXBUNDESLIGA',
      'KXMLS',
      'KXFIFA',
      'KXWC',
      'KXWORLDCUP',
      'KXSOCCER',
      'KXEURO',
      'KXCOPA',
      'KXLIGUE1',
      'KXNFOOTBALL',
    ],
  ],
  [
    'tennis',
    [
      'KXATP',
      'KXWTA',
      'KXTENNIS',
      'KXNTENNIS',
      'KXWIMBLEDON',
      'KXUSOPEN',
      'KXUSO',
      'KXAO',
      'KXFO',
      'KXROLANDGARROS',
    ],
  ],
  ['motorsport', ['KXF1', 'KXFORMULA1', 'KXNASCAR', 'KXINDY', 'KXMOTOGP', 'KXDAYTONA']],
  [
    'crypto',
    [
      'KXBTC',
      'KXETH',
      'KXSOL',
      'KXDOGE',
      'KXXRP',
      'KXADA',
      'KXAVAX',
      'KXLINK',
      'KXCOIN',
      'KXCRYPTO',
      'KXNCRYPTO',
      'KXBNB',
    ],
  ],
  [
    'macro',
    [
      'KXFED',
      'KXFOMC',
      'KXCPI',
      'KXUSCPI',
      'KXPCE',
      'KXGDP',
      'KXNOMGDP',
      'KXU3',
      'KXPAYROLL',
      'KXJOBS',
      'KXRECESSION',
      'KXTARIFF',
    ],
  ],
  [
    'stocks',
    [
      'KXINX',
      'KXSP500',
      'KXSPY',
      'KXNASDAQ',
      'KXQQQ',
      'KXDJA',
      'KXDOW',
      'KXAAPL',
      'KXTSLA',
      'KXNVDA',
      'KXMSFT',
      'KXAMZN',
      'KXGOOG',
      'KXMETA',
      'KXNFLX',
      'KXIPO',
      'KXRAMP',
      'KXDEEL',
      'KXNSTOCKS',
    ],
  ],
  [
    'ai_tech',
    [
      'KXLLM',
      'KXAI',
      'KXOAI',
      'KXOPENAI',
      'KXGPT',
      'KXCLAUDE',
      'KXGEMINI',
      'KXGROK',
      'KXAGI',
      'KXELONMARS',
      'KXMARSVRAIL',
      'KXCOLONIZEMARS',
      'KXSPACEX',
      'KXSTARSHIP',
    ],
  ],
  [
    'politics',
    [
      'KXPRES',
      'KXPERSONPRES',
      'KXSENATE',
      'KXHOUSE',
      'KXGOV',
      'KXNEWPOPE',
      'KXXISUCCESSOR',
      'KXNEXTNATO',
      'KXNEXTUK',
      'KXISRAELPM',
      'KXNEXTDNC',
      'KXNEXTRNC',
      'KXSCOTUS',
    ],
  ],
  [
    'culture',
    [
      'KXUFC',
      'KXMMA',
      'KXOSCAR',
      'KXGRAMMY',
      'KXEMMY',
      'KXGTA',
      'KXPERFORMBOND',
      'KXACTOR',
      'KXBOXOFFICE',
      'KXSPOTIFY',
      'KXBILLBOARD',
    ],
  ],
];

const DIRECT_TICKER_ENTITY_PREFIXES = [
  ['KXBTC', 'btc'],
  ['KXETH', 'eth'],
  ['KXSOL', 'sol'],
  ['KXXRP', 'xrp'],
  ['KXDOGE', 'doge'],
  ['KXADA', 'ada'],
  ['KXAVAX', 'avax'],
  ['KXLINK', 'link'],
  ['KXCOIN', 'coinbase'],
  ['KXNVDA', 'nvidia'],
  ['KXAAPL', 'apple'],
  ['KXTSLA', 'tesla'],
  ['KXMSFT', 'microsoft'],
  ['KXGOOG', 'google'],
  ['KXMETA', 'meta'],
  ['KXAMZN', 'amazon'],
  ['KXNFLX', 'netflix'],
  ['KXINX', 'sp500'],
  ['KXSP500', 'sp500'],
  ['KXSPY', 'sp500'],
  ['KXFED', 'fed'],
  ['KXFOMC', 'fed'],
  ['KXCPI', 'fed'],
  ['KXUSCPI', 'fed'],
  ['KXPCE', 'fed'],
  ['KXGDP', 'fed'],
  ['KXNOMGDP', 'fed'],
  ['KXRECESSION', 'fed'],
  ['KXTARIFF', 'fed'],
  ['KXOPENAI', 'openai'],
  ['KXOAI', 'openai'],
  ['KXGPT', 'openai'],
  ['KXCLAUDE', 'claude'],
  ['KXGEMINI', 'google'],
  ['KXGROK', 'xai'],
  ['KXSPACEX', 'spacex'],
  ['KXSTARSHIP', 'spacex'],
  ['KXELONMARS', 'spacex'],
  ['KXCOLONIZEMARS', 'spacex'],
  ['KXMARSVRAIL', 'spacex'],
  ['KXUFC', 'ufc'],
];

const CATEGORY_TEXT_PATTERNS = [
  [
    'nfl',
    /\b(nfl|super bowl|ncaaf|afc|nfc|touchdown|quarterback|chiefs|49ers|niners|ravens|bills|bengals|eagles|cowboys|packers|lions|texans|steelers|vikings|seahawks|patriots|mahomes|josh allen|lamar jackson)\b/i,
  ],
  [
    'basketball',
    /\b(nba|wnba|ncaab|march madness|euroleague|basketball|lakers|celtics|warriors|knicks|bucks|nuggets|suns|mavericks|thunder|cavaliers|timberwolves|76ers|sixers|clippers|lebron|luka doncic|steph curry|jokic|giannis)\b/i,
  ],
  [
    'motorsport',
    /\b(f1|formula 1|formula one|grand prix|monaco gp|nascar|indycar|motogp|verstappen|leclerc|lando norris|scuderia ferrari|ferrari|mclaren|red bull racing)\b/i,
  ],
  [
    'tennis',
    /\b(tennis|atp|wta|wimbledon|roland garros|french open|australian open|us open tennis|grand slam|djokovic|alcaraz|sinner|nadal|federer|serena williams|osaka|medvedev|halep|thiem|sabalenka|swiatek|gauff)\b/i,
  ],
  [
    'football',
    /\b(premier league|champions league|la liga|laliga|serie a|bundesliga|ligue 1|mls|fifa|world cup|uefa|ballon d'or|soccer|arsenal|liverpool|manchester united|man utd|manchester city|man city|chelsea|tottenham|newcastle|aston villa|brighton|everton|west ham|fulham|crystal palace|brentford|bournemouth|nottingham forest|real madrid|barcelona|atletico|bayern|dortmund|juventus|inter milan|ac milan|psg|mbappe|messi|haaland|salah)\b/i,
  ],
  [
    'crypto',
    /\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge|xrp|ripple|cardano|ada|avalanche|avax|chainlink|polygon|crypto|cryptocurrency|blockchain|defi|stablecoin|memecoin|coinbase|satoshi)\b/i,
  ],
  [
    'ai_tech',
    /\b(openai|chatgpt|gpt-4|gpt-5|claude|anthropic|grok|xai|llm|agi|artificial intelligence|spacex|starship|colonize mars|mars mission)\b/i,
  ],
  [
    'macro',
    /\b(federal reserve|fomc|fed funds|fed rate|rate cut|rate hike|interest rate|jerome powell|cpi|pce|inflation|gdp|unemployment|nonfarm|payrolls|recession|tariff|treasury yield|central bank)\b/i,
  ],
  [
    'stocks',
    /\b(s&p 500|s&p|sp500|nasdaq|dow jones|ipo|stock|shares|market cap|earnings|apple|tesla|nvidia|microsoft|amazon|google|alphabet|meta platforms|meta stock|netflix)\b/i,
  ],
  [
    'politics',
    /\b(president|presidential|senate|senator|congress|house of representatives|governor|prime minister|parliament|supreme court|election|electoral|democrat|republican|nato|pope|ceasefire)\b/i,
  ],
  [
    'culture',
    /\b(ufc|mma|octagon|oscar|oscars|academy award|grammy|grammys|emmy|box office|movie|album|billboard|spotify|gta|james bond|taylor swift)\b/i,
  ],
];

// --- Sport-Scoped & Global Entity Matchers ---

const FOOTBALL_CLUB_PATTERNS = [
  ['man_city', /\b(manchester city|man\.?\s*city)\b/i],
  ['man_utd', /\b(manchester united|man\.?\s*utd|man\.?\s*united)\b/i],
  ['real_madrid', /\b(real madrid)\b/i],
  ['atletico', /\b(atl[eé]tico(?:\s+madrid)?)\b/i],
  ['inter_milan', /\b(inter milan|internazionale)\b/i],
  ['ac_milan', /\b(ac milan)\b/i],
  ['aston_villa', /\b(aston villa)\b/i],
  ['west_ham', /\b(west ham(?:\s+united)?)\b/i],
  ['crystal_palace', /\b(crystal palace)\b/i],
  ['nottingham_forest', /\b(nottingham forest|nott'?m forest)\b/i],
  ['bayern', /\b(bayern(?:\s+munich|\s+m[uü]nchen)?)\b/i],
  ['dortmund', /\b(borussia dortmund|dortmund|bvb)\b/i],
  ['psg', /\b(paris saint[- ]germain|psg)\b/i],
  ['tottenham', /\b(tottenham(?:\s+hotspur)?|hotspur|spurs)\b/i],
  ['arsenal', /\b(arsenal|gunners)\b/i],
  ['liverpool', /\b(liverpool)\b/i],
  ['barcelona', /\b(fc barcelona|barcelona|bar[cç]a)\b/i],
  ['chelsea', /\b(chelsea)\b/i],
  ['juventus', /\b(juventus|juve)\b/i],
  ['newcastle', /\b(newcastle(?:\s+united)?)\b/i],
  ['brighton', /\b(brighton(?:\s*&\s*hove albion)?)\b/i],
  ['everton', /\b(everton)\b/i],
  ['fulham', /\b(fulham)\b/i],
  ['brentford', /\b(brentford)\b/i],
  ['wolves', /\b(wolverhampton(?:\s+wanderers)?|wolves)\b/i],
  ['bournemouth', /\b(bournemouth)\b/i],
  ['leeds', /\b(leeds(?:\s+united)?)\b/i],
  ['sunderland', /\b(sunderland)\b/i],
  ['ipswich', /\b(ipswich(?:\s+town)?)\b/i],
  ['coventry', /\b(coventry(?:\s+city)?)\b/i],
  ['hull', /\b(hull(?:\s+city)?)\b/i],
];

const NBA_TEAM_PATTERNS = [
  ['lakers', /\b(los angeles lakers|la lakers|l\.a\.\s*lakers|lakers|lebron(?:\s+james)?|luka doncic)\b/i],
  ['celtics', /\b(boston celtics|celtics|jayson tatum)\b/i],
  ['warriors', /\b(golden state(?:\s+warriors)?|warriors|steph(?:en)? curry)\b/i],
  ['nuggets', /\b(denver nuggets|nuggets|nikola jokic|jokic)\b/i],
  ['mavericks', /\b(dallas mavericks|mavericks|mavs)\b/i],
  ['bucks', /\b(milwaukee bucks|bucks|giannis)\b/i],
  ['knicks', /\b(new york knicks|ny knicks|knicks|jalen brunson)\b/i],
  ['heat', /\b(miami heat|the heat|\bheat\b)\b/i],
  ['suns', /\b(phoenix suns|suns|kevin durant|devin booker)\b/i],
  ['thunder', /\b(oklahoma city(?:\s+thunder)?|okc thunder|thunder|shai gilgeous)\b/i],
  ['cavaliers', /\b(cleveland cavaliers|cavaliers|cavs)\b/i],
  ['spurs', /\b(san antonio(?:\s+spurs)?|spurs|wembanyama|wemby)\b/i],
  ['bulls', /\b(chicago bulls|bulls)\b/i],
  ['sixers', /\b(philadelphia 76ers|76ers|sixers|joel embiid)\b/i],
  ['clippers', /\b(la clippers|los angeles clippers|clippers)\b/i],
  ['timberwolves', /\b(minnesota timberwolves|timberwolves|twolves|anthony edwards)\b/i],
  ['rockets', /\b(houston rockets|rockets)\b/i],
  ['pacers', /\b(indiana pacers|pacers)\b/i],
  ['grizzlies', /\b(memphis grizzlies|grizzlies)\b/i],
  ['kings', /\b(sacramento kings|kings)\b/i],
  ['hawks', /\b(atlanta hawks|hawks)\b/i],
  ['nets', /\b(brooklyn nets|nets)\b/i],
  ['magic', /\b(orlando magic|magic)\b/i],
  ['pistons', /\b(detroit pistons|pistons)\b/i],
  ['raptors', /\b(toronto raptors|raptors)\b/i],
  ['pelicans', /\b(new orleans pelicans|pelicans)\b/i],
  ['blazers', /\b(portland trail blazers|trail blazers|blazers)\b/i],
  ['jazz', /\b(utah jazz|jazz)\b/i],
  ['hornets', /\b(charlotte hornets|hornets)\b/i],
  ['wizards', /\b(washington wizards|wizards)\b/i],
];

const NFL_TEAM_PATTERNS = [
  ['chiefs', /\b(kansas city(?:\s+chiefs)?|chiefs|mahomes)\b/i],
  ['49ers', /\b(san francisco(?:\s+49ers)?|49ers|niners)\b/i],
  ['eagles', /\b(philadelphia eagles|eagles|jalen hurts)\b/i],
  ['bills', /\b(buffalo bills|bills|josh allen)\b/i],
  ['ravens', /\b(baltimore ravens|ravens|lamar jackson)\b/i],
  ['lions', /\b(detroit lions|lions)\b/i],
  ['cowboys', /\b(dallas cowboys|cowboys)\b/i],
  ['packers', /\b(green bay(?:\s+packers)?|packers)\b/i],
  ['bengals', /\b(cincinnati bengals|bengals|joe burrow)\b/i],
  ['texans', /\b(houston texans|texans)\b/i],
  ['steelers', /\b(pittsburgh steelers|steelers)\b/i],
  ['vikings', /\b(minnesota vikings|vikings)\b/i],
  ['rams', /\b(los angeles rams|la rams|rams)\b/i],
  ['bears', /\b(chicago bears|bears)\b/i],
  ['browns', /\b(cleveland browns|browns)\b/i],
  ['buccaneers', /\b(tampa bay(?:\s+buccaneers)?|buccaneers|bucs)\b/i],
  ['cardinals', /\b(arizona cardinals|cardinals)\b/i],
  ['chargers', /\b(los angeles chargers|la chargers|chargers)\b/i],
  ['colts', /\b(indianapolis colts|colts)\b/i],
  ['commanders', /\b(washington commanders|commanders)\b/i],
  ['broncos', /\b(denver broncos|broncos)\b/i],
  ['dolphins', /\b(miami dolphins|dolphins)\b/i],
  ['falcons', /\b(atlanta falcons|falcons)\b/i],
  ['giants', /\b(new york giants|ny giants|giants)\b/i],
  ['jaguars', /\b(jacksonville jaguars|jaguars)\b/i],
  ['jets', /\b(new york jets|ny jets|jets)\b/i],
  ['panthers', /\b(carolina panthers|panthers)\b/i],
  ['patriots', /\b(new england(?:\s+patriots)?|patriots)\b/i],
  ['raiders', /\b(las vegas raiders|raiders)\b/i],
  ['saints', /\b(new orleans saints|saints)\b/i],
  ['seahawks', /\b(seattle seahawks|seahawks)\b/i],
  ['titans', /\b(tennessee titans|titans)\b/i],
];

const MOTORSPORT_PATTERNS = [
  ['ferrari', /\b(scuderia ferrari|ferrari|leclerc|lewis hamilton)\b/i],
  ['red_bull', /\b(red bull(?:\s+racing)?|verstappen)\b/i],
  ['mclaren', /\b(mclaren|lando norris|piastri)\b/i],
];

const CRYPTO_PATTERNS = [
  ['btc', /\b(bitcoin|btc|satoshi)\b/i],
  ['eth', /\b(ethereum|eth|ether)\b/i],
  ['sol', /\b(solana|sol)\b/i],
  ['xrp', /\b(xrp|ripple)\b/i],
  ['doge', /\b(dogecoin|doge)\b/i],
  ['ada', /\b(cardano|ada)\b/i],
  ['avax', /\b(avalanche|avax)\b/i],
  ['link', /\b(chainlink|link)\b/i],
  ['coinbase', /\b(coinbase)\b/i],
];

const CORPORATE_AI_MACRO_PATTERNS = [
  ['openai', /\b(openai|chatgpt|gpt-4|gpt-5|o1|o3|sam altman)\b/i],
  ['claude', /\b(claude|anthropic)\b/i],
  ['spacex', /\b(spacex|starship|falcon 9|colonize mars|mars mission|elon.*mars)\b/i],
  ['xai', /\b(xai|grok)\b/i],
  ['nvidia', /\b(nvidia|nvda|jensen huang|blackwell)\b/i],
  ['apple', /\b(apple|aapl|iphone)\b/i],
  ['tesla', /\b(tesla|tsla|cybertruck|robotaxi)\b/i],
  ['microsoft', /\b(microsoft|msft)\b/i],
  ['google', /\b(google|alphabet|goog|googl|gemini|deepmind)\b/i],
  ['meta', /\b(meta(?:\s+platforms|\s+stock)?|facebook|instagram|llama)\b/i],
  ['amazon', /\b(amazon|amzn|aws)\b/i],
  ['netflix', /\b(netflix|nflx)\b/i],
  ['coinbase', /\b(coinbase|coin)\b/i],
  ['fed', /\b(federal reserve|fomc|fed\b|jerome powell|rate cut|rate hike|interest rate|cpi|pce|inflation|gdp|nonfarm|payrolls|recession|tariff)\b/i],
  ['sp500', /\b(s&p\s*500|s&p|sp500|nasdaq|dow jones)\b/i],
  ['ufc', /\b(ufc|mma|octagon)\b/i],
];

const MATCHUP_CONNECTOR_REGEX =
  /\b(vs\.?|v\.|versus|at|beat|beats|defeat|defeats|outperform|outperforms|flip|overtake|surpass|against)\b|@/i;

function getUpperCodes(market) {
  if (!market || typeof market !== 'object') return [];
  return [market.series_ticker, market.event_ticker, market.ticker]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().toUpperCase());
}

function getCombinedText(market) {
  if (!market || typeof market !== 'object') return '';
  return [
    market.matchInfo,
    market.event_title,
    market.title,
    market.question,
    market.subtitle,
    market.yes_sub_title,
  ]
    .filter((v) => typeof v === 'string' && v.trim().length > 0)
    .join(' ');
}

export function inferMarketCategory(market) {
  if (!market || typeof market !== 'object') {
    return 'trending';
  }

  const upperCodes = getUpperCodes(market);
  for (const [slug, prefixes] of TICKER_CATEGORY_PREFIXES) {
    for (const code of upperCodes) {
      if (prefixes.some((prefix) => code.startsWith(prefix))) {
        return slug;
      }
    }
  }

  const rawCategory =
    typeof market.category === 'string' ? market.category.trim().toLowerCase() : '';
  if (CORE_CATEGORIES.includes(rawCategory)) {
    return rawCategory;
  }

  const combinedText = getCombinedText(market);
  if (combinedText) {
    for (const [slug, regex] of CATEGORY_TEXT_PATTERNS) {
      if (regex.test(combinedText)) {
        return slug;
      }
    }
  }

  if (rawCategory === 'trending' || rawCategory === 'random') {
    return rawCategory;
  }

  if (upperCodes.length === 0 && !combinedText && !rawCategory) {
    return 'trending';
  }

  return 'culture';
}

function resolveFootballLeagueAsset(upperCodes, combinedText) {
  for (const code of upperCodes) {
    if (code.startsWith('KXUCL')) return LOGO_ASSETS.ucl;
    if (code.startsWith('KXEPL')) return LOGO_ASSETS.premier_league;
    if (code.startsWith('KXLALIGA')) return LOGO_ASSETS.laliga;
    if (code.startsWith('KXMLS')) return LOGO_ASSETS.mls;
    if (code.startsWith('KXFIFA') || code.startsWith('KXWC') || code.startsWith('KXWORLDCUP')) {
      return LOGO_ASSETS.fifa;
    }
  }
  if (/\b(champions league|ucl|uefa)\b/i.test(combinedText)) return LOGO_ASSETS.ucl;
  if (/\b(la liga|laliga)\b/i.test(combinedText)) return LOGO_ASSETS.laliga;
  if (/\b(mls|major league soccer)\b/i.test(combinedText)) return LOGO_ASSETS.mls;
  if (/\b(fifa|world cup)\b/i.test(combinedText)) return LOGO_ASSETS.fifa;
  return LOGO_ASSETS.premier_league;
}

function resolveLeagueFallback(category, upperCodes, combinedText) {
  switch (category) {
    case 'football':
      return resolveFootballLeagueAsset(upperCodes, combinedText);
    case 'basketball':
      return LOGO_ASSETS.nba;
    case 'nfl':
      return LOGO_ASSETS.nfl;
    case 'tennis':
      return LOGO_ASSETS.atp;
    case 'motorsport':
      return LOGO_ASSETS.f1;
    case 'crypto':
      return LOGO_ASSETS.btc;
    case 'stocks':
      return LOGO_ASSETS.sp500;
    case 'macro':
      return LOGO_ASSETS.fed;
    case 'ai_tech':
      return LOGO_ASSETS.openai;
    case 'politics':
      return LOGO_ASSETS.politics;
    case 'culture':
      if (
        upperCodes.some((c) => c.startsWith('KXUFC') || c.startsWith('KXMMA')) ||
        /\b(ufc|mma|octagon)\b/i.test(combinedText)
      ) {
        return LOGO_ASSETS.ufc;
      }
      return LOGO_ASSETS.culture;
    default:
      return LOGO_ASSETS.trending;
  }
}

/**
 * Partition concatenated matchup code (e.g. `26DEC30LALBOS` -> `LALBOS` -> `['lakers', 'celtics']`)
 * after stripping the leading YYMMMDD date token.
 */
function parseTickerMatchupTeams(market, codeMap) {
  const rawTicker =
    (typeof market?.ticker === 'string' && market.ticker) ||
    (typeof market?.event_ticker === 'string' && market.event_ticker) ||
    '';
  if (!rawTicker) return [];

  const parts = rawTicker.trim().toUpperCase().split('-');
  if (parts.length < 2) return [];

  // Strip leading YYMMMDD (and optional game number/time digits)
  const middle = parts[1].replace(/^\d{2}[A-Z]{3}\d{2,6}/, '');
  if (middle.length >= 4 && middle.length <= 8) {
    // Prefer balanced splits (e.g. 3+3) before asymmetric splits (e.g. 2+3)
    const candidateSplits = [];
    for (let i = 2; i <= middle.length - 2; i += 1) {
      const left = middle.slice(0, i);
      const right = middle.slice(i);
      const keyA = codeMap[left];
      const keyB = codeMap[right];
      if (keyA && keyB && keyA !== keyB) {
        const balanceScore = Math.abs(left.length - right.length);
        candidateSplits.push({ balanceScore, pair: [keyA, keyB] });
      }
    }
    if (candidateSplits.length > 0) {
      candidateSplits.sort((a, b) => a.balanceScore - b.balanceScore);
      return candidateSplits[0].pair;
    }
  }

  // Fallback: check outcome suffix (e.g. `-LAL`) or `market.teamName`
  const suffix = parts.length >= 3 ? parts[parts.length - 1] : '';
  const teamCode =
    (typeof market?.teamName === 'string' && market.teamName.trim().toUpperCase()) || suffix;
  if (teamCode && codeMap[teamCode]) {
    return [codeMap[teamCode]];
  }

  return [];
}

function findOrderedPatternMatches(text, patternEntries) {
  if (!text) return [];
  const found = [];
  const seenKeys = new Set();

  for (const [key, regex] of patternEntries) {
    const match = regex.exec(text);
    if (match && !seenKeys.has(key)) {
      seenKeys.add(key);
      found.push({ key, index: match.index });
    }
  }

  found.sort((a, b) => a.index - b.index);
  return found.map((item) => item.key);
}

function resolveFocusTeamFromSuffix(market, codeMap) {
  if (!market || !codeMap) return null;
  const rawTicker = typeof market.ticker === 'string' ? market.ticker.trim().toUpperCase() : '';
  const suffix = rawTicker.includes('-') ? rawTicker.split('-').pop() : '';
  const candidate =
    (typeof market.teamName === 'string' && market.teamName.trim().toUpperCase()) || suffix;
  const key = candidate && codeMap[candidate];
  return key ? LOGO_ASSETS[key] : null;
}

/**
 * Pure deterministic resolver returning authentic crests/logos for any Kalshi market or question.
 */
export function resolveEventLogos(market) {
  const safeMarket = market && typeof market === 'object' ? market : {};
  const category = inferMarketCategory(safeMarket);
  const upperCodes = getUpperCodes(safeMarket);
  const combinedText = getCombinedText(safeMarket);
  const categoryVisual = CATEGORY_VISUALS[category] || CATEGORY_VISUALS.trending;
  const leagueLogo = resolveLeagueFallback(category, upperCodes, combinedText);

  let matchedKeys = [];
  let allowImplicitPairMatchup = false;
  let focusLogo = null;

  // 1. Sport-scoped resolution (matchups & single-team props)
  if (category === 'basketball') {
    allowImplicitPairMatchup = true;
    matchedKeys = parseTickerMatchupTeams(safeMarket, NBA_CODE_MAP);
    focusLogo = resolveFocusTeamFromSuffix(safeMarket, NBA_CODE_MAP);
    if (matchedKeys.length < 2) {
      const textMatches = findOrderedPatternMatches(combinedText, NBA_TEAM_PATTERNS);
      for (const k of textMatches) {
        if (!matchedKeys.includes(k)) matchedKeys.push(k);
      }
    }
  } else if (category === 'nfl') {
    allowImplicitPairMatchup = true;
    matchedKeys = parseTickerMatchupTeams(safeMarket, NFL_CODE_MAP);
    focusLogo = resolveFocusTeamFromSuffix(safeMarket, NFL_CODE_MAP);
    if (matchedKeys.length < 2) {
      const textMatches = findOrderedPatternMatches(combinedText, NFL_TEAM_PATTERNS);
      for (const k of textMatches) {
        if (!matchedKeys.includes(k)) matchedKeys.push(k);
      }
    }
  } else if (category === 'football') {
    allowImplicitPairMatchup = true;
    matchedKeys = parseTickerMatchupTeams(safeMarket, SOCCER_CODE_MAP);
    focusLogo = resolveFocusTeamFromSuffix(safeMarket, SOCCER_CODE_MAP);
    if (matchedKeys.length < 2) {
      const textMatches = findOrderedPatternMatches(combinedText, FOOTBALL_CLUB_PATTERNS);
      for (const k of textMatches) {
        if (!matchedKeys.includes(k)) matchedKeys.push(k);
      }
    }
  } else if (category === 'motorsport') {
    allowImplicitPairMatchup = true;
    matchedKeys = findOrderedPatternMatches(combinedText, MOTORSPORT_PATTERNS);
  }

  // 2. Direct Kalshi ticker prefix entity resolution (Crypto, Stocks, AI, Macro, UFC)
  if (matchedKeys.length === 0) {
    for (const [prefix, assetKey] of DIRECT_TICKER_ENTITY_PREFIXES) {
      if (upperCodes.some((code) => code.startsWith(prefix))) {
        matchedKeys.push(assetKey);
        break;
      }
    }
  }

  // 3. Text-based entity resolution for Crypto, Stocks, AI/Tech, Macro & cross-category cards
  if (category === 'crypto') {
    const cryptoMatches = findOrderedPatternMatches(combinedText, CRYPTO_PATTERNS);
    for (const k of cryptoMatches) {
      if (!matchedKeys.includes(k)) matchedKeys.push(k);
    }
  } else if (
    category === 'stocks' ||
    category === 'ai_tech' ||
    category === 'macro' ||
    category === 'culture' ||
    matchedKeys.length === 0
  ) {
    const corpMatches = findOrderedPatternMatches(combinedText, [
      ...CORPORATE_AI_MACRO_PATTERNS,
      ...CRYPTO_PATTERNS,
    ]);
    for (const k of corpMatches) {
      if (!matchedKeys.includes(k)) matchedKeys.push(k);
    }
  }

  const isMatchup =
    matchedKeys.length >= 2 &&
    (allowImplicitPairMatchup || MATCHUP_CONNECTOR_REGEX.test(combinedText));

  const isSportsLeague =
    category === 'football' ||
    category === 'basketball' ||
    category === 'nfl' ||
    category === 'tennis' ||
    category === 'motorsport';

  const badgeDomainPrefix = isSportsLeague
    ? leagueLogo.shortLabel
    : categoryVisual.name.toUpperCase();

  if (isMatchup) {
    const teamA = LOGO_ASSETS[matchedKeys[0]] || leagueLogo;
    const teamB = LOGO_ASSETS[matchedKeys[1]] || leagueLogo;
    return {
      primaryLogo: teamA,
      secondaryLogo: teamB,
      primarySrc: teamA.src,
      secondarySrc: teamB.src,
      isMatchup: true,
      matchupTeams: [teamA, teamB],
      matchupLabel: `${teamA.label} vs ${teamB.label}`,
      focusLogo: focusLogo || teamA,
      leagueLogo,
      leagueSrc: leagueLogo.src,
      category,
      accentColor: teamA.accentColor || categoryVisual.accentColor,
      secondaryAccentColor: teamB.accentColor || categoryVisual.accentColor,
      badgeText: `${badgeDomainPrefix} • ${teamA.shortLabel} VS ${teamB.shortLabel}`,
    };
  }

  const primaryLogo =
    (matchedKeys.length > 0 && LOGO_ASSETS[matchedKeys[0]]) ||
    leagueLogo ||
    categoryVisual.heroLogo ||
    LOGO_ASSETS.trending;

  const hasSpecificEntity =
    matchedKeys.length > 0 &&
    (!isSportsLeague || primaryLogo.key !== leagueLogo.key);

  const badgeText = hasSpecificEntity
    ? `${badgeDomainPrefix} • ${primaryLogo.label.toUpperCase()}`
    : categoryVisual.badgeText;

  return {
    primaryLogo,
    secondaryLogo: null,
    primarySrc: primaryLogo.src,
    secondarySrc: null,
    isMatchup: false,
    matchupTeams: [],
    matchupLabel: null,
    focusLogo: primaryLogo,
    leagueLogo,
    leagueSrc: leagueLogo.src,
    category,
    accentColor: primaryLogo.accentColor || categoryVisual.accentColor,
    secondaryAccentColor: null,
    badgeText,
  };
}

export default {
  LOGO_ASSETS,
  CATEGORY_VISUALS,
  AUTH_BRAND_LOGOS,
  CORE_CATEGORIES,
  PREDSWIPE_CATEGORY_ORDER,
  getLogoAsset,
  inferMarketCategory,
  resolveEventLogos,
};
