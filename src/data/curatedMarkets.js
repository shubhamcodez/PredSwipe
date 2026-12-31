/**
 * PredSwipe Curated 44-Market Multi-Category Deck (4 Markets x 11 Core Categories)
 *
 * Used seamlessly behind live `/api/discover` Kalshi v2 markets so every category is rich,
 * realistic, and immediately tradeable in Live or Offline/Paper mode without blank decks.
 */

import { CORE_CATEGORIES, inferMarketCategory } from './logoRegistry';

const makeMarket = ({
  ticker,
  event_ticker,
  series_ticker,
  category,
  event_title,
  title,
  subtitle,
  yes_sub_title,
  yes_bid,
  yes_ask,
  volume_24h,
  liquidity,
  open_interest,
  close_time,
  rules_primary,
}) => {
  const no_bid = 100 - yes_ask;
  const no_ask = 100 - yes_bid;
  const mid = (yes_bid + yes_ask) / 2;
  return Object.freeze({
    ticker,
    event_ticker,
    series_ticker,
    category,
    event_title,
    title,
    question: title,
    subtitle,
    yes_sub_title: yes_sub_title || 'Yes',
    no_sub_title: 'No',
    yes_bid,
    yes_ask,
    no_bid,
    no_ask,
    last_price: Math.round(mid),
    price: Number((mid / 100).toFixed(4)),
    volume: Math.round(volume_24h * 3.4),
    volume_24h,
    liquidity,
    open_interest,
    close_time,
    rules_primary,
    status: 'open',
    is_live_kalshi: false,
  });
};

export const CURATED_MARKETS = Object.freeze([
  // --- 1. FOOTBALL (SOCCER) ---
  makeMarket({
    ticker: 'KXEPLGAME-27JAN04ARSCHE-ARS',
    event_ticker: 'KXEPLGAME-27JAN04ARSCHE',
    series_ticker: 'KXEPLGAME',
    category: 'football',
    event_title: 'Arsenal vs Chelsea — Premier League Matchweek',
    title: 'Will Arsenal defeat Chelsea at Emirates Stadium?',
    subtitle: 'Premier League • Regulation 90 Minutes + Stoppage',
    yes_sub_title: 'Arsenal Win',
    yes_bid: 57,
    yes_ask: 59,
    volume_24h: 184200,
    liquidity: 62400,
    open_interest: 241000,
    close_time: '2027-01-04T16:30:00Z',
    rules_primary: 'Resolves to Yes if Arsenal wins full-time regulation play against Chelsea per official Premier League match data. Draws and Chelsea wins resolve to No.',
  }),
  makeMarket({
    ticker: 'KXLALIGAGAME-27JAN11RMABAR-RMA',
    event_ticker: 'KXLALIGAGAME-27JAN11RMABAR',
    series_ticker: 'KXLALIGAGAME',
    category: 'football',
    event_title: 'Real Madrid vs FC Barcelona — El Clasico',
    title: 'Will Real Madrid beat FC Barcelona in El Clasico?',
    subtitle: 'LaLiga • Santiago Bernabeu',
    yes_sub_title: 'Real Madrid Win',
    yes_bid: 51,
    yes_ask: 53,
    volume_24h: 229500,
    liquidity: 81000,
    open_interest: 312000,
    close_time: '2027-01-11T20:00:00Z',
    rules_primary: 'Resolves to Yes if Real Madrid defeats FC Barcelona in regulation 90 minutes plus injury time.',
  }),
  makeMarket({
    ticker: 'KXEPLGAME-27JAN18MCILIV-MCI',
    event_ticker: 'KXEPLGAME-27JAN18MCILIV',
    series_ticker: 'KXEPLGAME',
    category: 'football',
    event_title: 'Manchester City vs Liverpool — Premier League Clash',
    title: 'Will Manchester City defeat Liverpool at the Etihad?',
    subtitle: 'Premier League Title Race • Full-Time Result',
    yes_sub_title: 'Man City Win',
    yes_bid: 48,
    yes_ask: 50,
    volume_24h: 196800,
    liquidity: 74500,
    open_interest: 289000,
    close_time: '2027-01-18T16:30:00Z',
    rules_primary: 'Resolves to Yes if Manchester City scores more goals than Liverpool at full-time whistle.',
  }),
  makeMarket({
    ticker: 'KXUCL-27JAN22BAYPSG-BAY',
    event_ticker: 'KXUCL-27JAN22BAYPSG',
    series_ticker: 'KXUCL',
    category: 'football',
    event_title: 'Bayern Munich vs Paris Saint-Germain — UEFA Champions League',
    title: 'Will Bayern Munich win vs Paris Saint-Germain in UCL play?',
    subtitle: 'UEFA Champions League League Phase',
    yes_sub_title: 'Bayern Win',
    yes_bid: 54,
    yes_ask: 56,
    volume_24h: 143900,
    liquidity: 53200,
    open_interest: 198400,
    close_time: '2027-01-22T20:00:00Z',
    rules_primary: 'Resolves to Yes if Bayern Munich wins the scheduled UEFA Champions League match against PSG.',
  }),

  // --- 2. BASKETBALL (NBA) ---
  makeMarket({
    ticker: 'KXNBAGAME-27JAN02LALBOS-LAL',
    event_ticker: 'KXNBAGAME-27JAN02LALBOS',
    series_ticker: 'KXNBAGAME',
    category: 'basketball',
    event_title: 'Los Angeles Lakers vs Boston Celtics — NBA Primetime',
    title: 'Will the Los Angeles Lakers defeat the Boston Celtics?',
    subtitle: 'NBA Regular Season • Includes Overtime',
    yes_sub_title: 'Lakers Win',
    yes_bid: 43,
    yes_ask: 45,
    volume_24h: 318400,
    liquidity: 109000,
    open_interest: 412000,
    close_time: '2027-01-03T03:00:00Z',
    rules_primary: 'Resolves to Yes if the Los Angeles Lakers defeat the Boston Celtics including any overtime periods per NBA.com official box score.',
  }),
  makeMarket({
    ticker: 'KXNBAGAME-27JAN03GSWDEN-GSW',
    event_ticker: 'KXNBAGAME-27JAN03GSWDEN',
    series_ticker: 'KXNBAGAME',
    category: 'basketball',
    event_title: 'Golden State Warriors vs Denver Nuggets',
    title: 'Will the Golden State Warriors beat the Denver Nuggets?',
    subtitle: 'NBA Western Conference Showdown • Chase Center',
    yes_sub_title: 'Warriors Win',
    yes_bid: 46,
    yes_ask: 48,
    volume_24h: 245100,
    liquidity: 88200,
    open_interest: 326000,
    close_time: '2027-01-04T03:30:00Z',
    rules_primary: 'Resolves to Yes if Golden State wins the game against Denver per official NBA final score.',
  }),
  makeMarket({
    ticker: 'KXNBAGAME-27JAN05NYKMIL-NYK',
    event_ticker: 'KXNBAGAME-27JAN05NYKMIL',
    series_ticker: 'KXNBAGAME',
    category: 'basketball',
    event_title: 'New York Knicks vs Milwaukee Bucks',
    title: 'Will the New York Knicks defeat the Milwaukee Bucks at MSG?',
    subtitle: 'NBA Eastern Conference • Madison Square Garden',
    yes_sub_title: 'Knicks Win',
    yes_bid: 58,
    yes_ask: 60,
    volume_24h: 189300,
    liquidity: 67500,
    open_interest: 254000,
    close_time: '2027-01-06T00:30:00Z',
    rules_primary: 'Resolves to Yes if the New York Knicks win the scheduled game against the Milwaukee Bucks.',
  }),
  makeMarket({
    ticker: 'KXNBAGAME-27JAN07OKCDAL-OKC',
    event_ticker: 'KXNBAGAME-27JAN07OKCDAL',
    series_ticker: 'KXNBAGAME',
    category: 'basketball',
    event_title: 'Oklahoma City Thunder vs Dallas Mavericks',
    title: 'Will the Oklahoma City Thunder defeat the Dallas Mavericks?',
    subtitle: 'NBA Western Conference Rivalry • Includes OT',
    yes_sub_title: 'Thunder Win',
    yes_bid: 63,
    yes_ask: 65,
    volume_24h: 212700,
    liquidity: 79400,
    open_interest: 295000,
    close_time: '2027-01-08T01:00:00Z',
    rules_primary: 'Resolves to Yes if Oklahoma City Thunder defeats Dallas Mavericks per official NBA game result.',
  }),

  // --- 3. NFL ---
  makeMarket({
    ticker: 'KXNFLGAME-27JAN05KCSF-KC',
    event_ticker: 'KXNFLGAME-27JAN05KCSF',
    series_ticker: 'KXNFLGAME',
    category: 'nfl',
    event_title: 'Kansas City Chiefs vs San Francisco 49ers',
    title: 'Will the Kansas City Chiefs defeat the San Francisco 49ers?',
    subtitle: 'NFL Heavyweight Matchup • Includes Overtime',
    yes_sub_title: 'Chiefs Win',
    yes_bid: 55,
    yes_ask: 57,
    volume_24h: 402000,
    liquidity: 148000,
    open_interest: 590000,
    close_time: '2027-01-05T21:25:00Z',
    rules_primary: 'Resolves to Yes if the Kansas City Chiefs win the game against the San Francisco 49ers per NFL.com official results.',
  }),
  makeMarket({
    ticker: 'KXNFLGAME-27JAN05BUFBAL-BUF',
    event_ticker: 'KXNFLGAME-27JAN05BUFBAL',
    series_ticker: 'KXNFLGAME',
    category: 'nfl',
    event_title: 'Buffalo Bills vs Baltimore Ravens',
    title: 'Will the Buffalo Bills beat the Baltimore Ravens?',
    subtitle: 'NFL AFC Contender Clash • Highmark Stadium',
    yes_sub_title: 'Bills Win',
    yes_bid: 51,
    yes_ask: 53,
    volume_24h: 356000,
    liquidity: 121000,
    open_interest: 478000,
    close_time: '2027-01-06T01:20:00Z',
    rules_primary: 'Resolves to Yes if the Buffalo Bills defeat the Baltimore Ravens including overtime.',
  }),
  makeMarket({
    ticker: 'KXNFLGAME-27JAN11PHIDET-PHI',
    event_ticker: 'KXNFLGAME-27JAN11PHIDET',
    series_ticker: 'KXNFLGAME',
    category: 'nfl',
    event_title: 'Philadelphia Eagles vs Detroit Lions',
    title: 'Will the Philadelphia Eagles defeat the Detroit Lions?',
    subtitle: 'NFL NFC Showdown • Includes Overtime',
    yes_sub_title: 'Eagles Win',
    yes_bid: 47,
    yes_ask: 49,
    volume_24h: 288400,
    liquidity: 96000,
    open_interest: 382000,
    close_time: '2027-01-11T21:30:00Z',
    rules_primary: 'Resolves to Yes if the Philadelphia Eagles defeat the Detroit Lions per official NFL game book.',
  }),
  makeMarket({
    ticker: 'KXSB-27FEB14-KC',
    event_ticker: 'KXSB-27FEB14',
    series_ticker: 'KXSB',
    category: 'nfl',
    event_title: 'Pro Football Championship Winner',
    title: 'Will the Kansas City Chiefs win the Super Bowl?',
    subtitle: 'NFL Championship Futures • SoFi Stadium',
    yes_sub_title: 'Chiefs Championship',
    yes_bid: 22,
    yes_ask: 24,
    volume_24h: 512000,
    liquidity: 194000,
    open_interest: 940000,
    close_time: '2027-02-14T23:30:00Z',
    rules_primary: 'Resolves to Yes if the Kansas City Chiefs win the 2026-27 NFL Super Bowl championship game.',
  }),

  // --- 4. TENNIS ---
  makeMarket({
    ticker: 'KXAO-27JAN-SINNER',
    event_ticker: 'KXAO-27JAN-MENS',
    series_ticker: 'KXAO',
    category: 'tennis',
    event_title: 'Australian Open Men’s Singles Title',
    title: 'Will Jannik Sinner win the Australian Open Men’s Singles title?',
    subtitle: 'ATP Grand Slam • Melbourne Park Hard Court',
    yes_sub_title: 'Sinner Champion',
    yes_bid: 37,
    yes_ask: 39,
    volume_24h: 134500,
    liquidity: 48900,
    open_interest: 215000,
    close_time: '2027-01-31T08:30:00Z',
    rules_primary: 'Resolves to Yes if Jannik Sinner wins the Men’s Singles trophy at the Australian Open.',
  }),
  makeMarket({
    ticker: 'KXATPMATCH-27JAN-ALCDJO-ALC',
    event_ticker: 'KXATPMATCH-27JAN-ALCDJO',
    series_ticker: 'KXATPMATCH',
    category: 'tennis',
    event_title: 'Carlos Alcaraz vs Novak Djokovic — Grand Slam Semifinal',
    title: 'Will Carlos Alcaraz defeat Novak Djokovic in their next Grand Slam match?',
    subtitle: 'ATP Tour • Head-to-Head Match Winner',
    yes_sub_title: 'Alcaraz Win',
    yes_bid: 61,
    yes_ask: 63,
    volume_24h: 118200,
    liquidity: 42100,
    open_interest: 164000,
    close_time: '2027-01-29T08:30:00Z',
    rules_primary: 'Resolves to Yes if Carlos Alcaraz advances as official match winner against Novak Djokovic.',
  }),
  makeMarket({
    ticker: 'KXWTAMATCH-27JAN-SABSWI-SAB',
    event_ticker: 'KXWTAMATCH-27JAN-SABSWI',
    series_ticker: 'KXWTAMATCH',
    category: 'tennis',
    event_title: 'Aryna Sabalenka vs Iga Swiatek — WTA Hard Court Final',
    title: 'Will Aryna Sabalenka win the Australian Open Women’s Singles title?',
    subtitle: 'WTA Grand Slam • Rod Laver Arena',
    yes_sub_title: 'Sabalenka Win',
    yes_bid: 34,
    yes_ask: 36,
    volume_24h: 96400,
    liquidity: 37500,
    open_interest: 142000,
    close_time: '2027-01-30T08:30:00Z',
    rules_primary: 'Resolves to Yes if Aryna Sabalenka wins the Australian Open Women’s Singles Championship.',
  }),
  makeMarket({
    ticker: 'KXWIMBLEDON-27JUL-ALCARAZ',
    event_ticker: 'KXWIMBLEDON-27JUL',
    series_ticker: 'KXWIMBLEDON',
    category: 'tennis',
    event_title: 'Wimbledon Championships Men’s Singles',
    title: 'Will Carlos Alcaraz capture the Wimbledon Men’s Singles title?',
    subtitle: 'All England Club • Grass Court Major',
    yes_sub_title: 'Alcaraz Title',
    yes_bid: 39,
    yes_ask: 41,
    volume_24h: 84200,
    liquidity: 34800,
    open_interest: 178000,
    close_time: '2027-07-11T13:00:00Z',
    rules_primary: 'Resolves to Yes if Carlos Alcaraz wins the Gentlemen’s Singles Championship at Wimbledon.',
  }),

  // --- 5. MOTORSPORT ---
  makeMarket({
    ticker: 'KXF1-27AUSGP-LEC',
    event_ticker: 'KXF1-27AUSGP',
    series_ticker: 'KXF1',
    category: 'motorsport',
    event_title: 'Scuderia Ferrari vs Red Bull Racing — F1 Season Opener',
    title: 'Will Scuderia Ferrari win the Formula 1 Australian Grand Prix?',
    subtitle: 'FIA Formula 1 World Championship • Melbourne',
    yes_sub_title: 'Ferrari Victory',
    yes_bid: 33,
    yes_ask: 35,
    volume_24h: 152800,
    liquidity: 57200,
    open_interest: 234000,
    close_time: '2027-03-14T04:00:00Z',
    rules_primary: 'Resolves to Yes if a Scuderia Ferrari driver is classified 1st by the FIA at the Australian Grand Prix.',
  }),
  makeMarket({
    ticker: 'KXF1-27WDC-VER',
    event_ticker: 'KXF1-27WDC',
    series_ticker: 'KXF1',
    category: 'motorsport',
    event_title: 'Formula 1 World Drivers’ Championship',
    title: 'Will Max Verstappen with Red Bull Racing win the F1 Drivers’ Championship?',
    subtitle: 'FIA Formula 1 Season-Long Drivers’ Standings',
    yes_sub_title: 'Verstappen WDC',
    yes_bid: 41,
    yes_ask: 43,
    volume_24h: 198400,
    liquidity: 76000,
    open_interest: 365000,
    close_time: '2027-12-05T13:00:00Z',
    rules_primary: 'Resolves to Yes if Max Verstappen wins the FIA Formula One World Drivers’ Championship.',
  }),
  makeMarket({
    ticker: 'KXF1-27WCC-MCL',
    event_ticker: 'KXF1-27WCC',
    series_ticker: 'KXF1',
    category: 'motorsport',
    event_title: 'McLaren Racing vs Scuderia Ferrari — F1 Constructors’ Title',
    title: 'Will McLaren Racing outscore Scuderia Ferrari in the F1 Constructors’ Standings?',
    subtitle: 'Formula 1 Constructors’ Head-to-Head',
    yes_sub_title: 'McLaren Ahead',
    yes_bid: 52,
    yes_ask: 54,
    volume_24h: 124600,
    liquidity: 49300,
    open_interest: 192000,
    close_time: '2027-12-05T13:00:00Z',
    rules_primary: 'Resolves to Yes if McLaren finishes ahead of Scuderia Ferrari in official FIA Constructors’ points.',
  }),
  makeMarket({
    ticker: 'KXF1-27MONACO-NOR',
    event_ticker: 'KXF1-27MONACO',
    series_ticker: 'KXF1',
    category: 'motorsport',
    event_title: 'Monaco Grand Prix Podium & Pole',
    title: 'Will Lando Norris (McLaren) finish on the podium at the Monaco Grand Prix?',
    subtitle: 'Circuit de Monaco • Top-3 Classification',
    yes_sub_title: 'Top 3 Finish',
    yes_bid: 58,
    yes_ask: 60,
    volume_24h: 88900,
    liquidity: 36100,
    open_interest: 138000,
    close_time: '2027-05-23T13:00:00Z',
    rules_primary: 'Resolves to Yes if Lando Norris is classified 1st, 2nd, or 3rd in the official FIA Monaco GP result.',
  }),

  // --- 6. CRYPTO ---
  makeMarket({
    ticker: 'KXBTC-27MAR31-T125000',
    event_ticker: 'KXBTC-27MAR31',
    series_ticker: 'KXBTC',
    category: 'crypto',
    event_title: 'Bitcoin Q1 Price Milestone',
    title: 'Will Bitcoin trade above $125,000 before March 31, 2027?',
    subtitle: 'CF Benchmarks BRTI • Spot BTC/USD Index',
    yes_sub_title: 'BTC > $125K',
    yes_bid: 62,
    yes_ask: 64,
    volume_24h: 684000,
    liquidity: 265000,
    open_interest: 1420000,
    close_time: '2027-03-31T23:59:00Z',
    rules_primary: 'Resolves to Yes if the CF Bitcoin Real-Time Index (BRTI) prints strictly above $125,000.00 prior to expiration.',
  }),
  makeMarket({
    ticker: 'KXETH-27MAR31-T5000',
    event_ticker: 'KXETH-27MAR31',
    series_ticker: 'KXETH',
    category: 'crypto',
    event_title: 'Ethereum Q1 Breakout Target',
    title: 'Will Ethereum reach $5,000 before the end of Q1 2027?',
    subtitle: 'CF Ether-Dollar Real-Time Index • ETH/USD',
    yes_sub_title: 'ETH >= $5,000',
    yes_bid: 44,
    yes_ask: 46,
    volume_24h: 418000,
    liquidity: 172000,
    open_interest: 890000,
    close_time: '2027-03-31T23:59:00Z',
    rules_primary: 'Resolves to Yes if the CF Ether-Dollar Real-Time Index reaches at least $5,000.00 before March 31, 2027 23:59 UTC.',
  }),
  makeMarket({
    ticker: 'KXSOL-27MAR31-T350',
    event_ticker: 'KXSOL-27MAR31',
    series_ticker: 'KXSOL',
    category: 'crypto',
    event_title: 'Solana Network & Spot Price Milestone',
    title: 'Will Solana trade above $350 in Q1 2027?',
    subtitle: 'Solana Spot Reference Index • SOL/USD',
    yes_sub_title: 'SOL > $350',
    yes_bid: 38,
    yes_ask: 40,
    volume_24h: 312500,
    liquidity: 118000,
    open_interest: 615000,
    close_time: '2027-03-31T23:59:00Z',
    rules_primary: 'Resolves to Yes if the reference SOL/USD index exceeds $350.00 at any one-second tick prior to settlement.',
  }),
  makeMarket({
    ticker: 'KXXRP-27Q1-T400',
    event_ticker: 'KXXRP-27Q1',
    series_ticker: 'KXXRP',
    category: 'crypto',
    event_title: 'XRP Spot ETF & Price Target',
    title: 'Will XRP hit $4.00 before April 1, 2027?',
    subtitle: 'XRP/USD Spot Reference Benchmark',
    yes_sub_title: 'XRP >= $4.00',
    yes_bid: 31,
    yes_ask: 33,
    volume_24h: 229000,
    liquidity: 92000,
    open_interest: 470000,
    close_time: '2027-04-01T00:00:00Z',
    rules_primary: 'Resolves to Yes if the benchmark XRP/USD spot index prints $4.00 or higher prior to April 1, 2027.',
  }),

  // --- 7. STOCKS ---
  makeMarket({
    ticker: 'KXNVDA-27Q1-BEAT',
    event_ticker: 'KXNVDA-27Q1',
    series_ticker: 'KXNVDA',
    category: 'stocks',
    event_title: 'NVIDIA Quarterly Revenue & Market Cap',
    title: 'Will NVIDIA remain the #1 largest public company by market cap on March 31?',
    subtitle: 'Equities • Nasdaq: NVDA Closing Capitalization',
    yes_sub_title: 'NVDA #1 Cap',
    yes_bid: 56,
    yes_ask: 58,
    volume_24h: 394000,
    liquidity: 154000,
    open_interest: 780000,
    close_time: '2027-03-31T20:00:00Z',
    rules_primary: 'Resolves to Yes if NVIDIA Corp (NVDA) holds the highest closing U.S. equity market capitalization on March 31, 2027.',
  }),
  makeMarket({
    ticker: 'KXSP500-27JUN30-6800',
    event_ticker: 'KXSP500-27JUN30',
    series_ticker: 'KXSP500',
    category: 'stocks',
    event_title: 'S&P 500 Mid-Year Index Level',
    title: 'Will the S&P 500 close above 6,800 before June 30, 2027?',
    subtitle: 'S&P Dow Jones Indices • SPX Daily Close',
    yes_sub_title: 'SPX > 6,800',
    yes_bid: 64,
    yes_ask: 66,
    volume_24h: 342000,
    liquidity: 139000,
    open_interest: 710000,
    close_time: '2027-06-30T20:00:00Z',
    rules_primary: 'Resolves to Yes if the official daily closing value of the S&P 500 Index exceeds 6,800.00 on any trading day through June 30, 2027.',
  }),
  makeMarket({
    ticker: 'KXTSLA-27Q1-450',
    event_ticker: 'KXTSLA-27Q1',
    series_ticker: 'KXTSLA',
    category: 'stocks',
    event_title: 'Tesla Autonomous Fleet & Share Price',
    title: 'Will Tesla (TSLA) close above $450 per share in Q1 2027?',
    subtitle: 'Nasdaq Official Closing Print • Split-Adjusted',
    yes_sub_title: 'TSLA > $450',
    yes_bid: 42,
    yes_ask: 44,
    volume_24h: 276000,
    liquidity: 104000,
    open_interest: 525000,
    close_time: '2027-03-31T20:00:00Z',
    rules_primary: 'Resolves to Yes if Tesla Inc. common stock records an official Nasdaq closing price above $450.00 (split-adjusted) in Q1 2027.',
  }),
  makeMarket({
    ticker: 'KXAAPL-27Q1-275',
    event_ticker: 'KXAAPL-27Q1',
    series_ticker: 'KXAAPL',
    category: 'stocks',
    event_title: 'Apple Intelligence Cycle & Share Target',
    title: 'Will Apple (AAPL) reach $275 per share before April 2027?',
    subtitle: 'Nasdaq Official Regular-Hours Trade • AAPL',
    yes_sub_title: 'AAPL >= $275',
    yes_bid: 49,
    yes_ask: 51,
    volume_24h: 198000,
    liquidity: 86000,
    open_interest: 430000,
    close_time: '2027-03-31T20:00:00Z',
    rules_primary: 'Resolves to Yes if Apple Inc. trades at or above $275.00 during regular Nasdaq market hours before April 1, 2027.',
  }),

  // --- 8. MACRO & FED ---
  makeMarket({
    ticker: 'KXFED-27JAN29-CUT25',
    event_ticker: 'KXFED-27JAN29',
    series_ticker: 'KXFED',
    category: 'macro',
    event_title: 'January FOMC Federal Funds Rate Decision',
    title: 'Will the Federal Reserve cut interest rates by 25 bps at the January FOMC meeting?',
    subtitle: 'Federal Open Market Committee • Target Range Decision',
    yes_sub_title: '25 bps Rate Cut',
    yes_bid: 36,
    yes_ask: 38,
    volume_24h: 592000,
    liquidity: 248000,
    open_interest: 1310000,
    close_time: '2027-01-29T19:00:00Z',
    rules_primary: 'Resolves to Yes if the Federal Open Market Committee lowers the target federal funds rate range by 25 basis points at its January 2027 meeting.',
  }),
  makeMarket({
    ticker: 'KXUSCPI-27JAN-BELOW26',
    event_ticker: 'KXUSCPI-27JAN',
    series_ticker: 'KXUSCPI',
    category: 'macro',
    event_title: 'U.S. Headline CPI Year-over-Year Print',
    title: 'Will U.S. YoY CPI inflation print at or below 2.6% in the next BLS release?',
    subtitle: 'Bureau of Labor Statistics • Consumer Price Index',
    yes_sub_title: 'CPI <= 2.6%',
    yes_bid: 58,
    yes_ask: 60,
    volume_24h: 314000,
    liquidity: 132000,
    open_interest: 640000,
    close_time: '2027-01-15T13:30:00Z',
    rules_primary: 'Resolves to Yes if BLS reports unadjusted 12-month All-Items CPI-U at 2.6% or lower.',
  }),
  makeMarket({
    ticker: 'KXGDP-27Q1-ABOVE25',
    event_ticker: 'KXGDP-27Q1',
    series_ticker: 'KXGDP',
    category: 'macro',
    event_title: 'U.S. Real GDP Annualized Growth',
    title: 'Will U.S. Real GDP growth exceed 2.5% annualized in the Q1 advance estimate?',
    subtitle: 'Bureau of Economic Analysis • Real GDP SAAR',
    yes_sub_title: 'GDP > 2.5%',
    yes_bid: 52,
    yes_ask: 54,
    volume_24h: 186000,
    liquidity: 78000,
    open_interest: 390000,
    close_time: '2027-04-29T12:30:00Z',
    rules_primary: 'Resolves to Yes if BEA’s advance estimate of Q1 2027 Real GDP annualized growth is strictly above 2.5%.',
  }),
  makeMarket({
    ticker: 'KXPAYROLL-27JAN-ABOVE180K',
    event_ticker: 'KXPAYROLL-27JAN',
    series_ticker: 'KXPAYROLL',
    category: 'macro',
    event_title: 'U.S. Nonfarm Payrolls Monthly Jobs Report',
    title: 'Will U.S. Nonfarm Payrolls add more than 180,000 jobs in the next report?',
    subtitle: 'BLS Employment Situation • Headline Payrolls',
    yes_sub_title: 'Jobs > 180K',
    yes_bid: 47,
    yes_ask: 49,
    volume_24h: 221000,
    liquidity: 94000,
    open_interest: 455000,
    close_time: '2027-01-08T13:30:00Z',
    rules_primary: 'Resolves to Yes if total nonfarm payroll employment increases by strictly more than 180,000 in the initial BLS release.',
  }),

  // --- 9. AI & SPACE ---
  makeMarket({
    ticker: 'KXLLM-27Q1-GROKVSGPT',
    event_ticker: 'KXLLM-27Q1',
    series_ticker: 'KXLLM',
    category: 'ai_tech',
    event_title: 'Chatbot Arena #1 Frontier Model Leaderboard',
    title: 'Will xAI Grok or OpenAI hold #1 overall on Chatbot Arena on March 31?',
    subtitle: 'LMSYS Chatbot Arena • Overall Elo Rank #1',
    yes_sub_title: 'Grok / OpenAI #1',
    yes_bid: 68,
    yes_ask: 70,
    volume_24h: 446000,
    liquidity: 168000,
    open_interest: 820000,
    close_time: '2027-03-31T23:59:00Z',
    rules_primary: 'Resolves to Yes if an xAI or OpenAI model holds sole or tied #1 rank on the official LMSYS Chatbot Arena leaderboard.',
  }),
  makeMarket({
    ticker: 'KXCLAUDE-27Q1-CODING',
    event_ticker: 'KXCLAUDE-27Q1',
    series_ticker: 'KXCLAUDE',
    category: 'ai_tech',
    event_title: 'SWE-bench Verified Frontier Coding Benchmark',
    title: 'Will Anthropic Claude exceed 82% on SWE-bench Verified before Q2 2027?',
    subtitle: 'Frontier Software Engineering Benchmark',
    yes_sub_title: 'Claude > 82%',
    yes_bid: 61,
    yes_ask: 63,
    volume_24h: 289000,
    liquidity: 105000,
    open_interest: 510000,
    close_time: '2027-03-31T23:59:00Z',
    rules_primary: 'Resolves to Yes if a publicly released Anthropic Claude model posts a verified score strictly above 82.0% on SWE-bench Verified.',
  }),
  makeMarket({
    ticker: 'KXSTARSHIP-27Q1-TOWERCATCH',
    event_ticker: 'KXSTARSHIP-27Q1',
    series_ticker: 'KXSTARSHIP',
    category: 'ai_tech',
    event_title: 'SpaceX Starship Orbital Flight & Mechazilla Catch',
    title: 'Will SpaceX successfully catch both Super Heavy and Starship on a Q1 flight?',
    subtitle: 'SpaceX Starbase Boca Chica • Orbital Test Program',
    yes_sub_title: 'Dual Tower Catch',
    yes_bid: 45,
    yes_ask: 47,
    volume_24h: 372000,
    liquidity: 141000,
    open_interest: 695000,
    close_time: '2027-03-31T23:59:00Z',
    rules_primary: 'Resolves to Yes if SpaceX completes both booster catch and ship catch/landing without loss of vehicle before April 1, 2027.',
  }),
  makeMarket({
    ticker: 'KXGROK-27Q1-REALTIMEVOICE',
    event_ticker: 'KXGROK-27Q1',
    series_ticker: 'KXGROK',
    category: 'ai_tech',
    event_title: 'xAI Next-Generation Multimodal Release',
    title: 'Will xAI release a new flagship Grok model before March 15, 2027?',
    subtitle: 'xAI Official API & Consumer GA Launch',
    yes_sub_title: 'GA Before Mar 15',
    yes_bid: 71,
    yes_ask: 73,
    volume_24h: 264000,
    liquidity: 98000,
    open_interest: 460000,
    close_time: '2027-03-15T23:59:00Z',
    rules_primary: 'Resolves to Yes if xAI makes a new flagship Grok model generally available via API or consumer web before March 15, 2027.',
  }),

  // --- 10. POLITICS ---
  makeMarket({
    ticker: 'KXSENATE-27Q1-AIBILL',
    event_ticker: 'KXSENATE-27Q1',
    series_ticker: 'KXSENATE',
    category: 'politics',
    event_title: 'U.S. Congress Federal AI & Market Structure Legislation',
    title: 'Will the U.S. Senate pass a bipartisan digital asset market structure bill in H1 2027?',
    subtitle: 'Capitol Hill • Roll-Call Senate Passage',
    yes_sub_title: 'Senate Passage',
    yes_bid: 46,
    yes_ask: 48,
    volume_24h: 238000,
    liquidity: 93000,
    open_interest: 540000,
    close_time: '2027-06-30T23:59:00Z',
    rules_primary: 'Resolves to Yes if the U.S. Senate passes comprehensive federal digital asset market structure legislation on or before June 30, 2027.',
  }),
  makeMarket({
    ticker: 'KXSCOTUS-27JUN-TECH',
    event_ticker: 'KXSCOTUS-27JUN',
    series_ticker: 'KXSCOTUS',
    category: 'politics',
    event_title: 'U.S. Supreme Court Term Administrative Law Ruling',
    title: 'Will the Supreme Court issue a unanimous 9-0 opinion in a major tech regulatory case this term?',
    subtitle: 'Supreme Court of the United States • October Term',
    yes_sub_title: 'Unanimous Ruling',
    yes_bid: 53,
    yes_ask: 55,
    volume_24h: 112000,
    liquidity: 44000,
    open_interest: 210000,
    close_time: '2027-06-30T20:00:00Z',
    rules_primary: 'Resolves to Yes if SCOTUS issues a 9-0 decision in an argued technology or telecommunications docket case before term recess.',
  }),
  makeMarket({
    ticker: 'KXNEXTNATO-27-DEFENSE3',
    event_ticker: 'KXNEXTNATO-27',
    series_ticker: 'KXNEXTNATO',
    category: 'politics',
    event_title: 'NATO Summit Defense Spending Benchmark',
    title: 'Will NATO adopt a formal 3.0% GDP alliance defense spending target at its 2027 summit?',
    subtitle: 'International Policy • Official Summit Communique',
    yes_sub_title: '3.0% Target Adopted',
    yes_bid: 39,
    yes_ask: 41,
    volume_24h: 164000,
    liquidity: 61000,
    open_interest: 315000,
    close_time: '2027-07-15T18:00:00Z',
    rules_primary: 'Resolves to Yes if the official NATO Summit Communique establishes at least 3.0% of GDP as the alliance defense benchmark.',
  }),
  makeMarket({
    ticker: 'KXHOUSE-27Q1-BUDGET',
    event_ticker: 'KXHOUSE-27Q1',
    series_ticker: 'KXHOUSE',
    category: 'politics',
    event_title: 'Federal Appropriations & Shutdown Watch',
    title: 'Will Congress enact full-year appropriations without a federal shutdown in Q1 2027?',
    subtitle: 'U.S. House & Senate Fiscal Deadline',
    yes_sub_title: 'No Q1 Shutdown',
    yes_bid: 62,
    yes_ask: 64,
    volume_24h: 295000,
    liquidity: 116000,
    open_interest: 620000,
    close_time: '2027-03-31T23:59:00Z',
    rules_primary: 'Resolves to Yes if no lapse in federal appropriations causing OPM furloughs occurs during Q1 2027.',
  }),

  // --- 11. CULTURE & ENTERTAINMENT ---
  makeMarket({
    ticker: 'KXUFC-312-MAIN-KO',
    event_ticker: 'KXUFC-312',
    series_ticker: 'KXUFC',
    category: 'culture',
    event_title: 'UFC Numbered Pay-Per-View Main Event',
    title: 'Will the next UFC Championship main event end by KO/TKO or submission inside 5 rounds?',
    subtitle: 'UFC Octagon • Inside-the-Distance Finish',
    yes_sub_title: 'Finish Inside 5R',
    yes_bid: 57,
    yes_ask: 59,
    volume_24h: 208000,
    liquidity: 79000,
    open_interest: 345000,
    close_time: '2027-02-07T05:00:00Z',
    rules_primary: 'Resolves to Yes if the scheduled 5-round UFC main event ends via KO, TKO, or submission prior to the judges’ scorecards.',
  }),
  makeMarket({
    ticker: 'KXOSCAR-27MAR-BESTPIC',
    event_ticker: 'KXOSCAR-27MAR',
    series_ticker: 'KXOSCAR',
    category: 'culture',
    event_title: '99th Academy Awards — Best Picture Race',
    title: 'Will a theatrical sci-fi or epic drama win Best Picture at the Oscars?',
    subtitle: 'Academy of Motion Picture Arts & Sciences • Dolby Theatre',
    yes_sub_title: 'Yes • Best Picture',
    yes_bid: 49,
    yes_ask: 51,
    volume_24h: 176000,
    liquidity: 68000,
    open_interest: 390000,
    close_time: '2027-03-07T23:59:00Z',
    rules_primary: 'Resolves per the official Academy Awards envelope announcement for Best Picture.',
  }),
  makeMarket({
    ticker: 'KXGTA-27-OPENING3B',
    event_ticker: 'KXGTA-27',
    series_ticker: 'KXGTA',
    category: 'culture',
    event_title: 'Grand Theft Auto VI Launch Week Revenue',
    title: 'Will Grand Theft Auto surpass $2B in opening-week global entertainment sales?',
    subtitle: 'Gaming & Box Office • Take-Two Official Release',
    yes_sub_title: '> $2B Launch Week',
    yes_bid: 66,
    yes_ask: 68,
    volume_24h: 254000,
    liquidity: 95000,
    open_interest: 510000,
    close_time: '2027-11-30T23:59:00Z',
    rules_primary: 'Resolves to Yes if Take-Two Interactive reports opening 7-day sell-through exceeding $2.0 billion USD.',
  }),
  makeMarket({
    ticker: 'KXGRAMMY-27FEB-AOTY',
    event_ticker: 'KXGRAMMY-27FEB',
    series_ticker: 'KXGRAMMY',
    category: 'culture',
    event_title: '69th Annual Grammy Awards — Album of the Year',
    title: 'Will the Billboard #1 streaming album of the year win the Grammy for Album of the Year?',
    subtitle: 'Recording Academy • Crypto.com Arena',
    yes_sub_title: 'Streaming #1 Wins',
    yes_bid: 35,
    yes_ask: 37,
    volume_24h: 132000,
    liquidity: 51000,
    open_interest: 245000,
    close_time: '2027-02-01T23:59:00Z',
    rules_primary: 'Resolves to Yes if the Recording Academy awards Album of the Year to the top Billboard 200 year-end streaming album.',
  }),
]);

/**
 * Deterministically rank markets: live Kalshi v2 with executable quotes first, then 24h volume.
 */
function marketSortScore(market) {
  const isLive = market?.is_live_kalshi ? 1_000_000_000 : 0;
  const hasExecutableAsk =
    Number(market?.yes_ask) >= 1 && Number(market?.yes_ask) <= 99 ? 100_000_000 : 0;
  const vol24 = Number(market?.volume_24h) || Number(market?.volume) || 0;
  return isLive + hasExecutableAsk + Math.min(99_000_000, vol24);
}

/**
 * Deterministic interleaver for `random` / `trending` so users get cross-category variety.
 */
function deterministicInterleave(markets) {
  const buckets = new Map();
  for (const m of markets) {
    const cat = m.category || inferMarketCategory(m);
    if (!buckets.has(cat)) buckets.set(cat, []);
    buckets.get(cat).push(m);
  }
  const result = [];
  let added = true;
  let depth = 0;
  while (added) {
    added = false;
    for (const cat of CORE_CATEGORIES) {
      const list = buckets.get(cat);
      if (list && depth < list.length) {
        result.push(list[depth]);
        added = true;
      }
    }
    depth += 1;
  }
  return result;
}

/**
 * Merge live Kalshi markets from `/api/discover` with the 44-market curated deck,
 * deduplicating by `ticker` and filtering cleanly by `category` and `searchQuery`.
 */
export function blendMarketsForDeck({
  liveMarkets = [],
  category = 'trending',
  searchQuery = '',
} = {}) {
  const seenTickers = new Set();
  const normalizedPool = [];

  const ingest = (raw, defaultLive) => {
    if (!raw || typeof raw !== 'object') return;
    const ticker = String(raw.ticker || '').trim();
    const dedupeKey = ticker || String(raw.title || raw.question || '');
    if (!dedupeKey || seenTickers.has(dedupeKey)) return;
    seenTickers.add(dedupeKey);

    const resolvedCategory = CORE_CATEGORIES.includes(raw.category)
      ? raw.category
      : inferMarketCategory(raw);

    normalizedPool.push({
      ...raw,
      category: resolvedCategory,
      question: raw.title || raw.question || ticker,
      title: raw.title || raw.question || ticker,
      is_live_kalshi: raw.is_live_kalshi !== undefined ? Boolean(raw.is_live_kalshi) : defaultLive,
    });
  };

  if (Array.isArray(liveMarkets)) {
    for (const m of liveMarkets) ingest(m, true);
  }
  for (const m of CURATED_MARKETS) ingest(m, false);

  const normalizedCat = String(category || 'trending').trim().toLowerCase();
  let filtered = normalizedPool;

  if (CORE_CATEGORIES.includes(normalizedCat)) {
    filtered = normalizedPool.filter((m) => m.category === normalizedCat);
  }

  const q = String(searchQuery || '').trim().toLowerCase();
  if (q) {
    filtered = filtered.filter((m) => {
      const hay = [
        m.ticker,
        m.event_ticker,
        m.title,
        m.event_title,
        m.subtitle,
        m.yes_sub_title,
        m.category,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  const sorted = [...filtered].sort((a, b) => marketSortScore(b) - marketSortScore(a));

  if (normalizedCat === 'random' && !q) {
    const liveSlice = sorted.filter((m) => m.is_live_kalshi);
    const curatedSlice = sorted.filter((m) => !m.is_live_kalshi);
    return [
      ...deterministicInterleave(liveSlice),
      ...deterministicInterleave(curatedSlice),
    ];
  }

  return sorted;
}

/**
 * Compute per-category `{ live, total, featured }` summaries across all 13 PredSwipe rails.
 */
export function buildCategorySummaries(liveMarkets = []) {
  const fullPool = blendMarketsForDeck({ liveMarkets, category: 'trending' });
  const summaries = {};

  for (const cat of CORE_CATEGORIES) {
    const inCat = fullPool.filter((m) => m.category === cat);
    const liveCount = inCat.filter((m) => m.is_live_kalshi).length;
    summaries[cat] = {
      id: cat,
      liveCount,
      totalCount: inCat.length,
      featuredMarket: inCat[0] || null,
    };
  }

  const totalLive = fullPool.filter((m) => m.is_live_kalshi).length;
  summaries.trending = {
    id: 'trending',
    liveCount: totalLive,
    totalCount: fullPool.length,
    featuredMarket: fullPool[0] || null,
  };
  summaries.random = {
    id: 'random',
    liveCount: totalLive,
    totalCount: fullPool.length,
    featuredMarket: fullPool[Math.min(3, fullPool.length - 1)] || fullPool[0] || null,
  };

  return summaries;
}

export default {
  CURATED_MARKETS,
  blendMarketsForDeck,
  buildCategorySummaries,
};
