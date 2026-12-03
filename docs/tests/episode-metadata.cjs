"use strict";
const assert=require("node:assert/strict");
const meta=require("../episode-metadata.js");
const jelly=require("../jellyfin-artwork.js");
assert.deepEqual(meta.parseFilename("Mike.Judges.Beavis.and.Butt.Head.S01E04.mkv"),
  {type:"episode",series:"Mike Judges Beavis and Butt Head",season:1,episode:4,year:null});
assert.deepEqual(meta.parseFilename("Some_Show_2022_S02E13.mp4"),
  {type:"episode",series:"Some Show",season:2,episode:13,year:2022});
assert.deepEqual(meta.parseFilename("Episode 1x04.avi"),
  {type:"episode",series:"Episode",season:1,episode:4,year:null});
assert.deepEqual(meta.parseFilename("The.Matrix.1999.1080p.mkv"),
  {type:"movie",title:"The Matrix",year:1999});
assert.equal(meta.parseFilename("S01E04.mkv"),null);
assert.equal(meta.allowedImage("http://static.tvmaze.com/uploads/abc.jpg","TVmaze"),null);
assert.equal(meta.allowedImage("https://evil.test/remote.jpg","TVmaze"),null);
assert.equal(meta.allowedImage("https://image.tmdb.org/t/p/w300/still.jpg","TMDb"),
  "https://image.tmdb.org/t/p/w300/still.jpg");
const appleURL="https://is1-ssl.mzstatic.com/image/thumb/Video123/v4/a.jpg/100x100bb.jpg";
assert.equal(meta.applePoster(appleURL),
  "https://is1-ssl.mzstatic.com/image/thumb/Video123/v4/a.jpg/400x600bb.jpg");
assert.equal(meta.applePoster("https://malicious.example/movie.jpg"),null);
assert.equal(meta.allowedCredit("https://itunes.apple.com/us/movie/id100","Apple"),
  "https://itunes.apple.com/us/movie/id100");
const cinemaURL="https://images.metahub.space/poster/medium/tt0133093/img";
const cinemaRows=[
 {id:"tt0133093",name:"The Matrix",year:"1999",poster:cinemaURL},
 {id:"tt9999999",name:"The Matrix",year:"2025",
  poster:"https://images.metahub.space/poster/medium/tt9999999/img"}
];
assert.equal(meta.pickCinemetaMovie({title:"The Matrix",year:1999},cinemaRows).still,
  cinemaURL);
assert.equal(meta.pickCinemetaMovie({title:"The Matrix",year:2008},cinemaRows),null);
assert.equal(meta.allowedImage("https://images.metahub.space/poster/medium/tt0133093/img",
  "Cinemeta"),cinemaURL);
assert.equal(meta.allowedImage("https://evil.example/poster/img","Cinemeta"),null);
const appleRows=[
  {kind:"feature-movie",trackName:"The Matrix",releaseDate:"1999-03-31T00:00:00Z",
    artworkUrl100:appleURL,trackViewUrl:"https://itunes.apple.com/us/movie/id100"},
  {kind:"feature-movie",trackName:"The Matrix",releaseDate:"2024-05-01T00:00:00Z",
    artworkUrl100:"https://is2-ssl.mzstatic.com/image/thumb/Video123/v4/b.jpg/100x100bb.jpg"}
];
assert.equal(meta.pickAppleMovie({title:"The Matrix",year:1999},appleRows).still,
  meta.applePoster(appleURL));
assert.equal(meta.pickAppleMovie({title:"The Matrix",year:2001},appleRows),null);
assert.equal(meta.pickAppleMovie({title:"The Matrix",year:1999},
  [{kind:"feature-movie",trackName:"Unrelated Movie",artworkUrl100:appleURL}]),null);
assert.deepEqual(meta.parseFilename("Alien.Romulus.2024.2160p.WEB-DL.mkv"),
  {type:"movie",title:"Alien Romulus",year:2024});
assert.deepEqual(meta.parseFilename("The_Matrix_1999_1080p.mkv"),
  {type:"movie",title:"The Matrix",year:1999});
assert.equal(jelly.choose({Type:"Episode",ImageTags:{Thumb:"https://static.tvmaze.com/ep.jpg"},
  SeriesThumbImageTag:"https://static.tvmaze.com/series.jpg"}).url,
  "https://static.tvmaze.com/ep.jpg");
assert.equal(jelly.choose({Type:"Episode",SeriesThumbImageTag:"https://static.tvmaze.com/series.jpg"}).url,
  "https://static.tvmaze.com/series.jpg");
const tvShows=[
 {show:{id:301,name:"Example Show",premiered:"2017-01-01"}},
 {show:{id:302,name:"Example Show",premiered:"2022-01-01"}}
];
assert.equal(meta.findShow({series:"Example Show",year:2022},tvShows).id,302);
assert.equal(meta.findShow({series:"Example Show",year:null},tvShows),null);
// Regression: TVmaze uses "Butt-Head"; filename may use "Butthead".
assert.deepEqual(meta.parseFilename("Mike.Judges.Beavis.and.Butthead.S01E04.1080p.mkv"),
 {type:"episode",series:"Mike Judges Beavis and Butthead",season:1,episode:4,year:null});
assert.deepEqual(meta.parseFilename("Mike.Judges.Beavis.and.Butt.Head.S01.E04.mkv"),
 {type:"episode",series:"Mike Judges Beavis and Butt Head",season:1,episode:4,year:null});
const beavisShow={show:{id:49022,name:"Mike Judge's Beavis and Butt-Head",
 premiered:"2022-08-04",image:{medium:"https://static.tvmaze.com/poster.jpg"}}};
assert.equal(meta.findShow({series:"Mike Judges Beavis and Butthead"},[beavisShow])?.id,49022);
assert.equal(meta.findShow({series:"Mike Judges Beavis and Butt Head"},[beavisShow])?.id,49022);
assert.equal(meta.findShow({series:"Mike Judges Beavis and Butthead"},
 [beavisShow,{show:{...beavisShow.show,id:489}}]),null);
let requested=[];
const response=data=>({ok:true,text:async()=>JSON.stringify(data)});
const api=meta.create({
 selectImage:jelly.choose,
 sleep:async()=>{},
 fetchJSON:async(url,options)=>{
   requested.push({url,options});
   if(url.includes("/search/shows"))return response([{show:{
     id:123,name:"Example Show",premiered:"2022-03-01",
     image:{medium:"https://static.tvmaze.com/uploads/images/medium_portrait/1/2.jpg"},
     url:"https://www.tvmaze.com/shows/123/example-show"
   }}]);
   if(url.includes("/shows/123/episodes"))return response([
     {season:1,number:1,name:"Pilot",
      image:{medium:"https://static.tvmaze.com/uploads/images/medium_landscape/1/3.jpg"},
      url:"https://www.tvmaze.com/episodes/123/pilot"},
     {season:1,number:2,name:"Second episode",
      image:{medium:"https://static.tvmaze.com/uploads/images/medium_landscape/1/4.jpg"},
      url:"https://www.tvmaze.com/episodes/124/second"}
   ]);
   if(url.startsWith("https://v3-cinemeta.strem.io/"))
     return response({metas:cinemaRows});
   if(url.startsWith("https://itunes.apple.com/search?"))
     return response({results:appleRows});
   throw Error("Unexpected network request "+url);
 }
});
async function run(){
 const [first,second]=await Promise.all([
   api.find("Example.Show.2022.S01E01.mkv"),
   api.find("Example.Show.2022.S01E02.mkv")
 ]);
 assert.equal(first.url,"https://static.tvmaze.com/uploads/images/medium_landscape/1/3.jpg");
 assert.equal(second.url,"https://static.tvmaze.com/uploads/images/medium_landscape/1/4.jpg");
 assert.equal(first.kind,"Thumb");
 assert.equal(first.provider,"TVmaze");
 assert.equal(requested.length,2,"One show search and one episode list fetch");
 assert.ok(requested.every(x=>x.options.credentials==="omit"));
 assert.ok(requested.every(x=>!x.url.includes(".mkv")));
 const poster=await api.find("The.Matrix.1999.1080p.mkv");
 assert.equal(poster.url,cinemaURL);
 assert.equal(poster.provider,"Cinemeta");
 assert.equal(poster.kind,"Primary");
 assert.equal(requested.length,3,"Movie poster must trigger a keyless API lookup");
 assert.ok(requested[2].url.includes("cinemeta.strem.io"));
 const backup=meta.create({selectImage:jelly.choose,sleep:async()=>{},
   fetchJSON:async url=>{
     if(url.includes("cinemeta.strem.io"))return response({metas:[]});
     if(url.includes("itunes.apple.com"))return response({results:appleRows});
     throw Error("Unexpected movie poster endpoint "+url);
   }
 });
 const appleBackup=await backup.find("The.Matrix.1999.mkv");
 assert.equal(appleBackup.provider,"Apple");
 assert.equal(appleBackup.kind,"Primary");
 assert.equal(appleBackup.url,meta.applePoster(appleURL));
 assert.equal(await api.find("An.Unmatched.Title.2021.mkv"),null,
   "Unmatched titles do not receive unrelated posters");
 const noProvider=meta.create({enabled:()=>false,fetchJSON:()=>{throw Error("Should not fetch")}});
 assert.equal(await noProvider.find("Example.Show.S01E01.mkv"),null);
 // A missing episode still uses verified series artwork. Simulate TVmaze 429
 // before a successful response so the request retry path is covered.
 let calls=0,retried=0;
 const retryApi=meta.create({
   selectImage:jelly.choose,sleep:async()=>{},
   fetchJSON:async(url,opts)=>{
     calls++;
     if(url.includes("/search/shows")&&retried++===0)
       return {ok:false,status:429};
     if(url.includes("/search/shows"))return response([beavisShow]);
     if(url.includes("/shows/49022/episodes"))return response([
       {season:1,number:4,name:"Beekeepers",image:null}
     ]);
     throw Error("Unexpected URL "+url);
   }
 });
 const fallback=await retryApi.find("Mike.Judges.Beavis.and.Butthead.S01E04.mkv");
 assert.equal(fallback.url,"https://static.tvmaze.com/poster.jpg");
 assert.equal(fallback.provider,"TVmaze");
 assert.ok(calls>=3,"Search retry and episode fetch");
 // If the episode still exists but its image fails at display time,
 // the metadata result also carries the series poster URL as a fallback.
 const stillApi=meta.create({
   selectImage:jelly.choose,sleep:async()=>{},
   fetchJSON:async(url)=>{
     if(url.includes("/search/shows"))return response([beavisShow]);
     return response([{season:1,number:4,name:"Beekeepers",
       image:{medium:"https://static.tvmaze.com/episode.jpg"}}]);
   }
 });
 const still=await stillApi.find("Mike.Judges.Beavis.and.Butthead.S01E04.mkv");
 assert.equal(still.url,"https://static.tvmaze.com/episode.jpg");
 assert.equal(still.fallbackUrl,"https://static.tvmaze.com/poster.jpg");
 // Search results can omit the desired show for the unpunctuated filename.
 // The next query must preserve the canonical possessive/hyphenation.
 let queryCount=0;
 const alternativeApi=meta.create({
   selectImage:jelly.choose,sleep:async()=>{},
   fetchJSON:async url=>{
     if(url.includes("/search/shows")){
       queryCount++;
       const query=decodeURIComponent(url.split("?q=")[1]||"");
       return response(query.includes("Judge's")?[beavisShow]:[]);
     }
     if(url.includes("/shows/49022/episodes"))return response([
       {season:1,number:4,name:"Beekeepers",
         image:{medium:"https://static.tvmaze.com/episode.jpg"}}
     ]);
     throw Error("Unknown TVmaze endpoint "+url);
   }
 });
 const recovered=await alternativeApi.find("Mike.Judges.Beavis.and.Butthead.S01E04.mkv");
 assert.equal(recovered.url,"https://static.tvmaze.com/episode.jpg");
 assert.equal(queryCount,2);
 console.log("PASS: dual keyless movie poster providers, title/year matching and safe image sources");
 console.log("PASS: TVmaze title variants, bounded 429 retry and series fallback");
 console.log("PASS: TVmaze episode art, ambiguity handling, Jellyfin priority and privacy");
}
run().catch(error=>{console.error(error);process.exitCode=1});

(async()=>{
 const movie={type:"movie",id:"tt1234567",name:"Example Feature",year:"2024"};
 const fixture=(shows=[],movies=[movie])=>meta.create({sleep:async()=>{},fetchJSON:async url=>response(url.includes("/catalog/movie/")?{metas:movies}:shows)});
 const match=await fixture().classifyMedia("Example.Feature.2024.mkv");
 assert.equal(match.kind,"movie");assert.equal(match.year,2024);
 assert.deepEqual(await fixture([{show:{id:123,name:"Example Feature",premiered:"2024-01-01"}}]).classifyMedia("Example.Feature.2024.mkv"),{ambiguous:true});
 assert.equal(await fixture([],[]).classifyMedia("Example.Feature.2024.mkv"),null);
})().catch(error=>{console.error(error);process.exitCode=1;});

// Numbered movie collections and actual numeric titles must coexist.
for(const [filename,title,year] of [
 ["14.Octopussy.1983.mkv","Octopussy",1983],
 ["23.Quantum.of.Solace.2008.mkv","Quantum of Solace",2008],
 ["24.Skyfall.2012.mkv","Skyfall",2012],
 ["25.Spectre.2015.mkv","Spectre",2015],
 ["01 - The Matrix (1999).mkv","The Matrix",1999],
 ["12.Angry.Men.1957.mkv","12 Angry Men",1957],
 ["2012.2009.mkv","2012",2009],
 ["1917.mkv","1917",null],
 ["300.2006.mkv","300",2006],
 ["2001.A.Space.Odyssey.1968.mkv","2001 A Space Odyssey",1968]
])assert.deepEqual(meta.parseFilename(filename),{type:"movie",title,year},filename);
assert.equal(meta.parseFilename("14.Octopussy.1983.mkv",{keepSequence:true}).title,"14 Octopussy");


for(const [name,relative,episode] of [["01 - Farouk Omar.mp4","",1],["Farouk Omar (2012) - Episode 12.mkv","",12],["Omar Farouk S01E31.mp4","",31],["Episode 09.mp4","TV/Farouk Omar (2012)/Episode 09.mp4",9],["Farouk Omar 1x07.mkv","",7],["Farouk Omar Season 1 Episode 15.mp4","",15]])assert.deepEqual(meta.knownSeriesEpisode(name,relative),{type:"episode",series:"Farouk Omar",season:1,episode,year:2012});
assert.equal(meta.knownSeriesEpisode("Farouk Omar 32.mp4"),null);
assert.equal(meta.knownSeriesEpisode("2012.mp4","TV/Farouk Omar/2012.mp4"),null);
assert.equal(meta.knownSeriesEpisode("01.mp4","TV/Other/01.mp4"),null);
const repairStore117=require("../library-store.js");globalThis.DKMediaMetadata=meta;
const stale117={id:"unchanged-file-id",kind:"tv",title:"Episode 09",series:"Episode 09",season:0,episode:0,year:null,filename:"Episode 09.mp4",nativePath:"/TV/Farouk Omar/Episode 09.mp4",position:321,completed:false,verifiedClassification:{kind:"tv",series:"Episode 09",season:0,episode:0},metadataVerified:true};
const fixed117=repairStore117.repairKnownEpisode(stale117);assert.equal(fixed117.series,"Farouk Omar");assert.equal(fixed117.season,1);assert.equal(fixed117.episode,9);assert.equal(fixed117.position,321);assert.equal(fixed117.id,stale117.id);assert.equal(fixed117.verifiedClassification,null);assert.equal(repairStore117.repairKnownEpisode(fixed117),fixed117);
