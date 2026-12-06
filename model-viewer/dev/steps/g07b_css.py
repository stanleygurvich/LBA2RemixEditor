import sys; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()
P.after("""  .dl-num { color: var(--muted); font-variant-numeric: tabular-nums; text-align: right; }""",
        """
  .dl-say { float: left; padding: 0 4px; margin: 0; min-width: 0; height: 16px; line-height: 14px; font-size: 9px; border-radius: 3px; background: #262b34; border: 1px solid #39404c; color: #9fd0ff; cursor: pointer; }
  .dl-say:hover { background: #2f3846; color: #fff; }""")
P.save()
