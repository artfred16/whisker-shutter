import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { fitContain, type Size } from '../utils/geometry';

type Props = {
  /** Aspect ratio (width / height) of the content to display. */
  ratio: number;
  /** Render the content given the fitted pixel size. */
  children: (size: Size) => ReactNode;
  padded?: boolean;
};

/**
 * A flexible preview area that centers content of a given aspect ratio inside
 * whatever space it's given, on a neutral backdrop.
 */
export function Stage({ ratio, children, padded = true }: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ width, height });
  };
  const size = fitContain(ratio, box.width, box.height, padded ? spacing.lg : 0);
  return (
    <View style={styles.stage} onLayout={onLayout}>
      {size.width > 1 && size.height > 1 ? (
        <View
          style={[
            styles.frame,
            { width: size.width, height: size.height },
          ]}
        >
          {children(size)}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  frame: {
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.checkerB,
  },
});
