// Kombinierte Wellenformen: Sind zwei Wellenformen zugleich gewählt, hängen ihre Ausgänge an denselben
// Leitungen und ziehen sich gegenseitig herunter, auch über die Nachbarbits. Das Ergebnis ist viel
// leiser und rauer als ein einfaches UND, auf dem 6581 noch mehr als auf dem 8580.
//
// Die Kurven sind an OSC3 gemessen: libresidfp b01667d1756def8, Takt für Takt über eine ganze Periode,
// Kombinationen in mittlerer Stärke, Puls dauernd high. Gespeichert sind Läufe, je Eintrag der Wert
// (zwei Hexziffern) und seine Länge (Basis 36). Quelltext oder Tabellen der Referenz stecken hier nicht.

const WAVE_STEPS = 4096;

const TRI_SAW_6581 = '003i 012 003g 022 032 003i 012 003c 064 074 003i 012 003g 022 032 003i 012 0034 0c8 0e4 0f4 003i 012 003g 022 ' +
    '032 003i 012 003c 064 074 003i 012 003g 034 003i 012 002o 18e 382 3c8 3e4 3f4';

const TRI_PULSE_6581 = '00e7 1f1 0073 4f1 003j 6f1 001r 771 00t 402 7b1 00b 401 001 602 7d1 003 601 001 702 7e1 001 701 781 7f1 7c1 7f3 ' +
    '0071 802 8f1 003b 801 003 801 001 802 a71 00v 801 00f 801 007 801 003 801 001 802 b71 00f 801 007 801 003 801 ' +
    '001 802 bb1 007 801 003 801 001 801 a01 bc1 003 a01 801 a01 b01 be1 801 b01 b81 bf1 b81 bf3 001r 801 00v 801 00f ' +
    '801 007 801 003 801 001 801 c01 c71 00v 801 00f 801 007 c01 003 c01 001 c02 d31 00f c01 007 c01 002 801 c01 801 ' +
    'c02 d81 005 802 c01 001 802 c01 801 c02 dc1 001 802 c01 801 c02 de1 801 d02 df1 d81 df3 00v c01 00f c01 005 802 ' +
    'c01 001 802 c01 801 c01 e01 e11 00d 802 c01 003 801 001 802 c01 001 802 e01 801 e02 e81 003 801 001 802 e01 001 ' +
    '802 e01 c01 e02 ec1 001 c02 e01 c01 e02 ee1 c01 e02 ef1 e81 ef3 007 801 003 801 001 802 e01 003 801 001 802 e01 ' +
    '001 c02 e01 c01 e02 f01 003 801 001 c02 e01 001 c02 e01 c01 f02 f41 001 c02 f01 c01 f02 f61 e01 f02 f71 f01 f73 ' +
    '003 c01 001 c02 f01 001 c02 f01 e01 f02 f81 801 e02 f01 e01 f01 f81 fa1 e01 f82 fb1 f81 fb3 801 e02 f81 e01 f82 ' +
    'fc1 f01 f82 fd1 fc1 fd3 f01 fc2 fe1 fc1 fe4 ff7';

const SAW_PULSE_6581 = '00e7 1f1 0073 2f1 003j 371 001r 3b1 00v 3d1 00f 3e1 007 3f1 003 3f1 001 3f3 0073 4f1 003j 571 001r 5b1 00v 5d1 ' +
    '00f 5e1 007 5f1 003 5f1 001 5f3 003j 671 001r 6b1 00v 6d1 00f 6e1 007 6f1 003 6f1 001 6f3 001r 731 00v 751 00f ' +
    '761 007 771 003 771 401 773 00v 791 00f 7a1 006 401 7b1 001 402 7b1 401 7b3 00d 402 7c1 003 401 001 402 7d1 001 ' +
    '401 601 7d1 601 7d3 003 401 001 602 7e1 001 602 7e1 701 7e3 001 702 7f1 701 7f3 781 7f7';

const TRI_SAW_PULSE_6581 = '00sf 0f1 00sc 202 7e1 7f1';

const TRI_SAW_8580 = '0070 014 006w 024 034 0070 014 006o 048 064 074 0070 014 006w 024 034 0070 014 0068 18g 1c8 1f8 0070 014 006w ' +
    '024 034 0070 014 006o 048 064 074 0070 014 006w 024 034 003j 801 001s 801o 814 c02o e0w f01s f8w fcg fe8 ff8';

const TRI_PULSE_8580 = '00e6 071 0f1 0073 071 003j 071 001j 401 002 403 602 631 00d 402 601 002 403 606 704 791 401 604 706 783 7c2 701 ' +
    '782 7c4 7e1 7c1 7e2 7f5 006l 803 002 80d 871 001j 801 002 806 00d 803 002 8019 831 001 801q a11 80n a01 802 a03 ' +
    'b02 b91 803 a04 b01 a01 b02 b81 b01 b82 bc1 b01 b84 bc2 be1 bc1 be2 bf5 00b 805 001 802l c02 803 c0c c31 80n c01 ' +
    '801 c07 802 c0t c11 c0v d01 c0b d02 d82 dc1 c01 d02 d82 dc2 de1 dc2 de1 df1 de1 df3 801 c01a e01 c05 e0b c07 e01 ' +
    'c01 e012 e81 e05 e81 ec2 e81 ec1 ee1 ef1 ee1 ef3 e0n f01 e01 f07 e02 f0l f41 f01 f42 f62 f73 f0b f85 f01 f8a fa1 ' +
    'f81 fb3 f85 fc8 fd3 fc2 fe7 ff7';

const SAW_PULSE_8580 = '00sf 011 00e7 011 0073 011 002n 401 00f 401 003 401 001 403 001 405 601 611 00n 401 003 404 601 005 403 001 404 ' +
    '603 403 601 401 606 701 601 702 711 001 404 603 401 605 702 603 701 601 706 784 7d1 601 702 781 701 786 7c4 7e1 ' +
    '781 7c2 7e1 7c1 7e2 7f1 7e1 7f7 00e5 802 811 003j 801 001j 801 003 801 001 803 00f 801 006 802 001 807 003 801 ' +
    '001 80q 811 00r 801 001 803 007 801 003 805 001 80f 003 801 001 803 001 801i a11 001 80u a01 80d a03 803 a01 801 ' +
    'a06 b01 a01 b02 b11 806 a02 801 a05 b02 a03 b01 a01 b06 b81 b01 b82 bd1 a01 b04 b86 bc1 b81 bc2 be1 b81 bc2 be1 ' +
    'bc1 be2 bf1 be1 bf7 001b 801 007 801 003 805 00e 802 003 801 001 803 001 807 003 80t 006 802 001 807 001 802m ' +
    'c01 807 c01 802 c05 c11 801n c01 801 c03 80f c01 806 c02 801 c07 803 c01 801 c0q c11 806 c02 801 c07 801 c016 ' +
    'd01 c01 d02 d11 c0e d02 c03 d01 c01 d06 d81 d01 d82 dd1 c01 d04 d86 dc1 d81 dc2 de1 d81 dc2 de1 dc1 de2 df1 de1 ' +
    'df7 80e c02 803 c01 801 c03 801 c07 802 c025 e01 c05 e03 c01 e06 e11 c0n e01 c02 e06 c03 e01 c01 e0q e11 e0r e81 ' +
    'e01 e82 ed1 e05 e86 ec1 e81 ec2 ee1 e81 ec2 ee1 ec1 ee2 ef1 ee1 ef7 c03 e018 f01 e05 f03 e01 f06 f11 e07 f01 e01 ' +
    'f0m f51 f0b f41 f01 f42 f61 f01 f42 f61 f41 f62 f71 f61 f77 f0f f81 f05 f83 f01 f86 f91 f01 f8e fa1 f83 fa1 f81 ' +
    'fa2 fb1 fa1 fb7 f87 fc1 f81 fce fd1 fc1 fd7 fc3 fee fff';

const TRI_SAW_PULSE_8580 = '001kf 401 003 401 002 402 604 702 781 7c1 0016f 809 001o 804 001a 80i 001o 801m c0a 80e c02 808 c08 80e c0i 80e ' +
    'c02 808 c0v e014 f01 e0o f0n f81 f0b f8c fc1 f84 fc7 fe1 fc2 fe2 ff8';

// half: 'mirror' spiegelt die erste Hälfte der Periode, 'repeat' wiederholt sie.
function decode(runs, half = '') {
    const table = new Uint16Array(WAVE_STEPS);
    let index = 0;
    for (const run of runs.split(' ')) {
        const value = parseInt(run.slice(0, 2), 16);
        const end = index + parseInt(run.slice(2), 36);
        // OSC3 zeigt nur die oberen acht Bit; die unteren vier folgen ihnen.
        table.fill((value << 4) | (value >> 4), index, end);
        index = end;
    }
    for (let i = index; i < WAVE_STEPS; i++) table[i] = half === 'mirror' ? table[WAVE_STEPS - 1 - i] : table[i - index];
    return table;
}

// Index: Wellenform-Bits des Steuerregisters (3 = Dreieck + Säge, 5, 6, 7), dann Phase (12 Bit).
// Bei Kombinationen mit Puls gilt die Tabelle, solange der Puls high ist; sonst liegt der Ausgang auf null.
export const COMBINED_WAVES_6581 = Object.freeze({
    3: decode(TRI_SAW_6581, 'repeat'),
    5: decode(TRI_PULSE_6581, 'mirror'),
    6: decode(SAW_PULSE_6581, 'repeat'),
    7: decode(TRI_SAW_PULSE_6581, 'repeat')
});

export const COMBINED_WAVES_8580 = Object.freeze({
    3: decode(TRI_SAW_8580),
    5: decode(TRI_PULSE_8580, 'mirror'),
    6: decode(SAW_PULSE_8580),
    7: decode(TRI_SAW_PULSE_8580)
});
