import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.one("""  textFile, encodeTextFile, buildEditedText, openDialogue, setDialText, addDialText, dialEdit, dialUndo, findInGame, openScenePlace,""",
      """  textFile, encodeTextFile, buildEditedText, openDialogue, setDialText, addDialText, dialEdit, dialUndo, findInGame, openScenePlace,
  gameLimitList, sceneLimits, isleLimits, itemName, behaviourName, islandName, scenePlace, parseArrows, varName,""")
P.save()
