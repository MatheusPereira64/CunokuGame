"""
Músicas originais do Cunoku, compostas nota por nota e tocadas por instrumentos sintetizados aqui.
Nenhum trecho, amostra ou arquivo de terceiros é usado.

Uso (Python 3 com numpy):  python script/music/compose.py <pasta de saída>
Gera um .wav por faixa. O fim emenda no começo: caudas e eco dão a volta no arquivo.
"""
import sys
import wave
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

SR = 44100
NAMES = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def hz(note: str) -> float:
    """'Bb4', 'F#5' -> frequência."""
    semitone = NAMES[note[0]] + note.count("#") - note[1:].count("b")
    return 440.0 * 2 ** ((semitone + 12 * (int(note[-1]) + 1) - 69) / 12)


# ---------- instrumentos ----------

def fade(x, attack=0.003, release=0.02):
    a, r = int(attack * SR), int(release * SR)
    x[:a] *= np.linspace(0, 1, a)
    x[-r:] *= np.linspace(1, 0, r)
    return x


def lowpass(x, cutoff, order=2):
    """Filtro sem fase por FFT: suficiente para sons curtos."""
    n = len(x) * 2
    f = np.fft.rfftfreq(n, 1 / SR)
    return np.fft.irfft(np.fft.rfft(x, n) / (1 + (f / cutoff) ** (2 * order)), n)[: len(x)]


def pluck(freq, seconds, rng, bright=1.0, decay=1.0, bend=0.0):
    """Corda dedilhada (koto e shamisen): cada harmônico morre no seu tempo, os agudos antes."""
    t = np.arange(int(seconds * SR)) / SR
    pitch = freq * (1 + bend * np.exp(-t * 28))
    phase = 2 * np.pi * np.cumsum(pitch) / SR
    out = np.zeros_like(t)
    for k in range(1, 25):
        if freq * k > 11000:
            break
        amp = abs(np.sin(np.pi * k * 0.13)) / k ** (1.55 - 0.45 * bright)
        stretch = k * np.sqrt(1 + 0.00012 * k * k)
        out += amp * np.sin(phase * stretch + rng.uniform(0, 0.4)) * np.exp(-t * (1.5 + 0.75 * k) / decay)
    pick = lowpass(rng.standard_normal(int(0.02 * SR)), 3800) * np.exp(-np.arange(int(0.02 * SR)) / (0.004 * SR))
    out[: len(pick)] += 0.35 * bright * pick
    return fade(out, 0.0015, 0.05)


def flute(freq, seconds, rng, breath=0.05):
    """Flauta de bambu: ataque que sobe até a nota, vibrato que entra depois e sopro."""
    t = np.arange(int((seconds + 0.18) * SR)) / SR
    vibrato = 0.0055 * np.clip((t - 0.35) / 0.5, 0, 1) * np.sin(2 * np.pi * 5.1 * t)
    phase = 2 * np.pi * np.cumsum(freq * (1 - 0.03 * np.exp(-t * 22) + vibrato)) / SR
    tone = np.sin(phase) + 0.28 * np.sin(2 * phase) + 0.10 * np.sin(3 * phase) + 0.03 * np.sin(4 * phase)
    noise = rng.standard_normal(len(t))
    air = lowpass(noise, freq * 2.2) - lowpass(noise, freq * 0.8)
    env = np.minimum(1, t / 0.07) * np.minimum(1, np.clip(seconds + 0.18 - t, 0, None) / 0.18)
    return (tone + breath * 6 * air) * env * (0.86 + 0.14 * np.exp(-t * 3))


def pad(freqs, seconds, rng):
    t = np.arange(int((seconds + 1.2) * SR)) / SR
    out = np.zeros_like(t)
    for f in freqs:
        for detune in (-0.0016, 0.0013):
            start = rng.uniform(0, 2 * np.pi)
            for k in range(1, 7):
                out += np.sin(2 * np.pi * f * (1 + detune) * k * t + start * k) / k ** 2.1
    env = np.minimum(1, t / 0.9) * np.minimum(1, (seconds + 1.2 - t) / 1.2)
    return out * env / len(freqs)


def bass(freq, seconds, rng):
    t = np.arange(int((seconds + 0.12) * SR)) / SR
    x = np.sin(2 * np.pi * freq * t) + 0.42 * np.sin(4 * np.pi * freq * t) * np.exp(-t * 3) + 0.2 * np.sin(6 * np.pi * freq * t) * np.exp(-t * 6)
    return fade(x * np.exp(-t * 1.1), 0.006, 0.1)


def taiko(rng, low=62.0, seconds=0.9, snap=0.5):
    t = np.arange(int(seconds * SR)) / SR
    phase = 2 * np.pi * np.cumsum(low * (1 + 1.1 * np.exp(-t * 32))) / SR
    skin = lowpass(rng.standard_normal(len(t)), 900) * np.exp(-t * 38)
    return fade(np.sin(phase) * np.exp(-t * 5.2) + 0.3 * np.sin(phase * 1.59) * np.exp(-t * 11) + snap * 2.2 * skin, 0.001, 0.05)


def wood(rng, freq=880.0):
    t = np.arange(int(0.16 * SR)) / SR
    return fade((np.sin(2 * np.pi * freq * t) + 0.5 * np.sin(2 * np.pi * freq * 2.71 * t)) * np.exp(-t * 48), 0.0008, 0.02)


def shaker(rng):
    n = int(0.09 * SR)
    x = rng.standard_normal(n)
    return fade((x - lowpass(x, 5200)) * np.exp(-np.arange(n) / (0.022 * SR)), 0.006, 0.02)


def bell(freq, rng):
    t = np.arange(int(2.6 * SR)) / SR
    parts = ((1, 1, 1.4), (2.76, 0.42, 2.6), (5.4, 0.18, 4.6))
    return fade(sum(a * np.sin(2 * np.pi * freq * m * t) * np.exp(-t * d) for m, a, d in parts), 0.002, 0.1)


# ---------- mesa de som ----------

class Song:
    def __init__(self, bpm, bars, seed):
        self.beat = 60 / bpm
        self.n = int(round(bars * 4 * self.beat * SR))
        self.dry = np.zeros((2, self.n))
        self.wet = np.zeros((2, self.n))
        self.rng = np.random.default_rng(seed)

    def add(self, sound, bar, beat, gain, pan=0.0, reverb=0.25, human=0.006):
        """bar e beat contam do zero. O que passa do fim volta para o começo, e a faixa emenda."""
        jitter = self.rng.uniform(-human, human)
        start = int((bar * 4 + beat) * self.beat * SR + jitter * SR)
        idx = (start + np.arange(len(sound))) % self.n
        gain *= self.rng.uniform(0.93, 1.04)
        angle = (pan + 1) * np.pi / 4
        for ch, side in enumerate((np.cos(angle), np.sin(angle))):
            np.add.at(self.dry[ch], idx, sound * gain * side)
            np.add.at(self.wet[ch], idx, sound * gain * side * reverb)

    def render(self, room=2.2, damp=3600):
        out = np.zeros_like(self.dry)
        t = np.arange(int(room * SR)) / SR
        for ch in range(2):
            tail = lowpass(self.rng.standard_normal(len(t)), damp, 1) * np.exp(-t * 6.9 / room)
            tail[: int(0.018 * SR)] = 0
            tail /= np.sqrt(np.sum(tail**2))
            # Convolução circular: o eco do último compasso já soa no primeiro
            out[ch] = self.dry[ch] + np.fft.irfft(np.fft.rfft(self.wet[ch]) * np.fft.rfft(tail, self.n), self.n)
        # Equalização: tira o que está abaixo do audível, segura o grave e abre os agudos
        f = np.fft.rfftfreq(self.n, 1 / SR)
        eq = (f > 28) * (1 - 0.22 / (1 + (f / 140) ** 4)) * (1 + 1.1 * (f / 2300) ** 2 / (1 + (f / 2300) ** 2))
        out = np.array([np.fft.irfft(np.fft.rfft(c) * eq, self.n) for c in out])
        # Volume médio perto do das outras músicas; os picos são arredondados, sem estourar
        out *= 0.225 / np.sqrt(np.mean(out**2))
        return np.tanh(out / 0.95) * 0.93


def play(song, start_bar, bars, sound):
    """bars: um compasso por item, cada um com (tempo, nota, duração em tempos)."""
    for i, bar in enumerate(bars):
        for beat, note, length in bar:
            sound(start_bar + i, beat, note, length)


# ---------- faixa 1: calma ----------

def brisa_de_bambu():
    """88 bpm, ré menor com escala hirajoshi. Koto, flauta, percussão leve."""
    s = Song(88, 48, 9)
    rng = s.rng
    dm, bb, fa, asus = ["D3", "A3", "D4", "E4", "F4"], ["Bb2", "F3", "A3", "D4", "F4"], ["F3", "C4", "F4", "G4", "A4"], ["A2", "E3", "A3", "D4", "E4"]
    gm, am, do = ["G2", "D3", "Bb3", "D4", "F4"], ["A2", "E3", "G3", "C4", "E4"], ["C3", "G3", "C4", "D4", "E4"]
    A = [
        [(0, "A4", 1), (1, "D5", .5), (1.5, "E5", .5), (2, "F5", 1.5), (3.5, "E5", .5)],
        [(0, "D5", 2.5), (2.5, "A4", .5), (3, "Bb4", 1)],
        [(0, "A4", 1), (1, "C5", .5), (1.5, "D5", .5), (2, "F5", 1), (3, "A5", 1)],
        [(0, "E5", 3), (3.5, "D5", .5)],
        [(0, "F5", 1), (1, "E5", .5), (1.5, "D5", .5), (2, "A5", 1.5), (3.5, "Bb5", .5)],
        [(0, "A5", 1.5), (1.5, "F5", .5), (2, "D5", 2)],
        [(0, "E5", .5), (.5, "F5", .5), (1, "E5", 1), (2, "C5", 1), (3, "A4", 1)],
        [(0, "D5", 4)],
    ]
    A_chords = [dm, bb, fa, asus, dm, bb, am, dm]
    B = [
        [(0, "D5", 3), (3, "F5", 1)], [(0, "D5", 2.5), (2.5, "C5", .5), (3, "Bb4", 1)],
        [(0, "A4", 2), (2, "C5", 1), (3, "F5", 1)], [(0, "E5", 3.4)],
        [(0, "G5", 2), (2, "F5", 1), (3, "D5", 1)], [(0, "E5", 2), (2, "C5", 1), (3, "A4", 1)],
        [(0, "D5", 2), (2, "F5", 1), (3, "A5", 1)], [(0, "G5", 1), (1, "E5", 2.6)],
    ]
    B_chords = [gm, bb, fa, dm, gm, am, bb, asus]
    # Pergunta do koto, resposta do sino
    C = [
        [(0, "F5", .5), (.5, "D5", .5), (1, "Bb4", 1)], [(0, "E5", .5), (.5, "C5", .5), (1, "G4", 1)],
        [(0, "F5", .5), (.5, "E5", .5), (1, "D5", 1), (2.5, "A4", .5), (3, "D5", 1)], [(0, "A4", 2)],
        [(0, "D5", .5), (.5, "F5", .5), (1, "A5", 1)], [(0, "G5", .5), (.5, "E5", .5), (1, "C5", 1)],
        [(0, "E5", 1), (1, "D5", 1), (2, "A4", 2)], [(0, "E4", 1), (1, "A4", 1), (2, "D5", 1), (3, "E5", 1)],
    ]
    C_answer = ["D6", "E6", "A5", "F6", "D6", "C6", "E6", "A5"]
    C_chords = [bb, do, dm, dm, bb, do, asus, asus]

    koto = lambda g, pan=-0.12: lambda b, bt, n, ln: s.add(pluck(hz(n), max(1.6, ln * s.beat + .9), rng, .8, 1.35, .006), b, bt, g, pan, .4)
    fl = lambda g: lambda b, bt, n, ln: s.add(flute(hz(n), ln * s.beat * .97, rng), b, bt, g, .18, .6)

    chords = [dm, bb, dm, asus] + A_chords + A_chords + B_chords + C_chords + A_chords + [bb, am, dm, asus]
    for bar, ch in enumerate(chords):
        quiet = bar < 4 or 28 <= bar < 36 or bar >= 44
        s.add(pad([hz(n) for n in ch[1:]], 4 * s.beat, rng), bar, 0, .11, 0, .5, 0)
        s.add(bass(hz(ch[0]) / (2 if hz(ch[0]) > 100 else 1), 2.3 * s.beat, rng), bar, 0, .34, 0, .05)
        if not quiet:
            s.add(bass(hz(ch[0]) / (2 if hz(ch[0]) > 100 else 1), 1.2 * s.beat, rng), bar, 2.5, .24, 0, .05)
        # Dedilhado em colcheias, com o desenho mudando a cada compasso
        shape = [0, 1, 2, 3, 4, 3, 2, 1] if bar % 2 == 0 else [0, 2, 1, 3, 2, 4, 3, 2]
        for i, k in enumerate(shape):
            if quiet and i in (3, 7):
                continue
            s.add(pluck(hz(ch[k]), 1.7, rng, .35, 1.2), bar, i / 2, .15 if i % 4 else .2, .38 if i % 2 else -.42, .35)
        if not quiet:
            s.add(taiko(rng, 58, 1.0, .25), bar, 0, .3, 0, .3)
            s.add(taiko(rng, 74, .7, .3), bar, 2.5, .15, -.2, .3)
            s.add(wood(rng, 760), bar, 1, .05, .45, .5)
            s.add(wood(rng, 910), bar, 3, .06, .45, .5)
            for i in range(8):
                s.add(shaker(rng), bar, i / 2, .035 if i % 2 else .018, -.5, .2)

    play(s, 4, A, koto(.5))
    play(s, 12, A, koto(.46))
    # Na repetição, a flauta sustenta notas longas por baixo do tema
    for i, n in enumerate(["F4", "D4", "C5", "A4", "A4", "F4", "G4", "F4"]):
        s.add(flute(hz(n), 3.5 * s.beat, rng), 12 + i, 0, .1, .3, .6)
    play(s, 20, B, fl(.24))
    play(s, 28, C, koto(.44))
    for i, n in enumerate(C_answer):
        s.add(bell(hz(n), rng), 28 + i, 2.5, .075, .4, .8)
    play(s, 36, A, koto(.44))
    play(s, 36, A, fl(.13))
    for i, (b, n) in enumerate([(0, "D6"), (1, "A5"), (2, "F5"), (3, "E5")]):
        s.add(bell(hz(n), rng), 44 + b, 0, .08, .3, .8)
        s.add(bell(hz(n), rng), b, 2, .06, -.3, .8)
    return s.render(2.6, 3300)


# ---------- faixa 2: animada ----------

def festival_das_lanternas():
    """116 bpm, mi menor pentatônica. Shamisen, flauta, tambores de festival."""
    s = Song(116, 64, 21)
    rng = s.rng
    em, do, re, am, sol, si = ["E2", "E3", "G3", "B3", "E4"], ["C3", "E3", "G3", "C4", "E4"], ["D3", "F#3", "A3", "D4", "F#4"], ["A2", "E3", "A3", "C4", "E4"], ["G2", "D3", "G3", "B3", "D4"], ["B2", "F#3", "A3", "B3", "E4"]
    A = [
        [(0, "E5", .5), (.5, "G5", .5), (1, "A5", .5), (1.5, "B5", 1), (2.5, "A5", .5), (3, "G5", .5), (3.5, "E5", .5)],
        [(0, "G5", 1), (1, "E5", .5), (1.5, "D5", .5), (2, "E5", 1.5), (3.5, "D5", .5)],
        [(0, "A5", .5), (.5, "A5", .5), (1, "B5", .5), (1.5, "A5", 1), (2.5, "F#5", .5), (3, "D5", .5), (3.5, "F#5", .5)],
        [(0, "E5", 1.5), (1.5, "B4", .5), (2, "D5", .5), (2.5, "E5", 1.5)],
        [(0, "E5", .5), (.5, "G5", .5), (1, "A5", .5), (1.5, "B5", 1), (2.5, "D6", .5), (3, "B5", 1)],
        [(0, "G5", 1), (1, "A5", .5), (1.5, "G5", .5), (2, "E5", 1), (3, "G5", 1)],
        [(0, "A5", .5), (.5, "G5", .5), (1, "F#5", .5), (1.5, "E5", .5), (2, "D5", 1), (3, "F#5", .5), (3.5, "D5", .5)],
        [(0, "E5", 2), (2.5, "E5", .25), (2.75, "E5", .25), (3, "E5", 1)],
    ]
    A_chords = [em, do, re, em, em, do, re, em]
    B = [
        [(0, "A5", 2), (2, "C6", 1), (3, "B5", 1)], [(0, "G5", 2.8), (3, "E5", 1)],
        [(0, "D5", 1), (1, "G5", 1), (2, "B5", 2)], [(0, "A5", 3.4)],
        [(0, "A5", 1.5), (1.5, "B5", .5), (2, "C6", 1), (3, "E6", 1)], [(0, "G5", 1), (1, "C6", 1), (2, "B5", 1), (3, "G5", 1)],
        [(0, "F#5", 2), (2, "A5", 1), (3, "B5", 1)], [(0, "B5", 3.4)],
    ]
    B_chords = [am, do, sol, re, am, do, si, si]
    riff = [
        [(0, "E4", .5), (.75, "E4", .25), (1, "G4", .5), (1.5, "A4", .5), (2, "B4", .5), (2.75, "A4", .25), (3, "G4", .5), (3.5, "D4", .5)],
        [(0, "E4", .5), (.75, "E4", .25), (1, "G4", .5), (1.5, "E4", .5), (2, "D4", .5), (2.75, "D4", .25), (3, "B3", .5), (3.5, "D4", .5)],
    ]
    sham = lambda g, pan=0.1: lambda b, bt, n, ln: s.add(pluck(hz(n), max(.7, ln * s.beat + .35), rng, 1.15, .75, .011), b, bt, g, pan, .22, .004)
    fl = lambda g: lambda b, bt, n, ln: s.add(flute(hz(n), ln * s.beat * .95, rng, .04), b, bt, g, -.2, .45)

    parts = ["intro"] * 4 + ["A"] * 8 + ["A2"] * 8 + ["B"] * 8 + ["break"] * 8 + ["A"] * 8 + ["B"] * 8 + ["A2"] * 8 + ["out"] * 4
    chords = [em] * 4 + A_chords * 2 + B_chords + [em] * 8 + A_chords + B_chords + A_chords + [em, do, re, em]
    for bar, (part, ch) in enumerate(zip(parts, chords)):
        drums_only = part == "break" and bar < 32
        # Tambores: don, doko, don, com virada no fim de cada oito compassos
        for bt, g in ((0, .5), (1.5, .3), (2, .42), (3, .24), (3.5, .28)):
            s.add(taiko(rng, 60, .8, .45), bar, bt, g, 0, .2, .003)
        for bt in (.75, 1.25, 2.75):
            s.add(taiko(rng, 118, .32, .7), bar, bt, .13, .35, .2, .004)
        if bar % 8 == 3 or (part == "break" and bar % 2):
            for i in range(6):
                s.add(taiko(rng, 96 + 9 * i, .35, .7), bar, 2.5 + i / 4, .13 + .03 * i, -.4 + .15 * i, .2, .003)
        for i in range(8):
            s.add(wood(rng, 1180 if i % 2 else 940), bar, i / 2, .05 if i % 2 else .03, .5, .25, .003)
            s.add(shaker(rng), bar, i / 2 + .25, .03, -.55, .15, .003)
        if drums_only:
            continue
        root = hz(ch[0]) / (2 if hz(ch[0]) > 105 else 1)
        for bt, g, up in ((0, .36, 1), (.75, .2, 1), (1.5, .3, 1), (2, .28, 1), (2.75, .2, 2), (3.5, .25, 1)):
            s.add(bass(root * up, .5 * s.beat, rng), bar, bt, g, 0, .03, .003)
        if part not in ("intro", "break"):
            s.add(pad([hz(n) for n in ch[1:]], 4 * s.beat, rng), bar, 0, .1, 0, .4, 0)
            for bt in (.5, 1.5, 2.5, 3.5):
                for k, n in enumerate(ch[2:]):
                    s.add(pluck(hz(n), .5, rng, .5, .5), bar, bt + k * .02, .085, -.45, .25, .003)

    for bar, part in enumerate(parts):
        if part in ("intro", "out", "break") and not (part == "break" and bar < 32):
            play(s, bar, [riff[bar % 2]], sham(.34))
        elif part == "B":
            play(s, bar, [riff[bar % 2]] if chords[bar] is em else [[(b, n, .5) for b, n in zip((0, .5, 1, 1.5, 2, 2.5, 3, 3.5), [chords[bar][k] for k in (2, 3, 4, 3, 2, 3, 4, 3)])]], sham(.13, .4))
    for start in (4, 12, 36, 52):
        play(s, start, A, sham(.48))
    for start in (12, 52):
        play(s, start, A, fl(.15))
    for start in (20, 44):
        play(s, start, B, fl(.24))
    for bar in (4, 12, 20, 36, 44, 52):
        s.add(bell(hz("E6"), rng), bar, 0, .06, .3, .6)
    return s.render(1.5, 4200)


TRACKS = {"match-brisa-de-bambu": brisa_de_bambu, "match-festival-das-lanternas": festival_das_lanternas}


def save(job):
    name, folder = job
    audio = TRACKS[name]()
    path = Path(folder) / f"{name}.wav"
    with wave.open(str(path), "wb") as f:
        f.setnchannels(2)
        f.setsampwidth(2)
        f.setframerate(SR)
        f.writeframes((np.clip(audio.T, -1, 1) * 32767).astype("<i2").tobytes())
    peak, rms = np.abs(audio).max(), np.sqrt(np.mean(audio**2))
    return f"{name}: {audio.shape[1] / SR:.1f}s pico {peak:.2f} rms {20 * np.log10(rms):.1f} dB"


if __name__ == "__main__":
    folder = sys.argv[1]
    Path(folder).mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(2) as pool:
        for line in pool.map(save, [(name, folder) for name in TRACKS]):
            print(line)
