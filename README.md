# NextPass

Can you read Morocco’s next pass from one freeze frame? Pick a teammate, compare your choice to a neural network, then move a defender to see what changes.

## Results

| First choice | Matches with the estimated target | Rate |
|---|---:|---:|
| Shared neural network | 299 / 482 | 62.0% |
| Nearest teammate to the ball | 227 / 482 | 47.1% |

Top-3 agreement: **94.4%** (model) vs. **88.4%** (distance baseline). The 2,209-parameter MLP was trained on 2,733 eligible passes from 14 non-Morocco matches.

We held out all seven of Morocco’s 2022 World Cup games. From 2,865 Moroccan pass events, 482 met the criteria. The test estimates which of the visible teammates received a selected completed pass. It uses the player nearest the recorded endpoint at kick time, subject to distance and ambiguity checks. This favors short passes to players moving relatively little.

The model sees a single snapshot, with no endpoint or future action. Moving an opponent demonstrates model sensitivity. It cannot establish what a player would actually have done. See the [model card](model/README.md) and [per-match results](model/metrics.json).

## Play locally

If you have the compiled edition, double-click **Play NextPass.html** in Chrome or Edge. Select a red letter, reveal the pass, then try **Move a defender**. Five featured plays illustrate selected outcomes. Random rounds use a readability filter to avoid overlapping markers. All eligible examples count in the model report.

## Build from source

The source package omits raw data, individual play coordinates, fitted weights and compiled HTML. Review the [StatsBomb public data agreement](https://github.com/hudl/open-data/blob/master/LICENSE.pdf) before downloading. Use Python 3.13 in a fresh environment and Node 22 or newer. Run in this directory.

~~~sh
python -m pip install -r model/requirements.txt
python model/fetch.py
python model/train.py
node model/check.cjs
node build.cjs
~~~

Open the generated **Play NextPass.html**. No network is needed to play. Use the generated file instead of the HTML source template. The downloader uses a pinned upstream revision. Set STATSBOMB_CACHE to choose a fresh cache if you previously used a different dataset version.

| File | Purpose |
|---|---|
| [dataset.py](model/dataset.py) | Match events to 360 snapshots, build proxy labels and compute 20 features |
| [train.py](model/train.py) | Fit a shared scorer in PyTorch and export the learned weights |
| [inference.js](model/inference.js) | Run scoring and softmax in plain JavaScript |
| [check.cjs](model/check.cjs) | Test score parity, order invariance, input isolation and baseline performance |
| [field.js](app/field.js) | Draw pitch markings, camera coverage and trajectories |
| [game.js](app/game.js) | Manage user picks, scoring and draggable defenders |
| [build.cjs](build.cjs) | Select scenarios, simulate a defender move and inline the app assets |

## Data and credits

![StatsBomb](app/statsbomb.png)

Data from [StatsBomb Open Data](https://github.com/hudl/open-data). The logo comes from the provider’s [data agreement](https://github.com/hudl/open-data/blob/master/LICENSE.pdf). The team names and match references identify the observations. The diagrams are original reconstructions, with straight lines connecting coordinates. No match broadcast footage is included.

Barlow and Barlow Condensed by Jeremy Tribby are bundled under the SIL Open Font License. See the [Barlow](app/OFL-Barlow.txt) and [Barlow Condensed](app/OFL-Condensed.txt) license texts.
