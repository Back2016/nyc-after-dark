# NYC After Dark

[Open the dashboard](https://back2016.github.io/nyc-after-dark/)

Explore NYC311 nighttime report volume and distinct reporting nights across all five boroughs. Reports are not measured sound, unique incidents, or affected residents. No retained reports does not establish quiet conditions.

## Run locally

Requires Python 3.10+ and a current browser supporting Web Workers and DecompressionStream. No packages, API keys, build process, or external CDN are needed.

```sh
python -m http.server 8050 --bind 127.0.0.1
```

Open http://127.0.0.1:8050/. Do not open index.html with file://. GitHub Pages serves this branch's root; all paths are relative for portable hosting.

## December 10, 2026 revision

- Primary scatterplot compares reports and reporting nights on labeled axes. The geographic map shows one measure at a time.
- The opening uses real Manhattan cells A (905 reports / 126 nights) and B (851 / 361). Their selected state and summary are visible.
- Population diagnostics quantify the strong relationship and uncommon contrasts; full-year benchmarks cover all five boroughs.
- All three grid widths remain available. The reference is 500 m across opposite sides, at the fixed origin 74 W, 40.75 N. This practical middle width is not a validated neighborhood boundary. A/B reverses under a tested origin shift.
- Nightly bars, the weekday/hour heatmap, keyboard-accessible controls, exact tables, and CSV exports support inspection.

## What the population checks mean

At the reference grid, Manhattan has 125,673 reports and 305 active cells. Spearman rank correlation between volume and nights is 0.986. Recurrence is strongly related to volume; it is not generally an independent signal.

The **threshold screen** requires volume at or above the 75th percentile of active cells and reporting nights at most 25% of selected calendar nights. Full-year Manhattan flags **0/305** active cells. Thresholds are scope-specific, and relative high volume can still mean few reports in sparse scopes.

The **similar-volume check** includes cells with at least 100 reports, requires at least five other eligible cells within ±20% of volume, and flags nights at most half their leave-one-out median. It flags **1/202 assessed Manhattan cells** and **9/1,146 assessed NYC-wide cells**. Unassessed and ineligible cells are not classified as typical. Both screens are exploratory definitions, not significance tests, acoustic thresholds, or validated anomaly classifications. Full diagnostics, including Manhattan origin and peer-threshold sensitivity, are bundled in `data/population.json`.

## Data and sources

The frozen [NYC311 extract](https://data.cityofnewyork.us/d/erm2-nwe9) was retrieved November 14, 2026. It includes categories beginning with Noise and all 365 evening dates in 2025. A night is 18:00–06:00, assigned to its evening date. Of 829,363 source rows, 558,522 survive nighttime and location checks. The public snapshot groups requests by evening, category, borough, clock hour and three grid IDs; it contains no raw record coordinates or addresses. Borough geometry comes from NYC Department of City Planning. See the in-app source/coverage page for preprocessing and limitations. The source records and independent Python analysis remain in the course reproducibility package.

Related work includes [Zheng et al.'s 311 noise analysis](https://www.microsoft.com/en-us/research/publication/diagnosing-new-york-citys-noises-with-ubiquitous-data/), [Vital City's noise map](https://github.com/vitalcity-nyc/nyc-noise-complaints-map), and [Goh and Barabási's burstiness/memory measures](https://doi.org/10.1209/0295-5075/81/48002). Counting occupied nights is not the latter paper's inter-event burstiness statistic; the timeline is needed to inspect event ordering and spacing.

## Evaluation and attribution

The [study kit](https://back2016.github.io/nyc-after-dark/study.html) is ready to run. **Formal comparison remains pending.** No measured usability improvement is claimed. Responses remain in local browser storage until downloaded; no server upload is implemented.

## December 13 usability fixes

Use **Find a map area** below the filters to enter an exact ID such as `4:12`; press Enter or Find area. The task interface supplies **Area X / Area Y** buttons (distinct from the homepage Cell A / Cell B walkthrough), and the study launcher provides direct links that reuse a single task tab and keep **X / Y** labels visible on the scatterplot and map across date and category filters. Technical IDs remain secondary references and are not neighborhood names. The same lookup and shortcuts are available in both study conditions.

The weekday/hour heatmap now sits beside the scatterplot on desktop and directly below it on narrow screens. Selecting a point updates the heatmap and its selected-area caption immediately. Task-specific location buttons also sit above these linked charts.

Use **Unable to answer — continue** or **Stop and save feedback** if a task cannot be completed. Download the CSV even for incomplete sessions. Exports include outcome and interface version; a timer that was never started remains blank. Feedback is preserved across refresh. Existing recorded responses must be downloaded and erased before a new session. No participant names or identifiers are published here.

Yinkui Yu · NYU Information Visualization · Fall 2026. D3.js 7.9.0 is bundled with its ISC license. ChatGPT/Codex assisted with implementation, analysis, writing and verification. The public repository contains only the dashboard, aggregated assets and this documentation; the private course repository remains private.
