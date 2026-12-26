// Usage: node scripts/analyze.mjs telemetry.json > report.json
import fs from 'node:fs';
import {analyzeTrace,MAX_TRACE_BYTES} from '../src/replay.mjs';
try{
 if(process.argv.length!==3)throw Error('Usage: node scripts/analyze.mjs telemetry.json');
 const path=process.argv[2],stat=fs.statSync(path);
 if(!stat.isFile()||stat.size>MAX_TRACE_BYTES)throw Error('Input must be a regular JSON file up to 2 MB.');
 const report=analyzeTrace(JSON.parse(fs.readFileSync(path,'utf8')));
 console.log(JSON.stringify(report,null,2));
}catch(error){console.error(error.message);process.exitCode=2}
