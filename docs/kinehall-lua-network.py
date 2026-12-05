"""Per-extension VLC-compatible networking and stream primitives."""
import io
import os
import select
import socket
import tempfile
import urllib.request
import urllib.parse
from pathlib import Path
from xml.parsers import expat

class Stream:
    def __init__(self, source, size=None, seekable=False):
        self.source = source
        self.size = size
        self.cache = None if seekable else tempfile.TemporaryFile()
        self.pos = 0
        self.end = 0
        self.eof = False

    def fill(self, end, once=False):
        while self.end < end and not self.eof:
            reader=getattr(self.source,'read1',self.source.read)
            chunk = reader(min(65536, end-self.end))
            if not chunk:
                self.eof = True
                self.size = self.end
                break
            self.cache.seek(self.end)
            self.cache.write(chunk)
            self.end += len(chunk)
            if once: break

    def read(self, count):
        if self.cache is None:
            return self.source.read(count)
        self.fill(self.pos+count)
        self.cache.seek(self.pos)
        data = self.cache.read(count)
        self.pos += len(data)
        return data

    def readline(self):
        if self.cache is None:
            data = self.source.readline()
            return data.rstrip(b'\r\n') if data else None
        parts = []
        while True:
            if self.pos >= self.end:
                self.fill(self.pos+65536,once=True)
            self.cache.seek(self.pos)
            data = self.cache.readline(min(65536,self.end-self.pos))
            if not data:
                return b''.join(parts).rstrip(b'\r\n') if parts else None
            self.pos += len(data)
            parts.append(data)
            if data.endswith(b'\n'):
                return b''.join(parts).rstrip(b'\r\n')

    def seek(self, offset):
        if self.size is not None and offset > self.size:
            return None
        if self.cache is None:
            self.source.seek(offset)
        else:
            self.fill(offset)
            if offset > self.end:
                return None
            self.pos = offset
        return True

    def close(self):
        try:
            self.source.close()
        finally:
            if self.cache is not None:
                self.cache.close()

def local_path(value):
    parsed=urllib.parse.urlsplit(value)
    if not parsed.scheme:
        return Path(value).expanduser().absolute()
    if parsed.scheme.lower()!='file' or parsed.netloc not in ('','localhost') or parsed.query or parsed.fragment:
        raise ValueError('Expected a local file path or URI')
    return Path(urllib.request.url2pathname(parsed.path))


class Directory:
    def __init__(self, folder):
        self.folder=local_path(folder)
        if not self.folder.is_dir():
            raise ValueError('Not a directory')
        self.rows=[]

    def refresh(self, filters='', hidden=False):
        excluded={v.strip().lower().lstrip('.') for v in str(filters or '').split(',') if v.strip()}
        rows=[]
        with os.scandir(self.folder) as entries:
            for entry in entries:
                if not hidden and entry.name.startswith('.'):
                    continue
                try:
                    kind='directory' if entry.is_dir() else 'file' if entry.is_file() else None
                except OSError:
                    continue
                if kind is None or kind=='file' and Path(entry.name).suffix.lower().lstrip('.') in excluded:
                    continue
                rows.append((entry.name,Path(entry.path).absolute().as_uri(),kind))
        self.rows=sorted(rows,key=lambda row:(row[2]!='directory',row[0].casefold(),row[0]))
        return len(self.rows)

    def close(self):
        self.rows.clear()


class XMLReader:
    # Independent parser for ordinary XML feeds and sidecar documents.
    # DTD/entity declarations are intentionally unsupported.
    LIMIT=8*1024*1024
    EVENTS=200000
    DEPTH=256

    def __init__(self, stream):
        self.events=[]
        self.index=-1
        self.attr=0
        self.failed=False
        parser=expat.ParserCreate()
        stack=[]
        text=[]
        def event(kind,value,attrs=(),empty=False):
            if len(self.events)>=self.EVENTS:
                raise ValueError('XML event limit exceeded')
            self.events.append((kind,value,attrs,empty))
        def flush():
            if text:
                event(3,''.join(text))
                text.clear()
        def start(name,attrs):
            flush()
            if len(stack)>=self.DEPTH:
                raise ValueError('XML nesting limit exceeded')
            stack.append(len(self.events))
            event(1,name,tuple(attrs.items()))
        def end(name):
            flush()
            at=stack.pop()
            if at==len(self.events)-1:
                kind,value,attrs,_=self.events[at]
                self.events[at]=(kind,value,attrs,True)
            else:
                event(2,name)
        def reject(*args):
            raise ValueError('XML DTD and external entities are unsupported')
        parser.StartElementHandler=start
        parser.EndElementHandler=end
        parser.CharacterDataHandler=text.append
        parser.StartDoctypeDeclHandler=reject
        parser.EntityDeclHandler=reject
        parser.ExternalEntityRefHandler=reject
        total=0
        try:
            while True:
                chunk=stream.read(min(65536,self.LIMIT-total+1))
                total+=len(chunk)
                if total>self.LIMIT:
                    raise ValueError('XML document exceeds reader limit')
                parser.Parse(chunk,not chunk)
                if not chunk:
                    break
            flush()
        except (expat.ExpatError,ValueError,OSError):
            self.events.clear()
            self.failed=True

    def read(self):
        self.index+=1
        self.attr=0
        if self.failed:
            return -1
        return self.events[self.index][0] if self.index<len(self.events) else 0

    def current(self):
        return self.events[self.index] if 0<=self.index<len(self.events) else (0,None,(),False)

    def next_attr(self):
        attrs=self.current()[2]
        if self.attr>=len(attrs):
            return None
        self.attr+=1
        return attrs[self.attr-1][0]

    def attr_value(self):
        attrs=self.current()[2]
        return attrs[self.attr-1][1] if 0<self.attr<=len(attrs) else None

    def close(self):
        self.events.clear()
        self.index=-1


def integer(value):
    if isinstance(value, bool) or not isinstance(value,(int,float)) or int(value)!=value or value<0:
        raise ValueError('Expected a nonnegative integer')
    return int(value)

class Network:
    def __init__(self):
        self.handles = {}
        self.serial = 0
        self.poll_events = {}

    def add(self, obj):
        self.serial += 1
        self.handles[self.serial] = obj
        return self.serial

    def get(self, ident, cls):
        obj = self.handles.get(integer(ident))
        if not isinstance(obj, cls):
            raise ValueError('Invalid or closed network handle')
        return obj

    def close(self, ident):
        obj = self.handles.pop(integer(ident), None)
        if obj is not None:
            obj.close()

    def shutdown(self):
        for ident in list(self.handles):
            try:
                self.close(ident)
            except OSError:
                pass

    def dispatch(self, op, *args):
        if op == 'url-decode':
            return urllib.parse.unquote_to_bytes(args[0])
        if op == 'url-encode':
            return urllib.parse.quote_from_bytes(args[0],safe='')
        if op == 'url-make':
            scheme=args[1] if len(args)>1 and args[1] else 'file'
            return str(scheme)+'://'+urllib.request.pathname2url(os.path.abspath(args[0]))
        if op == 'url-path':
            return str(local_path(args[0]))
        if op == 'url-field':
            parsed=urllib.parse.urlsplit(args[0])
            return {'protocol':parsed.scheme or None,'username':parsed.username,
                    'password':parsed.password,'host':parsed.hostname,
                    'port':parsed.port or 0,'path':parsed.path or None,
                    'option':parsed.query or None}.get(args[1])
        if op == 'net-connect':
            try:
                return self.add(socket.create_connection((args[0],integer(args[1]))))
            except OSError:
                return -1
        if op == 'net-listen':
            host,port=args[:2]
            for family,kind,proto,_,address in socket.getaddrinfo(host or None,integer(port),type=socket.SOCK_STREAM,flags=socket.AI_PASSIVE):
                listener=socket.socket(family,kind,proto)
                try:
                    listener.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
                    listener.bind(address)
                    listener.listen()
                    return self.add(listener)
                except OSError:
                    listener.close()
            return None
        if op == 'net-accept':
            try:
                client,_=self.get(args[0],socket.socket).accept()
                return self.add(client)
            except OSError:
                return -1
        if op == 'net-close' or op == 'stream-close':
            self.close(args[0])
            return True
        if op == 'net-send':
            data=args[1]
            if len(args)>2 and args[2] is not None:
                data=data[:integer(args[2])]
            try:
                return self.get(args[0],socket.socket).send(data)
            except OSError:
                return -1
        if op == 'net-recv':
            count=integer(args[1]) if len(args)>1 and args[1] is not None else 4096
            try:
                return self.get(args[0],socket.socket).recv(count)
            except OSError:
                return None
        if op == 'net-poll':
            poll=select.poll()
            by_fd={}
            self.poll_events={}
            for ident,events in zip(args[::2],args[1::2]):
                ident=integer(ident)
                try:
                    fd=self.get(ident,socket.socket).fileno()
                    poll.register(fd,integer(events))
                    by_fd[fd]=ident
                except ValueError:
                    self.poll_events[ident]=select.POLLNVAL
            if by_fd:
                for fd,events in poll.poll(0 if self.poll_events else None):
                    self.poll_events[by_fd[fd]]=events
            return len(self.poll_events)
        if op == 'net-revents':
            return self.poll_events.get(integer(args[0]),0)
        if op == 'stream-open':
            uri=args[0]
            parsed=urllib.parse.urlsplit(uri)
            if not parsed.scheme:
                uri=local_path(uri).as_uri()
            if urllib.parse.urlsplit(uri).scheme=='file':
                parsed=urllib.parse.urlsplit(uri)
                if parsed.netloc not in ('','localhost'):
                    raise ValueError('Non-local file URI')
                f=open(urllib.request.url2pathname(parsed.path),'rb')
                try:
                    return self.add(Stream(f,os.fstat(f.fileno()).st_size,True))
                except Exception:
                    f.close()
                    raise
            response=urllib.request.urlopen(uri,timeout=30)
            try:
                length=response.headers.get('Content-Length')
                size=int(length) if length and length.isdecimal() else None
                return self.add(Stream(response,size))
            except Exception:
                response.close()
                raise
        if op == 'directory-open':
            return self.add(Directory(args[0]))
        if op == 'directory-refresh':
            return self.get(args[0],Directory).refresh(args[1] if len(args)>1 else '',args[2] if len(args)>2 else False)
        if op == 'directory-field':
            directory=self.get(args[0],Directory)
            index=integer(args[1])-1
            if not 0<=index<len(directory.rows):
                raise ValueError('Invalid directory item')
            return directory.rows[index][{'name':0,'uri':1,'type':2}[args[2]]]
        if op == 'xml-open':
            return self.add(XMLReader(self.get(args[0],Stream)))
        if op == 'xml-close':
            self.close(args[0])
            return True
        if op.startswith('xml-'):
            reader=self.get(args[0],XMLReader)
            if op=='xml-read': return reader.read()
            if op=='xml-value': return reader.current()[1]
            if op=='xml-kind': return reader.current()[0]
            if op=='xml-empty': return int(reader.current()[3]) if reader.current()[0]==1 else -1
            if op=='xml-attr': return reader.next_attr()
            if op=='xml-attr-value': return reader.attr_value()
        if op == 'stream-memory':
            data=args[0]
            return self.add(Stream(io.BytesIO(data),len(data),True))
        if op.startswith('stream-'):
            stream=self.get(args[0],Stream)
            if op=='stream-read':
                data=stream.read(integer(args[1]))
                return data if data else None
            if op=='stream-line':
                return stream.readline()
            if op=='stream-size':
                return stream.size
            if op=='stream-seek':
                return stream.seek(integer(args[1]))
        raise ValueError('Unsupported networking API: '+op)
