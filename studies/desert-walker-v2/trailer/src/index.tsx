import React from 'react';
import {registerRoot, Composition} from 'remotion';
import {Animatic} from './animatic';
import timeline from './timeline.json';

const Root = () => (
  <Composition
    id="LongCrossingAnimatic"
    component={Animatic}
    fps={timeline.fps}
    width={1280}
    height={720}
    durationInFrames={timeline.fps * timeline.end}
  />
);

registerRoot(Root);
