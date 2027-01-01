| Ein winziges Betriebssystem als Boot-ROM: lädt ein SNDH-Stück nach $10000, ruft INIT und danach PLAY aus
| einem MFP-Timer. Damit spielt Hatari genau das, was js/worklets/lib/sndh-machine.js spielt, ohne TOS.
| Gebaut und gestartet wird es von build-atari-fixture.py.
        .text
start:  bra.s   boot
        .word   0x0206
        .long   boot,start,start,0x80000,0,0,0x01012024
        .word   0,0
        .long   0,0
        .ascii  "ETOS"
boot:   move.w  #0x2700,%sr
        reset
        move.b  #0x0A,0xFFFF8001.w
        move.b  #2,0xFFFF820A.w
        lea     0x003FF000,%sp
        lea     0x003FE000,%a0
        move.l  %a0,%usp
        lea     8.w,%a0
        lea     rtestub,%a1
        move.w  #253,%d0
v1:     move.l  %a1,(%a0)+
        dbra    %d0,v1
        move.l  #gemdos,0x84.w
        move.l  #bios,0xB4.w
        move.l  #xbios,0xB8.w
        lea     data,%a0
        lea     0x10000,%a1
        move.l  p_len,%d0
v2:     move.b  (%a0)+,(%a1)+
        subq.l  #1,%d0
        bne.s   v2
        move.l  %a1,%d0
        addq.l  #3,%d0
        and.l   #0xFFFFFFFC,%d0
        move.l  %d0,0x7F0.w             | freier Speicher
        move.b  #0x40,0xFFFFFA17.w
        move.b  #192,0xFFFFFA23.w
        or.b    #0x50,0xFFFFFA1D.w
        or.b    #0x20,0xFFFFFA09.w
        or.b    #0x20,0xFFFFFA15.w
        moveq   #0,%d0
        move.w  p_sub,%d0
        move.l  p_init,%a0
        jsr     (%a0)
        move.w  #0x2700,%sr
| Zeitgeber
        move.w  p_div,0x7E0.w
        move.l  p_vec,%a0
        move.l  #tick,(%a0)
        move.b  #0x40,0xFFFFFA17.w
        lea     0xFFFFFA00.w,%a0
        moveq   #0,%d0
        move.w  p_creg,%d0
        move.b  p_stop+1,(%a0,%d0.w)
        move.w  p_dreg,%d0
        move.b  p_data+1,(%a0,%d0.w)
        move.w  p_ier,%d0
        move.b  p_bit+1,%d1
        or.b    %d1,(%a0,%d0.w)
        or.b    %d1,12(%a0,%d0.w)
        move.w  p_creg,%d0
        move.b  p_ctrl+1,(%a0,%d0.w)
        clr.b   0xFFFF8800.w            | Marke im Protokoll: ab hier spielt es
        move.w  #0x2000,%sr
idle:   bra.s   idle
tick:   subq.w  #1,0x7E0.w
        bne.s   rtestub
        move.w  p_div,0x7E0.w
        move.l  %a0,-(%sp)
        move.l  p_play,%a0
        jsr     (%a0)
        move.l  (%sp)+,%a0
rtestub: rte
gemdos: moveq   #0,%d0
        cmp.w   #0x48,6(%sp)
        bne.s   g1
        move.l  0x7F0.w,%d0
        move.l  8(%sp),%d1
        addq.l  #3,%d1
        and.l   #0xFFFFFFFC,%d1
        add.l   %d1,0x7F0.w
g1:     cmp.w   #0x20,6(%sp)
        bne.s   g2
        move.l  %sp,%d0
g2:     rte
bios:   rte
xbios:  cmp.w   #38,6(%sp)
        bne.s   x1
        move.l  8(%sp),%a0
        jsr     (%a0)
x1:     rte
        .balign 4
        .org    0x400
p_len:  .long   0
p_init: .long   0
p_play: .long   0
p_vec:  .long   0
p_sub:  .word   0
p_div:  .word   0
p_creg: .word   0
p_dreg: .word   0
p_ier:  .word   0
p_bit:  .word   0
p_stop: .word   0
p_data: .word   0
p_ctrl: .word   0
        .balign 4
data:
