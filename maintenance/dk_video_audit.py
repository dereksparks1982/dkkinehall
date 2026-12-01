#!/usr/bin/env python3
"""DK Kinehall media audit. Python 3.9+, standard library only.
Read-only audit by default. Only explicitly approved CSV rows can be renamed.
Online mode sends title queries, not local paths, to TVmaze and Cinemeta.
"""
import argparse
import collections
import csv
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time
import unicodedata
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

VIDEO = set('mp4 m4v mov qt mkv avi webm ogv ts mts m2ts mpeg mpg m2v mxf vob wmv asf flv f4v 3gp 3g2 dv divx rm rmvb mpv nut fli flc r3d roq flx cdxl anm smk bik bk2 mve vmd str viv vivo nsv nuv ivf h263 h264 264 hevc h265 265 vvc h266 266 vc1 mjpeg mjpg m1v pva gxf y4m cpk thp wtv dxa xmv 4xm amv drc dirac vqa ser apng h261 obu av1 ogm m2t trp tod dvr-ms mj2 mjp2 cine mlv dav dhav mvi bfi c93 rl2 rpl sga siff yop pmp jv mtv cavs vc2 mod mxg bmv gdv hnm tmv ipu iso'.split())
YEAR = r'(?:18|19|20)\d{2}'
EP = re.compile(r'(?i)(?<![a-z0-9])s(\d{1,4})[ ._-]*e(\d{1,3})(?!\d)')
ALT = re.compile(r'(?i)(?<![a-z0-9])(\d{1,2})x(\d{1,3})(?!\d)')
YEAR_EP = re.compile(rf'(?i)^({YEAR})[ ._-]*e(\d{{1,3}})[ ._-]*(.*)$')
EXTRA = re.compile(r'(?i)^(?:special features|specials|extras|bonus(?: features)?|featurettes|from the vault|popeye popumentaries|deleted scenes|behind the scenes|documentaries|season[ ._-]*0+)$')
DISC = re.compile(r'(?i)^v\d+[ ._-]*d\d+[ ._-]+')
RELEASE = re.compile(r'(?i)(?:[ ._-]+)(?:2160p|1080p|720p|480p|4k|uhd|blu[ ._-]?ray|brrip|bdrip|dvdrip|web[ ._-]?(?:dl|rip)|x26[45]|h26[45]|hevc|av1|remux|hdr10?)(?:\b.*)?$')
SEASON_DIR = re.compile(r'(?i)^(?:season|series|s)[ ._-]*(\d{1,4})$')
PREFIX = re.compile(r'^\d{1,3}\s*[-_.]\s*(?=\D)')
FIELDS = ['approve','status','kind','series_or_title','year','season','episode','episode_title','source_path','proposed_path','metadata_source','metadata_id','duplicate_group','byte_duplicate_group','size','mtime_ns','notes']


def norm(s):
    s = unicodedata.normalize('NFKD', str(s or '')).casefold().replace('&',' and ')
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return ' '.join(re.sub(r'[^\w]+',' ',re.sub(r"['’]",'',s),flags=re.UNICODE).replace('_',' ').split())


def clean(s):
    return re.sub(r'\s+', ' ', re.sub(r'[._]+',' ',RELEASE.sub('',s))).strip(' -_.')


def safe(s):
    return re.sub(r'[\\/\x00-\x1f:*?"<>|]', ' - ', str(s)).strip(' .')[:175] or 'Untitled'


def canonical_series(s):
    s = clean(s)
    if re.match(r'^popeye(?: the sailor)?(?: 1933(?:\s*-\s*1943)?)?(?: complete\b.*)?$', s, re.I):
        return 'Popeye The Sailor'
    return s


def title_of_folder(parts):
    for name in parts:
        if not EXTRA.fullmatch(name) and not SEASON_DIR.fullmatch(name) and not re.fullmatch(YEAR,name) and norm(name) not in {'tv','tv shows','television','movies','films','videos'}:
            return canonical_series(name)
    return ''


def parse(path, root):
    stem = path.stem
    rel = path.relative_to(root)
    folders = list(rel.parts[:-1])
    # A root may itself be the show's directory.
    context = folders or [root.name]
    tv_context = any(norm(x) in {'tv','tv shows','television'} for x in [root.name]+folders)
    if norm(root.name) in {'tv','tv shows','television'}:
        tv_context = True
    series = title_of_folder(context)
    if not series and norm(root.name) not in {'videos','tv','tv shows','television','movies','films'}:
        series = canonical_series(root.name)
    year_folder = next((int(x) for x in reversed(folders) if re.fullmatch(YEAR,x)),None)
    season_dir = next((int(m.group(1)) for x in reversed(folders) if (m:=SEASON_DIR.fullmatch(x))),None)
    extra = any(EXTRA.fullmatch(x) for x in folders) or bool(DISC.match(stem))
    title = clean(DISC.sub('',stem))
    result = dict(kind='review', series_or_title=title, year='', season='', episode='', episode_title='', notes='', metadata_source='', metadata_id='')
    match = EP.search(stem) or ALT.search(stem)
    if match:
        show = canonical_series(stem[:match.start()].strip(' ._-')) or series
        season, episode = map(int, match.groups())
        if show and episode > 0:
            result.update(kind='tv',series_or_title=show,season=season,episode=episode,episode_title=clean(stem[match.end():]))
            if norm(show) in {'popeye','popeye the sailor'} and year_folder and season == year_folder-1932:
                result.update(season=year_folder,notes='Popeye sequential local season mapped to release-year folder')
            return result
    match = YEAR_EP.match(stem)
    if match and series:
        result.update(kind='tv',series_or_title=series,season=int(match[1]),episode=int(match[2]),episode_title=clean(match[3]),notes='Year-numbered episode')
        return result
    numbered = re.match(r'(?i)^(?:episode|ep|e)?[ ._-]*(\d{1,3})[ ._-]+(.+)$',stem)
    if numbered and series and (season_dir is not None or year_folder):
        result.update(kind='tv',series_or_title=series,season=season_dir if season_dir is not None else year_folder,episode=int(numbered[1]),episode_title=clean(numbered[2]),notes='Episode inferred from season folder')
        return result
    if extra or tv_context or season_dir is not None or year_folder:
        result.update(kind='extra' if extra else 'unmatched_tv',series_or_title=series or title,episode_title=title,notes='Title lookup required; folder alone does not establish identity')
        return result
    # Never automatically strip a leading number: 12 Angry Men is a title.
    movie = clean(stem)
    ym = re.search(rf'\s*\(({YEAR})\)\s*$',movie) or re.search(rf'\s+({YEAR})$',movie)
    if ym:
        result.update(kind='movie',series_or_title=movie[:ym.start()].strip(' -'),year=int(ym[1]))
    else:
        result.update(kind='movie',series_or_title=movie,notes='Release year missing; verify movie identity')
    return result


class Providers:
    def __init__(self, enabled):
        self.enabled=enabled; self.cache={}; self.last=0; self.errors=[]
    def get(self,url):
        if not self.enabled: return None
        if url in self.cache: return self.cache[url]
        time.sleep(max(0,.35-(time.monotonic()-self.last)))
        try:
            req=Request(url,headers={'User-Agent':'DK-Kinehall-Library-Audit/1.0','Accept':'application/json'})
            with urlopen(req,timeout=12) as resp:
                data=resp.read(12*1024*1024+1)
            if len(data)>12*1024*1024: raise ValueError('Response too large')
            value=json.loads(data)
        except Exception as exc:
            self.errors.append(f'{url}: {type(exc).__name__}')
            value=None
        self.last=time.monotonic();self.cache[url]=value
        return value
    def shows(self,title):
        if not title:return []
        if norm(title) in {'popeye','popeye the sailor'}:
            shows=self.get('https://api.tvmaze.com/search/shows?q=Popeye') or []
            return [x['show'] for x in shows if x.get('show',{}).get('id')==6496]
        q=title
        shows=self.get('https://api.tvmaze.com/search/shows?'+urlencode({'q':q})) or []
        return [x['show'] for x in shows if norm(x.get('show',{}).get('name'))==norm(title)]
    def episodes(self,show):
        return self.get(f'https://api.tvmaze.com/shows/{int(show["id"])}/episodes?specials=1') or []
    def movies(self,title):
        if not title:return []
        data=self.get('https://v3-cinemeta.strem.io/catalog/movie/top/search='+quote(title,safe='')+'.json') or {}
        return [x for x in data.get('metas',[]) if norm(x.get('name'))==norm(title)]


def enrich(row, providers):
    kind=row['kind']; title=row['series_or_title']; ep_title=row['episode_title']
    if not providers.enabled: return
    if kind in {'tv','extra','unmatched_tv'}:
        shows=providers.shows(title)
        candidates=[]
        for show in shows:
            eps=providers.episodes(show)
            if ep_title:
                found=[e for e in eps if norm(e.get('name'))==norm(ep_title)]
            else:
                found=[e for e in eps if e.get('season')==row['season'] and e.get('number')==row['episode']]
            if len(found)>1 and row['season']!='':
                exact=[e for e in found if e.get('season')==row['season'] and e.get('number')==row['episode']]
                if len(exact)==1:found=exact
            candidates.extend((show,e) for e in found)
        if len(candidates)==1:
            show,ep=candidates[0]
            n,season=ep.get('number'),ep.get('season')
            if isinstance(n,int) and n>0 and isinstance(season,int):
                row.update(kind='tv',series_or_title='Popeye The Sailor' if show['id']==6496 else show['name'],season=season,episode=n,episode_title=ep['name'],metadata_source='TVmaze',metadata_id=f'episode:{ep["id"]}')
                if ep.get('type','').startswith('special'):
                    row['notes']+='; Provider marks this a special; confirm numbering before approval'
                return
            row['notes']+='; Provider matched a special but supplied no usable episode number'
        elif len(candidates)>1:row['notes']+='; Multiple matching episodes; manual review'
        else:row['notes']+='; No exact episode match in expected series'
        if kind=='extra' and norm(title) in {'popeye','popeye the sailor'}:
            # Published TheTVDB aired-order specials, not guessed DVD disc numbers.
            specials = {
                norm('I Yam What I Yam: The Story of Popeye the Sailor'): (6, 'I Yam What I Yam: The Story of Popeye the Sailor'),
                norm('Mining the Strip: Elzie Segar and Thimble Theatre'): (7, 'Mining the Strip: Elzie Segar and Thimble Theatre'),
                norm("Me Fickle Goyl, Olive Oyl: The World's Least Likely Sex Symbol"): (8, "Me Fickle Goyl, Olive Oyl: The World's Least Likely Sex Symbol"),
            }
            special=specials.get(norm(ep_title))
            if special:
                number,name=special
                row.update(kind='tv',series_or_title='Popeye The Sailor',season=0,episode=number,episode_title=name,metadata_source='TheTVDB aired-order reference',metadata_id=f'popeye:0:{number}')
                row['notes']+='; Verified catalogue special; provider numbering may differ from TVmaze'
                return
        # Extras can be standalone films or belong to a different series.
        if kind in {'extra','unmatched_tv'} and ep_title:
            movies=providers.movies(ep_title)
            if len(movies)==1:
                movie=movies[0]; y=re.search(YEAR,str(movie.get('year') or movie.get('releaseInfo') or ''))
                if y:
                    row.update(kind='movie',series_or_title=movie['name'],year=int(y[0]),season='',episode='',episode_title='',metadata_source='Cinemeta',metadata_id=str(movie.get('id') or ''),notes=row['notes']+'; Possible standalone film: confirm identity')
        return
    if kind=='movie':
        matches=providers.movies(title)
        if not matches and PREFIX.match(title):
            matches=providers.movies(PREFIX.sub('',title))
        if row['year']:
            matches=[m for m in matches if str(row['year']) in str(m.get('year') or m.get('releaseInfo') or '')]
        if len(matches)==1:
            movie=matches[0]; y=re.search(YEAR,str(movie.get('year') or movie.get('releaseInfo') or ''))
            if y:
                row.update(series_or_title=movie['name'],year=int(y[0]),metadata_source='Cinemeta',metadata_id=str(movie.get('id') or ''))
        else:row['notes']+='; No unique movie title/year match'


def proposal(row,path):
    if row['kind']=='tv' and row['season']!='' and row['episode']!='' and int(row['episode'])>0:
        name=f'{safe(row["series_or_title"])} S{int(row["season"]):02d}E{int(row["episode"]):02d}'
        if row['episode_title']:name+=' - '+safe(row['episode_title'])
    elif row['kind']=='movie' and row['year']:
        name=f'{safe(row["series_or_title"])} ({row["year"]})'
    else:return ''
    return str(path.with_name(name[:230].rstrip(' .')+path.suffix.lower()))


def sha256(path):
    digest=hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda:f.read(4*1024*1024),b''):digest.update(block)
    return digest.hexdigest()


def duplicates(rows, hash_files):
    groups=collections.defaultdict(set); sizes=collections.defaultdict(list)
    for i,r in enumerate(rows):
        title=norm(r['series_or_title']); ep=norm(r['episode_title'])
        if r['metadata_id']:groups['provider:'+r['metadata_source']+':'+r['metadata_id']].add(i)
        if r['kind']=='tv':
            groups[f'tv:{title}:{r["season"]}:{r["episode"]}'].add(i)
        if ep:groups[f'episode-title:{title}:{ep}'].add(i)
        if r['kind']=='movie':groups[f'movie:{title}:{r["year"]}'].add(i)
        sizes[r['size']].append(i)
    seen=set();n=0
    for indexes in groups.values():
        if len(indexes)<2 or tuple(sorted(indexes)) in seen:continue
        seen.add(tuple(sorted(indexes)));n+=1
        for i in indexes:rows[i]['duplicate_group']+='D'+str(n)+' '
    if hash_files:
        n=0
        for size,indexes in sizes.items():
            if len(indexes)<2:continue
            hashes=collections.defaultdict(list)
            for i in indexes:
                try:hashes[sha256(Path(rows[i]['source_path']))].append(i)
                except OSError as exc:rows[i]['notes']+='; Hash failed: '+str(exc)
            for same in hashes.values():
                if len(same)<2:continue
                n+=1
                for i in same:rows[i]['byte_duplicate_group']='H'+str(n)


def scan(args):
    roots=[Path(x).expanduser().resolve() for x in (args.roots or [str(Path.home()/'Videos')])]
    roots=[r for r in roots if r.is_dir()]
    if not roots:sys.exit('No readable video roots found.')
    roots=sorted(set(roots),key=lambda x:len(x.parts))
    roots=[r for i,r in enumerate(roots) if not any(r.is_relative_to(p) for p in roots[:i])]
    provider=Providers(args.online);rows=[];seen=set();errors=[]
    for root in roots:
        print('Scanning:',root,flush=True)
        for directory,dirs,files in os.walk(root,followlinks=False,onerror=lambda e:errors.append(str(e))):
            dirs[:]=[d for d in dirs if not d.startswith('.') and not (Path(directory)/d).is_symlink()]
            for name in sorted(files):
                path=Path(directory)/name
                if path.suffix.lower().lstrip('.') not in VIDEO or path.is_symlink() or path in seen:continue
                seen.add(path)
                try:st=path.stat()
                except OSError as exc:errors.append(str(exc));continue
                row=parse(path,root);row.update(approve='no',status='',source_path=str(path),proposed_path='',duplicate_group='',byte_duplicate_group='',size=st.st_size,mtime_ns=st.st_mtime_ns)
                enrich(row,provider)
                target=proposal(row,path);row['proposed_path']=target if target!=str(path) else ''
                row['status']='REVIEW' if not row['metadata_id'] else 'MATCHED'
                if target==str(path):row['status']='NAME_OK' if row['metadata_id'] else 'NAME_PATTERN_OK'
                rows.append(row)
                if len(rows)%50==0:print(f'{len(rows)} videos audited',flush=True)
    # Compare misplaced extras with all known episodes, not just their folder.
    indexed=collections.defaultdict(list)
    for r in rows:
        if r['kind']=='tv' and r['episode_title']:indexed[norm(r['episode_title'])].append(r)
    for r in rows:
        if r['kind'] not in {'extra','unmatched_tv'}:continue
        matches=indexed.get(norm(r['episode_title']),[])
        identities={(norm(x['series_or_title']),x['season'],x['episode']) for x in matches}
        if len(identities)==1 and matches:
            other=matches[0]
            r['notes']+='; Same title as '+other['series_or_title']+f' S{int(other["season"]):02d}E{int(other["episode"]):02d}; possible copy at '+other['source_path']
            r['kind']='tv';r['series_or_title']=other['series_or_title'];r['season']=other['season'];r['episode']=other['episode'];r['proposed_path']=proposal(r,Path(r['source_path']));r['status']='REVIEW_TITLE_MATCH'
    duplicates(rows,not args.no_hash)
    for r in rows:
        if r['duplicate_group'] or r['byte_duplicate_group']:r['status']='POSSIBLE_DUPLICATE';r['approve']='no'
        if r['proposed_path'] and os.path.lexists(r['proposed_path']):r['notes']+='; Destination already exists';r['status']='COLLISION'
    output=Path(args.report).expanduser().resolve();output.parent.mkdir(parents=True,exist_ok=True)
    with output.open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=FIELDS);w.writeheader();w.writerows(rows)
    issues=output.with_suffix('.issues.txt');issues.write_text('\n'.join(errors+provider.errors),encoding='utf-8')
    print(f'\n{len(rows)} videos audited. {sum(bool(r["proposed_path"]) for r in rows)} proposed names. {sum(bool(r["duplicate_group"] or r["byte_duplicate_group"]) for r in rows)} duplicate candidates.\nReport: {output}\nIssues: {issues}\nNo media files were changed.')


def apply_report(args):
    report=Path(args.apply).expanduser().resolve()
    with report.open(encoding='utf-8-sig',newline='') as f:rows=list(csv.DictReader(f))
    approved=[r for r in rows if r.get('approve','').strip().lower() in {'yes','true','1'} and r.get('proposed_path')]
    if not approved:sys.exit('Nothing approved. Set approve=yes only for reviewed rows in the CSV.')
    log=report.with_suffix('.rename-log.jsonl')
    with log.open('a',encoding='utf-8') as out:
        for r in approved:
            src=Path(r['source_path']);dst=Path(r['proposed_path'])
            try:
                if not src.is_absolute() or not dst.is_absolute() or src.parent!=dst.parent or src.is_symlink() or src.suffix.lower()!=dst.suffix.lower():raise ValueError('Only same-folder, same-extension renames allowed')
                st=src.stat()
                if st.st_size!=int(r['size']) or st.st_mtime_ns!=int(r['mtime_ns']):raise ValueError('File changed since audit')
                if os.path.lexists(dst):raise FileExistsError(dst)
                # Hard-link creation is atomic and refuses to overwrite. Both
                # names are in the same directory; unsupported filesystems skip.
                os.link(src,dst,follow_symlinks=False)
                try:src.unlink()
                except OSError:
                    dst.unlink();raise
                out.write(json.dumps({'old':str(src),'new':str(dst),'size':st.st_size},ensure_ascii=False)+'\n');out.flush()
                print('RENAMED:',src.name,'->',dst.name)
            except (OSError,ValueError,KeyError) as exc:print('SKIPPED:',src,exc,file=sys.stderr)
    print('Rename log:',log,'\nNo duplicate files were deleted.')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('roots',nargs='*',help='Video folders to scan recursively; default ~/Videos')
    p.add_argument('--online',action='store_true',help='Verify titles via TVmaze/Cinemeta; sends title queries only')
    p.add_argument('--no-hash',action='store_true',help='Skip byte-for-byte hashing of equal-sized candidates')
    p.add_argument('--report',default=str(Path.home()/'Downloads'/'DK Video Audit.csv'))
    p.add_argument('--apply',metavar='CSV',help='Rename only rows manually marked approve=yes')
    args=p.parse_args()
    if args.apply:apply_report(args)
    else:scan(args)

if __name__=='__main__':main()
