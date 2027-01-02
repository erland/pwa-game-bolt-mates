#!/usr/bin/env python3
"""Synthesizes the game's sound effects into tvos/BoltMates/Sound (the web version uses the same
files). Run with `npm run build:sound`; needs Python 3 and numpy.

Every sound starts from its own fixed random state, so changing one leaves the others as they were.
"""
import os
import wave

import numpy as np

SR = 44100
INC = 261136684632268670825940853076396136793
rng = np.random.default_rng(7)


def seed(state):
    rng.bit_generator.state = {'bit_generator': 'PCG64', 'state': {'state': state, 'inc': INC}, 'has_uint32': 0, 'uinteger': 0}


def t(d): return np.arange(int(SR * d)) / SR
def env(n, a=0.005, r=0.05):
    e = np.ones(n); na, nr = max(1, int(SR*a)), max(1, int(SR*r))
    e[:na] *= np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e
def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1/SR); X = np.fft.rfft(x)
    w = 1/(1+(lo/np.maximum(f,1))**6) / (1+(f/hi)**6)
    return np.fft.irfft(X*w, len(x))
def noise(d, lo, hi):
    x = band(rng.standard_normal(int(SR*d)), lo, hi); return x/np.max(np.abs(x))
def sweep(d, f0, f1, shape='sine'):
    n = int(SR*d); f = f0*(f1/f0)**np.linspace(0,1,n); p = 2*np.pi*np.cumsum(f)/SR
    if shape == 'sine': return np.sin(p)
    if shape == 'soft': return np.tanh(2.5*np.sin(p))
    return 2/np.pi*np.arcsin(np.sin(p))
def mix(parts, d):
    out = np.zeros(int(SR*d))
    for at, x, g in parts:
        i = int(SR*at); m = min(len(x), len(out)-i); out[i:i+m] += x[:m]*g
    return out
def decay(x, tau): return x*np.exp(-t(len(x)/SR)[:len(x)]/tau)

def kor():   # treads: an even, soft rolling that joins up with the next step's
    d = 1/6                                  # as long as a step, see the repeater
    n = int(SR*d); e = env(n, .02, .02)
    motor = (np.sin(2*np.pi*72*t(d)) + .35*np.sin(2*np.pi*144*t(d)))*e   # whole periods
    rumble = noise(d, 120, 600)*e
    ticks = [(d/8 + i*d/4, decay(noise(.015, 600, 2000), .004), .16) for i in range(4)]
    return mix([(0, motor, .55), (0, rumble, .3)] + ticks, d)
def knuff():  # thud, then a crate scraping along
    d = 0.3
    thud = decay(sweep(.18, 150, 55), .05)
    scrape = noise(.24, 250, 1800)*(0.6+0.4*np.sin(2*np.pi*38*t(.24)))*env(int(SR*.24), .03, .12)
    return mix([(0, thud, 1.0), (0, decay(noise(.05, 300, 2500), .012), .5), (.04, scrape, .4)], d)
def magnet():  # rising, wobbling hum and a clack
    d = 0.55; n = int(SR*.45)
    hum = (sweep(.45, 110, 330, 'soft') + .5*sweep(.45, 221, 663))*(0.65+0.35*np.sin(2*np.pi*sweep(.45,1,1)[:n]*0 + 2*np.pi*22*t(.45)))*env(n, .06, .08)
    clack = decay(sweep(.08, 900, 500, 'tri'), .015) + decay(noise(.08, 1500, 6000), .008)
    return mix([(0, hum, .5), (.43, clack, .6)], d)
def dorr():  # pneumatic hiss and the leaves hitting their stops
    d = 0.5
    hiss = noise(.34, 1800, 7000)*env(int(SR*.34), .04, .2)
    slide = sweep(.3, 180, 260, 'tri')*env(int(SR*.3), .05, .08)
    clunk = decay(sweep(.14, 130, 70), .035) + .6*decay(noise(.14, 200, 1500), .015)
    return mix([(0, hiss, .28), (0, slide, .2), (.3, clunk, .9)], d)
def bell(f, d, tau):
    x = sum(g*np.sin(2*np.pi*f*m*t(d)) for m, g in ((1, 1), (2, .35), (3.01, .15)))
    return decay(x, tau)*env(int(SR*d), .004, .05)
def uttag():  # a cell settling in: thunk, power-up, two notes
    d = 0.8
    thunk = decay(sweep(.12, 180, 70), .03)
    power = sweep(.35, 120, 480, 'soft')*env(int(SR*.35), .05, .15)
    return mix([(0, thunk, .9), (.05, power, .22), (.18, bell(659.3, .4, .12), .45), (.32, bell(987.8, .46, .16), .45)], d)
def klar():   # little fanfare
    d = 1.5
    notes = [(0, 523.3), (.13, 659.3), (.26, 784.0), (.45, 1046.5)]
    parts = [(at, bell(f, .5 if i < 3 else 1.0, .16 if i < 3 else .35), .45) for i, (at, f) in enumerate(notes)]
    parts += [(.45, bell(f, 1.0, .35), .22) for f in (523.3, 659.3, 784.0)]
    return mix(parts, d)

def crackle(d, rate0, rate1, lo, hi, tau):   # separate snaps, rate0 to rate1 a second
    parts, at = [], 0.0
    while at < d - .03:
        rate = rate0 + (rate1-rate0)*at/d
        parts.append((at, decay(noise(.03, lo, hi), tau), rng.uniform(.35, 1.0)))
        at += rng.uniform(.5, 1.5)/rate
    return mix(parts, d)
def spricka():  # the floor complains, faster and louder for 1.5 s
    d = 1.5
    snaps = crackle(d, 5, 32, 500, 3800, .006)*np.linspace(.35, 1, int(SR*d))
    groan = sweep(d, 70, 48, 'tri')*(0.6+0.4*np.sin(2*np.pi*9*t(d)))*np.linspace(.1, 1, int(SR*d))*env(int(SR*d), .1, .04)
    return mix([(0, snaps, .9), (0, groan, .4)], d)
def wobble(d, rate):   # a slowly and randomly varying level, about 1 on average
    n = int(SR*d); k = max(4, int(d*rate))
    return np.interp(np.linspace(0, 1, n), np.linspace(0, 1, k), rng.uniform(.45, 1.45, k))
def pop(f, tau):       # one rounded crackle of burning wood: a knock with a little grit
    d = max(.02, tau*6)
    return (decay(sweep(d, f*1.3, f*.8), tau) + .35*decay(noise(d, f, f*3), tau*.4))*env(int(SR*d), .001, .005)
def pops(d, mean_gap, lo, hi, tau):   # irregular, in little clusters, mostly quiet ones
    parts, at = [], .04
    while at < d - .08:
        strength = rng.uniform(.15, 1.0)**2
        parts.append((at, pop(rng.uniform(lo, hi), tau*rng.uniform(.6, 1.6)), strength))
        at += rng.exponential(mean_gap) + .012
    return mix(parts, d)
def fire_base(d):
    roar = noise(d, 90, 650)*wobble(d, 14)*env(int(SR*d), .18, .55)
    sizzle = noise(.75, 3500, 9000)*wobble(.75, 20)*env(int(SR*.75), .2, .45)
    return mix([(0, roar, .55), (d-.75, sizzle, .2)], d)
def dod_eld():  # a flare that dies in a long sizzle
    d = 1.4
    flare = noise(.7, 120, 1500)*env(int(SR*.7), .14, .45)
    sizzle = noise(1.1, 3000, 8500)*wobble(1.1, 24)*env(int(SR*1.1), .25, .6)
    return mix([(0, flare, .8), (.3, sizzle, .38)], d)
def fizz(d, a, r):     # the sizzle from the fire
    return noise(d, 3300, 9000)*wobble(d, 30)*env(int(SR*d), a, r)
def laser():   # the beam comes on: a zap, then it sizzles and hums
    d = 0.75; h = d - .08
    zap = decay(sweep(.18, 2400, 320, 'soft'), .06)
    hum = sweep(h, 118, 118, 'soft')*env(int(SR*h), .05, .3)
    return mix([(0, zap, .8), (.06, fizz(h, .03, .4), .4), (.08, hum, .18)], d)
def dod_laser():  # zaps that scorch, a muffled burst, parts rattling down in the sizzle
    d = 1.45
    zaps = [(i*.11, decay(sweep(.09, 1900, 500, 'soft'), .04), .45) for i in range(4)]
    burst = noise(.4, 80, 1200)*env(int(SR*.4), .03, .34)
    low = decay(sweep(.3, 160, 45), .09)*env(int(SR*.3), .015, .05)
    bits = [(.55+i*.075+rng.uniform(0,.04), decay(sweep(.12, f, f*.97, 'tri'), .022), .35*(1-i/11))
            for i, f in enumerate(rng.uniform(900, 3400, 10))]
    return mix(zaps + [(0, fizz(.5, .02, .1), .38), (.455, fizz(.95, .01, .75), .45), (.455, burst, .5), (.455, low, .55)] + bits, d)
def dod_fall():  # stones work loose, rumble and tumble away, then a far thud
    d = 1.75
    cracks = [(at, pop(f, .012), g) for at, f, g in ((0, 420, .35), (.07, 300, .5), (.13, 520, .3), (.17, 240, .65))]
    rumble = noise(1.1, 45, 320)*wobble(1.1, 16)*env(int(SR*1.1), .22, .65)
    stones = pops(.95, .06, 130, 480, .02)*np.linspace(1, .25, int(SR*.95))
    whistle = sweep(1.0, 950, 180)*(1+0.15*np.sin(2*np.pi*11*t(1.0)))*env(int(SR*1.0), .12, .5)
    thud = decay(sweep(.35, 90, 38), .09) + .5*decay(noise(.35, 80, 600), .06)
    return mix(cracks + [(.1, rumble, .75), (.18, stones, .5), (.2, whistle, .25), (1.3, thud, .65)], d)

def elevator(f0, f1):   # a motor winding, the chain ticking past, and a stop
    d = 0.6
    motor = sweep(.46, f0, f1, 'soft')*env(int(SR*.46), .05, .06)
    hum = sweep(.46, f0*2.01, f1*2.01, 'tri')*env(int(SR*.46), .08, .08)
    chain = [(.03+i*.052, decay(noise(.02, 1200, 4500), .004), .3) for i in range(8)]
    clunk = decay(sweep(.13, 120, 60), .035) + .5*decay(noise(.13, 200, 1800), .012)
    return mix([(0, motor, .35), (0, hum, .15), (.45, clunk, .9)] + chain, d)
def hiss_ner(): return elevator(190, 85)
def hiss_upp(): return elevator(85, 190)

def spegel():  # a ratchet turning a glass plate, and a small chime
    d = 0.45
    ticks = [(i*.045, decay(noise(.02, 1500, 6000), .004), .6) for i in range(4)]
    return mix(ticks + [(.2, bell(1318.5, .25, .06), .4)], d)
def rullband():    # a motor starting up and rollers clattering
    d = 0.8
    motor = sweep(.75, 45, 110, 'soft')*env(int(SR*.75), .15, .2)
    rollers = [(.1+i*.085, decay(noise(.03, 400, 2500), .007), .5) for i in range(8)]
    return mix([(0, motor, .5)] + rollers, d)
def larm():    # two quick high beeps: somebody has been seen
    beep = lambda f: sweep(.09, f, f, 'soft')*env(int(SR*.09), .005, .03)
    return mix([(0, beep(880.0), .6), (.13, beep(1174.7), .6)], .24)
def radar():   # one soft sonar ping
    d = 0.35
    return mix([(0, bell(987.8, .35, .09), 1)], d)
def eko():     # a short, faint blip: the radar has reached somebody standing still
    return mix([(0, bell(1480.0, .18, .04), 1)], .18)
def sedd():    # three sonar pips, rising: the radar has found someone
    d = 0.55
    return mix([(i*.11, bell(f, .3, .06), 1) for i, f in enumerate((987.8, 1318.5, 1760.0))], d)
def lykta():   # a soft shimmer, rising
    d = 0.6
    return mix([(i*.07, bell(f, .4, .1), .3) for i, f in enumerate((784.0, 987.8, 1174.7, 1568.0))], d)
def frys():    # a cold rush and ice crackling into place
    d = 0.9
    rush = noise(.5, 2500, 9000)*env(int(SR*.5), .05, .35)
    snaps = crackle(.7, 45, 12, 2500, 7500, .004)
    return mix([(0, rush, .35), (.1, snaps, .7), (.55, bell(2093.0, .35, .09), .25)], d)

def kolv():    # the piston: a hiss of pressure and a hard punch
    d = 0.4
    hiss = noise(.12, 1500, 6000)*env(int(SR*.12), .08, .02)
    punch = decay(sweep(.2, 220, 70, 'soft'), .045) + decay(noise(.2, 300, 3500), .018)
    ring = decay(sweep(.25, 520, 505, 'tri'), .06)
    return mix([(0, hiss, .35), (.1, punch, 1.0), (.1, ring, .18)], d)
def lyft():    # a small servo going up, and a clunk
    d = 0.45
    servo = sweep(.3, 160, 340, 'tri')*(0.7+0.3*np.sin(2*np.pi*31*t(.3)))*env(int(SR*.3), .03, .05)
    clunk = decay(sweep(.12, 140, 80), .03)
    return mix([(0, servo, .5), (.3, clunk, .8)], d)
def byte():    # a module clicking into place
    d = 0.4
    click = decay(noise(.04, 1200, 5000), .006)
    return mix([(0, click, .7), (.09, click, .7), (.12, bell(880, .28, .07), .4)], d)
def utgang():  # the exit gets power: it waits for the cell, then rises
    d = 1.1
    rise = sweep(.45, 200, 800, 'soft')*env(int(SR*.45), .1, .2)
    return mix([(.4, rise, .18), (.65, bell(784.0, .45, .15), .4), (.65, bell(1174.7, .45, .15), .3)], d)
def teleport():  # a swirl up and away
    d = 0.6; n = int(SR*d)
    swirl = sweep(d, 300, 1500)*(0.6+0.4*np.sin(2*np.pi*np.cumsum(np.linspace(12, 45, n))/SR))
    air = noise(d, 2000, 7000)*np.linspace(0, 1, n)
    return mix([(0, swirl*env(n, .08, .2), .6), (0, air*env(n, .2, .2), .2)], d)
def krymp():   # a slide whistle downwards
    d = 0.5
    slide = sweep(d, 900, 260, 'tri')*(1+0.2*np.sin(2*np.pi*18*t(d)))*env(int(SR*d), .02, .15)
    return mix([(0, slide, .6)], d)
def ras():     # a cracked floor falling in behind a robot
    d = 0.7
    rumble = noise(.6, 45, 400)*wobble(.6, 18)*env(int(SR*.6), .05, .4)
    return mix([(0, rumble, .8), (.02, pops(.6, .05, 130, 480, .02), .6)], d)


# name: (sound, loudest sample, random state, silence first). The silence before a death is the time
# it takes to roll into what kills.
SOUNDS = {
    'kor': (kor, 0.26, 208745520555909116978795849195383758904, 0),
    'knuff': (knuff, 0.7, 161872383014622975418833047048094379060, 0),
    'magnet': (magnet, 0.55, 261117459875237451554875221905152523519, 0),
    'kolv': (kolv, 0.7, 1319131354029547306865082925422347551, 0),
    'lyft': (lyft, 0.5, 50035796294425604555058707755499470, 0),
    'byte': (byte, 0.5, 146385948926936036427538241811954279, 0),
    'dorr': (dorr, 0.6, 150981427773033844111742908997817537211, 0),
    'hiss-ner': (hiss_ner, 0.55, 93817264501928374650192837465019283, 0),
    'hiss-upp': (hiss_upp, 0.55, 93817264501928374650192837465019283, 0),
    'spegel': (spegel, 0.5, 71263549817263540918273645, 0),
    'band': (rullband, 0.5, 81726354091827364509182736, 0),
    'lykta': (lykta, 0.4, 19283746509182736450918273, 0),
    'frys': (frys, 0.6, 56473829105647382910564738, 0),
    'uttag': (uttag, 0.7, 213648534849748467815698474654031348087, 0),
    'utgang': (utgang, 0.6, 512624878989399968314772729696774480, 0),
    'klar': (klar, 0.75, 213648534849748467815698474654031348087, 0),
    'teleport': (teleport, 0.5, 1213040208013069920066273031676456533, 0),
    'krymp': (krymp, 0.45, 1168301186039544697608560952701335445, 0),
    'laser': (laser, 0.5, 213648534849748467815698474654031348087, 0),
    'spricka': (spricka, 0.65, 74391004399895011339416161278693000101, 0),
    'ras': (ras, 0.6, 462387413333128457679966396943851458, 0),
    'larm': (larm, 0.5, 1234567890123456789012345678901234567, 0),
    'radar': (radar, 0.25, 2345678901234567890123456789012345678, 0),
    'eko': (eko, 0.22, 4567890123456789012345678901234567891, 0),
    'sedd': (sedd, 0.6, 3456789012345678901234567890123456789, 0),
    'dod-eld': (dod_eld, 0.65, 308761909378351478544671953133966037731, 0.1),
    'dod-laser': (dod_laser, 0.72, 4711905103435513808809850144043458376, 0.1),
    'dod-fall': (dod_fall, 0.75, 327459014622507669159055001517520817111, 0),
}

folder = os.path.join(os.path.dirname(__file__), '..', 'tvos', 'BoltMates', 'Sound')
os.makedirs(folder, exist_ok=True)
for name, (make, peak, state, lead) in SOUNDS.items():
    seed(state)
    x = make()
    x = x / np.max(np.abs(x)) * peak
    fade = int(SR * 0.004)
    x[-fade:] *= np.linspace(1, 0, fade)
    x = np.concatenate([np.zeros(int(SR * lead)), x])
    with wave.open(os.path.join(folder, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print(f'{name:10s} {len(x) / SR:.2f}s')
