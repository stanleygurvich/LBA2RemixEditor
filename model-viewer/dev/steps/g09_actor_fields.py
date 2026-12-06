import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
# every flag the engine defines (COMMON.H), and what an actor gives when beaten (OptionFlags bits 4-8, NbBonus) and
# the colour its lines are shown in (CoulObj, TestCoulDial)
P.one("""const ACTOR_FLAG_NAMES = [[0, 'collides with actors'], [1, 'collides with walls'], [2, 'uses scenario zones'], [3, 'door (fixed clip)'], [4, 'pushable'],
  [6, 'can drown'], [9, 'invisible'], [10, 'sprite, not 3D'], [11, 'can fall'], [12, 'no shadow'], [13, 'drawn into the background'], [14, 'carries others'], [17, 'no hit animation']];""",
      """const ACTOR_FLAG_NAMES = [[0, 'collides with actors'], [1, 'collides with walls'], [2, 'uses scenario zones'], [3, 'door (fixed clip)'], [4, 'pushable'],
  [5, 'low collisions only'], [6, 'ground codes (drowns, lava…)'], [7, 'collides with the floor only'], [9, 'invisible'], [10, 'sprite, not 3D'], [11, 'can fall'], [12, 'no shadow'],
  [13, 'drawn into the background'], [14, 'carries others'], [15, 'small square box'], [16, 'not a spot to stand on'], [17, 'no hit animation'], [18, '3D-sprite animation'],
  [19, 'never culled (big)'], [20, 'z-buffered (outdoors)'], [21, 'z-buffered in water (outdoors)']];   // COMMON.H; bit 8 is unused
const ACTOR_GIVES = [[4, 'money'], [5, 'life'], [6, 'magic'], [7, 'key'], [8, 'clover']];   // OptionFlags EXTRA_GIVE_* (EXTRA.CPP)""")
P.one("""            <div id="apChecks" class="ap-checks"></div></div>
        </div>""", """            <div id="apChecks" class="ap-checks"></div></div>
          <div class="ip-sec" data-sec="apGives"><div class="ip-sec-h">Gives and says</div>
            <div id="apGiveChecks" class="ap-checks" title="What it drops when beaten (or a script makes it give: GIVE_BONUS)"></div>
            <div class="grid4"><span title="NbBonus: how many it drops">How many</span><input type="number" id="apBonus" min="0" max="255"><span title="CoulObj: the colour its lines are shown in (Twinsen's is 12, Zoé's 4)">Speech colour</span><input type="number" id="apColour" min="0" max="15"></div></div>
        </div>""")
P.one("""  for (const cb of document.querySelectorAll('#apChecks input')) cb.checked = !!(o.flags & (1 << +cb.dataset.bit));""",
      """  for (const cb of document.querySelectorAll('#apChecks input')) cb.checked = !!(o.flags & (1 << +cb.dataset.bit));
  for (const cb of document.querySelectorAll('#apGiveChecks input')) cb.checked = !!(o.options & (1 << +cb.dataset.bit));
  set('apBonus', o.bonus); set('apColour', o.colour);""")
P.one("""opt('apMove').innerHTML = MOVE_NAMES.map((n, i) => `<option value="${i}">${i} · ${n}</option>`).join('');""",
      """opt('apGiveChecks').innerHTML = ACTOR_GIVES.map(([b, n]) => `<label><input type="checkbox" data-bit="${b}"> ${esc(n)}</label>`).join('');
opt('apGiveChecks').addEventListener('change', e => { const b = +e.target.dataset.bit, o = selActor(sceneEdit.sel); if (!o) return; editSel(`${e.target.checked ? 'gives' : 'no longer gives'} ${ACTOR_GIVES.find(x => x[0] === b)[1]}`, () => { o.options = e.target.checked ? (o.options | (1 << b)) : (o.options & ~(1 << b)); }); });
for (const [id, key, lo, hi, label] of [['apBonus', 'bonus', 0, 255, 'how many it gives'], ['apColour', 'colour', 0, 255, 'speech colour']]) opt(id).addEventListener('change', e => {
  const o = selActor(sceneEdit.sel), v = Math.round(+e.target.value); if (!o || !Number.isFinite(v)) return;
  editSel(`set ${label}`, () => { o[key] = Math.max(lo, Math.min(hi, v)); });
});
opt('apMove').innerHTML = MOVE_NAMES.map((n, i) => `<option value="${i}">${i} · ${n}</option>`).join('');""")
P.save()
