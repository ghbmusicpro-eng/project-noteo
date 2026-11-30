#!/usr/bin/env python3
"""Builds compact Opus sample packs + manifest.json for Noteo from the three free sample libraries.
Usage: build-instruments.py <dir containing SalamanderGrandPiano, jlearman.jrhodes3d, karoryfer.shinyguitar> <out dir>
"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

src, out = sys.argv[1], sys.argv[2]
NOTE = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}

def name_to_midi(n):  # e.g. A0, C#4, db2, eb3  (C4 = 60)
    m = re.fullmatch(r'([a-gA-G])([#b]?)(-?\d)', n)
    pc = NOTE[m.group(1).lower()] + (1 if m.group(2) == '#' else -1 if m.group(2) == 'b' else 0)
    return 12 * (int(m.group(3)) + 1) + pc

jobs, inst = [], {}

def add(iid, meta, entries, seconds, layers_pick, kbps=64):
    """entries: (midi, layer_number, source_path). layers_pick: ordered list of layer numbers to keep."""
    os.makedirs(f'{out}/{iid}', exist_ok=True)
    n = len(layers_pick)
    layers = []
    for i, ln in enumerate(layers_pick):
        samples = []
        for midi, l, path in sorted(entries):
            if l != ln: continue
            fn = f'{midi}_{i}.ogg'
            jobs.append((path, f'{out}/{iid}/{fn}', seconds, kbps))
            samples.append({'midi': midi, 'file': f'{iid}/{fn}'})
        layers.append({'vel': round((i + 0.5) * 127 / n), 'samples': samples})
    inst[iid] = {**meta, 'layers': layers}

# Salamander Grand Piano v3 (CC BY 3.0): every minor third, 16 layers -> keep 6
sal = f'{src}/SalamanderGrandPiano/Samples'
ent = []
for f in os.listdir(sal):
    m = re.fullmatch(r'([A-G]#?\d)v(\d+)\.flac', f)
    if m: ent.append((name_to_midi(m.group(1)), int(m.group(2)), f'{sal}/{f}'))
add('piano', {'name': 'Grand Piano', 'credit': 'Salamander Grand Piano V3 by Alexander Holm (Yamaha C5), CC BY 3.0', 'url': 'https://sfzinstruments.github.io/pianos/salamander', 'release': 0.35}, ent, 7.0, [1, 4, 7, 10, 13, 16])

# jRhodes3d (samples CC BY 4.0): 5 layers, stereo
rh = f'{src}/jlearman.jrhodes3d/jRhodes3d-sv'
ent = []
for f in os.listdir(rh):
    m = re.fullmatch(r'[A-Z]_(\d+)__[A-G]#?\d_(\d)-SV\.flac', f)
    if m: ent.append((int(m.group(1)), int(m.group(2)), f'{rh}/{f}'))
add('rhodes', {'name': 'Rhodes Electric Piano', 'credit': 'jRhodes3d by Jeff Learman (Rhodes Mark I Stage 73), CC BY 4.0', 'url': 'https://github.com/sfzinstruments/jlearman.jRhodes3d', 'release': 0.4}, ent, 6.0, [1, 2, 3, 4, 5])

# Shinyguitar acoustic (mic) sustain notes, CC0: 4 velocity layers, first round robin
gt = f'{src}/karoryfer.shinyguitar/Samples/acoustic'
ent = []
for f in os.listdir(gt):
    m = re.fullmatch(r'([a-g][b#]?\d)_vl(\d)_rr1_1\.wav', f)
    if m: ent.append((name_to_midi(m.group(1)), int(m.group(2)), f'{gt}/{f}'))
add('guitar', {'name': 'Acoustic Guitar', 'credit': 'Shinyguitar by D. Smolken / Karoryfer Samples, CC0', 'url': 'https://github.com/sfzinstruments/karoryfer.shinyguitar', 'release': 0.3}, ent, 4.0, [1, 2, 3, 4])

def enc(j):
    path, dst, sec, kbps = j
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-t', str(sec), '-af', f'afade=t=out:st={sec-0.8}:d=0.8,loudnorm=I=-23:TP=-3:LRA=20' if False else f'afade=t=out:st={sec-0.8}:d=0.8',
                    '-ar', '48000', '-c:a', 'libopus', '-b:a', f'{kbps}k', dst], check=True)

with ThreadPoolExecutor(8) as ex: list(ex.map(enc, jobs))
json.dump({'version': 1, 'instruments': inst}, open(f'{out}/manifest.json', 'w'), indent=1)
print(len(jobs), 'samples encoded')
