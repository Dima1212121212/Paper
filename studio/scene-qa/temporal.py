"""Decode every frame and rank local temporal reversals. No OpenCV required."""
from pathlib import Path
import argparse, json, os, shutil, subprocess
import numpy as np


def envelope(x):
    # Local range accomodates a one-pixel shift in each direction.
    a = np.pad(x, 1, mode='edge')
    def axis(op):
        r = op(op(a[:-2], a[1:-1]), a[2:])
        return op(op(r[:, :-2], r[:, 1:-1]), r[:, 2:])
    return axis(np.minimum), axis(np.maximum)


def reversals(left, mid, right, threshold):
    # A monotone fade or moving solid edge should not look like a local flash.
    lo = np.minimum(left[0], right[0])
    hi = np.maximum(left[1], right[1])
    return np.maximum(lo-mid, mid-hi) > threshold


def scan(seq, cuts=(), threshold=14, tile=20):
    frames, tested, repeats, prior, prior2 = 0, 0, 0, None, None
    ranked, spikes, framescores, flashes, repeated = [], [], [], [], []
    for i, current in enumerate(seq):
        if i in cuts:
            prior, prior2 = None, None
        current = current.astype(np.int16)
        limits = envelope(current)
        frames += 1
        if prior is not None and np.array_equal(prior[0], current):
            repeats += 1
            if len(repeated)<20:
                repeated.append(i)
        if prior2 is not None:
            mask = reversals(prior2[1], prior[0], limits, threshold)
            h,w = mask.shape
            cells = mask.reshape(h//tile, tile, w//tile, tile).mean(axis=(1,3))
            row, col = np.unravel_index(cells.argmax(), cells.shape)
            worst = float(cells[row,col])
            share = float(mask.mean())
            event = dict(frame=i-1, x=int(col*tile), y=int(row*tile),
                         tile_fraction=round(worst,6), frame_fraction=round(share,7))
            ranked.append(event)
            framescores.append(share)
            if share > .025:
                flashes.append(event)
            if worst >= .03:
                spikes.append(event)
            tested += 1
        prior2, prior = prior, (current, limits)
    if not tested:
        raise ValueError('No uncut triplet of consecutive frames')
    return dict(frames=frames, tested_triplets=tested, repeats=repeats, repeated_examples=repeated,
                flashes=len(flashes), flash_examples=flashes[:20], review_tiles=len(spikes),
                mean_fraction=round(float(np.mean(framescores)),8),
                p95_fraction=round(float(np.percentile(framescores,95)),8),
                worst_tiles=sorted(ranked,key=lambda a:a['tile_fraction'],reverse=True)[:12],
                worst_frames=sorted(ranked,key=lambda a:a['frame_fraction'],reverse=True)[:12],
                trace=ranked)


def decode(ffmpeg, path, width, height):
    args = [str(ffmpeg),'-nostdin','-v','error','-xerror','-i',str(path),
            '-an','-vf',f'scale={width}:{height}:flags=area,format=gray',
            '-vsync','0','-f','rawvideo','-']
    with subprocess.Popen(args,stdout=subprocess.PIPE) as p:
        while True:
            data = p.stdout.read(width*height)
            if not data:
                break
            if len(data)!=width*height:
                raise RuntimeError('Partial decode')
            yield np.frombuffer(data,dtype=np.uint8).reshape(height,width)
        if p.wait():
            raise RuntimeError('FFmpeg decode failed')


def main():
    pinned = Path(__file__).resolve().parents[4]/'local_video/win32/ffmpeg.exe'
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('video', type=Path)
    p.add_argument('--cuts',default='',help='Zero-based start frames of hard cuts only')
    p.add_argument('--expected',type=int,required=True)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--ffmpeg',default=pinned if pinned.is_file() else shutil.which('ffmpeg'))
    p.add_argument('--size',default='640x360')
    p.add_argument('--tile',type=int,default=20)
    p.add_argument('--threshold',type=int,default=14)
    a=p.parse_args()
    cuts=sorted({int(x) for x in a.cuts.split(',') if x})
    w,h=map(int,a.size.split('x'))
    if min(w,h,a.tile)<=0 or w%a.tile or h%a.tile or not 0<a.threshold<255 or any(not 0<x<a.expected for x in cuts):
        p.error('Check dimensions, threshold, tile size and cuts')
    result=scan(decode(a.ffmpeg,a.video,w,h),cuts,a.threshold,a.tile)
    result.update(video=a.video.name, cuts=cuts, expected=a.expected, size=[w,h], tile=a.tile,
                  threshold=a.threshold, ok=result['frames']==a.expected and result['flashes']==0,
                  caveat='Triplet outliers are review candidates, not proof of cause or absence of shimmer.')
    a.out.write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
    print(json.dumps({k:v for k,v in result.items() if not isinstance(v,list)}))
    if not result['ok']:
        raise SystemExit(2)


if __name__=='__main__':
    main()

