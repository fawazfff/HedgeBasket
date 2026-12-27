import json, os, subprocess, glob
base = os.path.expanduser('~/workspace/hedgebasket/demo')
durs = json.load(open(base + '/vo/durations.json'))
beats = json.load(open(base + '/record/beats.json'))
offset = json.load(open(base + '/record/offset.json'))['offsetSeconds']
video = sorted(glob.glob(base + '/record/*.webm'))[-1]
GAP = 0.65
# Flowing cut: each beat is trimmed to its voice line + a short breath, so
# silence between actions is cut out and voice, captions and clicks stay
# in sync at every beat start.
seg_starts, t = [], 0.0
for i in range(len(beats)):
    seg_starts.append(t)
    t += durs[i]['seconds'] + GAP
total = t
# audio: each line delayed to its segment start
inputs, filters = [], []
for i in range(len(beats)):
    inputs += ['-i', f'{base}/vo/line-{i:02d}.wav']
    filters.append(f'[{i}:a]adelay={int(seg_starts[i]*1000)}|{int(seg_starts[i]*1000)}[a{i}]')
mix = ''.join(f'[a{i}]' for i in range(len(beats))) + f'amix=inputs={len(beats)}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[aout]'
subprocess.run(['ffmpeg','-y','-v','error',*inputs,'-filter_complex',';'.join(filters+[mix]),'-map','[aout]','-ar','48000',base+'/vo/narration.wav'],check=True)
# flowing karaoke captions, word by word across each line
def ts(s):
    h=int(s//3600); m=int(s%3600//60); sec=s%60
    return f'{h}:{m:02d}:{sec:05.2f}'
ass = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,DejaVu Sans,44,&H00FFFFFF,&H00B8A88A,&H00000000,&H96000000,-1,0,0,0,100,100,0,0,1,3,1,2,240,240,56,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
for i in range(len(beats)):
    words = durs[i]['cap'].split()
    total_chars = sum(len(w) + 1 for w in words)
    karaoke = ''.join('{\\k%d}%s ' % (max(8, round(durs[i]['seconds'] * 100 * (len(w) + 1) / total_chars)), w) for w in words).strip()
    ass += f"Dialogue: 0,{ts(seg_starts[i]+0.1)},{ts(seg_starts[i]+durs[i]['seconds']+0.3)},Cap,,0,0,0,,{karaoke}\n"
open(base + '/captions.ass','w').write(ass)
# video: trim each beat segment and concat, then burn captions
vf = []
for i, bt in enumerate(beats):
    start = offset + bt['start']
    vf.append(f"[0:v]trim=start={start:.3f}:end={start + durs[i]['seconds'] + GAP:.3f},setpts=PTS-STARTPTS[v{i}]")
vf.append(''.join(f'[v{i}]' for i in range(len(beats))) + f"concat=n={len(beats)}:v=1:a=0,subtitles={base}/captions.ass[vout]")
out = base + '/hedgebasket-demo.mp4'
subprocess.run(['ffmpeg','-y','-v','error','-i',video,'-i',base+'/vo/narration.wav',
  '-filter_complex',';'.join(vf),'-map','[vout]','-map','1:a',
  '-c:v','libx264','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','160k','-t',f'{total:.2f}',out],check=True)
dur = subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',out]).decode().strip()
print('demo', out, 'duration', dur, 'segments', [round(s,1) for s in seg_starts])
