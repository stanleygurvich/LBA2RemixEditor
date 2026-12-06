import sys, re; sys.path.insert(0, 'G:/LBA2RT GIT/tools/model-viewer/dev')
from patch import Patch
P = Patch()

# the game's text is in code page 850 (the Portuguese texts use its ã 761 times, õ, Ã, Ú, Á, Ô); 437 shows them as box lines
hi = bytes(range(128, 256)).decode('cp850')
lit = ''.join(c if (c.isprintable() and c not in '\u00a0\u00ad') else '\\u%04x' % ord(c) for c in hi)
src = P.files['js/scripts.js']
m = re.search(r"const CP437_HI = '[^'\n]*';", src)
assert m, 'no CP437_HI'
P.files['js/scripts.js'] = src[:m.start()] + "// the game's text: code page 850, the font's (Portuguese uses its ã, õ, Ã, Ú, Á, Ô; 437 would show box lines)\nconst CP850_HI = '" + lit + "';" + src[m.end():]
P.changed.add('js/scripts.js')
P.one("str += txt[q] < 128 ? String.fromCharCode(txt[q]) : CP437_HI[txt[q] - 128];", "str += txt[q] < 128 ? String.fromCharCode(txt[q]) : CP850_HI[txt[q] - 128];")

# dialogue: the code page and the flag byte as MESSAGE.CPP reads it
P.one("""   numbers (U16 each; the game's buffer holds 512), then the texts: (count + 1) U16 offsets, and per text
   a flag byte (DIAL_DEF 1, BIG 2, FUL 4, SAY 8; the voice's echo: INT 16, EXT 32, CAV 64), the text in
   code page 437 and a 0.""", """   numbers (U16 each; the game's buffer holds 512), then the texts: (count + 1) U16 offsets, and per text
   a flag byte (MESSAGE.CPP: DIAL_DEF 1 normal, BIG 2 big box, FUL 4 full screen, SAY 8 speech bubble, RAD 32
   radio, EXP 64 an item's explanation, DEM 128 a demo caption on a picture; bit 4 is unused, and COMMON.H's
   echo bits INT/EXT/CAV are commented out), the text in code page 850 and a 0.""")
P.one("const DIAL_FLAGS = [[0, 'normal'], [1, 'big box'], [2, 'full screen'], [3, 'speech bubble'], [4, 'echo: inside'], [5, 'echo: outside'], [6, 'echo: cave']];",
      "const DIAL_FLAGS = [[0, 'normal'], [1, 'big box'], [2, 'full screen'], [3, 'speech bubble'], [5, 'radio'], [6, 'item explanation'], [7, 'demo caption']];\nconst DIAL_SHOWN = DIAL_FLAGS.reduce((m, [b]) => m | (1 << b), 0);   // (other bits of a text's flag are kept as they are)")
P.one("const CP437_BACK = new Map([...CP437_HI].map((ch, i) => [ch, 128 + i]));\nfunction encodeCp437(str) {",
      "const CP850_BACK = new Map([...CP850_HI].map((ch, i) => [ch, 128 + i]));\nfunction encodeCp850(str) {")
P.one("else if (CP437_BACK.has(ch)) out.push(CP437_BACK.get(ch));", "else if (CP850_BACK.has(ch)) out.push(CP850_BACK.get(ch));")
P.one("const decodeCp437 = bytes => { let s = ''; for (const b of bytes) s += b < 128 ? String.fromCharCode(b) : CP437_HI[b - 128]; return s; };",
      "const decodeCp850 = bytes => { let s = ''; for (const b of bytes) s += b < 128 ? String.fromCharCode(b) : CP850_HI[b - 128]; return s; };")
P.one("tf.texts.push({ flag: txt[o0], str: decodeCp437(txt.subarray(o0 + 1, e)) });", "tf.texts.push({ flag: txt[o0], str: decodeCp850(txt.subarray(o0 + 1, e)) });")
P.one("for (const t of tf.texts) { const e = encodeCp437(t.str);", "for (const t of tf.texts) { const e = encodeCp850(t.str);")
P.one("const flagTag = f => DIAL_FLAGS.filter(([b]) => b <= 3 && (f & (1 << b)) && b).map(([, n]) => n).join(', ');",
      "const flagTag = f => DIAL_FLAGS.filter(([b]) => b && (f & (1 << b))).map(([, n]) => n).join(', ');")
P.one("let flag = 0; document.querySelectorAll('#dlList .dl-flags input').forEach(c => { if (c.checked) flag |= 1 << +c.dataset.bit; });",
      "const tf0 = textFile(dialEdit.lang, dialEdit.file); let flag = tf0 && tf0.texts[i] ? tf0.texts[i].flag & ~DIAL_SHOWN & 255 : 0;\n  document.querySelectorAll('#dlList .dl-flags input').forEach(c => { if (c.checked) flag |= 1 << +c.dataset.bit; });")

# the self-test
P.one("check('dialogue file: numbers, offset table, flag byte, text in code page 437 and its 0',", "check('dialogue file: numbers, offset table, flag byte, text in code page 850 and its 0',")
P.one("decodeCp437([130, 64]) === 'é@'", "decodeCp850([130, 64]) === 'é@' && decodeCp850([110, 0xc6, 111]) === 'não'")
P.one("check('text in code page 437 (0x82 é, 0x93 ô)', CP437_HI.length === 128 && CP437_HI[0x82 - 128] === 'é' && CP437_HI[0x93 - 128] === 'ô');",
      "check('text in code page 850 (0x82 é, 0x93 ô, 0xC6 ã)', CP850_HI.length === 128 && CP850_HI[0x82 - 128] === 'é' && CP850_HI[0x93 - 128] === 'ô' && CP850_HI[0xc6 - 128] === 'ã' && encodeCp850('ã').bytes[0] === 0xc6);")
P.save()
