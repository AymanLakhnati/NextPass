# NextPass model card

The model ranks visible teammates for a completed Moroccan pass using a single StatsBomb 360 snapshot at the moment of the pass. The answer is an estimate of the receiver's starting location. It does not identify anonymous dots, predict pass completion, or decide which move would produce the most goals.

## Reproduce the experiment

The bundled browser export runs offline without Python. To retrain, use Python 3.13 and Node.js 22. Run the following from the project root in a fresh Python environment.

```sh
python -m pip install -r model/requirements.txt
python model/fetch.py
python model/train.py
node model/check.cjs
```

The downloader requests the match list and 21 pairs of event and 360 files. Raw JSON stays outside the project in `../tmp/statsbomb` by default. Set the environment variable `STATSBOMB_CACHE` to choose a different directory. The source revision is pinned in `fetch.py`. The training script regenerates `app/matches.json`, `app/model.js`, `model/metrics.json` and `model/sources.json` with input SHA-256 hashes. Compare these with the originals before publishing a replication. CPU training uses one thread and seed 2022. Small numeric differences are possible between platforms.

## What counts as a pass

1. Split entire matches before extracting examples. Use the first 14 available non-Morocco matches sorted by ascending match ID for training, taking passes by both teams. Reserve all seven Morocco matches and evaluate only Morocco's passes. There is no model selection on the test split.
2. Keep passes with a recorded recipient and no special pass type, deflection or unsuccessful outcome. Require a 360 frame for the event, a single actor within two grid units of the event location, four to ten visible teammates besides the passer, and at least one opponent. Exclude players and pass coordinates outside the 120 × 80 pitch.
3. Round coordinates to three decimals and shuffle teammate order deterministically by event ID. The event names the receiver, but the 360 teammate dots are anonymous. Match the pass endpoint to the closest visible teammate at kick time, only when that dot lies within four grid units and beats the runner-up by at least two units.
4. Use that proxy label as the target. The model only sees the ball and player geometry at pass time, plus goalkeeper flags for teammates. It never sees the endpoint, the event's recipient, pass direction or length from the event log, the answer index, or the subsequent play.

These criteria favor short, clean passes to nearby players with limited movement. They can exclude through balls and passes to runners outside the camera frame. The nearest dot can still be wrong. Report scores as agreement with the inferred target among *eligible completed passes* and use the same sample for the baseline.

## Training and scoring

For each candidate, compute 20 features describing the ball and candidate positions, angle and distance, distance rank, touchline proximity, goalkeeper status, spacing, visible teammate count and opponent coverage along the lane and at the target. Geometry uses StatsBomb grid units throughout.

One shared multilayer perceptron maps 20 inputs through 48 and 24 ELU units to a single score. Both hidden layers use 12% dropout during training. Mask padded candidates before softmax. Optimize one cross-entropy loss per pass using AdamW, batches of 96, weight decay 0.01 and cosine learning-rate decay from 0.005 to 0.0005 over 28 epochs. This is a listwise ranking objective. Reordering the candidates reorders the scores without changing the predicted location.

The browser runs the same 2,209 parameters in plain JavaScript and recomputes geometry whenever an opponent moves. Scores add to one within each play and are uncalibrated. Moving a defender is a sensitivity check on the model. It cannot tell us how a real player would react to a different defense.

## Verification

On the reference run, the model matched 299 of 482 inferred targets (62.0%). The nearest-teammate rule matched 227 (47.1%). Only 482 of 2,865 Moroccan pass events met all criteria. The model tied that rule against Portugal and scored higher in each of the other six matches. A post hoc sensitivity check kept only the 175 cases within two grid units of the endpoint, using the same trained model. Agreement was 108/175 (61.7%) versus 83/175 (47.4%). Both evaluations share the same proxy-label limitations.

The [metrics report](metrics.json) includes the training and holdout IDs, counts after each exclusion, match-level results, aggregate top-one and top-three agreement, log loss and a distance-only baseline. That baseline ranks teammates by their distance from the ball. Each pass counts equally, so games with more eligible completions contribute more. The seven-match test set is specific to one team and tournament. Demo highlights are hand-picked for illustration and should never replace the complete evaluation.

`check.cjs` verifies that the browser reproduces PyTorch scores within 0.00001 for every held-out play. It checks held-out IDs, score sums, candidate order invariance, answer isolation, baseline and ranking metrics. It also moves a defender onto the highest-ranked candidate to exercise the live model.

## Source and attribution

The [StatsBomb Open Data repository](https://github.com/hudl/open-data/tree/4b73468fc5b0f1950f9f66fada70ad3a4f9327cb) provides the 2022 World Cup events and 360 snapshots. Competition 43, season 106, team 788. Credit StatsBomb and include its logo in shared analyses, as requested in the repository. Consult the [source terms](https://github.com/hudl/open-data/blob/4b73468fc5b0f1950f9f66fada70ad3a4f9327cb/LICENSE.pdf) before reuse.
