import { Image } from 'expo-image';
import React, { useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { colors } from '../../theme/tokens';

/**
 * Stands in for spots with no photo of their own — an aerial of campus. Bundled
 * rather than fetched so it is on screen before the network answers.
 */
const CAMPUS = require('../../../assets/campus.jpg');

interface SpotPhotoProps {
  /** Absolute URL, normally from spotPhotoUrl(). Falls back to the campus aerial. */
  uri?: string;
  style?: StyleProp<ViewStyle>;
  /** Overlays — back button, live pill, rank pill. Rendered above the photo. */
  children?: React.ReactNode;
}

/**
 * A spot's photo, with the campus aerial as its fallback.
 *
 * memory-disk caching means a photo is fetched once per device and then served
 * locally, including across app launches.
 */
export function SpotPhoto({ uri, style, children }: SpotPhotoProps) {
  // A missing object in the bucket is a content mistake, not a user-facing
  // failure — fall back to campus rather than leave an empty rectangle.
  const [failed, setFailed] = useState(false);

  return (
    <View style={[styles.container, style]}>
      <Image
        source={!uri || failed ? CAMPUS : uri}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={200}
        accessible={false}
        onError={() => setFailed(true)}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    // Shows through until the first paint, so a cold load does not flash white.
    backgroundColor: colors.serenity,
  },
});
