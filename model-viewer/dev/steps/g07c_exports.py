import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.one("""  gameLimitList, sceneLimits, isleLimits, itemName, behaviourName, islandName, scenePlace, parseArrows, varName,""",
      """  gameLimitList, sceneLimits, isleLimits, itemName, behaviourName, islandName, scenePlace, parseArrows, varName,
  voice, voiceBuffer, voicePlay, voiceStop, voxTable, imaWav, anim3dsFrame, anim3dsOf,""")
P.save()
