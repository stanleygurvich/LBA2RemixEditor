#!/usr/bin/env python3
"""Hop from the LBA2 editor into the real game (the GOG/Steam "Classic", TLBA2C.exe).

The editor (tools/model-viewer, served on localhost:8765) posts the files you changed and the scene to start in.
This helper then:

1. Keeps a sandbox copy of the install next to it (tlba2-hop). Every file there is a hard link to the original,
   so nothing is copied and nothing of the install is ever written. LBA2.CFG in the sandbox says
   "UserProfile: 0", so the sandboxed game keeps its settings and saves in the sandbox, not in your profile.
2. Writes your edited files (an island's .ILE/.OBL, SCENE.HQR with Twinsen's start moved to your spot) into the
   sandbox as files of their own. A link there is removed first and the new file is created with mode 'x', so
   writing can never reach the original through a link. Files you no longer override become links again.
3. Writes a savegame (version 36, uncompressed) for that scene. Its checksum differs from the scene's, so the
   game starts the scene fresh with Twinsen at the scene's start (SAVEGAME.CPP LoadContexte), which the editor
   moved to where you were.
4. Starts TLBA2C.exe in the sandbox with the save as its argument (PERSO.CPP main: ArgV[1] is a save to load).

Only http://localhost:8765 and http://127.0.0.1:8765 may use it, and it listens on 127.0.0.1 only.
Run:  python hop_server.py   [--game DIR] [--sandbox DIR] [--port 8767]
"""
import argparse, base64, json, os, re, struct, subprocess, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent                      # the project folder (tools/game-hop/..)
ORIGINS = {'http://localhost:8765', 'http://127.0.0.1:8765'}
NAME_OK = re.compile(r'^[A-Za-z0-9_]{1,16}\.(HQR|ILE|OBL)$', re.I)
SKIP_DIRS = {'Speedrun'}                       # the DOS version under DOSBox: not needed
SKIP_FILE = re.compile(r'^(unins.*|manual\.pdf|webcache\.zip|.*\.lnk)$', re.I)
SAVE_NAME = 'HOP'                              # Save\HOP.LBA, player name "HOP"

# InitTabInv (INVENT.CPP): PtMagie, FlagInv, IdObj3D of the 40 inventory objects in a new game
INV = [(0, 0, 0), (4, 0, 0), (0, 2, 0), (0, 0, 0), (10, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 2, 0), (0, 0, 0),
       (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 2, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (25, 0, 0),
       (0, 0, 0), (0, 2, 0), (50, 4, 0), (2, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 8, 0),
       (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)]
FLAG_CLOVER, FLAG_CHAPTER = 251, 253


def build_save(scene, checksum, game_vars=None, name=SAVE_NAME):
    """A version-36 save (SAVEGAME.CPP SaveGame/SaveContexte), uncompressed, holding a new game's state.
    Its checksum is not the scene's, so LoadContexte stops after it and the scene starts fresh."""
    v = [0] * 256
    v[FLAG_CLOVER] = 1                                     # NB_CLOVER_DEFAULT
    for k, val in (game_vars or {}).items():
        k = int(k)
        if 0 <= k < 256: v[k] = max(-32768, min(32767, int(val)))
    b = bytearray()
    b += bytes([36])                                       # NUM_VERSION, no SAVE_COMPRESS
    b += struct.pack('<i', scene)                          # NumCube
    b += name.encode('latin1') + b'\0'                     # PlayerName
    b += bytes(160 * 120)                                  # the picture in the load menu (black)
    ctx = len(b)
    b += struct.pack('<256h', *v)                          # ListVarGame
    b += bytes(80)                                         # ListVarCube (the last one is the hero's body: GEN_BODY_NORMAL)
    b += bytes([0])                                        # Comportement: C_NORMAL
    b += struct.pack('<i', 0)                              # Zlitos << 16 | Kashes
    b += bytes([0, 0, 0])                                  # MagicLevel, MagicPoint, NbLittleKeys
    b += struct.pack('<H', 2)                              # NbCloverBox (NB_CLOVER_BOX_DEFAULT)
    b += struct.pack('<iii', -1, 0, 0)                     # SceneStartX/Y/Z (the scene's start is used)
    b += struct.pack('<iii', 0, 0, 0)                      # StartXCube/Y/Z
    b += bytes([1])                                        # Weapon: FLAG_BALLE_MAGIQUE
    b += struct.pack('<i', 0)                              # timer
    b += bytes([0])                                        # NumObjFollow: NUM_PERSO
    b += bytes([0, 0])                                     # SaveComportementHero, SaveBodyHero
    b += bytes(50 + 255)                                   # TabArrow FlagHolo (MAX_OBJECTIF + MAX_CUBE)
    for pt, fl, idv in INV:
        b += struct.pack('<iih', pt, fl, idv)              # PtMagie, FlagInv, IdObj3D
    assert len(b) - ctx == 1339
    b += struct.pack('<I', checksum & 0xFFFFFFFF)          # not the scene's: start it fresh
    b += struct.pack('<ii', 1, 0)                          # ValidePos (set: nothing more follows), LastValidePos
    return bytes(b)


class Hop:
    def __init__(self, game, sandbox):
        self.game, self.sandbox, self.proc = Path(game), Path(sandbox), None
        if not (self.game / 'TLBA2C.exe').is_file():
            raise SystemExit(f'No TLBA2C.exe in {self.game}: pass --game with the folder that has it.')
        if os.stat(self.game).st_dev != os.stat(self.sandbox.parent).st_dev:
            raise SystemExit('The sandbox must be on the same drive as the game (hard links).')

    def running(self):
        return self.proc is not None and self.proc.poll() is None

    def mirror(self):
        """Every file of the install as a hard link in the sandbox; a file an earlier hop wrote becomes a link again."""
        linked = restored = 0
        for dirpath, dirnames, filenames in os.walk(self.game):
            rel = os.path.relpath(dirpath, self.game)
            if rel == '.':
                dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            tdir = self.sandbox / rel
            tdir.mkdir(parents=True, exist_ok=True)
            for f in filenames:
                if rel == '.' and SKIP_FILE.match(f):
                    continue
                src, dst = Path(dirpath) / f, tdir / f
                if dst.exists():
                    if os.path.samefile(src, dst):
                        continue
                    os.remove(dst); restored += 1      # removing a name never touches the original
                os.link(src, dst); linked += 1
        cfg = self.sandbox / 'LBA2.CFG'
        if not cfg.exists():
            with open(cfg, 'x', encoding='latin1', newline='\r\n') as fh:
                fh.write('UserProfile: 0\nFullScreen: 0\n')
        (self.sandbox / 'Save').mkdir(exist_ok=True)
        return linked, restored

    def put(self, rel, data):
        """A file of its own in the sandbox: the link (if any) removed, then created new ('x' never opens an existing file)."""
        dst = self.sandbox / rel
        src = self.game / rel
        before = os.stat(src) if src.exists() else None
        if dst.exists() or dst.is_symlink():
            os.remove(dst)
        with open(dst, 'xb') as fh:
            fh.write(data)
        if before is not None:                         # the original is as it was
            after = os.stat(src)
            assert (after.st_size, after.st_mtime_ns) == (before.st_size, before.st_mtime_ns), f'{src} changed!'
            assert not os.path.samefile(src, dst)

    def hop(self, req):
        scene = int(req['scene'])
        if not 0 <= scene < 256:
            raise ValueError('scene out of range')
        if self.running():
            if not req.get('replace'):
                return {'ok': False, 'busy': True}
            self.proc.terminate()
            try: self.proc.wait(8)
            except subprocess.TimeoutExpired: self.proc.kill()
            time.sleep(0.3)
        common = {p.name.upper(): p.name for p in (self.game / 'Common').iterdir() if p.is_file()}
        files = {}
        for name, b64 in (req.get('files') or {}).items():
            if not NAME_OK.match(name) or name.upper() not in common:
                raise ValueError(f'not a game file: {name}')
            files[common[name.upper()]] = base64.b64decode(b64)
        try:
            linked, restored = self.mirror()
            for name, data in files.items():
                self.put(Path('Common') / name, data)
            save = build_save(scene, int(req.get('checksum', 0xDEADBEEF)), req.get('vars'))
            self.put(Path('Save') / f'{SAVE_NAME}.LBA', save)
        except PermissionError as err:
            return {'ok': False, 'error': f'A sandbox file is in use ({err.filename}): close the game started from the sandbox, then hop again.'}
        exe = self.sandbox / 'TLBA2C.exe'
        flags = getattr(subprocess, 'CREATE_NEW_PROCESS_GROUP', 0) | getattr(subprocess, 'DETACHED_PROCESS', 0)
        self.proc = subprocess.Popen([str(exe), str(self.sandbox / 'Save' / f'{SAVE_NAME}.LBA')], cwd=str(self.sandbox), creationflags=flags)
        return {'ok': True, 'scene': scene, 'wrote': sorted(files), 'linked': linked, 'restored': restored, 'sandbox': str(self.sandbox), 'pid': self.proc.pid}


def make_handler(hop):
    class H(BaseHTTPRequestHandler):
        def _cors(self):
            o = self.headers.get('Origin')
            if o in ORIGINS:
                self.send_header('Access-Control-Allow-Origin', o)
                self.send_header('Vary', 'Origin')
                self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
                self.send_header('Access-Control-Allow-Headers', 'Content-Type')
                self.send_header('Access-Control-Allow-Private-Network', 'true')

        def _json(self, code, obj):
            body = json.dumps(obj).encode()
            self.send_response(code); self._cors()
            self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body)))
            self.end_headers(); self.wfile.write(body)

        def do_OPTIONS(self):
            self.send_response(204 if self.headers.get('Origin') in ORIGINS else 403); self._cors(); self.end_headers()

        def do_GET(self):
            if self.path.split('?')[0] != '/status':
                return self._json(404, {'ok': False})
            if self.headers.get('Origin') not in ORIGINS:
                return self._json(403, {'ok': False, 'error': 'origin'})
            self._json(200, {'ok': True, 'helper': 1, 'game': str(hop.game), 'sandbox': str(hop.sandbox), 'running': hop.running()})

        def do_POST(self):
            if self.path != '/hop' or self.headers.get('Origin') not in ORIGINS or not (self.headers.get('Content-Type') or '').startswith('application/json'):
                return self._json(403, {'ok': False, 'error': 'not allowed'})
            n = int(self.headers.get('Content-Length') or 0)
            if n <= 0 or n > 96 * 1024 * 1024:
                return self._json(413, {'ok': False, 'error': 'too big'})
            try:
                res = hop.hop(json.loads(self.rfile.read(n)))
            except (ValueError, KeyError) as err:
                return self._json(400, {'ok': False, 'error': str(err)})
            except Exception as err:   # report it to the editor rather than dropping the connection
                return self._json(500, {'ok': False, 'error': f'{type(err).__name__}: {err}'})
            print(time.strftime('%H:%M:%S'), 'hop', json.dumps({k: v for k, v in res.items() if k != 'sandbox'}), flush=True)
            self._json(200, res)

        def log_message(self, *a):
            pass
    return H


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--game', default=str(ROOT / 'tlba2-gog'), help='the folder with TLBA2C.exe and Common')
    ap.add_argument('--sandbox', default=str(ROOT / 'tlba2-hop'), help='where the linked copy lives (same drive)')
    ap.add_argument('--port', type=int, default=8767)
    a = ap.parse_args()
    hop = Hop(a.game, a.sandbox)
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), make_handler(hop))
    print(f'LBA2 game hop helper on http://127.0.0.1:{a.port}\n  game:    {hop.game}\n  sandbox: {hop.sandbox}\nLeave this window open while you use "In game" in the editor. Ctrl+C stops it.', flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass


if __name__ == '__main__':
    main()
