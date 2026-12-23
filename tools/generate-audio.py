#!/usr/bin/env python3
"""Generate Quiz-Time's synthesized sound-effect assets.

The background music is a licensed external recording rather than a generated asset.
"""

from pathlib import Path
import wave

import numpy as np

SAMPLE_RATE = 44100
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'audio'


def midi(note):
    return 440.0 * (2 ** ((note - 69) / 12))


def adsr(length, attack, decay, sustain, release, sample_rate=SAMPLE_RATE):
    env = np.zeros(length)
    a = max(1, int(attack * sample_rate))
    d = max(1, int(decay * sample_rate))
    r = max(1, int(release * sample_rate))
    a = min(a, length)
    d = min(d, max(0, length - a))
    r = min(r, length)
    sustain_end = max(a + d, length - r)
    env[:a] = np.linspace(0, 1, a, endpoint=False)
    if d:
        env[a:a + d] = np.linspace(1, sustain, d, endpoint=False)
    if sustain_end > a + d:
        env[a + d:sustain_end] = sustain
    if length - sustain_end > 0:
        env[sustain_end:] = np.linspace(sustain, 0, length - sustain_end, endpoint=False)
    return env


def waveform(freq, duration, kind='sine', detune=0.0):
    t = np.arange(int(duration * SAMPLE_RATE)) / SAMPLE_RATE
    phase = (freq * t) % 1.0
    if kind == 'sine':
        wave_data = np.sin(2 * np.pi * freq * t)
    elif kind == 'triangle':
        wave_data = 2 * np.abs(2 * phase - 1) - 1
    elif kind == 'square':
        wave_data = np.sign(np.sin(2 * np.pi * freq * t))
    elif kind == 'saw':
        wave_data = 2 * phase - 1
    elif kind == 'epiano':
        wave_data = (
            np.sin(2 * np.pi * freq * t)
            + 0.42 * np.sin(2 * np.pi * freq * 2 * t)
            + 0.14 * np.sin(2 * np.pi * freq * 3 * t)
        ) * np.exp(-t * 1.8)
    elif kind == 'brass':
        slow = np.minimum(1.0, t * 18)
        wave_data = ((2 * phase - 1) + 0.45 * np.sin(2 * np.pi * freq * (1.005 + detune) * t)) * slow
    else:
        raise ValueError(kind)
    return wave_data


def lowpass(data, alpha):
    result = np.empty_like(data)
    result[0] = data[0]
    for index in range(1, len(data)):
        result[index] = result[index - 1] + alpha * (data[index] - result[index - 1])
    return result


def highpass_noise(duration, brightness=0.75):
    noise = np.random.default_rng(7).standard_normal(int(duration * SAMPLE_RATE))
    return np.diff(noise, prepend=noise[0]) * brightness


def add(dst, src, start, volume=1.0):
    offset = int(start * SAMPLE_RATE)
    end = min(len(dst), offset + len(src))
    if end > offset:
        dst[offset:end] += src[:end - offset] * volume


def add_tone(dst, freq, start, duration, kind='sine', volume=0.3, attack=0.01, release=0.05):
    data = waveform(freq, duration, kind)
    env = adsr(len(data), attack, 0.04, 0.75, release)
    add(dst, data * env, start, volume)


def add_kick(dst, start, volume=0.55):
    duration = 0.16
    t = np.arange(int(duration * SAMPLE_RATE)) / SAMPLE_RATE
    freq = 130 * np.exp(-t * 25) + 42
    phase = np.cumsum(freq) / SAMPLE_RATE
    data = np.sin(2 * np.pi * phase) * np.exp(-t * 22)
    click = highpass_noise(0.018) * np.exp(-t[:len(highpass_noise(0.018))] * 260)
    data[:len(click)] += click * 0.25
    add(dst, data, start, volume)


def add_snare(dst, start, volume=0.28):
    duration = 0.14
    t = np.arange(int(duration * SAMPLE_RATE)) / SAMPLE_RATE
    noise = highpass_noise(duration) * np.exp(-t * 34)
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 42)
    add(dst, noise + body * 0.38, start, volume)


def add_hat(dst, start, volume=0.09, open_hat=False):
    duration = 0.11 if open_hat else 0.035
    t = np.arange(int(duration * SAMPLE_RATE)) / SAMPLE_RATE
    noise = highpass_noise(duration) * np.exp(-t * (24 if open_hat else 90))
    add(dst, noise, start, volume)


def add_cymbal(dst, start, duration=0.6, volume=0.18):
    t = np.arange(int(duration * SAMPLE_RATE)) / SAMPLE_RATE
    noise = highpass_noise(duration) * np.exp(-t * 5.5)
    add(dst, noise, start, volume)


def add_bass(dst, freq, start, duration, volume=0.26):
    data = waveform(freq, duration, 'triangle') + 0.35 * waveform(freq / 2, duration, 'sine')
    env = adsr(len(data), 0.006, 0.03, 0.7, 0.04)
    add(dst, lowpass(data * env, 0.32), start, volume)


def add_chord(dst, notes, start, duration, volume=0.11):
    for index, note in enumerate(notes):
        detune = (index - 1) * 0.002
        data = waveform(midi(note) * (1 + detune), duration, 'epiano')
        env = adsr(len(data), 0.018, 0.18, 0.45, 0.22)
        add(dst, data * env, start, volume / max(1, len(notes) * 0.55))


def add_lead(dst, note, start, duration, volume=0.16):
    data = waveform(midi(note), duration, 'brass')
    data = lowpass(data, 0.18)
    env = adsr(len(data), 0.025, 0.08, 0.65, 0.07)
    add(dst, data * env, start, volume)


def add_sparkle(dst, note, start, duration=0.28, volume=0.1):
    for harmonic, gain in [(1, 1), (2, 0.35), (3, 0.14)]:
        data = waveform(midi(note) * harmonic, duration, 'sine')
        env = adsr(len(data), 0.004, 0.04, 0.25, 0.18)
        add(dst, data * env, start, volume * gain)


def add_noise_hit(dst, start, duration=0.18, volume=0.2):
    t = np.arange(int(duration * SAMPLE_RATE)) / SAMPLE_RATE
    noise = highpass_noise(duration) * np.exp(-t * 18)
    add(dst, noise, start, volume)


def add_riser(dst, start, duration=0.55, volume=0.11):
    t = np.arange(int(duration * SAMPLE_RATE)) / SAMPLE_RATE
    freq = 220 * (2 ** (t / max(duration, 0.01) * 2.2))
    phase = np.cumsum(freq) / SAMPLE_RATE
    tone = np.sin(2 * np.pi * phase) * np.linspace(0.15, 1, len(t)) * np.exp(-t * 0.55)
    noise = highpass_noise(duration) * np.linspace(0.05, 0.8, len(t)) * np.exp(-t * 2.4)
    add(dst, tone + noise * 0.22, start, volume)


def polish(data, peak=0.84):
    data = data.copy()
    for delay, gain in [(0.071, 0.16), (0.137, 0.1), (0.241, 0.06)]:
        offset = int(delay * SAMPLE_RATE)
        if offset < len(data):
            data[offset:] += data[:-offset] * gain
    max_value = np.max(np.abs(data)) or 1
    return (data / max_value * peak).astype(np.float32)


def write_wav(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    pcm = np.clip(data, -1, 1)
    pcm = (pcm * 32767).astype('<i2')
    with wave.open(str(OUT / name), 'wb') as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(SAMPLE_RATE)
        handle.writeframes(pcm.tobytes())
    print(f'wrote {name}: {len(data) / SAMPLE_RATE:.2f}s')


def music_loop():
    bpm = 120
    beat = 60 / bpm
    bars = 8
    loop_seconds = bars * 4 * beat
    wrap = 0.35
    raw = np.zeros(int((loop_seconds + wrap) * SAMPLE_RATE), dtype=np.float32)
    chord_progression = [
        [60, 64, 67], [60, 64, 67], [65, 69, 72], [65, 69, 72],
        [67, 71, 74], [67, 71, 74], [65, 69, 72], [67, 71, 74],
    ]
    roots = [36, 36, 41, 41, 43, 43, 41, 43]

    for bar in range(bars):
        bar_start = bar * 4 * beat
        root = roots[bar]
        for beat_index in range(4):
            time = bar_start + beat_index * beat
            if beat_index in (0, 2):
                add_kick(raw, time, 0.5)
            else:
                add_snare(raw, time, 0.24)
            for eighth in range(2):
                add_hat(raw, time + eighth * beat / 2, 0.07, open_hat=eighth == 1 and beat_index == 3)
            bass_notes = [root, root + (12 if beat_index in (1, 3) else 0)]
            for eighth, bass_note in enumerate(bass_notes):
                add_bass(raw, midi(bass_note), time + eighth * beat / 2, beat * 0.42, 0.24)
        add_chord(raw, chord_progression[bar], bar_start, beat * 1.25, 0.13)
        add_chord(raw, chord_progression[bar], bar_start + beat * 1.5, beat * 0.55, 0.09)
        add_chord(raw, chord_progression[bar], bar_start + beat * 2.5, beat * 0.55, 0.08)

    melody = [
        (0, 72, 0.42), (2, 76, 0.2), (3, 79, 0.2), (4, 81, 0.42), (6, 79, 0.2),
        (8, 76, 0.42), (10, 74, 0.2), (11, 72, 0.2), (12, 74, 0.42), (14, 76, 0.2),
        (16, 77, 0.42), (18, 81, 0.2), (19, 79, 0.2), (20, 77, 0.42), (22, 76, 0.2),
        (24, 79, 0.42), (26, 81, 0.2), (27, 83, 0.2), (28, 84, 0.5),
        (32, 79, 0.42), (34, 81, 0.2), (35, 83, 0.2), (36, 84, 0.42), (38, 83, 0.2),
        (40, 81, 0.42), (42, 79, 0.2), (43, 76, 0.2), (44, 77, 0.5),
        (48, 81, 0.35), (50, 79, 0.18), (51, 77, 0.18), (52, 76, 0.42),
        (56, 79, 0.25), (58, 81, 0.18), (59, 83, 0.18), (60, 84, 0.55),
    ]
    for step, note, duration in melody:
        add_lead(raw, note, step * beat / 2, duration, 0.13)

    for bar in range(2, bars, 2):
        add_cymbal(raw, bar * 4 * beat, 0.42, 0.07)

    loop_samples = int(loop_seconds * SAMPLE_RATE)
    tail = raw[loop_samples:]
    raw[:len(tail)] += tail
    loop = raw[:loop_samples]
    return polish(loop, 0.78)


def effect_start():
    data = np.zeros(int(1.25 * SAMPLE_RATE), dtype=np.float32)
    add_kick(data, 0, 0.55)
    add_cymbal(data, 0, 0.55, 0.12)
    for index, note in enumerate([60, 64, 67, 72]):
        add_lead(data, note, 0.06 + index * 0.09, 0.36, 0.2)
    add_chord(data, [60, 64, 67, 72], 0.34, 0.75, 0.2)
    return polish(data)


def effect_question():
    data = np.zeros(int(0.7 * SAMPLE_RATE), dtype=np.float32)
    add_sparkle(data, 74, 0, 0.18, 0.22)
    add_sparkle(data, 81, 0.15, 0.34, 0.24)
    add_hat(data, 0.13, 0.07, True)
    return polish(data)


def effect_tick():
    data = np.zeros(int(0.09 * SAMPLE_RATE), dtype=np.float32)
    add_tone(data, 1120, 0, 0.045, 'square', 0.32, 0.002, 0.025)
    add_tone(data, 1680, 0, 0.025, 'sine', 0.12, 0.002, 0.018)
    return polish(data, 0.72)


def effect_timeup():
    data = np.zeros(int(0.85 * SAMPLE_RATE), dtype=np.float32)
    for freq, start, duration in [(196, 0, 0.28), (147, 0.22, 0.45)]:
        tone_data = waveform(freq, duration, 'saw')
        tone_data = lowpass(tone_data, 0.24)
        env = adsr(len(tone_data), 0.012, 0.04, 0.72, 0.09)
        add(data, tone_data * env, start, 0.34)
    add_kick(data, 0.62, 0.38)
    return polish(data)


def effect_reveal():
    data = np.zeros(int(1.35 * SAMPLE_RATE), dtype=np.float32)
    add_riser(data, 0.02, 0.62, 0.12)
    for index in range(14):
        add_snare(data, 0.05 + index * 0.041, 0.045 + index * 0.004)
    add_kick(data, 0.68, 0.54)
    add_cymbal(data, 0.68, 0.56, 0.22)
    add_chord(data, [60, 64, 67, 72], 0.69, 0.54, 0.23)
    add_sparkle(data, 88, 0.78, 0.36, 0.13)
    return polish(data)


def effect_correct():
    data = np.zeros(int(1.0 * SAMPLE_RATE), dtype=np.float32)
    add_kick(data, 0.01, 0.24)
    for index, note in enumerate([72, 76, 79, 84, 88]):
        add_sparkle(data, note, index * 0.065, 0.3, 0.18)
    add_chord(data, [72, 76, 79, 84], 0.25, 0.52, 0.13)
    add_cymbal(data, 0.25, 0.34, 0.055)
    return polish(data)


def effect_wrong():
    data = np.zeros(int(0.95 * SAMPLE_RATE), dtype=np.float32)
    add_noise_hit(data, 0, 0.12, 0.08)
    for note, start, duration in [(64, 0.02, 0.22), (59, 0.21, 0.34), (54, 0.49, 0.3)]:
        tone_data = waveform(midi(note), duration, 'brass')
        tone_data = lowpass(tone_data, 0.18)
        env = adsr(len(tone_data), 0.018, 0.04, 0.65, 0.08)
        add(data, tone_data * env, start, 0.22)
    add_kick(data, 0.49, 0.22)
    return polish(data)


def effect_finish():
    data = np.zeros(int(2.35 * SAMPLE_RATE), dtype=np.float32)
    add_kick(data, 0, 0.55)
    add_cymbal(data, 0, 0.7, 0.18)
    sequence = [(60, 0, 0.24), (64, 0.14, 0.24), (67, 0.28, 0.24), (72, 0.42, 0.48), (76, 0.76, 0.72)]
    for note, start, duration in sequence:
        add_lead(data, note, start, duration, 0.21)
    add_chord(data, [60, 64, 67, 72, 76], 0.76, 1.12, 0.23)
    for index, note in enumerate([84, 83, 84, 88]):
        add_sparkle(data, note, 0.88 + index * 0.16, 0.25, 0.09)
    for index in range(4):
        add_kick(data, 1.0 + index * 0.22, 0.22)
    add_cymbal(data, 1.25, 0.9, 0.17)
    return polish(data)


def effect_submit():
    data = np.zeros(int(0.35 * SAMPLE_RATE), dtype=np.float32)
    add_sparkle(data, 78, 0, 0.13, 0.18)
    add_sparkle(data, 86, 0.065, 0.19, 0.17)
    return polish(data)


def effect_select():
    data = np.zeros(int(0.32 * SAMPLE_RATE), dtype=np.float32)
    add_sparkle(data, 76, 0, 0.12, 0.17)
    add_sparkle(data, 83, 0.06, 0.17, 0.16)
    return polish(data)


def effect_join():
    data = np.zeros(int(0.55 * SAMPLE_RATE), dtype=np.float32)
    add_kick(data, 0, 0.28)
    for index, note in enumerate([72, 79]):
        add_sparkle(data, note, 0.04 + index * 0.09, 0.24, 0.18)
    return polish(data)


def stinger_round_standard():
    data = np.zeros(int(0.85 * SAMPLE_RATE), dtype=np.float32)
    add_kick(data, 0, 0.3)
    add_sparkle(data, 72, 0.04, 0.22, 0.18)
    add_sparkle(data, 79, 0.18, 0.34, 0.2)
    add_chord(data, [60, 64, 67], 0.26, 0.42, 0.12)
    return polish(data)


def stinger_round_true_false():
    data = np.zeros(int(0.8 * SAMPLE_RATE), dtype=np.float32)
    add_kick(data, 0, 0.28)
    add_sparkle(data, 81, 0.04, 0.18, 0.2)
    add_tone(data, midi(57), 0.25, 0.16, 'triangle', 0.2, 0.01, 0.05)
    add_sparkle(data, 81, 0.43, 0.24, 0.18)
    return polish(data)


def stinger_round_lightning():
    data = np.zeros(int(0.85 * SAMPLE_RATE), dtype=np.float32)
    add_noise_hit(data, 0, 0.14, 0.075)
    for index, note in enumerate([72, 76, 79, 84, 88]):
        add_sparkle(data, note, 0.03 + index * 0.055, 0.17, 0.14)
    add_kick(data, 0.36, 0.36)
    add_cymbal(data, 0.36, 0.28, 0.065)
    return polish(data)


def stinger_round_double_points():
    data = np.zeros(int(0.95 * SAMPLE_RATE), dtype=np.float32)
    add_kick(data, 0, 0.32)
    for start in [0.04, 0.25]:
        add_sparkle(data, 72, start, 0.19, 0.17)
        add_sparkle(data, 84, start + 0.07, 0.23, 0.18)
    add_chord(data, [60, 64, 67, 72], 0.48, 0.36, 0.14)
    return polish(data)


def stinger_round_wager():
    data = np.zeros(int(1.05 * SAMPLE_RATE), dtype=np.float32)
    add_kick(data, 0, 0.46)
    add_tone(data, midi(45), 0.04, 0.42, 'triangle', 0.22, 0.012, 0.14)
    add_chord(data, [48, 51, 55], 0.12, 0.48, 0.11)
    add_snare(data, 0.52, 0.17)
    add_kick(data, 0.68, 0.32)
    add_sparkle(data, 78, 0.75, 0.2, 0.075)
    add_tone(data, midi(47), 0.72, 0.22, 'triangle', 0.15, 0.01, 0.08)
    return polish(data)


def stinger_round_specialist():
    data = np.zeros(int(1.0 * SAMPLE_RATE), dtype=np.float32)
    add_riser(data, 0, 0.46, 0.09)
    for index, note in enumerate([67, 70, 74, 79]):
        add_sparkle(data, note, 0.08 + index * 0.09, 0.28, 0.15)
    add_chord(data, [55, 62, 67, 70], 0.44, 0.44, 0.12)
    return polish(data)


def main():
    for name, factory in [
        ('sound-start.wav', effect_start),
        ('sound-question.wav', effect_question),
        ('sound-tick.wav', effect_tick),
        ('sound-timeup.wav', effect_timeup),
        ('sound-reveal.wav', effect_reveal),
        ('sound-correct.wav', effect_correct),
        ('sound-wrong.wav', effect_wrong),
        ('sound-finish.wav', effect_finish),
        ('sound-submit.wav', effect_submit),
        ('sound-select.wav', effect_select),
        ('sound-join.wav', effect_join),
        ('sound-round-standard.wav', stinger_round_standard),
        ('sound-round-true-false.wav', stinger_round_true_false),
        ('sound-round-lightning.wav', stinger_round_lightning),
        ('sound-round-double-points.wav', stinger_round_double_points),
        ('sound-round-wager.wav', stinger_round_wager),
        ('sound-round-specialist.wav', stinger_round_specialist),
    ]:
        write_wav(name, factory())


if __name__ == '__main__':
    main()
