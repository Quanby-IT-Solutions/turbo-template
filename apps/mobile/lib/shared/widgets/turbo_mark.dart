import 'package:flutter/material.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/track_painting.dart';

/// The app's mark: a track oval with the baton leaving the top bend.
///
/// Drawn on a [TrackColors.track] surface. [progress] moves the baton around
/// the lap, so the same mark is also the launch and loading indicator.
class TurboMark extends StatelessWidget {
  const TurboMark({super.key, this.size = 72, this.progress = 0.3, this.on});

  final double size;
  final double progress;

  /// The surface behind the mark. Defaults to the theme's track color.
  final Color? on;

  @override
  Widget build(BuildContext context) {
    final colors = TrackColors.of(context);
    final surface = on ?? colors.track;
    return ExcludeSemantics(
      child: CustomPaint(
        size: Size(size * 1.36, size),
        painter: TurboMarkPainter(
          progress: progress,
          surface: surface,
          line: colors.onTrack,
          baton: colors.baton,
        ),
      ),
    );
  }
}

class TurboMarkPainter extends CustomPainter {
  TurboMarkPainter({
    required this.progress,
    required this.surface,
    required this.line,
    required this.baton,
  });

  final double progress;
  final Color surface;
  final Color line;
  final Color baton;

  @override
  void paint(Canvas canvas, Size size) {
    final band = size.height * 0.36;
    final path = stadiumPath((Offset.zero & size).deflate(band / 2 + 1));
    final style = TrackStyle(
      surface: surface,
      line: line,
      width: band,
      lanes: 3,
      lineWidth: size.height * 0.035,
    );
    paintTrack(canvas, path, style);
    final metric = path.computeMetrics().first;
    final head = progress * metric.length;
    paintLaneSegment(
      canvas,
      metric,
      from: head - metric.length * 0.2,
      to: head,
      thickness: band / 3 + style.lineWidth,
      color: baton,
    );
  }

  @override
  bool shouldRepaint(TurboMarkPainter old) =>
      old.progress != progress ||
      old.surface != surface ||
      old.line != line ||
      old.baton != baton;
}
