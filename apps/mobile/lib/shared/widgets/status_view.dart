import 'package:flutter/material.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/track_painting.dart';

enum StatusArt {
  /// An open track with the baton waiting at the start.
  ready,

  /// A track with a gap the baton cannot cross.
  broken,
}

/// Fills an area that has nothing to show, and says what to do about it.
///
/// Scrolls when it does not fit, so large text never overflows it.
class StatusView extends StatelessWidget {
  const StatusView({
    super.key,
    required this.art,
    required this.title,
    required this.message,
    this.action,
  });

  final StatusArt art;
  final String title;
  final String message;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.s24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ExcludeSemantics(
                child: TweenAnimationBuilder<double>(
                  tween: Tween(begin: 0, end: 1),
                  duration: prefersReducedMotion(context)
                      ? Duration.zero
                      : AppMotion.durationTravel,
                  curve: AppMotion.enterCurve,
                  builder: (context, value, _) => CustomPaint(
                    size: const Size(double.infinity, 132),
                    painter: _StatusPainter(
                      art: art,
                      progress: value,
                      surface: colors.surface,
                      line: colors.outline,
                      baton: TrackColors.of(context).baton,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.s24),
              Semantics(
                header: true,
                child: Text(title, style: theme.textTheme.headlineMedium),
              ),
              const SizedBox(height: AppSpacing.s8),
              Text(
                message,
                style: theme.textTheme.bodyLarge?.copyWith(
                  color: colors.onSurfaceVariant,
                ),
              ),
              if (action case final action?) ...[
                const SizedBox(height: AppSpacing.s24),
                action,
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusPainter extends CustomPainter {
  _StatusPainter({
    required this.art,
    required this.progress,
    required this.surface,
    required this.line,
    required this.baton,
  });

  final StatusArt art;
  final double progress;
  final Color surface;
  final Color line;
  final Color baton;

  @override
  void paint(Canvas canvas, Size size) {
    const band = 54.0;
    final style = TrackStyle(
      surface: surface,
      line: line,
      width: band,
      lineWidth: 1.5,
    );
    final path = roundedPath(
      [
        const Offset(0, 34),
        Offset(size.width * 0.52, 34),
        Offset(size.width * 0.52, size.height - 34),
        Offset(size.width, size.height - 34),
      ],
      const [32, 32],
    );
    final metric = path.computeMetrics().single;
    final gap = art == StatusArt.broken;
    if (gap) {
      paintTrack(canvas, metric.extractPath(0, metric.length * 0.34), style);
      paintTrack(
        canvas,
        metric.extractPath(metric.length * 0.52, metric.length),
        style,
      );
    } else {
      paintTrack(canvas, path, style);
    }
    paintLaneSegment(
      canvas,
      metric,
      from: 5,
      to: 5 + metric.length * (gap ? 0.3 : 0.16) * progress,
      thickness: style.batonWidth + 2,
      color: baton,
    );
  }

  @override
  bool shouldRepaint(_StatusPainter old) =>
      old.progress != progress ||
      old.art != art ||
      old.surface != surface ||
      old.line != line ||
      old.baton != baton;
}
