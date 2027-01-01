"""Fit and export the pass target model. Run fetch.py first."""
from collections import Counter
import hashlib
import json
from pathlib import Path

import torch
from torch import nn

from dataset import extract, features
from fetch import CACHE, split

HERE = Path(__file__).resolve().parent
APP = HERE.parent / 'app'
SEED = 2022


def tensors(plays):
    rows = [torch.tensor(list(features(p['ball'], p['mates'], p['rivals']))) for p in plays]
    x = nn.utils.rnn.pad_sequence(rows, batch_first=True)
    lengths = torch.tensor([len(row) for row in rows])
    mask = torch.arange(x.size(1))[None, :] >= lengths[:, None]
    y = torch.tensor([p['actual'] for p in plays])
    return x, mask, y


def train_model(plays):
    torch.manual_seed(SEED)
    torch.set_num_threads(1)
    x, mask, y = tensors(plays)
    net = nn.Sequential(
        nn.Linear(x.size(-1), 48), nn.ELU(), nn.Dropout(0.12),
        nn.Linear(48, 24), nn.ELU(), nn.Dropout(0.12), nn.Linear(24, 1))
    opt = torch.optim.AdamW(net.parameters(), lr=0.005, weight_decay=0.01)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=28, eta_min=0.0005)
    for _ in range(28):
        for batch in torch.randperm(len(y)).split(96):
            logits = net(x[batch]).squeeze(-1).masked_fill(mask[batch], -torch.inf)
            loss = nn.functional.cross_entropy(logits, y[batch])
            opt.zero_grad()
            loss.backward()
            opt.step()
        scheduler.step()
    return net.eval()


@torch.no_grad()
def evaluate(net, plays):
    x, mask, y = tensors(plays)
    logits = net(x).squeeze(-1).masked_fill(mask, -torch.inf)
    probs = logits.softmax(-1)
    guess = probs.argsort(descending=True)
    nearest = x[..., 0].masked_fill(mask, torch.inf).argsort()
    for p, scores in zip(plays, probs.tolist()):
        for m, s in zip(p['mates'], scores):
            m['score'] = round(s, 8)
    def rate(hits):
        return round(hits.sum().item() / len(plays), 6)
    return dict(testPasses=len(plays), top1=rate(guess[:, 0] == y),
                top3=rate((guess[:, :3] == y[:, None]).any(dim=1)),
                baseline=rate(nearest[:, 0] == y),
                baselineTop3=rate((nearest[:, :3] == y[:, None]).any(dim=1)),
                meanCandidates=round((~mask).sum().item()/len(plays), 3),
                logLoss=round(nn.functional.cross_entropy(logits, y).item(), 6))


def export(net, plays, metrics):
    layers = [dict(w=l.weight.detach().tolist(), b=l.bias.detach().tolist())
              for l in net if isinstance(l, nn.Linear)]
    js = (HERE / 'inference.js').read_text(encoding='utf-8')
    js = js.replace('/* TRAINED_LAYERS */ []', json.dumps(layers, separators=(',', ':')))
    APP.mkdir(exist_ok=True)
    (APP / 'model.js').write_text(js, encoding='utf-8')
    (APP / 'matches.json').write_text(json.dumps(dict(metrics=metrics, plays=plays),
        ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (HERE / 'metrics.json').write_text(json.dumps(metrics, indent=2), encoding='utf-8')


def main():
    test, train = split()
    assert train and test
    assert not {m['match_id'] for m in test}.intersection(m['match_id'] for m in train)
    train_plays, test_plays, train_counts, test_counts = [], [], Counter(), Counter()
    for m in train:
        records, counts = extract(m)
        train_plays.extend(records)
        train_counts.update(counts)
    for m in test:
        records, counts = extract(m, holdout=True)
        test_plays.extend(records)
        test_counts.update(counts)
    assert not {p['id'] for p in train_plays}.intersection(p['id'] for p in test_plays)
    assert all(p['team'] == 'Morocco' for p in test_plays)
    net = train_model(train_plays)
    summary = evaluate(net, test_plays)
    print(summary, flush=True)
    by_match = []
    for m in test:
        group = [p for p in test_plays if p['matchId'] == m['match_id']]
        by_match.append(dict(matchId=m['match_id'], opponent=group[0]['opponent'],
                             date=m['match_date'], stage=m['competition_stage']['name'], **evaluate(net, group)))
    metrics = dict(model='PyTorch MLP', trainMatches=len(train), testMatches=len(test),
        trainPasses=len(train_plays), **summary, byMatch=by_match,
        parameters=sum(p.numel() for p in net.parameters()),
        trainIds=[m['match_id'] for m in train], testIds=[m['match_id'] for m in test],
        trainFilters=dict(train_counts), testFilters=dict(test_counts))
    export(net, test_plays, metrics)
    hashes = {name:hashlib.sha256((CACHE / name).read_bytes()).hexdigest() for name in
              ['matches.json'] + [f"{k}-{m['match_id']}.json" for m in train+test for k in ('events','three-sixty')]}
    (HERE / 'sources.json').write_text(json.dumps(hashes, indent=2), encoding='utf-8')


if __name__ == '__main__':
    main()
