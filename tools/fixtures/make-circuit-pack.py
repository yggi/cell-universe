# Writes fixtures/circuit/tiny.circuittrackspack with Python's own zipfile, an implementation independent of
# src/core/zip.ts, laid out as Components' packs are (facts read in GuinanNo1/RosettaGM tools/make_pack.py @ 7a0edce and
# spiffomatic64/circuit-tracks-to-og @ 14290fa; no code lifted): index.json listing every slot, directory entries, files
# only for used slots. Two samples (slots 0 and 2), two patches (slot 0 in the 350-byte form, slot 5 in the 352-byte one),
# one project (slot 1, zeros after a "USER" magic: a stand-in, not a playable project). Run: python3 tools/fixtures/make-circuit-pack.py
import json, math, struct, zipfile

def wav(freq, frames, rate=48000):
    data = b''.join(struct.pack('<h', int(9000 * math.sin(2 * math.pi * freq * i / rate))) for i in range(frames))
    return b'RIFF' + struct.pack('<I', 36 + len(data)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, rate, rate * 2, 2, 16) + b'data' + struct.pack('<I', len(data)) + data

def body(name, category, genre):
    b = bytearray(340)
    b[0:16] = name.ljust(16).encode('ascii')
    b[16], b[17] = category, genre
    for i in range(32, 124):
        b[i] = (i * 7) % 128
    return bytes(b)

p350 = bytes([0xF0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x00, 0x00, 0x00]) + body('Fixture Bass', 3, 1) + bytes([0xF7])
p352 = bytes([0xF0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x01, 0x7F, 0x7F, 0x05, 0x00]) + body('Fixture Pad', 7, 2) + bytes([0xF7])
assert len(p350) == 350 and len(p352) == 352
project = b'USER' + bytes(160780 - 4)

samples = {0: ('Fixture Kick', wav(60, 480)), 2: ('Fixture Hat', wav(5000, 240))}
patches = {0: p350, 5: p352}
index = {
    'name': 'Fixture Pack', 'color': 'orange', 'product': 'circuit-tracks', 'version': '2.0',
    'projects': [{'name': 'Fixture Song' if i == 1 else '', 'url': f'projects/project_{i}.ncs'} for i in range(64)],
    'samples': [{'name': samples[i][0] if i in samples else '', 'url': f'samples/sample_{i}.wav'} for i in range(64)],
    'patches': [{'name': {0: 'Fixture Bass', 5: 'Fixture Pad'}.get(i, 'Initial Patch'), 'url': f'patches/patch_{i}.syx'} for i in range(128)],
}
with zipfile.ZipFile('fixtures/circuit/tiny.circuittrackspack', 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('index.json', json.dumps(index, indent=2))
    for d in ('projects/', 'samples/', 'patches/'):
        z.writestr(zipfile.ZipInfo(d), '')
    z.writestr('projects/project_1.ncs', project)
    for i, (_, data) in samples.items():
        z.writestr(f'samples/sample_{i}.wav', data)
    for i, data in patches.items():
        z.writestr(f'patches/patch_{i}.syx', data)
