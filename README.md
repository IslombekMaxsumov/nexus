# NEXUS — city-building simulator

**Live:** https://islombekmaxsumov.github.io/nexus/

NEXUS is an isometric city-building simulator that runs in the browser. You lay roads, zone homes and shops, and keep power, water, jobs and the budget in balance as the city grows day by day. Every number on screen is calculated by the simulation as it runs; nothing is scripted.

I built it for my course's Demo Day, so besides the game itself it has a guided presentation mode with a separate presenter window. The interface is in Uzbek, Russian and English.

## Contents

- [Features](#features)
- [How the simulation works](#how-the-simulation-works)
- [Controls](#controls)
- [Running it locally](#running-it-locally)
- [Project structure](#project-structure)
- [Technologies](#technologies)
- [Known limitations](#known-limitations)

## Features

**Three ways to start** (from the start screen)

- **Start a new city.** An empty map with a 6-step tutorial: build a road, a home, a power source and a water source, then advance a day.
- **Play the demonstration.** A ready-made town of 230 residents with a 7-step guided tour.
- **Guided presentation.** Six chapters played over a live simulation, with speaker notes in a separate presenter window (see below).

A saved city can be continued from the start screen.

**The map.** A 26 × 26 tile map is generated from a seed, with a lake, a river, a pond, sandy shores and forests.

**Buildings** (values from `js/config.js`)

| Building | Size | Cost | What it does |
|---|---|---|---|
| Road | 1×1 | $10 | Connects buildings. A building only works if a road touches it. |
| Homes | 1×1 | $120 | Housing for 8 residents, growing to 22 and 42 as the building upgrades. |
| Shops | 1×1 | $180 | 6 → 14 → 28 jobs and shop income; needs power and water. |
| Park | 1×1 | $90 | Raises the satisfaction of homes within 3 tiles. |
| Coal power plant | 2×2 | $750 | 90 MW; needs water to run at full output and pollutes homes within 4 tiles. |
| Solar plant | 2×2 | $620 | 34 MW of clean power. |
| Water pump | 1×1 | $300 | 55 m³ of water; must be built on the shore and needs power. |
| Water tower | 1×1 | $460 | 30 m³ of water anywhere; needs power. |
| Demolish | — | — | Removes a building and refunds 25% of its cost. |

Every building also has a daily upkeep cost.

**Running the city**

- Play / pause, three speeds (1×, 2×, 4×) and a "next day" button.
- A top bar with the city budget, population, power and water reserve, satisfaction and employment.
- A side panel with the selected building's details, the city's condition (Founding, Stable, Strained, Crisis or Thriving), the satisfaction breakdown, what residents want next, daily income and costs, a three-level tax rate, charts (population, power and water demand against capacity, budget, satisfaction) and a city log.
- A daily report, notifications and population milestones (50, 100, 250, 500, 1 000 and 2 000 residents).

**Events.** Ten events can interrupt the city, each with a decision and its own consequences: electricity shortage, rising water demand, budget pressure, heat wave, population growth, infrastructure failure, economic slowdown, groundwater discovered, a solar technology breakthrough and smog complaints. Events are triggered by the city's actual state and have cooldowns, and some effects are temporary while others are permanent.

**Presentation tools**

- **Presentation layout** (`P` in game): a projector-friendly layout with large side panels around the live city.
- **Guided presentation**: six chapters over a scenario that plays out the same way every time (growth, a real shortage, one event and a real recovery), with an Uzbek speech script and timing for each chapter.
- **Presenter window** (`presenter.html`): shows the current chapter, the speech and the timer, and remote-controls the main window through `postMessage` or a `BroadcastChannel`.

**Saving.** The city is saved in the browser (`localStorage`), as is the chosen language.

## How the simulation works

The simulation runs in days. Each day (`js/sim.js`):

1. **Road access.** Every building except roads checks whether a road touches it. Buildings without one do nothing.
2. **Supply and demand.** Power and water capacity are added up from working plants, pumps and towers. Demand comes from shops and utilities plus every resident (0.3 MW and 0.22 m³ each). The systems depend on each other: a coal plant needs water and a pump needs power, so a shortage of one reduces the other. Shortages also reduce the effective housing and the jobs shops can offer.
3. **Jobs and money.** 55% of residents are workers. Income is resident tax (scaled by the tax level) plus revenue from the shop jobs that are actually filled. Expenses are building upkeep plus the daily cost of any programmes chosen in events.
4. **Satisfaction.** A target value is built from named factors (a base of 52, nearby parks, pollution, employment, shortages, the tax level, events, debt, missing shops and crowding), and satisfaction moves part of the way toward it each day.
5. **Population.** People move into empty housing faster when satisfaction is high and jobs are available. Overcrowding and very low satisfaction make people leave.
6. **Growth.** Homes and shops that keep good conditions for three days upgrade a level (up to level 3), at most two homes and one shop per day.
7. **History and events.** The day is recorded for the charts, notices are raised for shortages, debt and milestones, and the event system checks whether a decision is needed.

## Controls

**Mouse and keyboard**

| Action | Input |
|---|---|
| Choose a tool | Toolbar, or keys `1`–`9` |
| Select / inspect | `Esc` (select tool), then click a building |
| Build | Click a tile; roads, homes, shops, parks and demolish can also be dragged |
| Cancel a tool / deselect | `Esc` or right-click |
| Demolish the selected building | `Delete` / `Backspace` |
| Pan the map | Drag with the select tool, right- or middle-drag, or `W` `A` `S` `D` / arrow keys |
| Zoom | Mouse wheel |
| Play / pause | `Space` |
| Next day | `N` or `Enter` |
| Presentation layout | `P` (in it: `1`–`3` change speed, `Esc` leaves) |

**Touch**

| Action | Input |
|---|---|
| Choose a tool | Tap it in the tool strip (scroll it sideways for more) |
| Build | Tap or drag on the map |
| Pan | Drag with one finger (select tool), or drag with two fingers |
| Zoom | Pinch with two fingers |
| City report | Tap its header to collapse or expand the bottom sheet |

**Presenter window**

| Action | Key |
|---|---|
| Next / previous chapter | `→` / `PageDown`, `←` / `PageUp` |
| Play / pause | `Space` or `K` |
| Jump to a chapter | `1`–`6` |
| Switch language | `L` |
| Full or short notes | `T` |
| Restart | `R` |

## Running it locally

NEXUS has no build step and no dependencies. You only need [Node.js](https://nodejs.org/) for the small local server and the tests.

```bash
git clone https://github.com/IslombekMaxsumov/nexus.git
cd nexus
node serve.js
```

Then open http://localhost:5173 (set `PORT` to use another port). Because the game is plain static files, any static file server works as well.

To run the tests:

```bash
node tests/run.js
```

The tests load the simulation scripts in a Node `vm` sandbox and check translations (every key in every language, matching placeholders, language switching), the simulation (a sensible demo start, shortages and events appearing, 120 simulated days staying within limits for different decision styles, effects expiring, save and load) and the guided presentation (six complete chapters, a scenario that is identical on every run and never touches the saved city).

## Project structure

| Path | Contents |
|---|---|
| `index.html` | The game page |
| `presenter.html` | The presenter window |
| `css/style.css` | Game interface, including the tablet and phone layouts |
| `css/present.css`, `css/show.css` | Presentation layout and guided presentation |
| `js/config.js` | Map size, starting money, building and tool definitions |
| `js/world.js` | Map generation, building placement and road access |
| `js/sim.js` | The daily simulation |
| `js/events.js` | City events, decisions and their effects |
| `js/render.js` | Isometric rendering on a 2D canvas and the camera |
| `js/ui.js` | Top bar, toolbar, side panel, reports and modals |
| `js/coach.js` | The tutorial and demo tour |
| `js/show.js`, `js/speech.js`, `js/presenter.js` | Guided presentation, speech script and presenter window |
| `js/i18n.js` | Uzbek, Russian and English text |
| `js/main.js` | Game loop, input and saving |
| `serve.js` | Local static server |
| `tests/run.js` | Test suite |

## Technologies

- HTML, CSS and plain JavaScript, with no framework, no build step and no runtime dependencies.
- The Canvas 2D API for the isometric city, buildings and effects.
- `localStorage` for the saved city and language.
- `postMessage` and `BroadcastChannel` for the presenter window.
- Node.js for the local server and the test runner.

## Known limitations

- **Desktop first.** The game was designed for a mouse and a large screen. Tablets and phones get a two-row header, a horizontal tool strip, a collapsible bottom sheet and pinch-zoom, but on a phone the map is small and the side information is one swipe or tap away.
- **Presentation modes need a large screen.** The presentation layout and the guided presentation are built for a laptop or projector, so they are hidden on screens 720 px wide or narrower.
- **Tutorial wording.** The tutorial refers to the toolbar "on the left". On phones the tools sit in a strip at the top; the highlighted button shows which one to use.
- **Speech script.** The presenter notes for the guided presentation are written in Uzbek only.
- **One save, one browser.** The city is saved only in the current browser, in a single slot.
- **Building needs a pointer.** The keyboard covers tools, the camera and time, but placing buildings requires a mouse or touch.
- **Testing.** Checked in Chromium at desktop, tablet and phone sizes (including touch emulation). Safari, Firefox and real phones have not been tested yet.
