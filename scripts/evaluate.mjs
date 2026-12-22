import {benchmark,SEEDS} from '../src/benchmark.mjs';
import {evaluate} from '../src/engine.mjs';
import fs from 'node:fs';
const r=evaluate();fs.writeFileSync(new URL('../data/evaluation.json',import.meta.url),JSON.stringify(r,null,2)+'\n');console.log(JSON.stringify(r,null,2));

fs.writeFileSync(new URL('../data/sensitivity.json',import.meta.url),JSON.stringify({seeds:SEEDS,rows:benchmark()},null,2)+'\n');
