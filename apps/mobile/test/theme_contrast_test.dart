import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/flex_theme_config.dart';
import 'package:mobile/core/theme/track_colors.dart';

/// Every scheme is a different track surface, so each is checked: text at
/// 4.5:1, and the parts of a control or picture that carry meaning at 3:1.
void main() {
  double contrast(Color a, Color b) {
    final (x, y) = (a.computeLuminance(), b.computeLuminance());
    return (math.max(x, y) + 0.05) / (math.min(x, y) + 0.05);
  }

  for (final scheme in AppColorScheme.values) {
    for (final theme in [
      FlexThemeConfig.light(scheme),
      FlexThemeConfig.dark(scheme),
    ]) {
      test('${scheme.name} ${theme.brightness.name}', () {
        final colors = theme.colorScheme;
        final track = theme.extension<TrackColors>()!;
        final text = <String, (Color, Color)>{
          'on track': (track.onTrack, track.track),
          'on clay': (track.onTrack, track.clay),
          'on infield': (track.onTrack, track.infield),
          'on baton': (track.onBaton, track.baton),
          'on done': (track.onDone, track.done),
          'done count': (track.done, colors.surface),
          'body': (colors.onSurface, colors.surface),
          'secondary': (colors.onSurfaceVariant, colors.surface),
          'secondary on card': (
            colors.onSurfaceVariant,
            colors.surfaceContainerLow,
          ),
          'field label': (colors.onSurfaceVariant, colors.surfaceContainer),
          'primary button': (colors.onPrimary, colors.primary),
          'link': (colors.primary, colors.surface),
          'link on card': (colors.primary, colors.surfaceContainerLow),
          'error': (colors.error, colors.surface),
          'error button': (colors.onError, colors.error),
          'toast': (colors.onInverseSurface, colors.inverseSurface),
          'disabled button': (
            colors.onSurfaceVariant,
            colors.surfaceContainerHighest,
          ),
        };
        final graphics = <String, (Color, Color)>{
          'baton on track': (track.baton, track.track),
          'baton on infield': (track.baton, track.infield),
          'check outline': (colors.outline, colors.surface),
        };
        text.forEach((name, pair) {
          expect(
            contrast(pair.$1, pair.$2),
            greaterThanOrEqualTo(4.5),
            reason: name,
          );
        });
        graphics.forEach((name, pair) {
          expect(
            contrast(pair.$1, pair.$2),
            greaterThanOrEqualTo(3),
            reason: name,
          );
        });
      });
    }
  }

  test('letters get narrower until the longest word fits', () {
    double widthFor(String text, double available) => AppType.widthThatFits(
      const TextStyle(fontSize: 40),
      text,
      maxWidth: available,
      scaler: TextScaler.noScaling,
    );
    expect(widthFor('Settings', 2000), 108);
    // The test font ignores the width axis, so nothing narrower helps either.
    expect(widthFor('Settings', 10), 50);
    // Words wrap, so only the longest one counts.
    expect(widthFor('one two six ten', 200), 108);
  });
}
