# Builds next.html: a fresh copy of work.html with every step of the redesign applied in order.
import shutil, subprocess, sys, glob, os
MV = 'G:/LBA2RT GIT/tools/model-viewer/'
SRC = sys.argv[1] if len(sys.argv) > 1 else MV + 'dev/redesign/base.html'
shutil.copyfile(SRC, MV + 'next.html')
for f in sorted(glob.glob(MV + 'dev/redesign/s[0-9][0-9]_*.py')):
    r = subprocess.run([sys.executable, f], capture_output=True, text=True, encoding='utf-8')
    print(os.path.basename(f), '·', (r.stdout.strip() or r.stderr.strip()).splitlines()[-1] if (r.stdout or r.stderr) else '')
    if r.returncode: print(r.stderr); sys.exit(1)
