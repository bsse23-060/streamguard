import { chromium } from 'playwright';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const server=spawn(process.execPath,['scripts/serve.mjs'],{cwd:root,env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']});
let browser;
try{
 const url=await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('server timeout')),10000);server.stdout.on('data',d=>{const m=String(d).match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timeout);resolve(m[0])}})});
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{})});
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:'))external.push(r.url())});
 await page.goto(url);await page.locator('.device').first().waitFor();assert.equal(await page.locator('.device').count(),4);assert.equal(await page.locator('#clock').textContent(),'T+030');assert.equal(await page.locator('#sensitivity-rows tr').count(),3);assert.match(await page.locator('#sensitivity-rows .default-threshold').textContent(),/4 \/ default/);
 await page.locator('[data-tick="95"]').click();assert.match(await page.locator('#guide-note').textContent(),/Transport timeout/);assert.equal(await page.locator('#offlineCount').textContent(),'1');assert.equal(await page.locator('#lateCount').textContent(),'1');
 if(process.env.CAPTURE==='1'){await page.screenshot({path:path.join(root,'docs','console.png'),fullPage:true})}
 await page.locator('#device').selectOption('P-02');await page.locator('#fault').selectOption('missing');await page.locator('#inject').click();
 await page.locator('#step').click();assert.equal(await page.locator('#clock').textContent(),'T+096');
 const dl0=page.waitForEvent('download');await page.locator('#export').click();const p0=JSON.parse(fs.readFileSync(await (await dl0).path(),'utf8'));assert.deepEqual(p0.scenario.manualInjections[0].scheduledTicksProcessed,[96]);assert.deepEqual(p0.scenario.manualInjections[0].appliedTicks,[]);
 await page.locator('#reset').click();await page.locator('#incidents').uncheck();await page.locator('#seek').fill('35');await page.locator('#jump').click();await page.locator('#fault').selectOption('spike');await page.locator('#inject').click();await page.locator('#step').click();await page.locator('#step').click();assert.ok(Number(await page.locator('#alarmCount').textContent())>=1);assert.match(await page.locator('#journal').textContent(),/alarm/i);
 const dl=page.waitForEvent('download');await page.locator('#export').click();const d=await dl;const payload=JSON.parse(fs.readFileSync(await d.path(),'utf8'));assert.equal(payload.fictional,true);assert.equal(payload.devices.length,4);assert.equal(payload.position,37);assert.equal(payload.scenario.scriptedFaults,false);assert.deepEqual(payload.scenario.manualInjections[0].appliedTicks,[36,37]);
 await page.locator('#threshold').selectOption('5');assert.equal(await page.locator('#clock').textContent(),'T+037');assert.match(await page.locator('#guide-note').textContent(),/Manual injections cleared/);const dl2=page.waitForEvent('download');await page.locator('#export').click();const payload2=JSON.parse(fs.readFileSync(await (await dl2).path(),'utf8'));assert.equal(payload2.config.threshold,5);assert.deepEqual(payload2.scenario.manualInjections,[]);
 await page.locator('#speed').selectOption('90');await page.locator('#play').click();await page.waitForTimeout(400);await page.locator('#play').click();const paused=await page.locator('#clock').textContent();await page.waitForTimeout(150);assert.equal(await page.locator('#clock').textContent(),paused);
 await page.locator('#trace-example').click();await page.locator('#trace-run').click();
 assert.match(await page.locator('#trace-summary').textContent(),/15 accepted/);
 assert.match(await page.locator('#trace-summary').textContent(),/alarm:/);
 const auditDl=page.waitForEvent('download');await page.locator('#trace-download').click();const audit=JSON.parse(fs.readFileSync(await (await auditDl).path(),'utf8'));
 assert.equal(audit.schema,'streamguard.trace-report.v1');assert.equal(audit.stats.accepted,15);assert.ok(!('precision' in audit));
 await page.locator('#trace-input').fill('bad JSON');assert.ok(await page.locator('#trace-download').isDisabled());await page.locator('#trace-run').click();assert.match(await page.locator('#trace-status').textContent(),/not valid JSON/);assert.ok(await page.locator('#trace-download').isDisabled());
 // A second analyze replaces the previous ledger; the Seattle observations are
 // not uploaded and their replay onset is not a claim of a real weather fault.
 await page.getByRole('button',{name:'LOAD SEATTLE WEATHER'}).click();
 assert.ok(await page.locator('#trace-ledger').isHidden());
 await page.getByRole('button',{name:'ANALYZE TRACE'}).click();
 assert.match(await page.locator('#ledger-rows').textContent(),/SEA_MAXTemperature alarm991089/);
 await page.getByLabel('State',{exact:true}).selectOption('open');
 assert.ok(await page.getByRole('button',{name:'Export all matching incidents'}).isDisabled());
 assert.match(await page.locator('#ledger-count').textContent(),/No incidents match/);
 await page.getByLabel('State',{exact:true}).selectOption('closed');
 const realDl=page.waitForEvent('download');await page.locator('#ledger-save').focus();await page.keyboard.press('Enter');
 const real=JSON.parse(fs.readFileSync(await (await realDl).path(),'utf8'));
 assert.deepEqual(real.incidents,[{device:'SEA_MAX',type:'temperature',openedAt:99,closedAt:108,elapsedTicks:9}]);
 assert.match(real.source,/Seattle daily maxima/);assert.equal(real.filters.state,'closed');assert.equal(real.config.threshold,4);
 // 15 alarms exceed one page. An export must include hidden matches as well.
 const many=[];for(let t=0;t<14;t++)for(let i=0;i<15;i++)many.push({device:'D'+i,t,arrival:t,value:t<12?20:30});
 await page.locator('#trace-input').fill(JSON.stringify(many));await page.locator('#trace-run').click();
 assert.equal(await page.locator('#ledger-rows tr').count(),12);
 await page.locator('#ledger-next').click();assert.equal(await page.locator('#ledger-rows tr').count(),3);
 const allDl=page.waitForEvent('download');await page.locator('#ledger-save').click();
 const all=JSON.parse(fs.readFileSync(await (await allDl).path(),'utf8'));
 assert.equal(all.source,'user-supplied unlabelled telemetry');assert.equal(all.incidents.length,15);assert.equal(new Set(all.incidents.map(i=>i.device)).size,15);
 await page.getByLabel('Device',{exact:true}).selectOption('D2');
 assert.equal(await page.locator('#ledger-rows tr').count(),1);assert.ok(await page.locator('#ledger-prev').isDisabled());
 await page.getByLabel('Incident type',{exact:true}).selectOption('transport');
 assert.match(await page.locator('#ledger-count').textContent(),/No incidents match/);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true});await mobile.goto(url);await mobile.locator('.device').first().waitFor();await mobile.locator('#trace-weather').click();await mobile.locator('#trace-run').click();assert.equal(await mobile.locator('#ledger-rows tr').count(),1);assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(process.env.CAPTURE==='1')await mobile.screenshot({path:path.join(root,'docs','mobile.png'),fullPage:true});console.log('Browser smoke passed: four traces, replay/seek, missing/late packets, manual incident, download JSON, play/pause, mobile, zero external requests.');
}finally{if(browser)await browser.close();server.kill()}
