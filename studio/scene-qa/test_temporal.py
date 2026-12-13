import numpy as np
from temporal import scan
s=np.full((40,60),20,np.uint8)
frames=[s.copy() for i in range(10)]
frames[4][:20,:20]=245
r=scan(frames)
assert r['flashes']==1 and r['worst_frames'][0]['frame']==4
assert r['tested_triplets']==8 and r['repeats']==7
assert scan(frames,cuts=[4,5])['flashes']==0
for i,f in enumerate(frames):
    f.fill(20)
    f[:,10+i:30+i]=220
assert scan(frames)['mean_fraction']==0
print("PASS: localized one-frame flash, hard cut masking, frozen frames and translated edge")
