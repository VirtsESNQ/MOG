"""Writes the three film songs as MIDI files for FL Studio. A minor, 126 BPM, so that they fit the cuts and sounds of the films.
Layout of every file: bars 0-31 the full song (16 bars, twice), 32-63 the calm version (twice), 66 the ending after a win, 70 the ending after a loss."""
import json, struct, pathlib, random
BPM, TPB = 126, 480
# Drum tracks play a sample at its own pitch, which is note 60 in the FL Studio sampler.
DRUM = dict.fromkeys(('Kick', 'Snare', 'Clap', 'Hat', 'Open hat', 'Crash', 'Shaker'), 60)
def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append(n & 127 | 128); n >>= 7
    return bytes(reversed(o))
def midi(path, tracks, kit):
    out = []
    head = vlq(0) + b'\xff\x51\x03' + round(6e7 / BPM).to_bytes(3, 'big') + vlq(0) + b'\xff\x58\x04\x04\x02\x18\x08' + vlq(0) + b'\xff\x2f\x00'; out.append(head)
    for i, (name, prog, notes) in enumerate(tracks):
        drum = DRUM.get(name); ch = 9 if drum else i % 9; ev = []; notes = [(drum, s, d, v) for _, s, d, v in notes] if drum else notes
        for p, s, d, v in notes: a = round(s * TPB); b = max(a + 10, round((s + d) * TPB)); ev += [(a, 1, 0x90 | ch, p, v), (b, 0, 0x80 | ch, p, 0)]
        ev.sort(); t = 0; n = name.encode(); d = vlq(0) + b'\xff\x03' + vlq(len(n)) + n + vlq(0) + bytes([0xC0 | ch, kit if drum else prog])
        for a, _, st, p, v in ev: d += vlq(a - t) + bytes([st, p, v]); t = a
        out.append(d + vlq(0) + b'\xff\x2f\x00')
    pathlib.Path(path).write_bytes(b'MThd' + struct.pack('>IHHH', 6, 1, len(out), TPB) + b''.join(b'MTrk' + struct.pack('>I', len(x)) + x for x in out))
FULL, CALM, WIN, LOSS = (0, 64), (128, 192), 264, 280
class Song:
    def __init__(s): s.t = {}
    def tr(s, name, prog): s.t.setdefault(name, (prog, [])); return s.t[name][1]
    def put(s, name, prog, notes, full=True, calm=False, vel=1.0):
        tr = s.tr(name, prog)
        for on, where in ((full, FULL), (calm, CALM)):
            if on:
                for o in where: tr += [(p, b + o, d, max(1, min(127, round(v * (vel if where is CALM else 1))))) for p, b, d, v in notes]
    def end(s, name, prog, notes, at): s.tr(name, prog).extend((p, b + at, d, v) for p, b, d, v in notes)
    def save(s, path, kit): midi(path, [(n, p, sorted(x, key=lambda q: q[1])) for n, (p, x) in s.t.items()], kit)
R = random.Random(7); hum = lambda v, k=6: v + R.randint(-k, k)
def grid(txt, p, v, d=.25, bar=0): return [(p, bar * 4 + i * .25, d, hum(v if c == 'x' else v - 28)) for i, c in enumerate(txt) if c != '.']

def baller():
    s = Song(); roots = [33, 33, 29, 28]; ch = [[57, 60, 64], [57, 60, 64], [53, 57, 60], [52, 56, 59]]
    brass, bells, strings, bass, kick, snare, hat, oh, choir, crash = [], [], [], [], [], [], [], [], [], []
    for bar in range(16):
        k = bar % 4; o = bar * 4; r = roots[k]; c = ch[k]
        # The brass line: short, proud, answers itself.
        riff = [(69, 0, .7), (69, .75, .2), (72, 1, .45), (71, 1.5, .45), (69, 2, .7), (64, 3, .7)] if k in (0, 1) else [(65, 0, .7), (69, .75, .2), (72, 1, .9), (74, 2, .45), (72, 2.5, .45), (69, 3, .7)] if k == 2 else [(71, 0, .7), (68, .75, .2), (71, 1, .9), (76, 2, 1.6)]
        if k == 1: riff = riff[:4] + [(76, 2, 1.4)]
        for p, b, d in riff: brass += [(p, o + b, d, hum(112)), (p - 12, o + b, d, hum(98))]
        if bar >= 8:
            for p, b, d in riff[::2]: bells.append((p + 12, o + b, .5, hum(88)))
        for i, b in enumerate((0, .5, 1, 1.5, 2, 2.5, 3, 3.5)): bells.append((c[[0, 2, 1, 2, 0, 2, 1, 2][i]] + 24, o + b, .4, hum(70 if bar < 8 else 58)))
        for p in c: strings.append((p, o, 3.95, 82))
        strings.append((r + 12, o, 3.95, 84)); choir += [(p + 12, o, 3.95, 80) for p in c]
        for b, d in ((0, 1.4), (1.5, .45), (2.5, 1.4)) if k != 3 else ((0, 1.4), (1.5, .45), (2.5, .9), (3.5, .45)): bass.append((r, o + b, d, 118)); kick.append((60, o + b, .25, 120))
        snare.append((60, o + 2, .25, 118))
        if k == 3: snare += [(60, o + 3.5, .12, 78), (60, o + 3.75, .12, 92)]
        for i in range(8): hat.append((60, o + i * .5, .1, hum(92 if i % 2 == 0 else 72)))
        roll = {1: [(3 + j / 6, 60 + j * 7) for j in range(1, 6)], 3: [(1 + j / 8, 50 + j * 7) for j in range(1, 8) if j != 4], 2: [(2.25, 70), (2.75, 74)]}.get(k, [(.75, 66), (3.25, 70)])
        hat += [(60, o + b, .06, v) for b, v in roll]
        if k % 2: oh.append((60, o + 3.5, .4, 84))
    crash += [(60, 0, 2, 104), (60, 32, 2, 100)]
    s.put('Brass', 61, brass); s.put('Bells', 14, bells, calm=True, vel=.8); s.put('Strings', 48, strings, calm=True, vel=.85); s.put('Choir', 52, [n for n in choir if n[1] >= 32]); s.put('Sub 808', 38, bass)
    s.put('Kick', 0, kick); s.put('Clap', 0, snare); s.put('Hat', 0, hat); s.put('Open hat', 0, oh); s.put('Crash', 0, crash)
    win, loss = [57, 61, 64, 69], [57, 60, 64, 69]
    for at, c in ((WIN, win), (LOSS, loss)):
        s.end('Brass', 61, [(p + 12, 0, 3.4, 116) for p in c] + [(45, 0, 3.4, 110)], at); s.end('Strings', 48, [(p, 0, 4, 100) for p in c] + [(45, 0, 4, 100)], at); s.end('Choir', 52, [(p + 12, 0, 4, 92) for p in c], at)
        s.end('Sub 808', 38, [(33, 0, 3.5, 120)], at); s.end('Kick', 0, [(60, 0, .25, 122)], at); s.end('Crash', 0, [(60, 0, 3, 110)], at); s.end('Bells', 14, [(p + 24, i * .125, 1.5, 84) for i, p in enumerate(c)], at)
    return s

def depri():
    s = Song(); ch = [[45, 57, 60, 64, 71], [41, 57, 60, 65, 67], [36, 55, 60, 64, 67], [40, 55, 59, 62, 64]] + [[45, 57, 60, 64, 71], [41, 57, 60, 65, 67], [38, 57, 60, 65, 69], [40, 56, 59, 62, 64]]
    piano, mel, pad, cello, bass, kick, snare, hat = [], [], [], [], [], [], [], []
    line = [[(76, 0, 1.5), (74, 1.5, .5), (72, 2, 2)], [(72, .5, .5), (71, 1, 1), (69, 2, 2)], [(67, 0, 1), (72, 1, 1), (71, 2, 2)], [(71, 0, 1.5), (67, 1.5, .5), (64, 2, 2)],
            [(76, 0, 1.5), (79, 1.5, .5), (76, 2, 2)], [(77, 0, 1), (76, 1, .5), (72, 1.5, 2.5)], [(74, 0, 1), (72, 1, 1), (69, 2, 2)], [(71, 0, 2), (68, 2, 2)]]
    for bar in range(16):
        k = bar % 8; o = bar * 4; c = ch[k]
        piano += [(c[0], o, 3.9, hum(74)), (c[0] + 12, o + .02, 3.9, hum(58))]
        for i, b in enumerate((.5, 1, 1.5, 2, 2.5, 3, 3.5)): piano.append((c[1 + [0, 1, 2, 3, 2, 1, 2][i]], o + b + R.uniform(0, .025), .9, hum(54, 5)))
        for p, b, d in line[k]:
            mel.append((p, o + b + R.uniform(0, .03), d * 1.05, hum(78, 5)))
            if bar >= 8: mel.append((p - 12, o + b + .02, d, hum(52, 4)))
        pad += [(p, o, 3.98, 66) for p in c[1:]]; cello += [(c[0] + (12 if c[0] < 40 else 0), o, 3.95, 74)]
        if bar >= 8: cello += [(line[k][0][0] - 12, o, 1.9, 62), (line[k][-1][0] - 12, o + 2, 1.95, 66)]
        bass += [(c[0] - 12, o, 2.4, 100), (c[0] - 12, o + 2.75, 1.1, 88)]
        kick += [(60, o, .25, 100), (60, o + 2.75, .25, 78)] + ([(60, o + 1.25, .2, 58)] if k % 2 else []); snare.append((60, o + 2, .25, 84))
        for i in range(8): hat.append((60, o + i * .5 + (.04 if i % 2 else 0), .1, hum(58 if i % 2 == 0 else 40)))
    s.put('Piano', 0, piano, calm=True, vel=.95); s.put('Piano melody', 0, mel, calm=True, vel=.85); s.put('Pad', 89, pad, calm=True, vel=.9); s.put('Cello', 42, cello); s.put('Sub', 38, bass)
    s.put('Kick', 0, kick); s.put('Snare', 0, snare); s.put('Hat', 0, hat)
    for at, c in ((WIN, [57, 61, 64, 71, 76]), (LOSS, [57, 60, 64, 71, 72])):
        s.end('Piano', 0, [(33, 0, 5, 80), (45, 0, 5, 74)] + [(p, i * .09, 5, 70 - i * 3) for i, p in enumerate(c)], at); s.end('Pad', 89, [(p, 0, 4, 70) for p in c[:4]], at); s.end('Cello', 42, [(45, 0, 4, 78), (57, 0, 4, 66)], at); s.end('Sub', 38, [(33, 0, 3.6, 96)], at); s.end('Kick', 0, [(60, 0, .25, 92)], at)
    return s

def neutral():
    s = Song(); roots = [33, 33, 29, 31]; ch = [[57, 60, 64, 67], [57, 60, 64, 71], [53, 57, 60, 64], [55, 59, 62, 69]]
    pluck, stab, pad, bass, kick, clap, hat, shaker, lead = [], [], [], [], [], [], [], [], []
    pat = [0, 2, 3, 1, 2, 0, 3, 2, 1, 3, 0, 2, 3, 1, 2, 3]
    for bar in range(16):
        k = bar % 4; o = bar * 4; c = ch[k]; r = roots[k]
        for i in range(16):
            if i in (0, 3, 6, 8, 11, 14) or (bar >= 8 and i % 2 == 0): pluck.append((c[pat[i]] + 12, o + i * .25, .22, hum(98 if i in (0, 6, 11) else 76)))
        for b in (.75, 2.25, 3.5) if k % 2 else (.75, 2.25): stab += [(p, o + b, .3, hum(86)) for p in c]
        pad += [(p, o, 3.98, 70) for p in c[:3]] + [(r + 12, o, 3.98, 72)]
        for i in range(16):
            if i % 4: bass.append((r + (12 if i in (7, 15) else 0), o + i * .25, .2, hum(108 if i % 4 == 2 else 88)))
        kick += [(60, o + b, .25, 120) for b in range(4)]; clap += [(60, o + b, .25, 104) for b in (1, 3)]
        if k == 3: clap.append((60, o + 3.75, .12, 70))
        hat += [(60, o + b + .5, .12, hum(94)) for b in range(4)]; shaker += [(60, o + i * .25, .08, hum(58 if i % 2 else 40)) for i in range(16)]
        if bar >= 8:
            for p, b, d in {0: [(76, 0, 1.5), (79, 2, 1.5)], 1: [(83, 0, 1), (79, 1.5, .5), (76, 2, 2)], 2: [(77, 0, 1.5), (76, 2, 1.5)], 3: [(74, 0, 1.5), (71, 2, 2)]}[k]: lead.append((p, o + b, d, hum(80)))
    s.put('Pluck', 81, pluck, calm=True, vel=.75); s.put('Stab', 90, stab); s.put('Pad', 89, pad, calm=True); s.put('Lead', 80, lead); s.put('Bass', 38, bass)
    s.put('Kick', 0, kick); s.put('Clap', 0, clap); s.put('Hat', 0, hat); s.put('Shaker', 0, shaker)
    for at, c in ((WIN, [57, 61, 64, 71]), (LOSS, [57, 60, 64, 67])):
        s.end('Pluck', 81, [(p + 12, i * .25, .5, 92 - i * 6) for i, p in enumerate(c + [c[0] + 12, c[2] + 12])], at); s.end('Stab', 90, [(p, 0, 1.2, 96) for p in c], at); s.end('Pad', 89, [(p, 0, 4, 84) for p in c] + [(45, 0, 4, 84)], at); s.end('Bass', 38, [(33, 0, 2.5, 110)], at); s.end('Kick', 0, [(60, 0, .25, 122)], at); s.end('Clap', 0, [(60, 0, .25, 90)], at)
    return s
here = pathlib.Path(__file__).parent
# The last number is the General MIDI kit: 25 analog, 8 room, 24 electronic.
notes = {}
for n, f, kit in (('big-baller', baller, 25), ('red-day', depri, 8), ('steady', neutral, 24)): s = f(); s.save(here / f'{n}.mid', kit); notes[n] = {k: v[1] for k, v in s.t.items()}; print(n)
(here / 'notes.json').write_text(json.dumps(notes))  # read by mix.mjs
