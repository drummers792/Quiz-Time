#!/usr/bin/env python3
"""Generate prerecorded Buzz voice clips for context-aware commentary."""

import asyncio
import subprocess
import tempfile
from pathlib import Path

import edge_tts

VOICE = 'en-GB-RyanNeural'
RATE = '+18%'
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'audio'
CONCURRENCY = 4

COMMENTARY = {
    'clean-sweep': [
        'A clean sweep! Every brain in the room fired at once.',
        'Full marks across the room! Somebody check whether the questions are too easy.',
    ],
    'no-correct': [
        'No correct answers. That question has been reported to the quiz police.',
        'Nobody cracked it. The question leaves with one point and no friends.',
    ],
    'single-winner': [
        'Only one correct answer! A lone lighthouse in a sea of confident nonsense.',
        'One player got it. Everyone else has entered the character-building round.',
    ],
    'streak': [
        'That is a genuine hot streak. The rest of the room has officially been warned.',
        'The streak continues! Somebody is turning correct answers into a habit.',
    ],
    'close-game': [
        'The top of the leaderboard is extremely tight. One answer could flip everything.',
        'This is properly close now. Somebody in the room should probably stop breathing.',
    ],
    'runaway-leader': [
        'The leader is opening a gap. The chasing pack needs a big answer quickly.',
        'There is daylight at the top, but quiz fortunes can turn very quickly.',
    ],
    'mixed': [
        'A mixed result: brilliance in places, interpretive guessing elsewhere.',
        'Some of you nailed it. Others provided valuable entertainment.',
    ],
    'empty': [
        'Nobody answered. A bold collective experiment in silence.',
        'No answers received. My circuits respect the minimalism.',
    ],
    'finish-tie': [
        'A tie at the top! Please applaud the champions, and perhaps commence arguing about a rematch.',
        'Level scores at the finish! Honour is shared, bragging rights are complicated.',
    ],
    'finish-close': [
        'What a finish! Decided by the narrowest of margins.',
        'That went right to the wire. The winning margin was tiny, the drama enormous.',
    ],
    'finish-decisive': [
        'A commanding win! The champion controlled that leaderboard.',
        'A decisive victory! Brilliant, ruthless, and only mildly smug.',
    ],
    'finish-standard': [
        'The scores are in, the legends are written, and the biscuits are well deserved.',
        'What a contest. My circuits are emotionally exhausted.',
    ],
}


def filename_for(key, index):
    return f'buzz-commentary-{key}-{index + 1}.mp3'


async def generate_clip(key, index, text, semaphore):
    filename = filename_for(key, index)
    target = OUT / filename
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
        generate_clip(key, index, text, semaphore)
        for key, variants in COMMENTARY.items()
        for index, text in enumerate(variants)
    ]
    await asyncio.gather(*jobs)


if __name__ == '__main__':
    asyncio.run(main())
