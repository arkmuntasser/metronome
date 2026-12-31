import { Component, type ReactNode, Suspense, lazy } from 'react';
import type { FrogStyle } from './styles';
import { BatonView } from '../../src/ui/BatonView';
import { Frog } from '../../src/ui/frog/Frog';
import { StorybookFrog } from './StorybookFrog';
import type { FrogViewProps } from './useConductorLoop';

// The experiments with big runtimes are only downloaded when picked.
const RiveFrog = lazy(() => import('./rive/RiveFrog'));
const ThreeFrog = lazy(() => import('./three/ThreeFrog'));

/** If an experimental renderer fails (no WebGL, file won't load…), fall back to the storybook frog. */
class Fallback extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn('Frog renderer failed, falling back to storybook', e);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function FrogStage({ style, ...props }: FrogViewProps & { style: FrogStyle }) {
  switch (style) {
    case 'classic':
      return <Frog {...props} />;
    case 'storybook':
      return <StorybookFrog {...props} />;
    case 'rive':
    case 'three': {
      const View = style === 'rive' ? RiveFrog : ThreeFrog;
      return (
        <Fallback key={style} fallback={<StorybookFrog {...props} />}>
          <Suspense fallback={<BatonView {...props} />}>
            <View {...props} />
          </Suspense>
        </Fallback>
      );
    }
  }
}
