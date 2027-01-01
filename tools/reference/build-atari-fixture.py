"""Misst an Hatari, wie lange der 68000 im Atari ST für einzelne Befehle braucht und wann SNDH-Stücke in den
YM2149 schreiben, und legt beides in test/fixtures/atari-reference.json ab.

    apt-get install hatari binutils-m68k-linux-gnu
    python3 tools/reference/build-atari-fixture.py

Hatari läuft dabei als fertiges Programm und protokolliert nur; Quelltext oder Tabellen daraus stecken nirgends
im Projekt. Auch Hatari ist ein Nachbau, aber ein unabhängiger und an echten Geräten geprüfter.
"""
import base64, json, os, re, struct, subprocess, tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HOST = os.path.join(ROOT, 'tools/reference/atari-host.s')
OUTPUT = os.path.join(ROOT, 'test/fixtures/atari-reference.json')
ROM_SIZE, ROM_BASE = 524288, 0xE00000
COPIES = 8            # so oft steht jeder Befehl hintereinander
CODE_BASE = 0x20000
WRITES = 400          # Schreibzugriffe je Stück
TUNES = [             # jeweils Subtune 1
    'demoscene/cream/150-mph-sid.sndh', 'demoscene/ooh-crikey/outer-mongolia.sndh', 'demoscene/effect/zoomed.sndh',
    'games/captain-blood.sndh', 'games/frontier-elite-2.sndh', 'games/jupiter-probe.sndh',
    'games/turrican/turrican-1-suite.sndh',
]

work = tempfile.mkdtemp(prefix='atari-reference-')
path = lambda name: os.path.join(work, name)


def assemble(source, base):
    open(path('a.s'), 'w').write(source)
    subprocess.run(['m68k-linux-gnu-as', '-m68000', path('a.s'), '-o', path('a.o')], check=True)
    subprocess.run(['m68k-linux-gnu-ld', f'-Ttext={base:#x}', '--oformat', 'binary', '-o', path('a.bin'), path('a.o')],
                   check=True, stderr=subprocess.DEVNULL)
    return open(path('a.bin'), 'rb').read()


def run_hatari(rom, vbls):
    """Startet ein Boot-ROM und liefert [(CPU-Takt, Port, Wert, PC)] aller Zugriffe auf $FF88xx."""
    open(path('boot.rom'), 'wb').write(rom + bytes(ROM_SIZE - len(rom)))
    env = dict(os.environ, SDL_VIDEODRIVER='dummy', SDL_AUDIODRIVER='dummy', HOME=work)
    subprocess.run(['hatari', '--tos', path('boot.rom'), '--machine', 'st', '--memsize', '4', '--patch-tos', 'off', '--sound', 'off',
                    '--fast-forward', 'on', '--run-vbls', str(vbls), '--confirm-quit', 'off', '--log-level', 'error',
                    '--compatible', 'on', '--cpu-exact', 'on', '--trace', 'psg_write,video_vbl', '--trace-file', path('trace')],
                   env=env, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=600)
    start, accesses = 0, []
    for line in open(path('trace')):
        if line.startswith('VBL '):
            match = re.search(r'vbl_cycles=(-?\d+)', line)
            start += int(match[1]) if match else 0
        else:
            match = re.match(r'ym write ff88(\w\w)=0x(\w+) video_cyc=(\d+) .* pc=(\w+)', line)
            if match:
                accesses.append((start + int(match[3]), int(match[1], 16), int(match[2], 16), int(match[4], 16)))
    return accesses


# --- Dauer einzelner Befehle ---

INSTRUCTIONS = '''nop
move.b %d0,%d1
move.w %d0,%d1
move.l %d0,%d1
moveq #5,%d1
move.w (%a0),%d1
move.l (%a0),%d1
move.b (%a0)+,%d1
move.w (%a0)+,%d1
move.l (%a0)+,%d1
move.w -(%a1),%d1
move.l -(%a1),%d1
move.w 6(%a0),%d1
move.l 6(%a0),%d1
move.b 2(%a0,%d2.w),%d1
move.w 2(%a0,%d2.w),%d1
move.l 2(%a0,%d2.l),%d1
move.w 0x7000.w,%d1
move.l 0x7000.w,%d1
move.w 0x30000,%d1
move.l 0x30000,%d1
move.w #0x1234,%d1
move.l #0x12345678,%d1
move.w %d1,(%a0)
move.l %d1,(%a0)
move.w %d1,(%a0)+
move.l %d1,(%a0)+
move.w %d1,-(%a1)
move.l %d1,-(%a1)
move.w %d1,6(%a0)
move.l %d1,6(%a0)
move.b %d1,2(%a0,%d2.w)
move.l %d1,2(%a0,%d2.w)
move.w %d1,0x30000
move.b %d1,0x30000
move.w #5,(%a0)
move.b #5,6(%a0)
move.l #5,6(%a0)
move.w (%a0)+,(%a1)+
move.l (%a0)+,(%a1)+
move.b (%a0),6(%a1)
move.w 6(%a0),8(%a1)
clr.w %d1
clr.l %d1
clr.b (%a0)
clr.w 6(%a0)
clr.l (%a0)
add.w %d0,%d1
add.l %d0,%d1
add.w (%a0),%d1
add.l (%a0),%d1
add.w 6(%a0),%d1
add.b %d1,(%a0)
add.w %d1,6(%a0)
add.l %d1,(%a0)
addq.b #1,%d1
addq.w #1,%d1
addq.l #1,%d1
addq.w #2,%a2
addq.b #1,(%a0)
addq.w #1,6(%a0)
addq.l #1,(%a0)
subq.b #1,6(%a0)
addi.w #5,%d1
addi.l #5,%d1
addi.b #5,6(%a0)
add.w #5,%a2
adda.w %d0,%a2
adda.l %d0,%a2
adda.l (%a0),%a2
lea 4(%a0),%a2
lea (%a0),%a2
lea 4(%a0,%d2.w),%a2
lea 0x30000,%a2
and.w %d0,%d1
andi.b #15,%d1
andi.w #15,%d1
andi.b #15,6(%a0)
or.b (%a0),%d1
or.b %d1,6(%a0)
ori.b #1,(%a0)
eor.w %d0,%d1
eori.b #1,(%a0)
not.w %d1
neg.w %d1
neg.b (%a0)
ext.w %d1
ext.l %d1
swap %d1
exg %d0,%d3
tst.b %d1
tst.w (%a0)
tst.b 6(%a0)
tst.l (%a0)
cmp.w %d0,%d1
cmp.l %d0,%d1
cmp.b (%a0),%d1
cmp.b 6(%a0),%d1
cmpi.b #5,%d1
cmpi.w #5,%d1
cmpi.b #5,(%a0)
cmpi.w #5,6(%a0)
cmpa.l %a0,%a2
cmpa.w #5,%a2
cmpm.b (%a0)+,(%a1)+
btst #3,%d1
btst #3,(%a0)
btst #3,6(%a0)
btst %d0,%d1
bset #3,%d1
bset #3,(%a0)
bset #3,6(%a0)
bclr #3,%d1
bclr #3,6(%a0)
bchg #0,%d1
lsl.w #1,%d1
lsl.w #4,%d1
lsl.w #7,%d1
lsr.l #1,%d1
lsr.l #8,%d1
lsr.w %d3,%d1
asr.w #2,%d1
ror.b #3,%d1
roxl.w #1,%d1
add.w %d1,%d1
mulu %d0,%d1
mulu #255,%d1
muls %d0,%d1
divu #7,%d4
divs #7,%d4
st %d1
sf %d1
seq (%a0)
movem.l %d0-%d3,-(%a7)
movem.l (%a7)+,%d0-%d3
movem.l %d0-%d7/%a0-%a5,0x6000.w
movem.w (%a0),%d1-%d2
movem.l 6(%a0),%d1-%d2
pea (%a0)
pea 6(%a0)
link %a3,#-4
unlk %a3
movep.w %d1,0(%a0)
movep.l %d1,0(%a0)
movep.w 0(%a0),%d1
move %sr,%d1
move #0x2700,%sr
move.w %d1,%ccr
ori #0x700,%sr
bsr.w sub
jsr sub(%pc)
jsr sub+0x20000
bra.w .+4
beq.s .+4
beq.w .+4
bne.w .+4
dbra %d6,.+4
move.b %d1,(%a5)
move.b (%a5),%d1
move.w %d1,(%a5)
move.l %d1,(%a5)
move.b %d1,2(%a5)
movep.w %d1,0(%a5)
movep.l %d1,0(%a5)
move.b %d1,0xFFFF8802.w
move.b 0xFFFFFA13.w,%d1
move.b %d1,0xFFFFFA25.w
bclr #5,0xFFFFFA0F.w
and.b %d1,0xFFFFFA13.w
chk %d0,%d5
sub.w (%a0)+,%d1
subx.w %d0,%d1
addx.l %d0,%d1
tas %d1
tas (%a0)'''.split('\n')


def instruction_code():
    code = '        .text\nstart:  lea 0xFFFF8800.w,%a6\n        lea 0xFFFF8804.w,%a5\n'
    for index, instruction in enumerate(INSTRUCTIONS):
        code += f'''        move.w #0x2700,%sr
        lea 0x40000,%a0
        lea 0x48000,%a1
        lea 0x50000,%a2
        move.l #0x00000003,%d0
        moveq #7,%d1
        moveq #2,%d2
        moveq #2,%d3
        move.l #1000,%d4
        moveq #1,%d5
        move.w #1000,%d6
        move #0,%ccr
        nop
        move.b #{index & 255},(%a6)
''' + f'        {instruction}\n' * COPIES + f'        move.b #{index & 255},2(%a6)\n'
    return assemble(code + 'stop:   bra.s stop\nsub:    rts\n', 0)


BOOT = '''start:  bra.s boot
        .word 0x0206
        .long boot,start,start,0x80000,0,0,0x01012024
        .word 0,0
        .long 0,0
        .ascii "ETOS"
boot:   move.w #0x2700,%sr
        reset
        move.b #0x0A,0xFFFF8001.w
        move.b #2,0xFFFF820A.w
        lea 0x3FF000,%sp
        move.l #200000,%d0             | die ersten Bilder sind im Protokoll ungenau
wait:   subq.l #1,%d0
        bne.s wait
        lea data,%a0
        lea 0x20000,%a1
        move.w #{longs},%d0
copy:   move.l (%a0)+,(%a1)+
        dbra %d0,copy
        jmp 0x20000
        .balign 4
data:
'''


def measure_instructions():
    code = instruction_code()
    accesses = [a for a in run_hatari(assemble(BOOT.format(longs=(len(code) + 3) // 4), ROM_BASE) + code, 30)
                if CODE_BASE <= a[3] < CODE_BASE + len(code)]
    clocks, at = [], 0
    for index in range(len(INSTRUCTIONS)):
        while accesses[at][1:3] != (0, index & 255): at += 1
        start = accesses[at]
        while accesses[at][1:3] != (2, index & 255) or accesses[at][3] <= start[3]: at += 1
        clocks.append(accesses[at][0] - start[0])
    # Zwischen den Marken liegen die Kopien und der Rest der beiden Marken selbst.
    frame = clocks[INSTRUCTIONS.index('nop')] - 4 * COPIES
    return {'names': INSTRUCTIONS, 'copies': COPIES, 'base': CODE_BASE, 'code': base64.b64encode(code).decode(),
            'clocks': [value - frame for value in clocks]}  # alle Kopien zusammen


# --- Schreibzugriffe ganzer Stücke ---

PARSE = '''import {{ readFileSync, writeFileSync }} from 'node:fs';
const {{ parseSNDH }} = await import('file://{root}/js/parsers/sndh-parser.js');
const {{ chooseMfpTimerDivider }} = await import('file://{root}/js/worklets/lib/sndh-machine.js');
const track = parseSNDH(new Uint8Array(readFileSync('{tune}')));
writeFileSync('{data}', track.data);
console.log(JSON.stringify({{ ...track.entryPoints, ...track.timing, ...chooseMfpTimerDivider(track.timing.frequencyHz) }}));
'''
TIMERS = {'TA': (13, 0x19), 'TB': (8, 0x1B), 'TC': (5, 0x1D), 'TD': (4, 0x1D)}


def record_tune(tune):
    script = PARSE.format(root=ROOT, tune=f'{ROOT}/tracks/atari/{tune}', data=path('tune'))
    info = json.loads(subprocess.run(['node', '--input-type=module', '-e', script], check=True, capture_output=True, text=True).stdout)
    data = open(path('tune'), 'rb').read()
    rom = bytearray(assemble(open(HOST).read(), ROM_BASE))
    channel, control_port = TIMERS[info['source']]
    struct.pack_into('>4L', rom, 0x400, len(data), 0x10000 + info['init'], 0x10000 + info['play'], (0x40 + channel) * 4)
    struct.pack_into('>9H', rom, 0x410, 1, info['divider'], control_port, 0x1F + 2 * list(TIMERS).index(info['source']),
                     7 if channel >= 8 else 9, 1 << (channel & 7), 0, info['dataRegister'],
                     info['control'] << 4 if info['source'] == 'TC' else info['control'])
    accesses = run_hatari(bytes(rom) + data, 260)
    # Das Wirtsprogramm setzt eine Marke, bevor es den Timer freigibt.
    mark = next(i for i, access in enumerate(accesses) if access[3] >= ROM_BASE and access[1:3] == (0, 0))
    register, writes = 0, []
    for clock, port, value, _ in accesses[mark:]:
        if port & 2 == 0: register = value & 15
        elif len(writes) < WRITES: writes.append([clock, register << 8 | value])
    first = writes[0][0]
    return [[clock - first, write] for clock, write in writes]


reference = {'source': subprocess.run(['hatari', '--version'], capture_output=True, text=True).stdout.strip().split('\n')[0],
             'instructions': measure_instructions(), 'tunes': {tune: record_tune(tune) for tune in TUNES}}
with open(OUTPUT, 'w') as file:
    text = json.dumps(reference, indent=1)
    file.write(re.sub(r'\[\s+(-?\d+),\s+(\d+)\s+\]', r'[\1,\2]', text) + '\n')
print(reference['source'], {tune: len(writes) for tune, writes in reference['tunes'].items()}, sum(reference['instructions']['clocks']))
