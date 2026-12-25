import 'package:flutter/material.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/track_painting.dart';

/// All of today's list as one lap: the baton is as far round as you are.
class LapTrack extends StatelessWidget {
  const LapTrack({super.key, required this.done, required this.total});

  /// Null while there is nothing to count: loading, or a failed request.
  final int? done;
  final int? total;

  /// The infield, as a share of the oval's width.
  static const double _infield = 0.56 * 0.44;

  /// Whether the count is too tall to sit inside the oval: on a narrow screen,
  /// or with large text. It then goes beside the oval, or below at large text.
  static bool _countGoesOutside(BuildContext context, double width) {
    final scaler = MediaQuery.textScalerOf(context);
    return _countHeight(scaler, 50) > _ovalWidth(width) * _infield;
  }

  /// With the numeral at [size], above its line of body text.
  static double _countHeight(TextScaler scaler, double size) =>
      scaler.scale(size) * 0.92 + scaler.scale(16) * 1.35;

  /// Height this takes at [width], so the header can reserve it.
  static double heightFor(BuildContext context, double width) {
    final oval = _ovalWidth(width) * 0.56;
    if (!_countGoesOutside(context, width)) return oval + AppSpacing.s24;
    if (_countFitsBeside(context)) return oval * 0.44 + AppSpacing.s24;
    return oval * 0.6 +
        AppSpacing.s24 +
        AppSpacing.s12 +
        // Rounded up: a line box is laid out on whole pixels.
        (MediaQuery.textScalerOf(context).scale(34) * 1.2).ceilToDouble();
  }

  static bool _countFitsBeside(BuildContext context) =>
      MediaQuery.textScalerOf(context).scale(1) <= 1.3;

  static double _ovalWidth(double width) => width > 460 ? 460 : width;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final colors = TrackColors.of(context);
    final done = this.done;
    final total = this.total;
    final hasCount = done != null && total != null && total > 0;
    final label = hasCount
        ? '$done of $total done'
        : total == 0
        ? 'On your marks'
        : null;

    return Semantics(
      label: label,
      excludeSemantics: true,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final outside = _countGoesOutside(context, constraints.maxWidth);
          final beside = outside && _countFitsBeside(context);
          final width =
              _ovalWidth(constraints.maxWidth) *
              (beside
                  ? 0.44
                  : outside
                  ? 0.6
                  : 1);

          final oval = SizedBox(
            width: width,
            height: width * 0.56,
            child: RepaintBoundary(
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: hasCount ? done / total : 0),
                duration: prefersReducedMotion(context)
                    ? Duration.zero
                    : AppMotion.durationEntrance,
                curve: Curves.easeInOutCubic,
                builder: (context, value, child) => CustomPaint(
                  painter: _LapPainter(
                    // No baton until there is a list to be anywhere on.
                    progress: total == null ? null : value,
                    colors: colors,
                  ),
                  child: child,
                ),
                child: outside || label == null
                    ? const SizedBox.expand()
                    : Center(
                        child: hasCount
                            ? _Count(
                                done: done,
                                total: total,
                                isLarge:
                                    _countHeight(
                                      MediaQuery.textScalerOf(context),
                                      64,
                                    ) <=
                                    width * _infield,
                              )
                            : Text(
                                'On your\nmarks',
                                textAlign: TextAlign.center,
                                style: text.headlineSmall?.copyWith(
                                  color: colors.onTrack,
                                ),
                              ),
                      ),
              ),
            ),
          );

          return Padding(
            padding: const EdgeInsets.only(top: AppSpacing.s24),
            child: switch (label) {
              final label? when beside => Row(
                children: [
                  oval,
                  const SizedBox(width: AppSpacing.s20),
                  Expanded(
                    child: Text(
                      label,
                      maxLines: 2,
                      style: text.headlineSmall?.copyWith(
                        color: colors.onTrack,
                      ),
                    ),
                  ),
                ],
              ),
              final label? when outside => Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  oval,
                  const SizedBox(height: AppSpacing.s12),
                  Text(
                    label,
                    maxLines: 1,
                    style: AppType.fit(
                      text.headlineLarge!.copyWith(color: colors.onTrack),
                      // One line, so it has to fit as a whole.
                      label.replaceAll(' ', '\u00A0'),
                      maxWidth: constraints.maxWidth,
                      scaler: MediaQuery.textScalerOf(context),
                    ).copyWith(height: 1.1),
                  ),
                ],
              ),
              _ => Align(alignment: Alignment.topLeft, child: oval),
            },
          );
        },
      ),
    );
  }
}

class _Count extends StatelessWidget {
  const _Count({
    required this.done,
    required this.total,
    required this.isLarge,
  });

  final int done;
  final int total;
  final bool isLarge;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final ink = TrackColors.of(context).onTrack;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          '$done',
          style: (isLarge ? text.displayLarge : text.displayMedium)?.copyWith(
            color: ink,
            height: 0.92,
            fontVariations: AppType.axes(width: 130, weight: 850),
          ),
        ),
        Text('of $total done', style: text.titleMedium?.copyWith(color: ink)),
      ],
    );
  }
}

class _LapPainter extends CustomPainter {
  _LapPainter({required this.progress, required this.colors});

  final double? progress;
  final TrackColors colors;

  @override
  void paint(Canvas canvas, Size size) {
    final band = size.height * 0.28;
    final path = stadiumPath((Offset.zero & size).deflate(band / 2 + 1));
    final style = TrackStyle(
      surface: colors.track,
      line: colors.laneOn(colors.track, strength: 0.8),
      width: band,
      // Fewer lanes when small, or the baton would be a hairline.
      lanes: size.height < 100 ? 3 : 5,
      lineWidth: size.height < 100 ? 1.4 : 1.8,
    );
    paintTrack(canvas, path, style);

    // The start and finish line, where the lap begins and closes.
    final x = size.width / 2;
    canvas.drawLine(
      Offset(x, size.height - band - 1),
      Offset(x, size.height - 1),
      Paint()
        ..color = colors.onTrack
        ..strokeWidth = 5,
    );

    final progress = this.progress;
    if (progress == null) return;
    final metric = path.computeMetrics().first;
    final thickness = style.batonWidth + 1;
    // A finished lap stops a hair short of closing, so its end stays visible.
    final length = metric.length - thickness - 7;
    final from = thickness / 2 + 5;
    paintLaneSegment(
      canvas,
      metric,
      from: from,
      to: from + thickness * 0.4 + (length - thickness * 0.4) * progress,
      thickness: thickness,
      color: colors.baton,
    );
  }

  @override
  bool shouldRepaint(_LapPainter old) =>
      old.progress != progress || old.colors != colors;
}
