// Spielt ein Modul mit libopenmpt und schreibt rohe Float-Samples: je Kanal eine Datei, dazu die Spieldauer.
// Genutzt wird nur die öffentliche Schnittstelle des fertigen Programms; es gehört nicht zur App.
//   g++ -O2 -std=c++17 openmpt-reference.cpp -lopenmpt -o openmpt-reference
//   ./openmpt-reference stück.mod 48000 15 ausgabe      -> ausgabe.0 … ausgabe.N, Dauer auf der Standardausgabe
#include <libopenmpt/libopenmpt.hpp>
#include <libopenmpt/libopenmpt_ext.hpp>
#include <fstream>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <vector>

int main(int argc, char **argv) {
    if (argc < 5) return 1;
    const int rate = std::stoi(argv[2]);
    const long frames = static_cast<long>(std::stod(argv[3]) * rate);
    const std::string output = argv[4];
    // Paula ohne die Filter des Amiga; auf XM hat das keine Wirkung.
    std::map<std::string, std::string> settings{{"render.resampler.emulate_amiga", "1"}, {"render.resampler.emulate_amiga_type", "unfiltered"}};
    std::ifstream file(argv[1], std::ios::binary);
    std::ostringstream log;
    openmpt::module_ext module(file, log, settings);
    module.set_render_param(openmpt::module::RENDER_STEREOSEPARATION_PERCENT, 100);
    module.set_render_param(openmpt::module::RENDER_INTERPOLATIONFILTER_LENGTH, 2);
    auto *mixer = static_cast<openmpt::ext::interactive *>(module.get_interface(openmpt::ext::interactive_id));
    const int channels = module.get_num_channels();
    for (int solo = 0; solo < channels; solo++) {
        module.set_position_seconds(0);
        for (int c = 0; c < channels; c++) mixer->set_channel_mute_status(c, c != solo);
        std::ofstream target(output + "." + std::to_string(solo), std::ios::binary);
        std::vector<float> left(480), right(480);
        for (long at = 0; at < frames;) {
            const auto count = module.read(rate, 480, left.data(), right.data());
            if (count == 0) break;
            for (std::size_t i = 0; i < count; i++) {
                const float value = left[i] + right[i];
                target.write(reinterpret_cast<const char *>(&value), sizeof value);
            }
            at += static_cast<long>(count);
        }
    }
    std::cout << module.get_duration_seconds() << "\n";
}
