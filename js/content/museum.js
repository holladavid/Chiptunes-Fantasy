// ==========================================
// DAS DIGITALE MUSEUM (Texte & Handbücher)
// Mit integrierten Hardware-Spezifikations-Tabellen
// Deep-Dive Edition: Cycle-Exact Silicon Physics
// ==========================================
// Redaktionell überarbeitete Fassung.
// Offene Punkte sind im Text als <!-- PRÜFEN: … --> markiert (HTML-Kommentare, werden nicht angezeigt).

export const systemDescriptions = {
    c64: `
        <div class="museum-hardware-dossier">
            <!-- === TECHNICAL SPECIFICATION GRID (C64 SID 6581) === -->
            <section class="museum-spec-card" aria-label="Hardware-Spezifikationen Commodore 64 SID">
                <h4 class="museum-spec-title">&gt;&gt;&gt; HARDWARE SPECIFICATIONS</h4>
                <dl class="museum-spec-grid">
                    <dt>Synthesizer:</dt><dd>MOS Technology 6581 R3 (12V NMOS) · Nachfolger: 8580 (9V HMOS-II)</dd>
                    <dt>Kanäle:</dt><dd>3 unabhängige Stimmen + 1 routbares 12-dB/Okt.-Multimode-VCF</dd>
                    <dt>Taktfrequenz:</dt><dd>985.248 Hz (PAL) / Cycle-Exact Lockstep mit MOS 6510 CPU (6502-Kern)</dd>
                    <dt>D/A-Wandlung:</dt><dd>Nichtlineare R-2R-Leitern + 255-Tap-Sinc-FIR-Decimator (20-kHz-Brickwall)</dd>
                    <dt>Analog-Filter:</dt><dd>2-MHz-Zero-Delay-Feedback-(ZDF)-OTA-Solver (30 Hz–6,2 kHz, R3-S-Kurve; extern 470 pF)</dd>
                    <dt>Wellenformen:</dt><dd>Dreieck, Sägezahn, 12-Bit-PWM, 23-Bit-LFSR-Noise, NMOS-Wire-AND-Kombinationen</dd>
                    <dt>Hüllkurven:</dt><dd>3 × ADSR (15-Bit-Rate-Counter mit hardwaregetreuen Ladekonstanten)</dd>
                    <dt>Digidrums:</dt><dd>4-Bit-$D418-VCA-Modulation via PlaySID-Traps (3,6×-Paula-Teiler) oder CIA/NMI</dd>
                    <dt>Extra-I/O:</dt><dd>2 × 8-Bit-Paddle-ADCs ($D419/$D41A) · OSC3/ENV3-Readback ($D41B/$D41C)</dd>
                </dl>
            </section>

            <article class="museum-essay">
                <h3>[ DEEP DIVE: MOS TECHNOLOGY SID 6581 ]</h3>
                <p>Das Sound Interface Device (SID), 1981 von Robert „Bob“ Yannes entworfen, ist ein vollwertiger subtraktiver Synthesizer auf einem einzigen Chip: digitale Oszillatoren und Hüllkurven, dazu ein echtes analoges Multimode-Filter. Er besitzt drei Oszillatoren mit 24-Bit-Phasenakkumulatoren, die sich per Hard-Sync koppeln lassen, individuelle ADSR-Generatoren, schaltbare Ringmodulation und das analoge Filter, das den Klang des Chips bis heute prägt.</p>

                <h4>&gt; HISTORIE: DER 24-JÄHRIGE SYNTH-FAN &amp; DIE 5-MONATS-FRIST</h4>
                <p>Anfang 1981 hatten die Ingenieure von MOS Technology, der Chip-Sparte von Commodore, gerade wenig zu tun – und beschlossen, aus eigenem Antrieb neue Grafik- und Soundchips zu entwerfen. Den Soundchip übernahm der erst 24-jährige Robert „Bob“ Yannes, ein leidenschaftlicher Synthesizer-Bastler, der die Soundchips der Konkurrenz für primitiv hielt – ausdrücklich auch die der damaligen Atari-Computer. Mit einem winzigen Team (zwei Techniker und ein CAD-Operator) entwarf er den SID in der zweiten Jahreshälfte 1981 in rund <strong>fünf Monaten</strong>. Die hauseigene Chipfabrik von MOS machte es möglich, Prototypen schnell und günstig zu fertigen.</p>
                <p>Im November 1981 lagen VIC-II und SID fertig vor. Jack Tramiel beschloss, sie in den Nachfolger des VIC-20 zu stecken (Arbeitstitel „VIC-40“, später C64), und verlangte den kompletten Rechner zur Consumer Electronics Show Anfang Januar 1982 – ein Ultimatum von nur wenigen Wochen. Statt eines gewöhnlichen programmierbaren Soundgenerators hatte Yannes das Silizium nach dem Vorbild großer Analog-Synthesizer gebaut: drei physisch getrennte Stimmen, ADSR-Hüllkurven und ein analoges Multimode-Filter. Rund drei Viertel seiner Ideen passten unter dem Zeitdruck auf den Die; vor allem am Filter blieb am Ende keine Zeit mehr für den Feinabgleich. 1983 verließ Yannes Commodore und gründete mit Al Charpentier (dem Vater des VIC-II) und Bruce Crockett die Synthesizer-Schmiede <strong>Ensoniq</strong> (Mirage-Sampler, ESQ-1). <!-- PRÜFEN: Gründungsjahr von Ensoniq – Quellen nennen 1982 (Firmengründung, anfangs „Peripheral Visions“) und 1983 (Abschied von Yannes bei Commodore). --></p>

                <h3>[ HARDWARE-ARCHITEKTUR &amp; DIE FUNKTIONSBLÖCKE ]</h3>
                <p>Der MOS 6581 ist ein echtes Hybrid-IC aus digitaler Logik und analogen Schaltkreisen in 28-Pin-DIP-Bauform. Seine innere Struktur gliedert sich in klar getrennte Funktionsblöcke, die flexibel miteinander verschaltet werden können:</p>

                <h4>&gt; DIE STIMMEN-ARCHITEKTUR, PADDLE-ADCS &amp; ZUFALLSGENERATOR</h4>
                <p>Jede der drei Stimmen besitzt einen eigenständigen Signalpfad aus 24-Bit-Oszillator, ADSR-Hüllkurvengenerator (15-Bit-Rate-Counter, 8-Bit-Pegel) und Wellenform-Mischer. Erst am Ende des Pfads entscheidet die Filter-Routing-Matrix (Register <code>$D417</code>), ob das Signal in das gemeinsame analoge Filter gespeist oder ungefiltert direkt zum Ausgang geschickt wird. Weniger bekannt sind die „Nebenjobs“ im selben Gehäuse: Die Eingänge <code>POTX</code>/<code>POTY</code> (Register <code>$D419/$D41A</code>) führen zu zwei 8-Bit-A/D-Wandlern für Paddles und die Commodore-1351-Maus, und über <code>$D41B/$D41C</code> lassen sich Oszillator und Hüllkurve von Stimme 3 direkt zurücklesen. Deshalb nutzten viele C64-Spiele eine stummgeschaltete Rausch-Stimme 3 als extrem schnellen Hardware-Zufallszahlengenerator.</p>

                <h4>&gt; DIE WELLENFORMEN &amp; DIE PWM-STEUERUNG</h4>
                <p>Jeder Oszillator-Kern verfügt über einen 24-Bit-Phasenakkumulator, der bei der PAL-Taktfrequenz von 985.248 Hz eine Frequenzauflösung von rund 0,059 Hz ermöglicht. Der Kern erzeugt vier klassische Wellenformen parallel:</p>
                <ul>
                    <li><strong>Dreieck (Triangle):</strong> Sehr grundtonstark und weich, perfekt für Flöten und sanfte Leads.</li>
                    <li><strong>Sägezahn (Sawtooth):</strong> Obertonreich und aggressiv, das Fundament für fette Bässe und Brass-Klänge.</li>
                    <li><strong>Rechteck (Pulse):</strong> Bietet eine fein aufgelöste, programmierbare 12-Bit-Pulsbreite (PWM) von 0 % bis 100 %. Moduliert man die Pulsbreite kontinuierlich (z. B. per Software-LFO), entsteht der berühmte, schwebende Chorus-Effekt des SID.</li>
                    <li><strong>Rauschen (Noise):</strong> Erzeugt durch ein 23-Bit-LFSR, das an festverdrahteten Taps abgegriffen wird (ideal für Snares, Explosionen und Hi-Hats). Vorsicht vor der berüchtigten „Noise-Lockup“-Macke: Kombiniert man Noise auf echter Hardware mit anderen Wellenformen, ziehen Pull-Downs das Schieberegister mitunter auf lauter Nullen fest, bis das <code>TEST</code>-Bit (Bit 3) es wieder löst.</li>
                </ul>

                <h4>&gt; DIE KREUZMODULATIONS-MATRIX (HARD-SYNC &amp; RINGMODULATION)</h4>
                <p>Der SID koppelt die Stimmen ringförmig miteinander: Stimme 3 wirkt auf Stimme 1, Stimme 1 auf Stimme 2 und Stimme 2 auf Stimme 3 – jeweils gesteuert über Bit 1 (Sync) und Bit 2 (Ring) im Steuerregister der empfangenden Stimme:</p>
                <ul>
                    <li><strong>Hard-Sync (Steuerregister, Bit 1):</strong> Setzt die Phase des Oszillators augenblicklich auf 0 zurück, sobald das höchste Bit (MSB) des modulierenden Nachbar-Oszillators von 0 auf 1 wechselt. Verschiebt man die Frequenz des synchronisierten Oszillators per Software-Sweep, entsteht der kreischende, obertonreiche „Sync-Lead“-Sound – zu hören etwa in Martin Galways Titelmusiken zu <em>Wizball</em> und <em>Parallax</em>.</li>
                    <li><strong>Ringmodulation (Steuerregister, Bit 2):</strong> Wirkt nur auf die Dreieckswelle: Deren MSB wird per XOR mit dem MSB des modulierenden Nachbar-Oszillators verknüpft. Das erzeugt unharmonische, metallische Spektren – die Grundlage vieler glockenartiger SID-Klänge, die Galway besonders gern einsetzte. <!-- PRÜFEN: Die Galway-Beispiele (Sync: Wizball/Parallax; Ringmodulation allgemein) stammen aus Sekundärquellen – bitte gegen HVSC/STIL abgleichen. Die früheren Beispiele „Commando“ (Hubbard) und „Giana Sisters“ (Hülsbeck) konnte ich nicht belegen. --></li>
                </ul>

                <h4>&gt; DAS ANALOGE MULTIMODE-FILTER (6581 VS. 8580)</h4>
                <p>Das Herzstück des analogen SID-Klangs ist sein programmierbares 12-dB/Oktave-State-Variable-Filter, das mit zwei externen Polystyrol-Kondensatoren an den Pins 1–4 arbeitet. In den C64-Boards mit 6581 sitzen dafür <strong>470 pF</strong>; das Datenblatt hatte ursprünglich <strong>2200 pF</strong> empfohlen und auf dem Papier einen Bereich von 30 Hz bis 12 kHz versprochen – die Praxis fiel deutlich anders aus. Das Filter bietet vier routbare Charakteristiken: Tiefpass (LP), Bandpass (BP), Hochpass (HP) und Notch (LP + HP kombiniert). Die Grenzfrequenz ist mit 11 Bit Auflösung steuerbar, die Resonanz lässt sich in 16 Stufen (0–15) regeln. Unsere Engine berechnet dieses Filter über einen <strong>2-MHz-Zero-Delay-Feedback-(ZDF)-Trapezoidal-Integrator</strong>, der auch bei maximaler Resonanz (<code>R=15</code>) stabil bleibt.</p>
                <p>Mit der kostenreduzierten C64C-Generation löste Commodore den 12V-NMOS-6581 nach und nach durch den saubereren 9V-HMOS-II-<strong>8580</strong> (mit 22-nF-Kondensatoren) ab. Das Ergebnis: ein präzises, besser vorhersagbares Filter – aber ohne den schmutzigen Charakter und den lauten <code>$D418</code>-DC-Klick des 6581. Alte Volume-Register-Digis bleiben deshalb auf einem unmodifizierten 8580 sehr leise, sofern man nicht den bekannten „DigiBoost“-Widerstand an Pin 26 (<code>EXT IN</code>) nachrüstet.</p>

                <h3>[ DIE ANOMALIEN: DIE SILIZIUM-GEHEIMNISSE DES 6581 ]</h3>
                <p>Die Seele des SID-Klangs liegt in seinen physikalischen Unvollkommenheiten – Fertigungsstreuungen sorgen dafür, dass kein 6581 exakt wie sein Nachbar klingt. Unser Emulator bildet parasitäre Kapazitäten und Halbleiter-Macken so hardwarenah wie möglich nach:</p>

                <h4>&gt; 255-TAP SINC-FIR DECIMATOR (ALIASING-ARM VON 1 MHz AUF 48 kHz)</h4>
                <p>Ein echter SID läuft mit 985.248 Hz. Die harten Kanten von Rechteckwellen und <code>$D418</code>-Drums erzeugen theoretisch unendlich hohe Spiegelfrequenzen weit jenseits der Hörgrenze. Einfache Emulatoren mitteln die Zyklen nur (Box-Filter), was zu schrillem Aliasing-Klirren führt. Unser Core sammelt die 1-MHz-Samples in einem <strong>512-Element-Ringpuffer</strong> und faltet sie mit einem <strong>255-Tap-Blackman-gefensterten Sinc-FIR-Filter</strong> auf 48 kHz herunter (&gt; 75 dB Sperrdämpfung). <!-- PRÜFEN: 255 Taps bei ca. 1 MHz Eingangsrate ergeben mit Blackman-Fenster ein Übergangsband von grob 20 kHz. „20-kHz-Brickwall“ (Spec-Tabelle), „Sperrdämpfung bei 20 kHz“ (Originaltext) und „Zero Aliasing“ (Originalüberschrift) sind so nicht haltbar – bitte Grenzfrequenz und Beginn des Sperrbereichs gegen den Code prüfen. --></p>

                <h4>&gt; SUB-CYCLE WRITE PIPELINING &amp; VIC-II BAD LINES (6510 BUS-TIMING)</h4>
                <p>Ein Befehl wie <code>STA $D418</code> benötigt auf der 6510-CPU 4 Zyklen – der Wert schlägt jedoch erst im <strong>allerletzten Takt (Zyklus 4)</strong> physisch auf den SID-Bus durch. Zudem teilt sich die CPU den Bus mit dem Grafikchip VIC-II: In einer „Bad Line“ (alle acht Rasterzeilen innerhalb des Textfensters) hält der VIC die CPU über <code>AEC/BA</code> für 40–43 Zyklen an. Unser CPU-Emulator puffert Schreibzugriffe (Staging) und führt sie exakt im letzten Instruktionstakt aus – das beseitigt jeden Sub-Instruction-Jitter bei rasanten Galway-Digidrums und Arpeggios.</p>

                <h4>&gt; DER 3,6× PLAYSID-AMIGA-PAULA-TRAP-TEILER (GIANA-SISTERS-FIX)</h4>
                <p>Als Per Håkan Sundell und Ron Birk 1990 mit <em>PlaySID</em> die erste SID-Emulation für den Amiga veröffentlichten, bauten Ripper die Sample-Routinen der C64-Tunes so um, dass Periodenwerte direkt in Amiga-Paula-Takten (3,55 MHz) in die Trap-Register <code>$D45D/$D45E</code> geschrieben wurden (z. B. Periode 907 für Bassdrums). Da der C64 mit 985 kHz exakt <strong>3,6-mal langsamer</strong> taktet als Paula, erkennt unsere Engine solche Paula-Werte (&ge; 280) automatisch und rechnet sie via <code>Period / 3.6</code> auf 252 C64-Zyklen (3,91 kHz) um. Gekoppelt mit der <strong>Big-Endian-Dekodierung (High-Nibble zuerst)</strong> klingen die Drums in <em>The Great Giana Sisters</em> knackig, druckvoll und phasenrein.</p>

                <h4>&gt; VOICE-3-DC-LEAKAGE BEI STUMMSCHALTUNG ($D418 BIT 7 „3OFF“)</h4>
                <p>Wird Stimme 3 über Bit 7 in <code>$D418</code> stummgeschaltet, kappt die Hardware ihr Wellenformsignal – sofern es nicht durch das Filter läuft. In unserem 6581-Modell bleibt dabei der <strong>Gleichspannungs-Arbeitspunkt des D/A-Wandlers</strong> im VCA-Summenbus erhalten. Genau dieser hohe DC-Offset des 6581 ist der Hebel hinter den Volume-Register-Digis: Jede Änderung der 4-Bit-Lautstärke skaliert ihn und erzeugt so ein hörbares Signal. Martin Galway nutzte diesen Kniff in <em>Arkanoid</em> (1987), dem ersten veröffentlichten C64-Stück mit Samples. <!-- PRÜFEN: Dass der DC-Anteil von Stimme 3 bei 3OFF im Summenbus verbleibt, konnte ich nicht belegen – deshalb als Modellannahme formuliert. Belegt ist: Der DC-Offset des 6581, multipliziert mit dem Lautstärkeregister $D418, macht die 4-Bit-Digis hörbar. Die frühere Nennung von „Wizball“ als Digi-Beispiel habe ich entfernt (kein Beleg). --></p>

                <h4>&gt; ILLEGALE WELLENFORMEN &amp; WIRE-AND-PULL-DOWN ($50 „ENGELSSTIMME“)</h4>
                <p>Werden mehrere Wellenformen kombiniert (z. B. Dreieck + Puls = <code>$50</code> oder Sägezahn + Puls = <code>$60</code>), arbeiten im 6581 mehrere Treiber auf dem Bit-Bus gegeneinander. Der Pull-Down-Transistor der Pulswelle zieht das Signal auf Masse, doch durch den Innenwiderstand des Dreiecks-DACs sickert ein charakteristisches Teilsignal durch. Unsere <code>WAVE_LUT_TRIPULSE</code> bildet diesen Innenwiderstand nach – das Geheimnis hinter Hülsbecks perlender „Engelsstimme“. <!-- PRÜFEN: Zuordnung der „Engelsstimme“ ($50) zu Hülsbeck ist ungeprüft. --></p>

                <h4>&gt; WIZBALL-STABILE 6581-R3-S-KURVE (30 Hz BIS 6.200 Hz)</h4>
                <p>Ein echter MOS 6581 besitzt keine lineare Filterkurve, sondern eine stark nichtlineare, asymmetrische S-Kurve – die FET-Widerstände im Inneren arbeiten als spannungsgesteuerte Widerstände, und kein Chip gleicht dem anderen. Das Datenblatt versprach 30 Hz bis 12 kHz; unser R3-Modell begrenzt die Grenzfrequenz auf rund 6,2 kHz. Zusammen mit symmetrischem Resonance-Quenching in der ZDF-Schleife meistert der Core extreme <code>R=15</code>-Sweeps (<em>Wizball</em>-Titel) klangtreu und ohne Resonanz-Kippen. <!-- PRÜFEN: 30 Hz und 6,2 kHz sind Parameter des R3-Modells, keine Messwerte „des“ 6581. Das Datenblatt nennt 30 Hz bis 12 kHz bei 2200 pF; reale Chips streuen stark. Außerdem: „JFET“ im Original geändert – der 6581 nutzt MOS-Transistoren im Triodenbereich als steuerbare Widerstände. --></p>

                <h4>&gt; FLOATING DAC DISCHARGE (DIE WEICHEN GALWAY-FADES)</h4>
                <p>Setzt man das Wellenform-Register auf <code>$00</code>, trennt die Hardware den D/A-Wandler von den Oszillatoren. Doch die parasitäre Gate-Kapazität (C<sub>gate</sub> &approx; 0,8 pF) speichert die letzte Ladung: Das Audiosignal „blutet“ über ca. 15 Millisekunden weich auf einen schwebenden Ruhepegel (DC-Bias <code>$18</code>) aus. Dieser Hardware-Effekt erzeugt die organisch auslaufenden Übergänge, die man aus vielen SID-Soli kennt.</p>

                <h4>&gt; THERMAL DRIFT &amp; DER TEMP-REGLER</h4>
                <p>Der analoge 6581-Filter besaß keinerlei Temperaturkompensation. Wenn sich der Rechner im Betrieb erwärmte (50 °C bis 75 °C), veränderte sich der Kanalwiderstand der Filter-FETs – die Grenzfrequenz driftete hörbar, und der Filter klang im warmen Zustand anders als im kalten. Über unseren <em>TEMP</em>-Fader lässt sich dieses analoge Verhalten in Echtzeit modulieren. <!-- PRÜFEN: Die Richtung der Drift ist nicht belegt (ein sinkender Kanalwiderstand würde die Grenzfrequenz eher erhöhen, nicht senken). Daher neutral formuliert; „Bässe sättigen weicher“ aus dem Original entfernt. --></p>
            </article>
        </div>
    `,
    amiga: `
        <div class="museum-hardware-dossier">
            <!-- === TECHNICAL SPECIFICATION GRID (AMIGA MOS PAULA 8364) === -->
            <section class="museum-spec-card" aria-label="Hardware-Spezifikationen Amiga Paula">
                <h4 class="museum-spec-title">&gt;&gt;&gt; HARDWARE SPECIFICATIONS</h4>
                <dl class="museum-spec-grid">
                    <dt>Kanäle:</dt><dd>4 × 8-Bit-DMA-PCM-Kanäle (L-R-R-L-Hard-Panning mit ~3,5 % Crosstalk)</dd>
                    <dt>Taktfrequenz:</dt><dd>3.546.895 Hz (PAL-Color-Clock) / Emulator-intern: 4× Oversampling (192 kHz)</dd>
                    <dt>DMA-Grenze:</dt><dd>Min. Periode 124 (NTSC) / 123 (PAL) &approx; 28,8 kHz im TV-Modus; ~57 kHz in ECS/AGA-VGA-Modi</dd>
                    <dt>D/A-Wandlung:</dt><dd>Zero-Order Hold (ZOH) ohne Interpolation + Sinc-FIR-Decimator</dd>
                    <dt>Audioauflösung:</dt><dd>8-Bit-Sample × 6-Bit-Lautstärke (0–64) = 14-Bit Multiplying DAC (MDAC)</dd>
                    <dt>Analog-Filter:</dt><dd>6-dB/Okt.-RC-Tiefpass, statisch (~4,42 kHz) + 12-dB/Okt.-LED-Butterworth (~3,09 kHz)</dd>
                    <dt>Nebenfunktionen:</dt><dd>Floppy-Controller, serielle UART, Interrupts (INTENA/INTREQ) &amp; Analog-Joysticks</dd>
                    <dt>Sequenzierung:</dt><dd>ProTracker (MOD), Hippel-COSO oder FastTracker (XM) via CIA-Timer <!-- PRÜFEN: FastTracker II/XM war ein PC-Format, kein Amiga-Standard. Falls die Engine XM nur emuliert abspielt, besser „XM (emuliert)“ schreiben. --></dd>
                </dl>
            </section>

            <article class="museum-essay">
                <h3>[ DEEP DIVE: MOS TECHNOLOGY PAULA 8364 ]</h3>
                <p>Paula war das Herzstück des Amiga-Audiosystems und einer der fortschrittlichsten Soundchips ihrer Epoche. Während die Konkurrenz noch Rechtecktöne synthetisierte oder die CPU mit Timer-Interrupts quälte, brachte Paula 1985 echten PCM-Stereosound per Direct Memory Access (DMA) fast ohne CPU-Last ins Wohnzimmer.</p>

                <h4>&gt; HISTORIE: FRAUENNAMEN, TTL-PROTOTYPEN &amp; GLENN KELLERS PAULA</h4>
                <p>Jay Miners Team gab Rechnern und Chips bewusst weibliche Namen: Der Prototyp hieß „Lorraine“ (1983), die Custom-Chips zunächst <em>Agnus, Daphne</em> und <em>Portia</em> – aus Daphne wurde später Denise, aus Portia <strong>Paula</strong>. Das passte zum Firmennamen „Amiga“, spanisch für „Freundin“. Der Name Paula gilt zudem als Akronym für <strong>P</strong>orts, <strong>A</strong>udio, <strong>U</strong>ART und <strong>L</strong>ogic. Entwickelt wurde der Chip vom jungen Ingenieur <strong>Glenn Keller</strong> unter der Mentorschaft von Jay Miner.</p>
                <p>Das Erstaunliche: Paula war eines der ersten Chip-Designs, die Keller überhaupt verantwortete. Bevor ein Entwurf ins Silizium ging, wurden die Custom-Chips im Prototyp aus Standard-TTL-Bausteinen auf großen Breadboards nachgebaut – Jay Miner erinnerte sich später an Platinen mit jeweils rund 250 Chips. Als das finale 48-Pin-DIP-IC <code>MOS 8364</code> endlich lief, war es so gut geraten, dass es über alle drei Amiga-Generationen (<strong>OCS, ECS und AGA</strong> – vom A1000 und A500 bis zu A1200 und A4000, 1985–1994+) funktional <strong>unverändert</strong> blieb, während aus Agnus Alice und aus Denise Lisa wurde. <!-- PRÜFEN: „Eines der ersten Chip-Designs“ sowie die TTL-Prototyp-Details stützen sich auf Interview-Aussagen (Jay Miner 1992; Glenn Keller, The Guru Meditation 2017) – bitte gegen die Originale abgleichen. Die früheren Angaben „Labdec“, „300 Watt“ und die Abhör-Geschichte sowie „Freundin des Erfinders“ konnte ich nicht belegen und habe sie entfernt. --></p>

                <h3>[ CHIP-SPECS: EMULIERTE HARDWARE-KOMPONENTEN &amp; TRICKS ]</h3>
                <p>Um den typischen, druckvollen „Amiga-500-Sound“ exakt nachzubilden, bricht unser <em>Exact-Core</em> mit modernen Konventionen und emuliert die physikalischen Grenzen und Besonderheiten des Chips:</p>

                <h4>&gt; AGNUS-DMAL-KOPPLUNG &amp; DER GEHEIME 57-kHz-VGA-TRICK</h4>
                <p>Paula besitzt keinen eigenen Bus-Master: Ihre DMA-Anforderungen laufen über die serielle <code>DMAL</code>-Leitung zum Grafik-/DMA-Chip <em>Agnus</em>, der jedem der vier Audiokanäle pro Video-Rasterzeile (15,625 kHz im PAL-TV-Modus) genau einen 16-Bit-Word-Slot (2 Samples) im Chip-RAM zuteilt. Dieses Raster begrenzt die Abtastrate in der Praxis auf etwa 28,8 kHz – das im Handbuch berühmte Limit der kleinsten sicheren Periodenzahl <strong>124 (NTSC) bzw. 123 (PAL)</strong>. Weniger bekannt: Weil die Slots strikt an die horizontale Zeilenfrequenz gekoppelt sind, verdoppelt sich Paulas DMA-Bandbreite im 31-kHz-VGA-Modus der ECS-/AGA-Amigas auf rund <strong>57 kHz</strong>.</p>

                <h4>&gt; ZERO-ORDER HOLD (ZOH) &amp; 4× OVERSAMPLING</h4>
                <p>Paula kennt keine lineare Interpolation. Ein über DMA ausgelesener 8-Bit-Wert im Zweierkomplement wird als analoge Spannung exakt so lange gehalten (Zero-Order Hold), bis der Perioden-Countdown auf 0 fällt. Diese eckigen Treppenstufen erzeugen charakteristische Spiegelfrequenzen im Ultraschallbereich – den berühmten perlenden <strong>Amiga-Schimmer</strong>. Viele Software-Player falten diese Frequenzen als klirrendes Aliasing in den Hörbereich zurück. Unser Core taktet die D/A-Wandlung deshalb mit <strong>192 kHz (4× Oversampling)</strong>, schickt die ZOH-Treppen durch die analogen Filtergleichungen und dezimiert sie danach mit einem 255-Tap-Sinc-FIR-Filter auf 48 kHz.</p>

                <h4>&gt; L-R-R-L-HARD-PANNING, 14-BIT-TRICK &amp; VERGESSENE HARDWARE-AM/FM</h4>
                <p>Der Amiga besitzt keinen Panning-Mixer: Die Kanäle 0 und 3 hängen fest am linken, 1 und 2 am rechten Cinch-Ausgang – getrennt nur durch ca. 3,5 % Platinen-Übersprechen (Crosstalk). Genau diese Trennung gab dem A500 seine breite Klangbühne. Noch erstaunlicher waren zwei „versteckte“ Fähigkeiten des Chips: <!-- PRÜFEN: Der Crosstalk-Wert „ca. 3,5 %“ ist ungeprüft; „induktiv“ aus dem Original entfernt. --></p>
                <ul>
                    <li><strong>14-Bit-Audio-Trick:</strong> Da jeder Kanal einen 8-Bit-Samplewert im MDAC mit einer 6-Bit-Lautstärke (0–64) multipliziert, koppelten clevere Programmierer (etwa in <em>Symphonie</em> oder <em>AHI</em>) zwei Kanäle derselben Stereoseite: Der erste spielte die oberen 8 Bit mit voller Lautstärke <code>64</code>, der zweite die unteren 6 Bit mit Lautstärke <code>1</code> (1/64 Pegel) – rechnerisch bis zu 14 Bit Auflösung.</li>
                    <li><strong>Vergessene AM/FM-Modulation (<code>ADKCON</code>):</strong> Über das Steuerregister <code>ADKCON</code> kann ein Paula-Kanal seinen Nachbarkanal direkt in Hardware in der Lautstärke (AM) oder Periodenlänge/Tonhöhe (FM) modulieren – ein verkapptes Synthesizer-Feature, das kommerzielle Tracker kaum nutzten.</li>
                </ul>

                <h4>&gt; DMA WORD ALIGNMENT</h4>
                <p>Paula greift über Agnus immer im 16-Bit-Raster (Words = 2 Bytes) auf das Chip-RAM zu. Moderne PC-Tracker erlauben oft ungerade Loop-Marker oder Sample-Offsets. Unsere Engine zwingt alle Speicher-Pointer hardwaregetreu per Bitmaske (<code>&amp; ~1</code>) auf gerade Adressen, damit Loops wie am echten Amiga einrasten.</p>

                <h4>&gt; DIE ANALOGEN FILTER-STUFEN &amp; DIE POWER-LED ($BFE001)</h4>
                <p>Nach den Multiplying-DACs durchläuft das Stereosignal auf dem A500-Mainboard zwei analoge Stufen:<br>
                1. Einen permanenten <strong>RC-Tiefpass (6 dB/Okt.)</strong> bei ca. 4,42 kHz, der die ZOH-Treppen sanft glättet.<br>
                2. Ein zuschaltbares <strong>12-dB/Okt.-Butterworth-Filter</strong> bei ca. 3,09 kHz (auf frühen A1000-Boards noch fehlend), das dieselbe Steuerleitung wie die Gehäuse-<strong>Power-LED</strong> teilt (CIA-A Port A, Register <code>$BFE001</code> Bit 1). Per <code>E01</code> (Filter aus / LED gedimmt) oder <code>E00</code> (Filter an / LED hell) schalteten ProTracker-Musiker buchstäblich das Lämpchen am Gehäuse, um ihren Samples entweder seidige Wärme oder kristallklare Höhen zu geben. <!-- PRÜFEN: Die Angabe zum fehlenden LED-Filter auf frühen A1000-Boards ist ungeprüft; „aus Spargründen“ aus dem Original entfernt (Begründung nicht belegt). --></p>
            </article>
        </div>
    `,
    atari: `
        <div class="museum-hardware-dossier">
            <!-- === TECHNICAL SPECIFICATION GRID (ATARI YM2149F) === -->
            <section class="museum-spec-card" aria-label="Hardware-Spezifikationen Atari ST YM2149F">
                <h4 class="museum-spec-title">&gt;&gt;&gt; HARDWARE SPECIFICATIONS</h4>
                <dl class="museum-spec-grid">
                    <dt>Kanäle:</dt><dd>3 Oszillatoren (Rechteck, unipolar) + 1 gemeinsamer 17-Bit-LFSR-Noise-Generator</dd>
                    <dt>Taktfrequenz:</dt><dd>2.000.000 Hz im zyklischen YM-Modell (Pin 26 /SEL erlaubt auch 4 MHz Eingangstakt über internen Teiler)</dd>
                    <dt>D/A-Modell:</dt><dd>Logarithmisch, 32 diskrete Stufen (Modellwert −1,5 dB pro Stufe)</dd>
                    <dt>Hüllkurve (HEG):</dt><dd>1 globale 5-Bit-Hardware-Envelope (32 Stufen statt 16 beim GI AY-3-8910)</dd>
                    <dt>System-I/O:</dt><dd>Port A (R14: Floppy Drive/Side, RS-232 RTS/DTR, Strobe) · Port B (R15: Centronics D0–D7)</dd>
                    <dt>Ausgabemodell:</dt><dd>Passives 1-k&Omega;-Summennetzwerk (R43–R45) · 15,9-kHz-Tiefpass + 25-Hz-Hochpass</dd>
                    <dt>Sequenzierung:</dt><dd>50-Hz-YM-Registerframes + YM5!/YM6!-Digidrum-Blöcke via MC68901-MFP-Timer</dd>
                </dl>
            </section>

            <article class="museum-essay">
                <h3>[ DEEP DIVE: YAMAHA YM2149F (ATARI ST) ]</h3>
                <p>Der Yamaha YM2149F war der akustische Herzschlag der 16-Bit-Atari-ST-Serie. Oft wird er fälschlich als simpler Klon des General Instrument AY-3-8910 (aus ZX Spectrum 128, Amstrad CPC und MSX) abgetan – tatsächlich barg der lizenzierte Yamaha-Chip entscheidende Verbesserungen und bildete nebenbei das Rückgrat zentraler Schnittstellen des Computers.</p>

                <h4>&gt; HISTORIE: SHIRAZ SHIVJIS „RBP“-HACK &amp; DIE RETTUNG DES „JACKINTOSH“</h4>
                <p>Als Jack Tramiel Commodore im Streit verließ und 1984 die Consumer-Sparte von Atari kaufte, beauftragte er seinen Chefentwickler <strong>Shiraz Shivji</strong> (der zuvor an der Entwicklung des C64 mitgearbeitet hatte), unter dem Codenamen <strong>„RBP“ (Rock Bottom Price)</strong> in nur fünf Monaten (Juli bis Dezember 1984) einen extrem günstigen Macintosh-Rivalen zu bauen. Jedes Bauteil musste auf den Cent genau kalkuliert werden. Während der Konkurrent Amiga auf teure Custom-Sound-DMA setzte, wählte Shivji den spottbilligen Yamaha YM2149F und <strong>zweckentfremdete dessen zwei freie 8-Bit-I/O-Ports als System-Schnittstellen</strong>.</p>
                <p>Deshalb erledigt der Soundchip im Atari ST weit mehr als nur Pieptöne: Über <strong>Port A (Register 14)</strong> wählt er Diskettenlaufwerk 0/1 und Diskettenseite aus, sendet <code>RTS</code>/<code>DTR</code> an die serielle RS-232-Schnittstelle, löst den <code>/STROBE</code>-Impuls für den Drucker aus und bedient zudem einen frei nutzbaren Ausgang (GPO) – während <strong>Port B (Register 15)</strong> direkt alle acht Datenleitungen (<code>D0–D7</code>) des Centronics-Druckerports treibt. (Tastatur und Maus laufen separat über einen Hitachi-<code>HD6301V1</code>-Prozessor am <code>MC6850</code>-ACIA.) Schrieb eine unsaubere Demo-Routine versehentlich Müll in <code>R7</code> oder <code>R14</code>, blinkte sofort die Floppy-LED, oder das Diskettenlaufwerk reagierte nicht mehr. <!-- PRÜFEN: Port A Bit 6 (GPO) – „steuert den Monitor-Ausgang“ aus dem Original entfernt, da ich diese Belegung nicht bestätigen konnte. --></p>

                <h4>&gt; YM2149F VS. AY-3-8910: 32-STEP-ENVELOPE &amp; PIN 26 (/SEL)</h4>
                <p>Obwohl der YM2149F pinkompatibel zum AY-3-8910 von GI ist, steckt in Yamahas Silizium ein echtes Upgrade: Neben einem wählbaren internen Taktteiler an <strong>Pin 26 (<code>/SEL</code>)</strong> für bis zu 4 MHz Eingangstakt arbeitet Yamahas Hardware-Hüllkurvengenerator (HEG) mit vollen <strong>5 Bit (32 diskrete Stufen)</strong> bei doppelter Taktrate statt der groben 16 Stufen (4 Bit) des AY-Originals. Die drei Lautstärkeregister (<code>R8–R10</code>) bleiben zwar 4 Bit breit (0–15; in unserem digitalen Modell über <code>(Vol * 2) + 1</code> auf die 5-Bit-Kurve mit −1,5 dB/Stufe abgebildet) – schaltet man jedoch per Bit 4 auf die Hardware-Hüllkurve um, laufen alle 32 feinen Sub-Stufen butterweich durch.</p>

                <h3>[ CHIP-SPECS: SCENE-TRICKS &amp; WIE MAN RECHTECKEN SEELE EINHAUCHT ]</h3>
                <p>Der YM2149 kennt im Gegensatz zum SID weder Pulsweitenmodulation noch analoge Filter und im Gegensatz zu Paula keine PCM-Samples. Warum klingen Jochen Hippel, Big Alec oder Scavenger dann oft fast wie ein Synthesizer? Weil die ST-Demoszene dem Chip in Kombination mit den Timern des <strong>MC68901 MFP</strong> echte Physik-Hacks entlockte:</p>

                <h4>&gt; SYNC-BUZZER VS. SID-VOICE (MFP-TIMER-MAGIE)</h4>
                <ul>
                    <li><strong>Sync-Buzzer (5-Bit-HEG als 4. Oszillator):</strong> Statt der normalen 12-Bit-Tonperioden stellten Musiker die Hüllkurven-Periode (<code>R11/R12</code>, 16 Bit) auf hohe Audiofrequenzen und triggerten das Shape-Register (<code>R13</code>) über MFP-Interrupts im Takt der gewünschten Tonhöhe nach. So wurde die 32-stufige Lautstärke-Hüllkurve selbst zu einem knarzenden Sägezahn-/Dreieck-Oszillator – der charakteristische, brummende Buzzer-Bass. <!-- PRÜFEN: Die Zuschreibung als „Hippel-Buzzer-Bass“ im Original konnte ich nicht belegen und habe sie neutral formuliert. --></li>
                    <li><strong>SID-Voice (Software-PWM):</strong> Um die Pulsweitenmodulation des C64-SID nachzuahmen, die der YM2149 nicht kennt, schaltete ein MFP-Timer den Kanal oder dessen Lautstärke hunderte Male pro Frame hart ein und aus und formte so echte, variierende Rechteck-Tastverhältnisse. Da unsere Engine im 2.000.000-Hz-Lockstep rechnet, stehen diese Interrupt-Hacks absolut phasenstarr.</li>
                </ul>

                <h4>&gt; YM6 SPEC: WARUM DIGIDRUMS ÜBERHAUPT FUNKTIONIEREN (DAC INJECTION)</h4>
                <p>Deaktiviert man im Mixer-Register <code>R7</code> für einen Kanal gleichzeitig <strong>Ton und Noise</strong>, klemmt die Ausgangslogik des YM2149 nicht etwa auf 0, sondern auf einem <strong>konstanten logischen HIGH-Pegel („1“)</strong>. Weil die Ausgänge unipolar arbeiten (nur positive Spannungsschritte zwischen 0 und Pegel), wird so das Lautstärkeregister zum einfachen DAC: Jede Zahl, die ein MFP-Timer tausende Male pro Sekunde in das 4-Bit-Register (<code>R8–R10</code>) schreibt, schlägt unmittelbar als steuerbare Gleichspannung durch die logarithmische 32-Step-Tabelle durch. Unser <em>Exact-Core</em> mischt Digidrums deshalb nicht einfach linear dazu, sondern injiziert die 4-Bit-PCM-Samples virtuell genau in dieses Register – das verleiht ihnen den unverwechselbaren, rauen Atari-Crunch. (Erst 1989 bekam der <strong>Atari STE</strong> einen separaten 8-Bit-Stereo-DMA-Soundchip samt LMC1992-Klang- und Lautstärkeregler.)</p>

                <h4>&gt; PASSIVE 1-k&Omega;-SUMMIERUNG &amp; KAISER-SINC-RESAMPLING</h4>
                <p>Die drei unipolaren Ausgänge (Pins 4, 3 und 38) werden auf dem ST-Mainboard über drei simple <code>1 k&Omega;</code>-Widerstände (<code>R43, R44, R45</code>) passiv zu einem Mono-Signal summiert. Da perfekte Rechteckstufen theoretisch unendlich viele Obertöne bis weit über 2 MHz erzeugen, dezimiert unser Core über zwei kaskadierte 256-Phasen-Kaiser-Windowed-Sinc-Polyphase-Stufen (20-kHz-Passband, 96 dB Zieldämpfung), gefolgt von einem linearen Ausgabemodell mit 15,9-kHz-Tiefpass und 25-Hz-Hochpass.</p>
            </article>
        </div>
    `
};
