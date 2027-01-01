"""Link observed completions to likely teammates, then compute snapshot-only features."""
import math
import random
from collections import Counter

try:
    import orjson as json
except ImportError:
    import json

from fetch import CACHE


def point(xy):
    return [round(x, 3) for x in xy[:2]]


def extract(match, holdout=False):
    mid = match['match_id']
    home = match['home_team']['home_team_name']
    away = match['away_team']['away_team_name']
    events = json.loads((CACHE / f'events-{mid}.json').read_bytes())
    frames = {f['event_uuid']: f for f in json.loads((CACHE / f'three-sixty-{mid}.json').read_bytes())}
    records, counts = [], Counter()
    for event in events:
        if event['type']['name'] != 'Pass' or (holdout and event['team']['id'] != 788):
            continue
        counts['passes'] += 1
        p = event['pass']
        if any(k in p for k in ('outcome', 'type', 'deflected')) or 'recipient' not in p:
            counts['excludedTypeOrOutcome'] += 1
            continue
        frame = frames.get(event['id'])
        if not frame:
            counts['missing360'] += 1
            continue
        ball, end = point(event['location']), point(p['end_location'])
        actors, mates, rivals = [], [], []
        for player in frame['freeze_frame']:
            xy = point(player['location'])
            if player['actor']:
                actors.append(xy)
            elif player['teammate']:
                mates.append(dict(x=xy[0], y=xy[1], keeper=player['keeper']))
            else:
                rivals.append(xy)
        if (len(actors) != 1 or math.dist(actors[0], ball) > 2 or
                not 4 <= len(mates) <= 10 or not rivals):
            counts['insufficientFrame'] += 1
            continue
        positions = actors + rivals + [[m['x'], m['y']] for m in mates] + [ball, end]
        if any(not (0 <= x <= 120 and 0 <= y <= 80) for x,y in positions):
            counts['outOfBounds'] += 1
            continue
        random.Random(event['id']).shuffle(mates)
        # 360 does not identify individual teammates. Require a unique, close match.
        nearest = sorted((math.dist(end, [m['x'], m['y']]), i) for i, m in enumerate(mates))
        dist, idx = nearest[0]
        if dist > 4 or nearest[1][0] - dist < 2:
            counts['uncertainTarget'] += 1
            continue
        va = frame['visible_area']
        team = event['team']['name']
        records.append(dict(
            id=event['id'], matchId=mid, team=team, opponent=away if team == home else home,
            stage=match['competition_stage']['name'], date=match['match_date'],
            minute=event['minute'], second=event['second'], period=event['period'],
            passer=event['player']['name'], receiver=p['recipient']['name'], ball=ball,
            end=end, mates=mates, rivals=rivals, actual=idx,
            visible=[point(va[i:i+2]) for i in range(0, len(va), 2)]))
        counts['accepted'] += 1
    print(mid, home, away, len(records), flush=True)
    return records, dict(counts)


def features(ball, mates, rivals):
    x, y = ball
    points = [(m['x'], m['y']) for m in mates]
    distances = [math.dist(ball, p) for p in points]
    for i, (a, b) in enumerate(points):
        dx, dy = a - x, b - y
        d = max(0.001, distances[i])
        # Perpendicular distances to the passing segment and nearest defender.
        lane = mark = 16
        for u, v in rivals:
            t = ((u - x) * dx + (v - y) * dy) / (d*d)
            if 0.05 < t < 0.95:
                lane = min(lane, math.hypot(u-x-t*dx, v-y-t*dy))
            mark = min(mark, math.hypot(a-u, b-v))
        separation = min(math.dist((a,b), p) for j,p in enumerate(points) if i != j)
        yield [
            d / 25, math.log1p(d) / 3, dx / d, abs(dy) / d, dx / 25, abs(dy) / 25,
            x / 60 - 1, abs(y-40) / 40, a / 60 - 1, abs(b-40) / 40,
            (abs(y-40)-abs(b-40)) / 25, float(mates[i]['keeper']),
            lane / 8, min(lane, 3) / 3, mark / 8, min(mark, 4) / 4,
            min(separation, 30) / 15, sum(r < d - 0.001 for r in distances) / len(mates),
            min(distances) / 15, len(mates) / 10,
        ]
