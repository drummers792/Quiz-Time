#!/usr/bin/env python3
"""Generate prerecorded Buzz voice clips for theatrical round transitions."""

import asyncio
import subprocess
import tempfile
from pathlib import Path

import edge_tts

VOICE = 'en-GB-RyanNeural'
RATE = '+22%'
MAX_ROUND_COUNT = 10
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'audio'
CONCURRENCY = 4


def round_intro_quip(round_number, round_type):
    if round_type == 'wager':
        return f'Round {round_number}: Wager round! Choose your stake carefully. Fortune favours the brave, but bankruptcy is watching!'
    if round_type == 'true-false':
        return f'Round {round_number}: True or False! Fifty-fifty never felt this dangerous!'
    if round_type == 'lightning':
        return f'Round {round_number}: Lightning! Trust your first instinct!'
    if round_type == 'double-points':
        return f'Round {round_number}: Double Points! Answers score double!'
    if round_number == 1:
        return 'Round one! Let the brain games begin!'
    return f'Round {round_number}! Steady minds, sharp fingers!'


async def generate_clip(round_number, round_type, semaphore):
    filename = f'buzz-round-{round_number}-{round_type}.mp3'
    target = OUT / filename
    text = round_intro_quip(round_number, round_type)
    async with semaphore:
        with tempfile.TemporaryDirectory() as tmpdir:
            raw_path = Path(tmpdir) / 'raw.mp3'
            communicate = edge_tts.Communicate(text, VOICE, rate=RATE)
            await communicate.save(str(raw_path))
            subprocess.run(
                [
                    'ffmpeg', '-y', '-hide_banner', '-loglevel', 'error',
                    '-i', str(raw_path),
                    '-ar', '44100', '-ac', '2', '-codec:a', 'libmp3lame', '-b:a', '128k',
                    str(target),
                ],
                check=True,
            )
    print(f'wrote {filename}')


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    semaphore = asyncio.Semaphore(CONCURRENCY)
    jobs = [
        generate_clip(round_number, round_type, semaphore)
        for round_number in range(1, MAX_ROUND_COUNT + 1)
        for round_type in ('standard', 'lightning', 'double-points', 'true-false', 'wager')
    ]
    await asyncio.gather(*jobs)


if __name__ == '__main__':
    asyncio.run(main())
