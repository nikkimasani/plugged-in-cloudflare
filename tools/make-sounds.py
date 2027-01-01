"""Plugged In's show music. Everything is synthesized here, so it's ours to use.
One four-note tune (A D E F#) in D runs through the whole set; each section plays
it on its own instruments. Run: python3 tools/make-sounds.py  (needs numpy, scipy, ffmpeg)"""
import subprocess, sys, os, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sound')
rng = np.random.default_rng(7)
N = {n: i for i, n in enumerate(['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'])}
def hz(name): return 440 * 2 ** ((N[name[:-1]] + 12 * (int(name[-1]) + 1) - 69) / 12)
def T(d): return np.arange(int(d * SR)) / SR
def filt(x, f, kind='low', order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)
def ramp(x, a=.004, r=.02):
    n, m = max(1, int(a * SR)), max(1, int(r * SR)); x = x.copy()
    x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x

def keys(f, d, v=.5):            # warm electric piano
    t = T(d); env = np.exp(-t * (1.5 + f / 900))
    body = np.sin(2*np.pi*f*t + 1.1*v*np.exp(-t*5)*np.sin(2*np.pi*f*t) + .25*np.exp(-t*22)*np.sin(2*np.pi*f*14*t))
    return ramp(body * env * v)
def bass(f, d, v=.5):
    t = T(d); return ramp(filt(np.tanh(1.6*(np.sin(2*np.pi*f*t) + .35*np.sin(4*np.pi*f*t))), 700) * np.exp(-t*2.2) * v, .006)
def pluck(f, d, v=.5, bright=.5, bend=0):   # string: guitar, uke, pizzicato
    n = int(d*SR); p = SR / f; buf = filt(rng.uniform(-1, 1, int(p) + 2), 1500 + 6500*bright)
    out = np.zeros(n); L = len(buf); idx = 0
    for i in range(n):
        out[i] = buf[idx]; j = (idx + 1) % L; buf[idx] = .4982 * (buf[idx] + buf[j]) ; idx = j
    if bend:                      # slide up into the note
        t = T(d); warp = np.cumsum(2 ** (-bend/12 * np.exp(-t*16))); out = np.interp(warp, np.arange(n), out)
    return ramp(out / (np.abs(out).max() + 1e-9) * v, .002, .06)
def vibes(f, d, v=.4):
    t = T(d); return ramp((np.sin(2*np.pi*f*t) + .3*np.exp(-t*9)*np.sin(2*np.pi*4*f*t)) * np.exp(-t*1.3) * (1 + .35*np.sin(2*np.pi*5.2*t)) * v)
def organ(f, d, v=.3):
    t = T(d); return ramp(sum(a*np.sin(2*np.pi*f*h*t) for h, a in [(1,1),(2,.6),(3,.35),(4,.2)]) * v * .6, .008, .05)
def synth(f, d, v=.3):
    t = T(d); s = sum(np.sin(2*np.pi*f*h*t)/h for h in (1,3,5,7)); return ramp(filt(s, 2600) * np.exp(-t*7) * v)
def kick(v=.7): t = T(.28); return ramp(np.sin(2*np.pi*(48*t + 14*(1-np.exp(-t*28)))) * np.exp(-t*13) * v, .002)
def snare(v=.3): t = T(.2); return ramp((filt(rng.normal(size=len(t)), [900, 6500], 'band')*.8 + .5*np.sin(2*np.pi*190*t)) * np.exp(-t*20) * v, .001)
def brush(v=.12, d=.09): t = T(d); return ramp(filt(rng.normal(size=len(t)), [3500, 9500], 'band') * np.exp(-t*34) * v, .004)
def tock(f, v=.3): t = T(.07); return ramp(np.sin(2*np.pi*f*t) * np.exp(-t*70) * v + filt(rng.normal(size=len(t)), 3000, 'high') * np.exp(-t*160) * v * .3, .0008)
def boom(v=.8): t = T(1.6); return ramp((np.sin(2*np.pi*55*t) + .5*np.sin(2*np.pi*82.4*t)*np.exp(-t*3)) * np.exp(-t*2.6) * v, .004)

class Track:
    def __init__(s, d): s.x = np.zeros(int(d * SR)); s.d = d
    def add(s, at, y, v=1):
        i = int(at * SR); y = y[:max(0, len(s.x) - i)]; s.x[i:i+len(y)] += y * v; return s
    def done(s, wet=.16, tail=.9, fade=.5):
        t = T(tail); ir = filt(rng.normal(size=len(t)), 4200) * np.exp(-t * 5.5 / tail); ir /= np.sqrt((ir**2).sum())
        x = s.x + wet * fftconvolve(s.x, ir)[:len(s.x)]; x = filt(x, 45, 'high')
        m = int(fade * SR); x[-m:] *= np.cos(np.linspace(0, np.pi/2, m)) ** 2; return x
def chord(tr, at, names, d, v=.2, inst=keys, strum=.012):
    for i, n in enumerate(names): tr.add(at + i*strum, inst(hz(n), d, v))
TUNE = ['A4', 'D5', 'E5', 'F#5']

def opening():
    b = 60/104; tr = Track(7.4)
    for bar, (root, ch) in enumerate([('D2', ['D4','F#4','A4','E5']), ('G2', ['B3','D4','G4','A4']), ('A2', ['C#4','E4','G4','B4'])]):
        at = bar*4*b*.75
        for k in (0, 1.5): tr.add(at + k*b, bass(hz(root), .7, .5))
        chord(tr, at, ch, 1.5, .15); chord(tr, at + 1.5*b, ch, .9, .10)
        for k in range(3): tr.add(at + k*b, kick(.45) if k % 2 == 0 else snare(.16))
        for k in range(6): tr.add(at + k*b/2, brush(.10 if k % 2 else .06))
    for i, n in enumerate(TUNE): tr.add((3 + i*.5)*b, keys(hz(n), 1.0, .34))
    for i, n in enumerate(['B4','A4','E5']): tr.add((6 + [0, .5, 1.5][i])*b, keys(hz(n), .9, .30))
    e = 9*b
    tr.add(e, bass(hz('D2'), 2.1, .55)); tr.add(e, kick(.5)); chord(tr, e, ['D4','F#4','A4','E5'], 2.1, .18); tr.add(e, keys(hz('F#5'), 2.1, .3))
    return tr.done(.15, 1.1, 1.0)
def closing():
    b = 60/88; tr = Track(5.4)
    for i, n in enumerate(['F#5','E5','D5','A4']): tr.add(i*.5*b, keys(hz(n), 1.3, .32))
    tr.add(0, bass(hz('G2'), 1.3, .45)); chord(tr, 0, ['B3','D4','G4'], 1.5, .15); tr.add(b, bass(hz('A2'), 1, .4))
    tr.add(2*b, bass(hz('D2'), 3, .55)); chord(tr, 2*b, ['D4','F#4','A4','E5'], 3.4, .19, strum=.05); tr.add(2*b+.3, keys(hz('D5'), 3, .24))
    return tr.done(.2, 1.4, 1.6)
def deep():            # the Big Story, and anything grave: plain and quiet
    tr = Track(3.0); tr.add(0, bass(hz('D2'), 2.6, .5)); chord(tr, 0, ['D3','A3'], 2.8, .26, strum=.0); tr.add(.55, keys(hz('A4'), 2.0, .24)); tr.add(1.05, keys(hz('D5'), 1.9, .24)); return tr.done(.24, 1.5, 1.1)
def news():
    b = 60/120; tr = Track(2.5)
    for k in range(5): tr.add(k*b/2, pluck(hz('D3'), .22, .30, .35)); tr.add(k*b/2, brush(.09))
    tr.add(0, kick(.5)); tr.add(b, kick(.4))
    for i, n in enumerate(TUNE): tr.add(i*b/2, keys(hz(n), .8, .30))
    tr.add(2*b, bass(hz('D2'), 1.2, .5)); chord(tr, 2*b, ['F#4','A4','D5'], 1.3, .14); return tr.done(.14, .8, .7)
def houston():         # a little Gulf Coast guitar over a shuffle
    b = 60/100; tr = Track(3.0)
    for at, n, bend in [(0,'A3',0),(.67,'D4',2),(1,'E4',0),(1.67,'F#4',2)]: tr.add(at*b, pluck(hz(n), 1.3, .5, .55, bend))
    for k in range(3): tr.add(k*b, kick(.4) if k % 2 == 0 else snare(.18)); tr.add((k+.67)*b, brush(.09))
    tr.add(0, bass(hz('D2'), .8, .45)); tr.add(b, bass(hz('A2'), .5, .35)); tr.add(2*b, bass(hz('D2'), 1.4, .5))
    for i, n in enumerate(['D4','A4','D5']): tr.add(2.67*b + i*.03, pluck(hz(n), 1.3, .28, .5))
    return tr.done(.16, .9, .8)
def money():
    b = 60/116; tr = Track(2.5)
    for i, n in enumerate(['D5','A4','D5','E5','F#5','E5','F#5','A5']): tr.add(i*b/4, synth(hz(n), .3, .24))
    for i, n in enumerate(TUNE): tr.add(i*b/2, keys(hz(n), .7, .16))
    tr.add(0, bass(hz('D2'), .5, .5)); tr.add(b, bass(hz('G2'), .5, .45)); tr.add(2*b, bass(hz('D2'), 1.2, .5)); tr.add(2*b, synth(hz('D5'), .8, .26)); tr.add(2*b, keys(hz('F#5'), 1.2, .24))
    for k in range(4): tr.add(k*b/2, brush(.08))
    return tr.done(.18, .8, .7)
def sports():
    b = 60/126; tr = Track(2.6)
    for at, v in [(0,.6),(.75,.5),(1.5,.6),(2,.6)]: tr.add(at*b, kick(v))
    for at in (1, 2): tr.add(at*b, snare(.34))
    for i, at in enumerate([0, .75, 1.5]):
        for n in (['D4','F#4','A4'], ['E4','G4','B4'], ['F#4','A4','D5'])[i]: tr.add(at*b, organ(hz(n), .2, .22))
    for n in ['F#4','A4','D5','F#5']: tr.add(2*b, organ(hz(n), .75, .19))
    tr.add(0, bass(hz('D2'), .4, .5)); tr.add(1.5*b, bass(hz('A2'), .3, .45)); tr.add(2*b, bass(hz('D2'), 1, .55)); return tr.done(.18, .8, .6)
def light():           # ukulele and a shaker
    b = 60/112; tr = Track(2.9)
    for at, n in [(0,'A4'),(.5,'D5'),(1,'E5'),(1.5,'F#5'),(2,'D5'),(2.5,'A5')]: tr.add(at*b, pluck(hz(n), .8, .42, .75))
    for at in (0, 1, 2): tr.add(at*b, pluck(hz(['D3','A3','D3'][at]), .7, .36, .4))
    for k in range(6): tr.add(k*b/2, brush(.11 if k % 2 else .06))
    for i, n in enumerate(['D4','F#4','A4','D5']): tr.add(3*b + i*.018, pluck(hz(n), 1.2, .24, .7))
    return tr.done(.15, .8, .7)
def life():            # a slow morning: soft keys and vibes
    b = 60/92; tr = Track(3.0)
    for at, n in [(0,'D5'),(.75,'E5'),(1.5,'A4'),(2.25,'F#5')]: tr.add(at*b, vibes(hz(n), 1.3, .22))
    chord(tr, 0, ['G3','B3','D4','F#4'], 1.4, .14); chord(tr, 1.5*b, ['D3','A3','D4','F#4'], 2.0, .16, strum=.04)
    tr.add(0, bass(hz('G2'), 1.0, .42)); tr.add(1.5*b, bass(hz('D2'), 1.6, .48))
    for k in range(5): tr.add(k*b/2, brush(.05))
    return tr.done(.22, 1.2, .9)
def quick():
    b = 60/132; tr = Track(1.9)
    for k in range(6): tr.add(k*b/2, brush(.13 if k % 2 == 0 else .08, .06))
    for at, n in [(0,'A4'),(.5,'A4'),(1,'D5'),(1.5,'F#5')]: tr.add(at*b, keys(hz(n), .6, .32))
    tr.add(0, bass(hz('D2'), .5, .45)); tr.add(1.5*b, bass(hz('D2'), .9, .5)); return tr.done(.13, .7, .5)
def poem():
    tr = Track(4.6)
    for i, n in enumerate(['D3','A3','D4','E4','F#4','A4','D5']): tr.add(i*.27, keys(hz(n), 3.0, .27 - i*.012))
    tr.add(2.2, keys(hz('E5'), 2.2, .17)); return tr.done(.32, 1.9, 1.9)
def mystery():
    b = 60/84; tr = Track(3.9)
    for i, n in enumerate(['A4','D5','E5','F5']): tr.add(i*b/2, vibes(hz(n), 1.5, .28))
    for at, n in [(0,'D2'),(1,'C2'),(2,'A#2')]: tr.add(at*b, pluck(hz(n), 1.0, .5, .2))
    tr.add(2*b, vibes(hz('C#5'), 2.2, .24)); tr.add(2*b, vibes(hz('G4'), 2.2, .2)); tr.add(2*b, brush(.1, .3)); return tr.done(.3, 1.6, 1.3)
def think():           # a clock, while you work it out
    tr = Track(5.0)
    for k in range(9): tr.add(.1 + k*.5, tock(1500 if k % 2 == 0 else 1050, .34))
    for k in range(3): tr.add(.1 + k*1.5, pluck(hz(['D2','F2','A2'][k]), 1.2, .42, .15))
    tr.add(3.6, vibes(hz('A4'), 1.2, .14)); return tr.done(.2, 1.0, .4)
def reveal():
    tr = Track(1.7); tr.add(0, boom(.7)); 
    for n in ['D3','F3','A3']: tr.add(.0, vibes(hz(n), 1.5, .16))
    return tr.done(.3, 1.2, .8)

SET = dict(open=opening, close=closing, deep=deep, news=news, houston=houston, money=money, sports=sports, light=light, life=life, quick=quick, poem=poem, mystery=mystery, think=think, reveal=reveal)
QUIET = {'think': -27, 'deep': -23, 'poem': -24, 'reveal': -23}
if __name__ == '__main__':
    for name, make in SET.items():
        x = make()
        loud = 20*np.log10(np.sqrt((x[np.abs(x) > 1e-3]**2).mean()))
        x *= 10 ** ((QUIET.get(name, -21) - loud) / 20)
        peak = np.abs(x).max()
        if peak > .4: x = np.tanh(x / .4 * .9) * .4 / np.tanh(.9 * max(1, peak / .4)) * min(1, 1)
        wav = f'/tmp/snd/{name}.wav'
        with wave.open(wav, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
        for br in (64, 96, 128, 160, 192, 256):
            subprocess.run(['ffmpeg','-y','-loglevel','error','-i',wav,'-ar','44100','-ac','1','-b:a',f'{br}k','-write_xing','0','-id3v2_version','0',os.path.join(OUT, f'{name}-44100-1-{br}.mp3')], check=True)
        print(name, round(len(x)/SR, 2), 's peak', round(20*np.log10(np.abs(x).max()), 1))
