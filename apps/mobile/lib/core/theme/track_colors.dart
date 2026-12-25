import 'package:flutter/material.dart';

/// Colors of the running-track identity that [ColorScheme] has no role for.
///
/// A big flat [track] surface carries parallel lanes, and one [baton] on it
/// shows where you are. [clay] and [infield] are the other two surfaces, used
/// by onboarding scenes and by completed work.
@immutable
class TrackColors extends ThemeExtension<TrackColors> {
  const TrackColors({
    required this.track,
    required this.clay,
    required this.infield,
    required this.onTrack,
    required this.baton,
    required this.onBaton,
    required this.done,
    required this.onDone,
  });

  /// Full-bleed header and brand surface.
  final Color track;

  /// Second onboarding surface.
  final Color clay;

  /// Third onboarding surface.
  final Color infield;

  /// Text and lane lines on [track], [clay] and [infield].
  final Color onTrack;

  /// The one accent: progress, position, the active tab.
  final Color baton;
  final Color onBaton;

  /// Finished work, on the normal page surface.
  final Color done;
  final Color onDone;

  /// Lane line color on [surface]: solid, because lanes are painted as nested
  /// strokes and a see-through line would show the stroke underneath.
  Color laneOn(Color surface, {double strength = 0.34}) =>
      Color.alphaBlend(onTrack.withValues(alpha: strength), surface);

  /// The same surfaces for a dark room: deeper, so a full-bleed header does not
  /// glare over a near-black page.
  TrackColors dimmed() {
    Color deeper(Color color) =>
        Color.lerp(color, const Color(0xFF05060C), 0.38)!;
    return copyWith(
      track: deeper(track),
      clay: deeper(clay),
      infield: deeper(infield),
    );
  }

  static const _chalk = Color(0xFFFFFFFF);
  static const _ink = Color(0xFF14131A);

  static const fallback = TrackColors(
    track: Color(0xFF1733C8),
    clay: Color(0xFFC23A14),
    infield: Color(0xFF0A5440),
    onTrack: _chalk,
    baton: Color(0xFFFF7043),
    onBaton: _ink,
    done: Color(0xFF0B6B4F),
    onDone: _chalk,
  );

  /// The theme's track colors, or the default ones where a widget is shown
  /// without the app theme.
  static TrackColors of(BuildContext context) =>
      Theme.of(context).extension<TrackColors>() ?? fallback;

  @override
  TrackColors copyWith({
    Color? track,
    Color? clay,
    Color? infield,
    Color? onTrack,
    Color? baton,
    Color? onBaton,
    Color? done,
    Color? onDone,
  }) => TrackColors(
    track: track ?? this.track,
    clay: clay ?? this.clay,
    infield: infield ?? this.infield,
    onTrack: onTrack ?? this.onTrack,
    baton: baton ?? this.baton,
    onBaton: onBaton ?? this.onBaton,
    done: done ?? this.done,
    onDone: onDone ?? this.onDone,
  );

  @override
  TrackColors lerp(TrackColors? other, double t) {
    if (other == null) return this;
    return TrackColors(
      track: Color.lerp(track, other.track, t)!,
      clay: Color.lerp(clay, other.clay, t)!,
      infield: Color.lerp(infield, other.infield, t)!,
      onTrack: Color.lerp(onTrack, other.onTrack, t)!,
      baton: Color.lerp(baton, other.baton, t)!,
      onBaton: Color.lerp(onBaton, other.onBaton, t)!,
      done: Color.lerp(done, other.done, t)!,
      onDone: Color.lerp(onDone, other.onDone, t)!,
    );
  }
}
