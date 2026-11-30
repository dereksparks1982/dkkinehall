"use strict";
/* Run locally: node desktop/tests/history-shelf-order.cjs
 * Regression coverage: newest-left shelves and current-safe player queue.
 * No hardware, browser, network, Actions or extra dependencies.
 */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"../..");
const source=name=>fs.readFileSync(path.join(root,name),"utf8");
const {reconcile}=require("../../docs/history-shelf-order.js");
const {plan}=require("../../docs/queue-autoplay.js");
const ids=rows=>rows.map(row=>row.id);
const id=row=>row.id,started=row=>row.started;
const initial=reconcile([{id:"first",started:100},{id:"latest",started:300},{id:"middle",started:200}],null,id,started);
assert.deepEqual(ids(initial.rows),["latest","middle","first"]);
const newcomer={id:"new",started:125};
const inserted=reconcile([...initial.rows,newcomer],initial.state,id,started);
assert.deepEqual(ids(inserted.rows),["new","latest","middle","first"]);
const repaint=reconcile([...inserted.rows].reverse(),inserted.state,id,started);
assert.deepEqual(ids(repaint.rows),ids(inserted.rows));
assert.equal(repaint.changed,false);
const resumed=reconcile(repaint.rows.map(row=>row.id==="first"?{...row,started:999}:row),repaint.state,id,started);
assert.equal(resumed.rows[0].id,"first");
const restored=reconcile([...resumed.rows].reverse(),JSON.parse(JSON.stringify(resumed.state)),id,started);
assert.deepEqual(ids(restored.rows),ids(resumed.rows));
const nextKey=row=>row.reason,nextStamp=row=>row.stamp;
const next=[
 {id:"A",reason:"seriesA|episodeA",stamp:600},
 {id:"B",reason:"seriesB|episodeB",stamp:500}
];
const nextInitial=reconcile(next,null,nextKey,nextStamp,{promoteChanges:false});
const nextProgress=reconcile([{...next[0],stamp:99999},next[1]],nextInitial.state,nextKey,nextStamp,{promoteChanges:false});
assert.deepEqual(ids(nextProgress.rows),ids(nextInitial.rows));
const nextAdded=reconcile([...next,{id:"C",reason:"seriesC|episodeC",stamp:100}],nextProgress.state,nextKey,nextStamp,{promoteChanges:false});
assert.equal(nextAdded.rows[0].id,"C");
const nextChanged=reconcile([...next,{id:"B",reason:"newSeries|episodeB",stamp:50}],nextAdded.state,nextKey,nextStamp,{promoteChanges:false});
assert.equal(nextChanged.rows[0].id,"B");
assert.equal(plan("queue",2,7,true).insertAt,3);
assert.equal(plan("queue",2,7,true).activate,false);
assert.equal(plan("queue",-1,4,false).insertAt,0);
assert.equal(plan("open",1,4,true).insertAt,2);
assert.equal(plan("open",1,4,true).activate,false);
assert.equal(plan("open",1,4,false).activate,true);
assert.equal(plan("restore",-1,0,false).autoplay,false);
const library=source("docs/library-home.js"),html=source("docs/library.html"),player=source("docs/player.js");
assert(html.indexOf("history-shelf-order.js")>0&&html.indexOf("history-shelf-order.js")<html.indexOf("library-home.js"));
assert(library.includes('orderedShelf("continue",eligible,r=>r.id,continueStartStamp,true)'));
assert(library.includes('orderedShelf("next",candidates,x=>x.reason,x=>x.stamp,false)'));
assert(library.includes("orderedContinueRows().filter(cinemaEligible)"));
assert(library.includes("revealNewestContinue(list,previous)"));
assert(player.includes("state.queue.splice(firstIndex,0,...staged)"));
assert(player.includes("state.queue.splice(insertAt,0,item)"));
assert(!player.includes("state.queue.push(...staged)"));
assert(!player.includes("state.queue.push(item);"));
console.log("History shelves and Player Up Next: newest-first regression tests passed.");
