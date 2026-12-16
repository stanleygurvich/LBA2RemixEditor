#!/usr/bin/env python3
"""Publish this repository to GitHub, and the editor to its GitHub page.

    python publish.py        (from anywhere, with everything committed)
    python publish.py --dry-run   (only says what would be published)

The repository here keeps every commit as it is, pictures included. Pictures (.png and the other image files: design
studies and renders of the game's art) are never published, so this:

1. copies the repository into a fresh folder and takes every picture out of every commit (git filter-branch; a commit
   left with nothing is dropped), but our own the editor loads (OWN: the sea's glint texture). The same commits always
   come out the same, so each publish adds to the last one;
2. checks that no other picture is left anywhere in what will be sent, and that GitHub's main is part of this history
   (it never rewrites what is published), then pushes master to GitHub's main;
3. puts the built editor (model-viewer/index.html, and parts/game-timeline.json which it reads) on the gh-pages branch,
   which GitHub serves at https://stanleygurvich.github.io/LBA2RemixEditor/

Signing in to GitHub is git's own (Git Credential Manager may open its sign-in window the first time).
"""
import os
import pathlib
import shutil
import stat
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
REMOTE = 'https://github.com/stanleygurvich/LBA2RemixEditor.git'
PICTURES = ('png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'tga', 'pcx', 'tif', 'tiff')
# our own pictures the editor loads (sea-glint.png: made by parts/sea_glint.py, no game art in it), published from the
# first commit after WITHOUT_OWN (the last one published before they were let through: earlier commits stay as published)
OWN = ('model-viewer/parts/sea-glint.png', 'docs')   # (docs: the README's pictures, which you chose to show)
WITHOUT_OWN = '43de62e90b909112e7ef0892fa89dd76a8c40eba'
PAGE = {'index.html': 'model-viewer/index.html', 'parts/game-timeline.json': 'model-viewer/parts/game-timeline.json',
        'parts/sea-glint.png': 'model-viewer/parts/sea-glint.png'}
ATTRIBUTION = 'Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>'


def git(*args, cwd, capture=False, env=None, check=True):
    r = subprocess.run(['git', *args], cwd=cwd, text=True, capture_output=capture, env=env, check=check)
    return r.stdout.strip() if capture else r


def is_picture(path):
    return path.rsplit('.', 1)[-1].lower() in PICTURES if '.' in path else False


def is_own(path):
    return any(path == o or path.startswith(o + '/') for o in OWN)


def rmtree(p):
    def writable(f, q, _):
        os.chmod(q, stat.S_IWRITE)
        f(q)
    shutil.rmtree(p, onerror=writable)


def main():
    if git('status', '--porcelain', cwd=HERE, capture=True):
        sys.exit('Commit your changes first: only what is committed is published.')
    work = pathlib.Path(tempfile.mkdtemp(prefix='lba2-publish-'))
    try:
        # 1. a copy, every picture out of every commit
        repo = work / 'repo'
        git('clone', '--quiet', '--no-local', '--branch', 'master', str(HERE), str(repo), cwd=work)
        specs = ' '.join(f"':(icase)*.{e}'" for e in PICTURES) + ' ' + ' '.join(f"':(exclude){o}'" for o in OWN)
        own = ' '.join(f"'{o}'" for o in OWN)
        env = dict(os.environ, FILTER_BRANCH_SQUELCH_WARNING='1')
        flt = (f'git rm -r --cached --ignore-unmatch --quiet -- {specs}; '
               f'if git merge-base --is-ancestor "$GIT_COMMIT" {WITHOUT_OWN} 2>/dev/null; then git rm --cached --ignore-unmatch --quiet -- {own}; fi')
        git('filter-branch', '-f', '--index-filter', flt, '--prune-empty', '--', 'master', cwd=repo, env=env, capture=True)
        # forget the commits as they were (and their pictures) before anything is sent
        for ref in git('for-each-ref', '--format=%(refname)', 'refs/original/', cwd=repo, capture=True).splitlines():
            git('update-ref', '-d', ref, cwd=repo)
        git('remote', 'remove', 'origin', cwd=repo)
        git('reflog', 'expire', '--expire=now', '--all', cwd=repo)
        git('gc', '--prune=now', '--quiet', cwd=repo)
        # 2. nothing that is a picture, in any commit
        objs = git('rev-list', '--objects', 'master', cwd=repo, capture=True).splitlines()
        bad = sorted({line.split(' ', 1)[1] for line in objs if ' ' in line and is_picture(line.split(' ', 1)[1]) and not is_own(line.split(' ', 1)[1])})
        if bad:
            sys.exit('Stopped: pictures are still in the history: ' + ', '.join(bad))
        count = git('rev-list', '--count', 'master', cwd=repo, capture=True)
        if '--dry-run' in sys.argv:   # (what would go: nothing is sent)
            files = git('ls-files', cwd=repo, capture=True).splitlines()
            size = sum((repo / f).stat().st_size for f in files)
            git('fetch', '--quiet', REMOTE, 'main', cwd=repo, check=False, capture=True)
            there = git('rev-parse', '--verify', '--quiet', 'FETCH_HEAD', cwd=repo, check=False, capture=True)
            ff = not there or subprocess.run(['git', 'merge-base', '--is-ancestor', there, 'master'], cwd=repo).returncode == 0
            print(f'{count} commits, {len(files)} files ({size / 1e6:.1f} MB), no pictures but our own; tip {git("rev-parse", "--short", "master", cwd=repo, capture=True)}; '
                  + (f'adds to GitHub\'s main ({there[:7]})' if there and ff else 'GitHub has no main yet' if not there else 'would REWRITE GitHub\'s main: not pushed'))
            return
        # never rewrite what is published: what GitHub has must be part of this history
        git('fetch', '--quiet', REMOTE, 'main', cwd=repo, check=False, capture=True)
        there = git('rev-parse', '--verify', '--quiet', 'FETCH_HEAD', cwd=repo, check=False, capture=True)
        if there and subprocess.run(['git', 'merge-base', '--is-ancestor', there, 'master'], cwd=repo).returncode != 0:
            sys.exit(f'Stopped: GitHub\'s main ({there[:7]}) is not part of this history; pushing would rewrite it.')
        print(f'{count} commits, no pictures but our own ({", ".join(OWN)}): pushing master to main')
        git('push', REMOTE, 'master:main', cwd=repo)
        # 3. the page: the built editor on gh-pages (on top of what is there, if anything)
        head = git('rev-parse', '--short', 'HEAD', cwd=HERE, capture=True)
        pages = work / 'pages'
        pages.mkdir()
        git('init', '--quiet', cwd=pages)
        git('fetch', '--quiet', '--depth', '1', REMOTE, 'gh-pages', cwd=pages, check=False, capture=True)
        if git('rev-parse', '--verify', '--quiet', 'FETCH_HEAD', cwd=pages, check=False, capture=True):
            git('checkout', '--quiet', '-b', 'gh-pages', 'FETCH_HEAD', cwd=pages)
            git('rm', '-r', '--quiet', '.', cwd=pages)
        else:   # (the first time: a branch with no past)
            git('symbolic-ref', 'HEAD', 'refs/heads/gh-pages', cwd=pages)
        for dst, src in PAGE.items():
            to = pages / dst
            to.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(repo / src, to)
        (pages / '.nojekyll').write_text('')   # (served as they are)
        git('add', '-A', cwd=pages)
        if git('status', '--porcelain', cwd=pages, capture=True):
            git('commit', '--quiet', '-m', f'The editor, built from {head}', '-m', ATTRIBUTION, cwd=pages)
            git('push', REMOTE, 'gh-pages', cwd=pages)
            print('The page: https://stanleygurvich.github.io/LBA2RemixEditor/ (GitHub takes a minute to update it)')
        else:
            print('The page is already up to date')
    finally:
        rmtree(work)


if __name__ == '__main__':
    main()
