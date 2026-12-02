/**
 * The Musty mascot — intro, map header, feed header and share card.
 *
 * The artwork is pre-framed so the head inscribes the circle this clips to and
 * the scarf bleeds off the bottom edge, so it fills the frame rather than being
 * letterboxed inside it.
 */
import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { colors } from '../theme/tokens';

const MUSTY_SOURCE = require('../../assets/musty.png');

interface MustyAvatarProps {
  size: number;
  /** Intro screen frames the mascot in a 6pt green ring. */
  ring?: boolean;
}

export function MustyAvatar({ size, ring = false }: MustyAvatarProps) {
  const inner = ring ? size - 12 : size;
  return (
    <View
      style={[
        styles.frame,
        { width: size, height: size, borderRadius: size / 2 },
        ring ? styles.ring : null,
      ]}
    >
      <Image source={MUSTY_SOURCE} style={{ width: inner, height: inner }} resizeMode="cover" />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: colors.serenity,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ring: { borderWidth: 6, borderColor: colors.polyGreen },
});
