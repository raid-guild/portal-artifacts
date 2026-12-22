import React from 'react';
import {AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import mediaJson from './media.json';
import timeline from './timeline.json';

type Media = {kind: 'still' | 'video'; file: string};
const media = mediaJson as {
  shots: Record<string, Media>;
  audio: string | null;
};
const {fps, end, shots} = timeline;
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const sand = '#f0d7b3';
const ink = '#0b0a09';
const time = (seconds: number) => Math.round(seconds * fps);
const picture = {position: 'absolute', inset: '92px 0', overflow: 'hidden', backgroundColor: ink} as const;
const fill = {width: '100%', height: '100%', objectFit: 'cover'} as const;
const texture = staticFile('branding/grain.png');
const smokeCut = time(45);
const warningStart = time(45.43);
const wipeDirections: Record<string, number> = {flowers: 1, jar: -1, worms: 1};

function Grain({strength = 0.34}: {strength?: number}) {
  const cycle = Math.floor(useCurrentFrame() / 3);
  return (
    <AbsoluteFill style={{
      pointerEvents: 'none',
      backgroundImage: `url("${texture}")`,
      backgroundPosition: `${cycle * 37 % 128}px ${cycle * 53 % 128}px`,
      opacity: strength,
    }}/>
  );
}

function OpeningSignal({name, cue}: {name: string; cue: number}) {
  const f = useCurrentFrame() - time(cue);
  const opacity = interpolate(f, [0, 5, 37, 49], [0, .9, .9, 0], clamp);
  if (opacity === 0) return null;
  return (
    <div style={{
      position: 'absolute', top: 30, left: 41, display: 'flex', alignItems: 'center',
      gap: 11, color: sand, fontFamily: 'Ubuntu Mono', fontSize: 15, letterSpacing: 2.2,
      opacity, textShadow: '0 1px 9px black',
    }}>
      <span style={{height: 6, width: 6, background: sand, borderRadius: '50%', boxShadow: '0 0 8px #eab37d'}}/>
      {name}
    </div>
  );
}

function SignalBreak() {
  const frame = useCurrentFrame();
  if (frame < smokeCut || frame >= warningStart) return null;
  const afterCut = frame - smokeCut;
  return (
    <AbsoluteFill style={{backgroundColor: ink}}>
      {afterCut < 4 && <div style={{
        position: 'absolute', top: '50%', left: 0, right: 0, height: 2,
        background: 'linear-gradient(90deg, transparent, #c27842 25%, #ffcf89 50%, #c27842 75%, transparent)',
        boxShadow: '0 0 9px #f4a85e66',
        transform: `scaleX(${[.94, .58, .23, .05][afterCut]})`,
        opacity: [1, .78, .51, .34][afterCut],
      }}/>}
    </AbsoluteFill>
  );
}

function CutWipe({direction}: {direction: number}) {
  const frame = useCurrentFrame();
  if (frame >= 4) return null;
  const edge = [14, 47, 81, 106][frame];
  const angle = direction === 1 ? 102 : 258;
  return <AbsoluteFill style={{
    background: `linear-gradient(${angle}deg, transparent ${edge - 10}%, #d4a47866 ${edge - 2}%, #3d2419 ${edge}%, #110e0d ${edge + 2}%)`,
  }}/>;
}

function Shot({id, move, frames}: {id: string; move: string; frames: number}) {
  const f = useCurrentFrame();
  const take = media.shots[id];
  const t = f / Math.max(1, frames - 1);
  const pan = move === 'pan-right' || move === 'pan-left';
  let scale = 1;
  if (move === 'push') scale += t * .045;
  if (move === 'pull') scale += (1 - t) * .045;
  if (pan) scale = 1.035;
  const x = pan ? (t - .5) * 26 * (move === 'pan-right' ? -1 : 1) : 0;
  const fadeIn = id === 'dawn' ? interpolate(f, [0, 27], [0, 1], clamp)
    : id === 'lastlight' ? interpolate(f, [0, 10], [0, 1], clamp) : 1;
  const collapse = id === 'sunset' ? interpolate(f, [frames - 3, frames - 2, frames - 1],
    [1, .16, .013], clamp) : 1;

  return (
    <AbsoluteFill style={{opacity: fadeIn, transform: collapse < 1 ? `scaleY(${collapse})` : undefined}}>
      {take?.kind === 'video' && (
        <OffthreadVideo src={staticFile(take.file)} muted style={fill}/>
      )}
      {take?.kind === 'still' && (
        <Img src={staticFile(take.file)} style={{...fill, transform: `translateX(${x}px) scale(${scale})`}}/>
      )}
      {!take && (
        <AbsoluteFill style={{
          display: 'grid', placeItems: 'center', backgroundColor: '#201916', color: sand,
          font: '18px Ubuntu Mono', letterSpacing: 3,
        }}>
          SHOT PENDING &middot; {id.toUpperCase()}
        </AbsoluteFill>
      )}
      <AbsoluteFill style={{
        pointerEvents: 'none',
        background: 'radial-gradient(ellipse at 51% 48%, transparent 53%, #0d0b0a17 83%, #0d0b0a42 100%)',
      }}/>
      <Grain />
      {id === 'dish' && <OpeningSignal name="TYRELL CONTROL · INCOMING" cue={.75}/>}
      {id === 'smoke' && <OpeningSignal name="SURVEY CONTROL · INCOMING" cue={.45}/>}
      {wipeDirections[id] && <CutWipe direction={wipeDirections[id]}/>}
    </AbsoluteFill>
  );
}

function Title() {
  const f = useCurrentFrame();
  const titleScale = interpolate(f, [0, 5], [1.022, 1], clamp);
  const tagline = interpolate(f, [7, 14], [0, 1], clamp);
  const brand = interpolate(f, [22, 36], [0, 1], clamp);
  return (
    <AbsoluteFill style={{
      background: 'radial-gradient(ellipse at 50% 27%, #2e2119 0%, #191410 48%, #0b0a09 100%)',
      color: sand, textAlign: 'center', alignItems: 'center',
    }}>
      <Grain strength={.45}/>
      <div style={{position: 'absolute', top: 118, transform: `scale(${titleScale})`}}>
        <div style={{
          fontFamily: 'Venture Beyond', fontSize: 88, fontWeight: 750, lineHeight: 1.02,
          fontStretch: '115%', letterSpacing: -3, whiteSpace: 'nowrap',
        }}>
          THE LONG CROSSING
        </div>
        <div style={{background: '#be8259', width: 68, height: 1, margin: '24px auto 21px', opacity: tagline}}/>
        <div style={{
          fontFamily: 'Ubuntu Mono', fontSize: 20, textTransform: 'uppercase', letterSpacing: 4,
          color: '#e5bf94', opacity: tagline,
        }}>
          How far will you stray?
        </div>
      </div>
      <div style={{
        position: 'absolute', top: 333, opacity: brand, display: 'grid',
        justifyItems: 'center', gap: 12, fontFamily: 'Ubuntu Mono',
      }}>
        <div style={{fontSize: 20, letterSpacing: 1}}>
          <span style={{color: '#e8a56f'}}>PLAY NOW</span>
          <span style={{color: '#b88463'}}> · </span>
          artifacts.raidguild.org/the-long-crossing
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: 10, color: '#d7b6a0'}}>
          <Img src={staticFile('branding/raidguild-symbol.svg')} style={{
            width: 28, height: 27, objectFit: 'contain', filter: 'invert(1) sepia(.22) saturate(.75)',
          }}/>
          <span style={{fontSize: 14, letterSpacing: 1.3}}>BUILT BY RAIDGUILD</span>
        </div>
      </div>
    </AbsoluteFill>
  );
}

export function Animatic() {
  return (
    <AbsoluteFill style={{backgroundColor: ink}}>
      <style>{`
        @font-face {
          font-family: "Ubuntu Mono";
          src: url("${staticFile('branding/UbuntuMono-Regular.woff2')}") format("woff2");
        }
        @font-face {
          font-family: "Venture Beyond";
          src: url("${staticFile('branding/VentureBeyond-Latin.woff2')}") format("woff2");
          font-weight: 100 900;
          font-stretch: 75% 125%;
        }
      `}</style>
      {media.audio && <Audio src={staticFile(media.audio)}/>}
      <div style={picture}>
        {shots.map(({id, at, move}, i) => {
          const frames = time(shots[i + 1]?.at ?? end) - time(at);
          return (
            <Sequence key={id} name={id} from={time(at)} durationInFrames={frames}>
              {id === 'title' ? <Title/> : id === 'black' ? null : <Shot id={id} move={move} frames={frames}/>}
            </Sequence>
          );
        })}
        <SignalBreak/>
      </div>
    </AbsoluteFill>
  );
}
