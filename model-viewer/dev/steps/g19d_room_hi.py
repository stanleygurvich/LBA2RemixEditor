import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# --- a room's highlights (with its own light) kept as read back, four bytes a pixel: no copy into three-byte pixels over
#     the whole picture (5.5 million pixels in the biggest room), only a look for the first lit one ---
P.one("""    const buf = new Uint8Array(N * 4), HI = new Uint8Array(N * 3); isoGL.readRenderTargetPixels(roomLight.rtH, 0, 0, w, h, buf);
    let any = false; for (let i = 0; i < N; i++) { const a = buf[i * 4], b = buf[i * 4 + 1], c = buf[i * 4 + 2]; if (a | b | c) { HI[i * 3] = a; HI[i * 3 + 1] = b; HI[i * 3 + 2] = c; any = true; } }
    roomLight.hiRGB = any ? HI : null;""", """    const buf = new Uint8Array(N * 4); isoGL.readRenderTargetPixels(roomLight.rtH, 0, 0, w, h, buf);
    const u = new Uint32Array(buf.buffer); let any = false; for (let i = 0; i < N; i++) if (u[i] & 0xffffff) { any = true; break; }   // (any light at all: red, green or blue)
    roomLight.hiRGB = any ? buf : null;   // (as read: red, green, blue and an unused fourth byte a pixel)""")
P.one("""if (HI) { R += HI[i * 3]; G += HI[i * 3 + 1]; B += HI[i * 3 + 2]; }""", """if (HI) { R += HI[i * 4]; G += HI[i * 4 + 1]; B += HI[i * 4 + 2]; }""", n=2)
P.save()
