import 'package:flutter/material.dart';

class AppSpacing {
  AppSpacing._();
  static const double s4 = 4.0;
  static const double s8 = 8.0;
  static const double s12 = 12.0;
  static const double s16 = 16.0;
  static const double s20 = 20.0;
  static const double s24 = 24.0;
  static const double s32 = 32.0;
  static const double s48 = 48.0;
}

/// Widths at which layouts restructure, in logical pixels of available space.
class AppLayout {
  AppLayout._();

  /// From here on, navigation moves to the side and columns split.
  static const double wide = 840.0;

  /// Longest comfortable line for lists and forms.
  static const double contentMaxWidth = 640.0;

  /// Two columns side by side.
  static const double columnsMaxWidth = 1000.0;
  static const double formMaxWidth = 480.0;

  /// Side padding that keeps content no wider than [maxWidth].
  static double gutter(double available, {double maxWidth = contentMaxWidth}) {
    final spare = (available - maxWidth) / 2;
    return spare > AppSpacing.s24 ? spare : AppSpacing.s24;
  }
}

class AppRadii {
  AppRadii._();
  static const double small = 8.0;
  static const double medium = 16.0;
  static const double pill = 24.0;
  static const double sheet = 32.0;
  static const double circle = 999.0;

  static final BorderRadius smallRadius = BorderRadius.circular(small);
  static final BorderRadius mediumRadius = BorderRadius.circular(medium);
  static final BorderRadius pillRadius = BorderRadius.circular(pill);
  static final BorderRadius stadiumRadius = BorderRadius.circular(circle);
  static const BorderRadius sheetRadius = BorderRadius.vertical(
    top: Radius.circular(sheet),
  );
}

class AppShadows {
  AppShadows._();

  /// For the few things that float over content: toasts and the add button.
  static BoxShadow floating(ColorScheme colorScheme) {
    return BoxShadow(
      offset: const Offset(0, 8),
      blurRadius: 24,
      color: colorScheme.shadow.withValues(alpha: 0.18),
    );
  }
}

class AppMotion {
  AppMotion._();
  static const Duration durationFast = Duration(milliseconds: 200);
  static const Duration durationStandard = Duration(milliseconds: 300);

  /// A baton moving along a track, or a header settling.
  static const Duration durationTravel = Duration(milliseconds: 700);

  /// Brand moments only: onboarding and launch.
  static const Duration durationEntrance = Duration(milliseconds: 1100);

  /// One lap of a loading track.
  static const Duration durationLap = Duration(milliseconds: 1400);

  static const Curve enterCurve = Curves.easeOutCubic;
  static const Curve transitionCurve = Curves.easeInOutQuart;

  /// Responds to a finger: quick, with a slight overshoot.
  static final SpringDescription pressSpring =
      SpringDescription.withDampingRatio(mass: 1, stiffness: 520, ratio: 0.62);

  /// Moves things to a new place: settles without bouncing.
  static final SpringDescription settleSpring =
      SpringDescription.withDampingRatio(mass: 1, stiffness: 260, ratio: 0.92);
}

/// The display face and its two axes.
///
/// Anybody is variable in width (50 to 150) and weight (100 to 900). Flutter
/// ignores `fontWeight` on a variable font's axis, so set both here.
class AppType {
  AppType._();

  static const String display = 'Anybody';

  static List<FontVariation> axes({double width = 105, double weight = 750}) =>
      [FontVariation('wdth', width), FontVariation('wght', weight)];

  /// Headers ask again on every frame of a scroll, always the same question.
  static final _fitted =
      <(String, double?, double, TextScaler, double, double), double>{};

  /// The widest letters, up to [width], at which every word of [text] fits
  /// [maxWidth] on a line of its own.
  ///
  /// Large text on a narrow screen gets narrower letters instead of words
  /// broken in the middle. The size the reader chose is never reduced.
  static double widthThatFits(
    TextStyle style,
    String text, {
    required double maxWidth,
    required TextScaler scaler,
    double width = 108,
    double weight = 800,
  }) {
    final key = (text, style.fontSize, maxWidth, scaler, width, weight);
    if (_fitted[key] case final known?) return known;
    if (_fitted.length > 60) _fitted.clear();

    final words = text.split(RegExp(r'[ \n]+')).join('\n');
    for (var candidate = width; candidate > 50; candidate -= 8) {
      final painter = TextPainter(
        text: TextSpan(
          text: words,
          style: style.copyWith(
            fontVariations: axes(width: candidate, weight: weight),
          ),
        ),
        textDirection: TextDirection.ltr,
        textScaler: scaler,
      )..layout();
      final widest = painter.width;
      painter.dispose();
      if (widest <= maxWidth) return _fitted[key] = candidate;
    }
    return _fitted[key] = 50;
  }

  /// [style] at [widthThatFits].
  static TextStyle fit(
    TextStyle style,
    String text, {
    required double maxWidth,
    required TextScaler scaler,
    double width = 108,
    double weight = 800,
  }) => style.copyWith(
    fontVariations: axes(
      width: widthThatFits(
        style,
        text,
        maxWidth: maxWidth,
        scaler: scaler,
        width: width,
        weight: weight,
      ),
      weight: weight,
    ),
  );
}
