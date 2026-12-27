# Voice: Kokoro-82M (open source, Apache-2.0), the local TTS engine family
# VoiceStudio bundles as its free ElevenLabs alternative. Distinct voice
# for HedgeBasket: bm_george (British male), not used by the other entries.
import json, os
import soundfile as sf
from kokoro_onnx import Kokoro
base = os.path.expanduser('~/workspace/hedgebasket/demo')
lines = json.load(open(base + '/lines.json'))
k = Kokoro(os.path.expanduser('~/.cache/kokoro/kokoro-v1.0.onnx'),
           os.path.expanduser('~/.cache/kokoro/voices-v1.0.bin'))
durs = []
for i, l in enumerate(lines):
    samples, sr = k.create(l['say'], voice='bm_george', speed=1.0, lang='en-gb')
    sf.write(f"{base}/vo/line-{i:02d}.wav", samples, sr)
    durs.append({'seconds': round(len(samples) / sr, 3), 'cap': l['cap']})
    print(i, durs[-1]['seconds'])
json.dump(durs, open(base + '/vo/durations.json', 'w'), indent=1)
print('total speech', sum(d['seconds'] for d in durs))
