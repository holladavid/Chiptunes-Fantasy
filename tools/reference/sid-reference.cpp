// Messgerät für den SID: spielt eine Folge von Registerzugriffen auf libresidfp und schreibt auf, was
// herauskommt. Benutzt wird nur die öffentliche Schnittstelle der Bibliothek; aus ihrem Quelltext oder
// ihren Tabellen steht nichts in Chiptunes Fantasy. Wer das Programm baut, linkt gegen GPL-Code und gibt
// das Ergebnis besser nicht weiter.
//
//   g++ -O2 -std=c++17 sid-reference.cpp -lresidfp -o sid-reference
//   sid-reference <6581|8580> <audio|digital> <takte> <ereignisse.bin> <ausgabe.bin>
//
// Ereignisse: je 6 Byte, Takt (uint32, little endian), Register, Wert; aufsteigend sortiert.
// audio:   je Takt ein int16, der Ausgang des Chips mit Ausgangsstufe, ohne Resampler
// digital: je Takt zwei Byte, OSC3 ($D41B) und ENV3 ($D41C)
#include <residfp/residfp.h>

#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>

int main(int argc, char** argv) {
    if (argc != 6) {
        std::fputs("sid-reference <6581|8580> <audio|digital> <takte> <ereignisse.bin> <ausgabe.bin>\n", stderr);
        return 2;
    }
    const bool isDigital = std::string(argv[2]) == "digital";
    const uint32_t cycles = std::strtoul(argv[3], nullptr, 10);

    reSIDfp::residfp sid;
    sid.setChipModel(std::string(argv[1]) == "8580" ? reSIDfp::CSG8580 : reSIDfp::MOS6581);
    sid.setCombinedWaveforms(reSIDfp::AVERAGE);
    sid.setSamplingParameters(985248.0, reSIDfp::NONE, 48000.0);
    sid.reset();

    std::vector<uint8_t> events;
    if (FILE* file = std::fopen(argv[4], "rb")) {
        for (int byte; (byte = std::fgetc(file)) != EOF;) events.push_back(static_cast<uint8_t>(byte));
        std::fclose(file);
    }
    FILE* out = std::fopen(argv[5], "wb");
    if (!out) return 1;

    short buffer[16];
    size_t next = 0;
    for (uint32_t cycle = 0; cycle < cycles; cycle++) {
        while (next + 6 <= events.size()) {
            const uint32_t at = events[next] | events[next + 1] << 8 | events[next + 2] << 16 | uint32_t(events[next + 3]) << 24;
            if (at > cycle) break;
            sid.write(events[next + 4], events[next + 5]);
            next += 6;
        }
        const int count = sid.clock(1, buffer);
        if (isDigital) {
            std::fputc(sid.peek(0x1B), out);
            std::fputc(sid.peek(0x1C), out);
        } else if (count > 0) {
            std::fwrite(buffer, sizeof buffer[0], count, out);
        }
    }
    return std::fclose(out) == 0 ? 0 : 1;
}
