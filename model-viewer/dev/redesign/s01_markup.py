# Step 1: the page's layout. The tool bar becomes a real bar across the top, the editing panels that floated over the view
# move into one dock on the right, the look strip and the status line into a bar along the bottom, and the things you add
# and how the gizmo moves them into a bar at the bottom of the view (as the ground tools already are).
import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch('next.html')

# ---- pieces lifted out of where they were
P.take('moveSeg')
world = P.take('worldMenu'); play = P.take('playBtn')
toolbar = P.take('toolbar')
head = P.take('lpHead'); light = P.take('lightPanel')
P.take('ipAddBar')
panels = [P.take(i) for i in ('islePanel', 'actorPanel', 'zonePanel', 'modelPanel', 'blockPanel')]
status = P.take('status'); terrain = P.take('terrainBar')

# ---- the top bar: menus and tools on the left, the world and Play on the right, the dock's switch last
assert toolbar.rstrip().endswith('</div>')
toolbar = toolbar.rstrip()[:-len('</div>')] + '<span class="tb-fill"></span>\n      ' + world + '\n      ' + play + '''
      <button class="tog" id="dockBtn" title="Show or hide the editing panel on the right (Tab)">&#9707;</button>
    </div>'''
P.one('<div id="app">\n  <aside>', '<div id="app">\n    ' + toolbar + '\n  <aside id="browser">')

# ---- the bar at the bottom of the view: what you add, and how the gizmo moves it
objbar = '''<div id="toolDock">
    <div id="objBar" class="tool-bar" hidden>
      <span class="tb-group" id="ipAddBar">
        <button class="tb-btn" id="ipAdd" title="Add an object: pick a model from pictures, then click where it goes"><span class="ic">&#11042;</span><span class="lb">Object</span></button>
        <button class="tb-btn" id="liAddLight" title="Put down a light: click where it goes (on the ground it stands above it, on a wall just in front)"><span class="ic">&#10022;</span>Light</button>
        <button class="tb-btn" id="liAddMood" title="A mood light: unseen (no glow, no bulb), it only lights the place around it, by day too"><span class="ic">&#9676;</span>Mood</button>
        <button class="tb-btn" id="liAddFace" title="A glowing face: click a face of an object (a window, a sign); it glows and lights what is in front of it"><span class="ic">&#9635;</span>Glow</button>
        <button class="tb-btn" id="ipAddKit" title="A new empty kit (a container of objects kept in the editor), open where you look"><span class="ic">&#10070;</span>Kitbash</button>
        <span class="tb-sep"></span>
      </span>
      <span class="only-isle tb-group" id="moveSeg" hidden title="What the gizmo does, and how it places things (hold Ctrl while dragging for the other of Free and Grid)">
        <button class="tb-btn" data-gm="move" title="The gizmo moves what is picked (arrows)"><span class="ic">&#10021;</span>Move</button>
        <button class="tb-btn" data-gm="turn" title="The gizmo turns it (a ring; T). On the grid in eighths of a turn."><span class="ic">&#10227;</span>Turn<span class="k">T</span></button>
        <button class="tb-btn" data-gm="scale" title="The gizmo scales a model or a part of one: an axis handle stretches it, the middle one scales it evenly (+ and &#8722; keys: 10%). On the grid in eighths."><span class="ic">&#10530;</span>Scale<span class="k">+ &#8722;</span></button>
        <span class="tb-sep"></span>
        <button class="tb-btn" data-snap="0" title="Place freely"><span class="ic">&#8767;</span>Free</button>
        <button class="tb-btn" data-snap="1" title="Place on the grid"><span class="ic">&#9638;</span>Grid</button>
        <select id="moveGrid" title="Grid size"><option value="16">16</option><option value="64">64</option><option value="256">256</option><option value="512">512</option></select>
        <button class="tb-btn" id="moveMagnet" title="Magnet: what you drag snaps flush and level to what is near it (other pieces, objects, kit parts), with guide lines. Alt while dragging: no snapping."><span class="ic">&#8851;</span>Magnet</button>
      </span>
    </div>
    ''' + terrain + '''
    </div>
    <button id="dockEdge" title="Show the editing panel">&#8249;</button>
'''
P.one('    <div id="playHud" hidden>', objbar + '    <div id="playHud" hidden>')

# ---- the dock on the right (the editing panels, the world's look), and the bar along the bottom
dock = '''
  <div id="dock">
    <div id="dockGrip" title="Drag to make the panel wider or narrower (double-click: back to its own width)"></div>
    <div id="dockTabs"><button data-pane="edit" id="dockTabEdit">Edit</button><button data-pane="world" id="dockTabWorld" title="The world's look: sun, sky, lamps, art direction, the sea">World look</button><span class="tb-fill"></span><button id="dockHelp" title="Show or hide the help in the panels">?</button><button id="dockFold" title="Fold the panel away (Tab)">&#8250;</button></div>
    <div class="dock-pane" data-pane="edit">
    ''' + '\n    '.join(panels) + '''
      <div id="dockEmpty" class="hint">Nothing to edit here yet. Pick a tool in the top bar, then click something in the view.</div>
    </div>
    <div class="dock-pane" data-pane="world">
    ''' + light + '''
    </div>
  </div>
  <footer id="statusbar">
    ''' + head + '''
    ''' + status + '''
    <span id="sbInfo"></span>
  </footer>
'''
P.one('  </main>\n</div>', '  </main>' + dock + '</div>')

# the Objects panel's own bar: its title, grip and fold are the dock's now (the ids stay: the page still speaks to them)
P.one('''<div id="ipHead" title="Drag to move this panel (double-click puts it back)"><span class="ip-grip">⠿</span><span id="ipTitle">Objects</span><button id="ipHelp" title="Show or hide the help">?</button><button id="ipFold" title="Fold the panel to this bar">–</button></div>''',
      '''<div id="ipHead" hidden><span id="ipTitle">Objects</span><button id="ipHelp">?</button><button id="ipFold">–</button></div>''')
P.save()
