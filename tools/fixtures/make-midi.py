"""Writes fixtures/midi/tiny.mid by hand with struct, independent of src/core/midi/smf.ts.

Format 1, 96 ticks a quarter; track 0: its name, 100 BPM, 3/4, then 150 BPM at tick 288; track 1 "Bass": four notes on
channel 0, the second and third by running status, the third released by a note-on of velocity 0; track 2 "Drums": two
hits on channel 9 and a SysEx event to skip.
"""
import struct, sys, pathlib

def vlq(n):
    out = [n & 0x7F]
    n >>= 7
    while n:
        out.insert(0, (n & 0x7F) | 0x80)
        n >>= 7
    return bytes(out)

def track(events):
    data = b''.join(vlq(d) + bytes(e) for d, e in events) + vlq(0) + bytes([0xFF, 0x2F, 0x00])
    return b'MTrk' + struct.pack('>I', len(data)) + data

meta = lambda t, b: [0xFF, t, len(b), *b]
t0 = track([
    (0, meta(0x03, b'Tiny')),
    (0, meta(0x51, (600000).to_bytes(3, 'big'))),
    (0, meta(0x58, [3, 2, 24, 8])),
    (288, meta(0x51, (400000).to_bytes(3, 'big'))),
])
t1 = track([
    (0, meta(0x03, b'Bass')),
    (0, [0x90, 36, 100]), (96, [0x80, 36, 0]),
    (0, [0x90, 43, 90]), (48, [43, 0]),          # running status: a note-on of velocity 0 releases
    (48, [48, 80]), (96, [0x80, 48, 64]),
    (96, [0x90, 36, 110]), (192, [0x80, 36, 0]),
])
t2 = track([
    (0, meta(0x03, b'Drums')),
    (0, [0x99, 36, 127]), (24, [0x89, 36, 0]),
    (0, [0xF0, 3, 0x7E, 0x01, 0xF7]),
    (72, [0x99, 38, 100]), (24, [0x89, 38, 0]),
])
head = b'MThd' + struct.pack('>IHHH', 6, 1, 3, 96)
pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'fixtures/midi/tiny.mid').write_bytes(head + t0 + t1 + t2)
