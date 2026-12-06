import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.one("""function itemName(i, look) { return (state.text && plainName(gameText(2, 100 + itemModel(i, look)))) || ITEM_NAMES[i] || `item ${i}`; }""",
      """function itemName(i, look) {   // (40 is not an item but the diving suit's flag: a weapon byte of 40 means the suit, OBJECT.CPP)
  if (!(i >= 0 && i < 40)) return VAR_NAMES[i] || `item ${i}`;
  return (state.text && plainName(gameText(2, 100 + itemModel(i, look)))) || ITEM_NAMES[i] || `item ${i}`;
}""")
P.save()
