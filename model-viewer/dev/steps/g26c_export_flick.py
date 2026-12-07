import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# the flicker's frame, callable from a test page (whose hidden tab gets no animation frames)
P.one("""roomActorLayer, isoProject, isoGL, brickBake""", """roomActorLayer, isoProject, isoGL, roomFlickPaint, brickBake""")
P.save()
