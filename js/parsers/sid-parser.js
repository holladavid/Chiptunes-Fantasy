// ==========================================
// C64 SID (PSID/RSID) BINARY FILE PARSER
// ==========================================

import { SID_SLDB } from '../content/songlengths.js'; // NEU: Statischer Import der unbestechlichen JS-Datenbank!

export async function loadSidFile(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Datei nicht gefunden: ${url}`);
    
    const buffer = await response.arrayBuffer();
    const data = new Uint8Array(buffer);
    const view = new DataView(buffer);

    // 1. Verifiziere Magic Header (PSID / RSID)
    const magic = String.fromCharCode(data[0], data[1], data[2], data[3]);
    if (magic !== 'PSID' && magic !== 'RSID') {
        throw new Error("Ungültiges Dateiformat! Kein PSID- oder RSID-Header gefunden.");
    }

    // 2. Extrahiere Metadaten aus dem Header-Layout (Big Endian!)
    let version = view.getUint16(4, false);
    let dataOffset = view.getUint16(6, false);
    let loadAddress = view.getUint16(8, false);
    let initAddress = view.getUint16(10, false);
    let playAddress = view.getUint16(12, false);
    let songs = view.getUint16(14, false);
    let startSong = view.getUint16(16, false);
    let speed = view.getUint32(18, false); // Speed flags (32-bit)
    
    // Strings lesen (32 Bytes pro Feld, nullterminiert)
    let title = readString(data, 22, 32) || "Unknown SID";
    let author = readString(data, 54, 32) || "Unknown Composer";
    let released = readString(data, 86, 32) || "Unknown Year";

    // STEP2(flags): PSID v2NG header - flags at 0x76 (clock, SID models), SID addresses at 0x7A (v3) / 0x7B (v4)
    const hasV2Fields = version >= 2 && dataOffset >= 0x7C && data.length >= 0x7C;
    const headerFlags = hasV2Fields ? view.getUint16(0x76, false) : 0;
    const clockFlag = (headerFlags >> 2) & 3;      // 0 unknown, 1 PAL, 2 NTSC, 3 PAL+NTSC
    const sidModelFlag = (headerFlags >> 4) & 3;   // 0 unknown, 1 MOS6581, 2 MOS8580, 3 both
    const sidAddressFromByte = byte => ((byte >= 0x42 && byte <= 0x7F) || (byte >= 0xE0 && byte <= 0xFE)) ? 0xD000 + byte * 0x10 : 0;
    const extraSidAddresses = [];
    if (hasV2Fields && version >= 3) {
        const second = sidAddressFromByte(data[0x7A]);
        if (second) extraSidAddresses.push(second);
        if (version >= 4) {
            const third = sidAddressFromByte(data[0x7B]);
            if (third && third !== second) extraSidAddresses.push(third);
        }
    }
    // Unknown or "both": PAL. NTSC timing is selected only when the file says NTSC.
    const clockSystem = clockFlag === 2 ? 'NTSC' : 'PAL';
    const sidModelNames = ['UNKNOWN', '6581', '8580', '6581/8580'];

    // 3. Extrahiere den echten C64-Maschinencode (PRG)
    let prgStart = dataOffset;
    let fileLoadAddress = data[dataOffset] | (data[dataOffset + 1] << 8);

    if (loadAddress === 0) {
        // Falls Load-Adresse im Header 0 ist, ist sie am Anfang des PRG-Payloads hinterlegt
        loadAddress = fileLoadAddress;
        prgStart = dataOffset + 2; 
    } else {
        // Falls Load-Adresse im Header ungleich 0 ist, prüfen wir auf redundanten PRG-Header
        if (fileLoadAddress === loadAddress) {
            prgStart = dataOffset + 2;
        }
    }

    // Wenn initAddress im Header 0 ist, beginnt die Initialisierung direkt an der loadAddress!
    if (initAddress === 0) {
        initAddress = loadAddress;
    }

    // Der eigentliche 6502 Assembler-Code
    let c64Code = data.slice(prgStart);

    let metadata = {
        name: title.toUpperCase(),
        author: author.toUpperCase(),
        released: released.toUpperCase(),
        comment: `${released.toUpperCase()} • GENUINE BINARY PARSED C64 CODE`,
        type: `${magic} v${version} (6502 Emulator)`,
        songs: songs,
        startSong: startSong,
        loadAddress: `0x${loadAddress.toString(16).toUpperCase().padStart(4, '0')}`,
        initAddress: `0x${initAddress.toString(16).toUpperCase().padStart(4, '0')}`,
        playAddress: `0x${playAddress.toString(16).toUpperCase().padStart(4, '0')}`,
        fileSize: data.length,
        codeSize: c64Code.length,
        endAddress: `0x${((loadAddress + c64Code.length - 1) & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}`,
        isRsid: magic === 'RSID',
        speedMask: speed,
        clock: clockSystem,
        clockFlag,
        sidModel: sidModelNames[sidModelFlag],
        sidCount: 1 + extraSidAddresses.length,
        extraSidAddresses
    };

    // --- 4. DYNAMISCHE SLDB-ABFRAGE (Echtzeit!) ---
    let songLengthSeconds = 180; // Fallback
    let allLengths = [180];
    
    // BUGFIX: Wir lesen die Daten nun lokal und ohne fehleranfälliges JSON-Fetching aus dem Modul!
    let filename = url.split('/').pop().toLowerCase().replace(".sid", "").replace(/[\s_-]/g, "");
    let sldbEntry = SID_SLDB[filename];
    
    if (sldbEntry && sldbEntry.lengths) {
        allLengths = sldbEntry.lengths;
        let subsongIdx = (startSong > 0 ? startSong - 1 : 0);
        songLengthSeconds = allLengths[subsongIdx] || allLengths[0] || 180;
    }
    
    // Umrechnen der Sekundendauer in 50Hz-VBLANK-Frames
    let totalFrames = songLengthSeconds * 50;

    return {
        isSidFile: true,
        isRsid: magic === 'RSID',
        c64Code: c64Code, 
        loadAddress: loadAddress,
        initAddress: initAddress,
        playAddress: playAddress,
        startSong: startSong,
        speed: speed,
        lengths: allLengths, // Längenliste übergeben
        length: totalFrames, 
        metadata: metadata,
        clockSystem: clockSystem,
        clockFlag: clockFlag,
        sidModelFlag: sidModelFlag,
        extraSidAddresses: extraSidAddresses
    };
}

// Hilfsfunktion zum Auslesen null-terminierter Strings
function readString(data, offset, maxLength) {
    let str = "";
    for (let i = 0; i < maxLength; i++) {
        let charCode = data[offset + i];
        if (charCode === 0) break;
        if (charCode >= 32 && charCode < 127) {
            str += String.fromCharCode(charCode);
        }
    }
    return str.trim();
}