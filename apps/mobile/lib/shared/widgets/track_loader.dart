import 'package:flutter/material.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/shared/widgets/track_painting.dart';

/// A baton running laps of a small oval: the app's only spinner.
///
/// With reduced motion the lap is replaced by a soft pulse, so it still shows
/// that something is happening without anything travelling.
class TrackLoader extends StatefulWidget {
  const TrackLoader({
    super.key,
    required this.color,
    this.batonColor,
    this.size = 24,
    this.semanticsLabel = 'Loading',
  });

  final Color color;
  final Color? batonColor;
  final double size;
  final String semanticsLabel;

  @override
  State<TrackLoader> createState() => _TrackLoaderState();
}

class _TrackLoaderState extends State<TrackLoader>
    with SingleTickerProviderStateMixin {
  // `preserve`: a loader that stops looks like a hang. What it draws under
  // reduced motion is decided in build.
  late final AnimationController _lap = AnimationController(
    vsync: this,
    duration: AppMotion.durationLap,
    animationBehavior: AnimationBehavior.preserve,
  )..repeat();

  @override
  void dispose() {
    _lap.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: widget.semanticsLabel,
      child: RepaintBoundary(
        child: CustomPaint(
          size: Size(widget.size * 1.5, widget.size),
          painter: _LoaderPainter(
            lap: _lap,
            still: prefersReducedMotion(context),
            color: widget.color,
            baton: widget.batonColor ?? widget.color,
          ),
        ),
      ),
    );
  }
}

class _LoaderPainter extends CustomPainter {
  _LoaderPainter({
    required this.lap,
    required this.still,
    required this.color,
    required this.baton,
  }) : super(repaint: lap);

  final Animation<double> lap;
  final bool still;
  final Color color;
  final Color baton;

  @override
  void paint(Canvas canvas, Size size) {
    final stroke = size.height * 0.2;
    final path = stadiumPath((Offset.zero & size).deflate(stroke / 2));
    final metric = path.computeMetrics().first;
    canvas.drawPath(
      path,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke
        ..color = color.withValues(alpha: 0.26),
    );
    final pulse = 1 - (lap.value * 2 - 1).abs();
    final head = still ? 0.3 : Curves.easeInOutSine.transform(lap.value);
    final span = still ? 0.3 : 0.16 + 0.2 * pulse;
    paintLaneSegment(
      canvas,
      metric,
      from: (head - span) * metric.length,
      to: head * metric.length,
      thickness: stroke,
      color: still ? baton.withValues(alpha: 0.45 + 0.55 * pulse) : baton,
    );
  }

  @override
  bool shouldRepaint(_LoaderPainter old) =>
      old.still != still || old.color != color || old.baton != baton;
}
