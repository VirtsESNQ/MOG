# MOG — Motion Over Genius

On Windows? Start with [START_HERE.md](START_HERE.md).

A private trading journal for macOS (Apple Silicon). Everything is stored on your Mac. No account, no tracking, no order execution. It works without internet.

## Install

1. Open `release/MOG.dmg` and drag MOG to Applications, or copy `release/MOG.app` there.
2. Open it. The app is signed locally, not notarised by Apple. If you send the DMG to another Mac, macOS blocks it on first launch. Allow it in System Settings, Privacy & Security.

Your journal is in `~/Library/Application Support/MOG/`. It starts empty.

## Find your way around

The menu has six entries: Home, Trades, Calendar, Journal, Wrapped and More.

- Home says how it is going and shows your latest days as candles, each one opens its day. Below that, “Your numbers” holds every key figure and chart, with filters and layouts you arrange. At the end: what is still to do, what costs you money, what makes you money and your latest trades. Every figure says how many trades it rests on.
- More holds all other pages, sorted by purpose, each with one line that says what it is for. The search there finds pages too.
- Do you want every page in the menu on the Mac? Settings, Colours and size, Menu, All pages.

## Import trades

More, Data Center, Import a broker file (or drop the file on the import window).

| Source | Status |
| --- | --- |
| Tradovate "Performance.csv" | Recognised automatically. Checked against a real export: fills and P&L matched. The file has no commissions, so enter your cost per side. |
| Sierra Chart Trade Activity Log | Show only fills, then File, **Save Log As**. Columns and accounts are recognised. Check the clock once: it is the Global Time Zone in Sierra Chart. Practice accounts (Sim1, Sim2) become Demo accounts. Do not use File, Export: it writes raw prices, often 100 times too high, and UTC times. MOG refuses such prices for the built-in contracts. Built from Sierra Chart’s documentation and posted examples, not tested with a real file. |
| Any CSV, TSV or Excel list of fills (NinjaTrader, MotiveWave, TradingView, Rithmic and others) | Map the columns once, save the mapping. No format of these programs was assumed or tested with real files. |
| Sierra Chart `.scid` and other binary files | Not supported. |

A file MOG knows (Tradovate Performance or a saved mapping) is imported at once. Anything unclear shows every row first. Afterwards you see the new trades and can write down feelings, plan, mistakes, notes and the day in the same window. Trades you already have are skipped on their own: the same file again, a longer export, the same trades in another format or through the upload link, trades you typed in, corrected or put in the trash. Every import can be rolled back in Data Center, Trade imports.

**Check the time zone** in the import window. It must match the times in the file.

### Watched folders

`Imports/Trades` and `Imports/MarketData` in the MOG folder are checked while MOG is open. Trade files need a known format or a saved mapping. Market data files must start with the contract, for example `NQH7_1min.csv`.

## Candles for charts

Charts, replay, MAE/MFE, market context and the exit simulator need one-minute candles of the exact contract you traded. Missing candles stay missing: MOG never invents them and never uses another contract.

- **File:** Data Center, Market data, Import a file. Date and time, open, high, low, close, optional volume.
- **Automatic:** about 12 minutes after a futures trade MOG fetches its candles from Yahoo, and from CNBC if Yahoo has gaps. Both are free and unofficial, so either can stop working. CNBC only has the full-size contract, which stands in for the micro until better candles arrive. Only contract and time span are sent, and only while requests are on.
- **Massive:** replaces them the next day. Add your own API key (kept in macOS Keychain) and turn on requests. Only the contract, dates and key are sent. Downloads with a real key worked for MNQ in December 2026.

All candles stay in the journal database. Each contract is also written as a readable CSV in the `MarketData` folder.

## New York time

Every time in the app and in exports is New York time. Tradovate writes the Performance file in your Mac's time zone. MOG converts it and checks the result: each fill must lie inside the candle of its minute. If a file was imported with the wrong clock, MOG makes a backup and corrects it once. Undo is available.

## Tradovate without uploading by hand

Turn on **Data Center → Trade imports → Pick up Tradovate files from Downloads**, then export Performance in Tradovate as usual. MOG imports only new trades and leaves the file alone. A direct login is not included: Tradovate gives prop firm accounts no API access.

## Stop, target and quick check

- **Settings → Stop and target:** your normal stop and target in points. Drawn as a goal on NQ and MNQ trades. It never changes a result.
- **Quick check:** tap through feelings, focus and mistakes per trade. Keys 1 to 9 work too.

## Looking back

- **Weekly Edge Report**: one thing to keep, one to stop, one to test next. Every conclusion shows its number of trades and how far it can be trusted. A test counts only trades taken after you start it.
- **Trading Wrapped**: every day, week and month as a film, one share image and a written recap. The film replays your trades candle by candle and is saved as MP4 with music, on this Mac and without AI. Quality “Discord” keeps the file under 20 MB. Dollars are left out unless you switch them on. Five songs come with it: Big baller for green days, Red day, Steady, Pulse and Night drive. "Match the result" picks one for you. With your own song MOG finds the beat and the strongest part by itself, cuts the film to it and lets the first trade start there. The strip under the film shows the part; click it to choose another. No AI and no upload. **Look** changes how the film is edited: "Original" is the film as before, the others have their own cuts, colours and music.
- **Time Machine**: any past day with chart, fills, notes and mindset. “Relive this day” hides everything that had not happened yet.
- **Year in Pixels**: the year coloured by R or discipline, with automatic and personal milestones.
- **Personal Records**: rewards execution. There is no trophy for the biggest win or size.

When trades have no recorded stop, R is measured against your usual stop from Settings, and the page says so.

## Learnings, money and backtests

- **Learning** keeps what you found out, what you are studying and how you trade at the moment.
- **Money** shows what trading costs and brings in: payouts, prop firm fees, software and the rest, with the balance. Amounts that repeat are counted by themselves.
- **Backtests** is a table for tests by hand. Click the result, MOG works out win rate, average R and the curve.

## Research

- **Statistics Lab, Market regimes**: each entry is trending, ranging, choppy or overextended, from the 20 closed candles before it.
- **Statistics Lab, Exits**: your plan against other exits, with commission, slippage and unclear candles. Minute candles cannot show the order of moves inside a minute, so results come as a range.
- **Order flow** (tab on each trade): footprint, delta, cumulative delta, absorption and delta flips. Needs a tick or footprint file, or futures trades from Massive, which only some paid plans include. Without them you see a rough estimate from candles, labelled as such.
- **Data Center, Integrity**: missing candles, wrong contract months, mismatched fills, unverified trades. Affected trades can be left out of statistics and counted again at any time.

## Accounts

All accounts are shown together at every start. With two or more accounts, every page has a switch at the top. MOG reads the account name from the file, links it to an account that already holds the same fills or is still empty, and otherwise creates it. Tradovate's Performance report has no account column, so its trades go to your default import account.

## Economic calendar and gamma

Every day shows its US releases and its gamma: in the calendar, day review, journal, Time Machine and as a badge on charts.

- Major releases from October 2026 to December 2027 are built in, from the schedules of the White House budget office and the Fed.
- Results, forecasts, previous values and smaller releases come from biquote (biquote.io), free and without a key. It keeps about 90 days back; MOG stores what it has loaded.
- **Nasdaq gamma** needs no account and no key. MOG calculates it from open NDX and NDXP options with up to 90 days left: open contracts from OCC (the US options clearing house), volatility VXN from Cboe, index level from biquote. Calls count positive, puts negative, with one volatility for all strikes, so the sign and rough size matter, not the exact dollar value.
- OCC only shows the current list. MOG therefore stores one value per session on each trading day you open it. Earlier or missed days cannot be loaded later.
- **Headline of the day** for the 32BITS and Piter films comes from Wikipedia's public page of current events. Only the date is sent, each day is asked for once and then kept on your computer. Without internet the films use your own numbers only.
- **Gamma by strike**, call wall, put wall, flip and dealer hedging come from the same list. They are in the Options tab of a trade and as lines on NQ and MNQ charts.
- **Options flow** needs a free Alpaca key, **order book and absorption** a free Databento key: Data Center, Market data. MOG stops before the free Databento credit is used up.
- Where the Nasdaq value is missing, the S&P 500 from SqueezeMetrics fills in, labelled SPX. Statistics use the last close before the day.
- All downloads need market data requests to be on. They contain dates and index symbols, nothing about you.

On charts every trade has a line from the entry to each exit: blue with green triangles for a win, red for a loss.

## Close the day

- After trading, the top bar shows Close the day (⌘D). It walks through the result, one screen per unchecked trade, mistakes, what went well, your mood and one focus for tomorrow.
- Every tap is stored at once in the trade or the Daily Journal. Your own words there are kept. One undo takes the day back.
- The focus shows on Home and in the next day's journal.

## R and fees

- R is the net result divided by the initial risk. The risk comes from the stop of the trade. NQ and MNQ trades without one use your usual stop from Settings, Stop and target.
- Tradovate files have no fees, so MOG adds them. Lucid accounts use the rates Lucid publishes ($0.50 per MNQ and $1.75 per NQ, per side). Other accounts use the CME and NFA fee ($0.36 and $1.39), without a broker commission. Your own amount in Settings, Instruments wins.
- Trades imported before 1.5.0 without fees get them once. MOG makes a backup first and you can undo it.

## How trades felt

The candle characters are drawn by the app itself; large ones move, small ones stand still. They show feelings before, during and after each trade, plus focus, patience, stress, confidence and plan. As long as a trade has none, the question sits above the chart and in the side panel. Once answered, it moves down to the trade data under Overview. The **Mindset** column in the trade log shows all eight answers, and the other trade lists show them too. Click a face in the trade data to change it, or **Quick check** in the list to fill in a missing one. Psychology shows every feeling with its result.

## Themes

Settings, Theme and Background. 20 themes, drawn backgrounds, your own picture or one created with ChatGPT. All optional. Creating a picture sends only your description to OpenAI, which bills it to your key.

Every theme brings a glowing edge under the whole window, menu included: Crest, Tide, Horizon, Ribbon, Drape or Fan in six colours picked for that theme (`src/ui/glow.ts`). The app draws them itself, there are no picture files. An own accent colour turns them along. Choose another edge, one of five flat colour compositions (`src/ui/colour.ts`), one of seven landscapes, your own picture or none, and set the strength from 0 to 100 % under Background. The landscapes are rendered in `art/` (`cd art && npm install && npm run dev`, then `node tools/land.mjs --out=../src/art`); the app only needs the pictures in `src/art/`.

## AI

All under **Data Center → Export and ChatGPT**. Both connections are off by default.

- **Export everything:** one ZIP with trades, fills, notes, screenshots and all candles. API keys are never included.
- **Ask ChatGPT inside MOG:** needs your own OpenAI API key, billed by OpenAI. The exact data is shown before you send it. Not tested with a real key yet.
- **Connector for ChatGPT and dots:** a read-only MCP server, started with `mog --mcp`. It works locally; the route through OpenAI's tunnel is untested, and OpenAI does not say whether dots can use custom connectors.

## Save to iCloud or Google Drive

**Data Center → Backup and cloud → Save to iCloud Drive.** Off until you turn it on. It costs nothing extra: MOG uses your own free storage (5 GB with iCloud, 15 GB with Google).

- MOG writes a copy of the journal, settings, candles, screenshots and import files into the folder `MOG` in your cloud drive. The system uploads it. MOG itself opens no connection and needs no login.
- A copy follows about five minutes after a change and when you quit. One copy per day is kept for 14 days. Images are copied once each.
- Google Drive appears when Google's free Drive app for Mac is installed and signed in.
- New Mac: install MOG, turn on the same cloud, choose **Restore**. Each Mac has its own folder, so two Macs never overwrite each other. It is a backup, not a live link between Macs.
- The open journal itself stays on this Mac. A live database in a synced folder can be damaged, so MOG refuses to move it there.
- The copies are not encrypted with a password of your own. Whoever can open your cloud account can read them.

## 3D mode

The 3D floor runs on Mac, Windows and iPad. On the iPhone MOG is only the journal. Without market data the wall and desk screens show your own latest trades with entry and exit, and a click opens the trade.

Everything you can hold also works on the people: shots, punches and thrown things make them stagger, and after a few hits they fall over. They get up again by themselves, and the bell heals everybody. Friends who visit cannot be hit.

**Visit** opens your floor to a friend. "Open my door" makes a code of twelve characters, your friend types it in under Visit. The two copies of MOG then talk to each other directly and encrypted; you choose whether a friend sees results in R or in dollars. Nothing is shared before you open the door, and closing it ends the visit. Some strict networks do not allow a direct connection.

With market data enabled, entering 3D mode automatically connects to YouTube for two live channels. They start muted by default. Choose **Live TV** for a view of both screens or click either screen. **TV 1 ⇄** switches which screen you control. The last station on each screen and the mute preference per channel are stored locally. Close the controls to keep watching on the wall. Enlarge the player to press play if autoplay is blocked. Leaving the floor or disabling market data disconnects both streams.

**Inventory** or I shows your gear. Keys 1, 2 and 3 equip the cigar, pistol and carbine. Q puts an item away. Use the range targets for a scored round. Choose **Chess** in the hall to play White against the computer. Select a piece and a highlighted square. Pawns promote to queens. You can undo a turn or start again. **Poker** offers normal and fast play. All chips are play money.

The clock counts down to the next 09:30 New York cash session. Click a desk monitor to change the instrument or timeframe in place. The six additional overhead charts are visible from either side.

"3D mode" in the top bar opens your journal as a trading floor. Click once and the mouse looks around, W A S D walks, Shift or a double tap on W runs, Space jumps (hold for higher), C crouches. The dot in the middle points: a click or E uses what you look at, the right mouse button or Z looks closer. Tab opens "Go somewhere", H lists all keys, V shows the floor from above, Esc opens the menu and frees the mouse. A gamepad works too. Mouse speed, view width and head movement are in that menu. On iPad drag to look around and walk with the thumb stick. Prices come from CNBC, free and unofficial: charts run about a minute behind, the price list up to ten minutes for futures and foreign indices.

Around the hall are departments, a lounge, an office, a newsroom, a vault, a cinema, a range, a library and more. Games are played at their table or cabinet. P opens your phone with games, places, people and toys, Q puts a tool away, number keys answer in a talk. The bell puts the floor back in order and rings by itself at 9:30 New York on trading days. Nothing you do there changes the journal.

The **lift** goes to 19 storeys, among them a ready room, an arcade, a bowling alley, an aquarium, an observatory with tonight's real sky over New York and a jump course on the roof. Tab opens "Go somewhere" with the map and the lift.

The **war room** shows military aircraft, satellites, earthquakes, storms and world headlines on a map, a globe and a radar. It stays offline until you press "Go live" on its wall. The data is public and free (adsb.lol, CelesTrak, USGS, NASA, GDELT, BBC, Al Jazeera), nothing about you is sent, and every request is in the network log. Only aircraft that send their position appear. Places of headlines are read from their words and can be wrong. The alert level follows the VIX, and the drone camera films a model, not a real place.

The button at the top right sets the picture (Auto, Full, Light), the sound of the room and the mouse speed for this device. Full has reflections in the floor and glow; Auto steps down by itself when a device is too slow. The round table shows the trade that is open in Chart Review as a model from its real prices. It rains outside when your last trading day was red. The bell is a real recording from the New York Stock Exchange ("NYSEBell" by tahur1976, Freesound, CC0).

## The iPhone and iPad app

A private app with every page of the Mac version, except the 3D floor on the iPhone. It keeps its own journal and works without a connection. Mac and iPhone meet through one encrypted copy on your Netlify site: each change is merged field by field, screenshots, candles and order flow included. API keys stay on each device.

1. Publish the current web version once (`release/mog-iphone.zip` or `sh scripts/publish-phone.sh`), the site needs the new routes.
2. Connect the iPhone by cable, trust the Mac and turn on Developer Mode (Settings, Privacy & Security).
3. `REGISTER=1 DEST="id=<UDID>" PHONE=<UDID> sh scripts/iphone.sh install` builds, signs and installs it. `xcrun devicectl list devices` shows the UDID.
4. On the Mac, open Data Center, Your devices, turn on "iPhone and iPad app", copy the link and paste it on the iPhone.

An installed app stops opening when its provisioning profile ends or the certificate is revoked. The journal stays on the Mac.

### Sign in with iCloud

Instead of the link and the Netlify site, Mac and iPhone can meet in your own iCloud: Data Center, Your devices, iCloud, "Sign in with iCloud", on both devices. MOG uses the Apple Account of the device and never sees a password. The journal is encrypted on the device; the key lies in an encrypted field of your private iCloud database. The web version keeps using Netlify.

Building it needs a paid Apple developer account: `REGISTER=1 sh scripts/icloud.sh` once, then `sh scripts/package.sh` and `sh scripts/iphone.sh install`.

### Sign in with Google

Two or more computers, Mac or Windows, can also meet in your own Google Drive: Data Center, Your devices, Google. MOG keeps its encrypted copy in a hidden app folder of your Drive and can see no other file there. You need your own free Google client once:

1. Open console.cloud.google.com, make a project and turn on the **Google Drive API**.
2. Fill in the consent screen as "External" and choose **Publish app**. While it is in testing, Google signs you out every seven days.
3. Under Credentials make an OAuth client of the type **Desktop app** and download its JSON file.
4. Choose that file in MOG and sign in. The browser opens Google's own page; MOG never sees your password.

The sign-in was tested with a stand-in for Google, not yet with a real account. iPhone and iPad use iCloud.

## MOG on iPhone, iPad and other computers

The web version runs on your own free Netlify account. Publish it once with `sh scripts/publish-phone.sh`: it asks you to sign in to Netlify in your browser and prints an address. Enter that address in MOG under Data Center, Your devices, and scan the QR code with your iPhone or iPad. In Safari tap Share, then “Add to Home Screen”. On another computer, open the link from Copy link in the browser. The page adapts to the size of the screen.

MOG encrypts trades, labels, notes, day close answers, account names and small charts of the last 80 trades on this Mac (AES-256-GCM). Netlify stores only the encrypted bytes. The key is in your Mac's Keychain and on your connected devices. Netlify can still see when you sync and how much. API keys, screenshots, import files and the candle database are never sent.

The devices show the last synced state without a connection and see each other's changes even when the Mac is off. Changes reach the Mac journal while MOG is open, are checked, and can be undone. If you typed text on both devices, both versions stay. If you lose a device, make a new key in MOG.

Each publish uses 15 of the 300 free credits per month. If they run out, Netlify pauses your sites until the next month and charges nothing.

### Trade files from other devices

Add trades in the web version takes a CSV: the Performance export from Tradovate, a format with a saved mapping, or one line per fill with the time zone in every timestamp. New trades show on all devices at once, also while the Mac is off, and the quick check already works on them. MOG imports the file when it runs on the Mac and skips known fills. A file it does not understand goes to `Imports/Trades` and is listed as waiting for you.

Data Center, Web version, Create upload link makes a second link for an AI assistant. It can only add files: the server refuses every other request, and its key does not open the journal. Copy instructions includes the link and the accepted formats. Without a browser, `upload.mjs` from the site does the same with Node 20 or newer. A new link or Turn off ends the old one.

## Backups

Data Center, Backup and cloud: daily or weekly automatic backups, a folder of your choice, optional password (AES-256). Restoring checks the file and saves your current journal first. You can move the journal to an external drive. If the drive is missing, MOG waits for it and never starts an empty journal in its place.

## Development

Needs Node 24, Rust and the Xcode command line tools.

```bash
npm install
```
```bash
npm run fixtures
```
```bash
npm run dev
```

The development server uses synthetic trades in `.testenv/` and never opens your real journal. `./scripts/package.sh` builds the app and DMG.

More: [product](docs/PRODUCT_SPEC.md), [architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE.md), [design](docs/DESIGN_SYSTEM.md), [testing](docs/TESTING.md).
