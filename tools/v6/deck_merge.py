# v6.5: put data/deck.json into data/world.json as "dk" (edge index -> corrections in decimetres, 5 m steps)
import json
W = json.load(open('data/world.json')); D = json.load(open('data/deck.json'))
W['dk'] = D; json.dump(W, open('data/world.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('dk edges', len(D))
