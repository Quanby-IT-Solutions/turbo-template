import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/track_painting.dart';

/// The track that runs through all three onboarding scenes.
///
/// It is one path, three viewports wide: an arch to set off from, a check
/// mark, and a spiral that closes around you. Swiping pans along it and runs
/// the baton, so progress is the drawing itself and reverses exactly.
class OnboardingTrack {
  OnboardingTrack(this.size) {
    final w = size.width;
    final h = size.height;
    final unit = math.min(w, h * 0.86);
    band = unit * 0.23;
    path = roundedPath(
      [
        // Scene 1: the arch.
        Offset(0.2 * w, h - startInset),
        Offset(0.2 * w, 0.2 * h),
        Offset(0.7 * w, 0.2 * h),
        Offset(0.7 * w, 0.6 * h),
        // Scene 2: the check mark.
        Offset(1.2 * w, 0.6 * h),
        Offset(1.42 * w, 0.86 * h),
        Offset(1.8 * w, 0.24 * h),
        // Scene 3: the spiral home.
        Offset(2.82 * w, 0.24 * h),
        Offset(2.82 * w, 0.86 * h),
        Offset(2.2 * w, 0.86 * h),
        Offset(2.2 * w, 0.55 * h),
        Offset(2.5 * w, 0.55 * h),
      ],
      [
        unit * 0.25,
        unit * 0.25,
        unit * 0.18,
        unit * 0.16,
        unit * 0.17,
        unit * 0.16,
        unit * 0.24,
        unit * 0.24,
        unit * 0.16,
        unit * 0.16,
      ],
    );
    metric = path.computeMetrics().single;
    stops = [_distanceAt(0.7 * w - 1), _distanceAt(1.7 * w), metric.length];
  }

  /// Room under the start line, above the words.
  static const double startInset = 28;

  /// Whether the picture stands beside the words instead of above them.
  static bool isBeside(Size window) =>
      window.width >= AppLayout.wide || window.width > window.height;

  final Size size;
  late final double band;
  late final Path path;
  late final ui.PathMetric metric;

  /// How far along [metric] the baton rests in each scene.
  late final List<double> stops;

  double _distanceAt(double x) {
    for (var d = 0.0; d < metric.length; d += 6) {
      if (metric.getTangentForOffset(d)!.position.dx >= x) return d;
    }
    return metric.length;
  }

  double batonAt(double page) {
    final index = page.floor().clamp(0, stops.length - 2);
    return ui.lerpDouble(stops[index], stops[index + 1], page - index)!;
  }
}

/// Everything the painter draws, sampled from the controllers each frame.
class OnboardingTrackPainter extends CustomPainter {
  OnboardingTrackPainter({
    required this.track,
    required this.colors,
    required this.pageOf,
    required this.entrance,
    required this.drift,
    required this.parallax,
    required Listenable repaint,
  }) : super(repaint: repaint);

  final OnboardingTrack track;
  final TrackColors colors;
  final double Function() pageOf;
  final Animation<double> entrance;
  final Animation<double> drift;

  /// Off under reduced motion: layers then move as one, and nothing floats.
  final bool parallax;

  /// The three scene surfaces, in order.
  static List<Color> groundsOf(TrackColors colors) => [
    colors.track,
    colors.clay,
    colors.infield,
  ];

  /// The disc behind each scene borrows another scene's ground.
  Color _discColor(int scene) =>
      [colors.clay, colors.track, colors.track][scene];

  @override
  void paint(Canvas canvas, Size size) {
    final page = pageOf().clamp(-0.3, 2.3);
    final w = size.width;
    final h = size.height;

    canvas
      ..save()
      ..clipRect(Offset.zero & size);

    // Scenes meet at a hard edge that follows the finger, like two sheets of
    // colored paper: blending them would pass through colors that belong to
    // neither. Each side paints the same track on its own ground.
    final left = page.floor().clamp(0, 2);
    final edge = (left + 1 - page) * w;
    for (final scene in {left, math.min(left + 1, 2)}) {
      final side = scene == left
          ? Rect.fromLTRB(0, 0, left == 2 ? w : edge, h)
          : Rect.fromLTRB(edge, 0, w, h);
      if (side.width <= 0) continue;
      canvas
        ..save()
        ..clipRect(side)
        ..drawRect(side, Paint()..color = groundsOf(colors)[scene]);
      _paintScene(canvas, size, page, scene);
      canvas.restore();
    }

    _paintTaskChips(canvas, size, page);
    _paintKeyhole(canvas, size, page);
    _paintLooseBatons(canvas, size, page);
    canvas.restore();
  }

  void _paintScene(Canvas canvas, Size size, double page, int scene) {
    final w = size.width;
    final h = size.height;
    final ground = groundsOf(colors)[scene];

    // Far layer: one flat disc per scene, drifting slower than the track.
    const discs = [Offset(0.45, 0.5), Offset(0.74, 0.62), Offset(0.52, 0.52)];
    final grown = scene == 0
        ? Curves.easeOutBack.transform(entrance.value.clamp(0.0, 1.0))
        : 1.0;
    canvas.drawCircle(
      Offset(
        (discs[scene].dx + (scene - page) * (parallax ? 0.62 : 1)) * w,
        discs[scene].dy * h,
      ),
      math.min(w, h) * 0.36 * grown,
      Paint()..color = _discColor(scene),
    );

    // The track and the baton.
    canvas
      ..save()
      ..translate(-page * w, 0);
    final style = TrackStyle(
      surface: ground,
      line: colors.laneOn(ground, strength: 0.86),
      width: track.band,
      lineWidth: math.max(1.6, track.band * 0.022),
    );
    paintTrack(canvas, track.path, style);

    final arrived = Curves.easeInOutCubic.transform(entrance.value);
    final rest = track.batonAt(page.clamp(0.0, 2.0));
    final head = rest * arrived;
    paintLaneSegment(
      canvas,
      track.metric,
      // Clear of the start line: the end is round.
      from: style.batonWidth,
      to: head,
      thickness: style.batonWidth,
      // White on the clay scene, where the baton's own color would sink.
      color: scene == 1 ? colors.onTrack : colors.baton,
    );
    if (scene == 0) {
      // The start line.
      final y = h - OnboardingTrack.startInset;
      canvas.drawLine(
        Offset(0.2 * w - track.band / 2 - 1, y),
        Offset(0.2 * w + track.band / 2 + 1, y),
        Paint()
          ..color = colors.onTrack
          ..strokeWidth = 7,
      );
    }
    canvas.restore();
  }

  /// A slow float that fades out, so the screen comes to rest by itself.
  double _float(double phase) {
    if (!parallax) return 0;
    final t = drift.value;
    return math.sin(t * math.pi * 6 + phase) *
        7 *
        (1 - t) *
        (t * 8).clamp(0, 1);
  }

  void _paintLooseBatons(Canvas canvas, Size size, double page) {
    if (page > 1) return;
    final shown = Curves.easeOutCubic.transform(
      ((entrance.value - 0.45) / 0.55).clamp(0.0, 1.0),
    );
    if (shown == 0) return;
    final w = size.width;
    final near = -page * w * (parallax ? 1.5 : 1);
    void baton(double x, double y, double length, double phase, Color color) {
      final center = Offset(
        x * w + near + (1 - shown) * -90,
        y * size.height + _float(phase),
      );
      final thickness = track.band * 0.17;
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromCenter(center: center, width: length * w, height: thickness),
          Radius.circular(thickness),
        ),
        Paint()..color = color.withValues(alpha: color.a * shown),
      );
    }

    baton(0.45, 0.55, 0.2, 0, colors.onTrack);
    baton(0.41, 0.62, 0.12, 1.4, colors.baton);
    baton(0.47, 0.69, 0.16, 2.6, colors.onTrack);
  }

  /// Three finished tasks that tick one after another as scene two arrives.
  void _paintTaskChips(Canvas canvas, Size size, double page) {
    final delta = 1 - page;
    if (delta.abs() >= 1) return;
    final w = size.width;
    final h = size.height;
    const places = [Offset(0.27, 0.16), Offset(0.36, 0.33), Offset(0.76, 0.86)];
    const lengths = [0.4, 0.3, 0.36];
    for (var i = 0; i < 3; i++) {
      final speed = parallax ? 1.25 + i * 0.22 : 1.0;
      final height = track.band * 0.46;
      final rect = Rect.fromCenter(
        center: Offset(
          places[i].dx * w + delta * w * speed,
          places[i].dy * h + _float(i * 1.9),
        ),
        width: lengths[i] * w,
        height: height,
      );
      final radius = Radius.circular(height / 2);
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect, radius),
        Paint()..color = colors.onTrack,
      );
      final ticked = Curves.easeOutBack.transform(
        ((1 - delta.abs() - 0.45 - i * 0.14) / 0.26).clamp(0.0, 1.0),
      );
      final center = rect.centerLeft + Offset(height / 2, 0);
      final r = height * 0.3;
      canvas.drawCircle(
        center,
        r,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..color = colors.clay,
      );
      if (ticked > 0) {
        canvas.drawCircle(center, r * ticked, Paint()..color = colors.infield);
        final tick = Path()
          ..moveTo(center.dx - r * 0.42, center.dy + r * 0.02)
          ..lineTo(center.dx - r * 0.08, center.dy + r * 0.36)
          ..lineTo(center.dx + r * 0.46, center.dy - r * 0.32);
        final metric = tick.computeMetrics().single;
        canvas.drawPath(
          metric.extractPath(0, metric.length * ticked.clamp(0.0, 1.0)),
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = r * 0.28
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round
            ..color = colors.onTrack,
        );
      }
      final line = Rect.fromLTRB(
        center.dx + height * 0.52,
        rect.center.dy - 2.5,
        rect.right - height * 0.5,
        rect.center.dy + 2.5,
      );
      canvas.drawRRect(
        RRect.fromRectAndRadius(line, const Radius.circular(3)),
        Paint()..color = colors.clay.withValues(alpha: 0.42),
      );
    }
  }

  /// The end of the track turns into a keyhole.
  void _paintKeyhole(Canvas canvas, Size size, double page) {
    final arrival = ((page - 1.55) / 0.45).clamp(0.0, 1.0);
    if (arrival == 0) return;
    final scale = Curves.easeOutBack.transform(arrival);
    final center = Offset(
      (2.5 - page) * size.width,
      0.55 * size.height + _float(0.8) * 0.4,
    );
    final r = track.band * 0.62 * scale;
    canvas.drawCircle(center, r, Paint()..color = colors.baton);
    final hole = Paint()..color = colors.onBaton;
    canvas
      ..drawCircle(center - Offset(0, r * 0.2), r * 0.26, hole)
      ..drawPath(
        Path()
          ..moveTo(center.dx - r * 0.13, center.dy - r * 0.12)
          ..lineTo(center.dx + r * 0.13, center.dy - r * 0.12)
          ..lineTo(center.dx + r * 0.24, center.dy + r * 0.5)
          ..lineTo(center.dx - r * 0.24, center.dy + r * 0.5)
          ..close(),
        hole,
      );
  }

  @override
  bool shouldRepaint(OnboardingTrackPainter old) =>
      old.track != track || old.colors != colors || old.parallax != parallax;
}

/// Where you are in the introduction: a straight lane with the same baton.
class OnboardingProgress extends StatelessWidget {
  const OnboardingProgress({
    super.key,
    required this.controller,
    required this.pageOf,
    required this.count,
    required this.current,
    required this.onSelect,
  });

  final PageController controller;
  final double Function() pageOf;
  final int count;
  final int current;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    final colors = TrackColors.of(context);
    return Semantics(
      label: 'Page ${current + 1} of $count',
      onIncrease: current < count - 1 ? () => onSelect(current + 1) : null,
      onDecrease: current > 0 ? () => onSelect(current - 1) : null,
      value: '${current + 1}',
      increasedValue: '${current + 2}',
      decreasedValue: '$current',
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapUp: (details) {
          final width = context.size?.width ?? 1;
          final index = (details.localPosition.dx / width * count).floor();
          onSelect(index.clamp(0, count - 1));
        },
        child: SizedBox(
          height: 48,
          child: CustomPaint(
            size: Size.infinite,
            painter: _ProgressPainter(
              pageOf: pageOf,
              count: count,
              line: colors.onTrack,
              repaint: controller,
            ),
          ),
        ),
      ),
    );
  }
}

class _ProgressPainter extends CustomPainter {
  _ProgressPainter({
    required this.pageOf,
    required this.count,
    required this.line,
    required Listenable repaint,
  }) : super(repaint: repaint);

  final double Function() pageOf;
  final int count;
  final Color line;

  @override
  void paint(Canvas canvas, Size size) {
    final y = size.height / 2;
    final page = pageOf().clamp(0.0, count - 1.0);
    final step = size.width / count;
    // The leading edge runs ahead of the trailing one between two pages.
    final into = page - page.floor();
    final from =
        (page.floor() + AppMotion.transitionCurve.transform(into)) * step;
    final to = (page.floor() + 1 + AppMotion.enterCurve.transform(into)) * step;
    final paint = Paint()
      ..strokeCap = StrokeCap.round
      ..strokeWidth = 3
      ..color = line.withValues(alpha: 0.4);
    for (var i = 0; i < count; i++) {
      canvas.drawLine(
        Offset(i * step + 5, y),
        Offset((i + 1) * step - 5, y),
        paint,
      );
    }
    canvas.drawLine(
      Offset(from + 6, y),
      Offset(math.min(to, size.width) - 6, y),
      paint
        ..strokeWidth = 9
        ..color = line,
    );
  }

  @override
  bool shouldRepaint(_ProgressPainter old) =>
      old.line != line || old.count != count;
}

/// The scene colors behind the whole screen, split where the track is.
class OnboardingGroundPainter extends CustomPainter {
  OnboardingGroundPainter({
    required this.colors,
    required this.pageOf,
    required Listenable repaint,
  }) : super(repaint: repaint);

  final TrackColors colors;
  final double Function() pageOf;

  @override
  void paint(Canvas canvas, Size size) {
    final page = pageOf().clamp(0.0, 2.0);
    final grounds = OnboardingTrackPainter.groundsOf(colors);
    final left = page.floor();
    // Beside the words, the picture is its own pane and fills itself.
    final pane = OnboardingTrack.isBeside(size) ? size.width / 2 : size.width;
    final edge = (left + 1 - page) * pane;
    canvas.drawRect(Offset.zero & size, Paint()..color = grounds[left]);
    if (left < 2 && edge < pane) {
      canvas.drawRect(
        Rect.fromLTRB(edge, 0, size.width, size.height),
        Paint()..color = grounds[left + 1],
      );
    }
  }

  @override
  bool shouldRepaint(OnboardingGroundPainter old) => old.colors != colors;
}
