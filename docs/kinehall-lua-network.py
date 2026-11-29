"""Per-extension VLC-compatible networking and stream primitives."""
import io
import os
import select
import socket
import tempfile
import urllib.request
import urllib.parse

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
                uri=urllib.parse.urljoin('file:',urllib.request.pathname2url(os.path.abspath(uri)))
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
            response=urllib.request.urlopen(uri)
            try:
                length=response.headers.get('Content-Length')
                size=int(length) if length and length.isdecimal() else None
                return self.add(Stream(response,size))
            except Exception:
                response.close()
                raise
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
