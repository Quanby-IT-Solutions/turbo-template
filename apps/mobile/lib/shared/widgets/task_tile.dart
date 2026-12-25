import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';

/// A task: tick it, open it, or swipe it away.
class TaskTile extends StatelessWidget {
  final Key tileKey;
  final String title;
  final bool isCompleted;
  final ValueChanged<bool?> onToggle;
  final VoidCallback onDismissed;
  final Future<bool?> Function() confirmDismiss;

  /// Opens the task, where it can also be deleted without swiping.
  final VoidCallback? onTap;

  const TaskTile({
    super.key,
    required this.tileKey,
    required this.title,
    required this.isCompleted,
    required this.onToggle,
    required this.onDismissed,
    required this.confirmDismiss,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;

    return Dismissible(
      key: tileKey,
      direction: DismissDirection.endToStart,
      onUpdate: (details) {
        // Once, at the point where letting go would delete.
        if (details.reached != details.previousReached) {
          HapticFeedback.selectionClick();
        }
      },
      background: _DeleteBackground(color: colors.error, ink: colors.onError),
      confirmDismiss: (_) => confirmDismiss(),
      onDismissed: (_) => onDismissed(),
      child: Material(
        color: colors.surface,
        child: TaskRow(
          title: title,
          isCompleted: isCompleted,
          onToggle: onToggle,
          onTap: onTap,
        ),
      ),
    );
  }
}

class _DeleteBackground extends StatelessWidget {
  const _DeleteBackground({required this.color, required this.ink});

  final Color color;
  final Color ink;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.s4),
      child: DecoratedBox(
        decoration: ShapeDecoration(color: color, shape: const StadiumBorder()),
        child: Align(
          alignment: AlignmentDirectional.centerEnd,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s24),
            child: Icon(Icons.delete_outline_rounded, color: ink),
          ),
        ),
      ),
    );
  }
}

/// The content of a task: a check, and a title that gets struck through.
class TaskRow extends StatelessWidget {
  /// Space between the row's edge and the check, for lining it up with text.
  static const double inset = 10.5;

  const TaskRow({
    super.key,
    required this.title,
    required this.isCompleted,
    required this.onToggle,
    this.onTap,
  });

  final String title;
  final bool isCompleted;
  final ValueChanged<bool?> onToggle;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 60),
      child: Row(
        children: [
          TaskCheck(value: isCompleted, label: title, onChanged: onToggle),
          Expanded(
            child: InkWell(
              onTap: onTap,
              borderRadius: AppRadii.mediumRadius,
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 60),
                child: Padding(
                  padding: const EdgeInsetsDirectional.fromSTEB(
                    AppSpacing.s8,
                    AppSpacing.s12,
                    AppSpacing.s8,
                    AppSpacing.s12,
                  ),
                  child: Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: _StruckText(
                      text: title,
                      struck: isCompleted,
                      style: theme.textTheme.titleMedium!.copyWith(
                        fontWeight: FontWeight.w500,
                        color: isCompleted
                            ? colors.onSurfaceVariant
                            : colors.onSurface,
                      ),
                      lineColor: colors.onSurfaceVariant,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// The app's checkbox: an oval that fills, then draws its tick.
class TaskCheck extends StatefulWidget {
  const TaskCheck({
    super.key,
    required this.value,
    required this.label,
    required this.onChanged,
  });

  final bool value;
  final String label;
  final ValueChanged<bool?> onChanged;

  @override
  State<TaskCheck> createState() => _TaskCheckState();
}

class _TaskCheckState extends State<TaskCheck>
    with SingleTickerProviderStateMixin {
  late final AnimationController _check = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 420),
    reverseDuration: AppMotion.durationFast,
    value: widget.value ? 1 : 0,
  );

  @override
  void didUpdateWidget(TaskCheck oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.value == widget.value) return;
    if (prefersReducedMotion(context)) {
      _check.value = widget.value ? 1 : 0;
    } else {
      widget.value ? _check.forward() : _check.reverse();
    }
  }

  @override
  void dispose() {
    _check.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final track = TrackColors.of(context);
    return Semantics(
      checked: widget.value,
      label: widget.label,
      onTap: () => widget.onChanged(!widget.value),
      excludeSemantics: true,
      child: InkResponse(
        radius: 28,
        onTap: () => widget.onChanged(!widget.value),
        child: SizedBox(
          width: 56,
          height: 60,
          child: CustomPaint(
            painter: _CheckPainter(
              progress: _check,
              outline: Theme.of(context).colorScheme.outline,
              fill: track.done,
              tick: track.onDone,
            ),
          ),
        ),
      ),
    );
  }
}

class _CheckPainter extends CustomPainter {
  _CheckPainter({
    required this.progress,
    required this.outline,
    required this.fill,
    required this.tick,
  }) : super(repaint: progress);

  final Animation<double> progress;
  final Color outline;
  final Color fill;
  final Color tick;

  @override
  void paint(Canvas canvas, Size size) {
    final t = progress.value;
    final center = size.center(Offset.zero);
    const base = Size(35, 26);
    // Fills with a small overshoot in the first half; the tick follows.
    final filled = Curves.easeOutBack.transform((t / 0.6).clamp(0.0, 1.0));
    final drawn = Curves.easeOutCubic.transform(
      ((t - 0.35) / 0.65).clamp(0.0, 1.0),
    );

    RRect oval(double scale) => RRect.fromRectAndRadius(
      Rect.fromCenter(
        center: center,
        width: base.width * scale,
        height: base.height * scale,
      ),
      const Radius.circular(20),
    );

    canvas.drawRRect(
      oval(1),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = Color.lerp(outline, fill, t)!,
    );
    if (filled > 0) canvas.drawRRect(oval(filled), Paint()..color = fill);
    if (drawn > 0) {
      final path = Path()
        ..moveTo(center.dx - 6, center.dy + 0.5)
        ..lineTo(center.dx - 1.5, center.dy + 5)
        ..lineTo(center.dx + 6.5, center.dy - 4.5);
      final metric = path.computeMetrics().single;
      canvas.drawPath(
        metric.extractPath(0, metric.length * drawn),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round
          ..color = tick,
      );
    }
  }

  @override
  bool shouldRepaint(_CheckPainter old) =>
      old.outline != outline || old.fill != fill || old.tick != tick;
}

/// Text whose strike-through is drawn line by line, as a pen would.
class _StruckText extends StatelessWidget {
  const _StruckText({
    required this.text,
    required this.struck,
    required this.style,
    required this.lineColor,
  });

  final String text;
  final bool struck;
  final TextStyle style;
  final Color lineColor;

  @override
  Widget build(BuildContext context) {
    return TweenAnimationBuilder<double>(
      tween: Tween(end: struck ? 1 : 0),
      duration: prefersReducedMotion(context)
          ? Duration.zero
          : AppMotion.durationStandard,
      curve: AppMotion.enterCurve,
      builder: (context, value, child) => CustomPaint(
        foregroundPainter: _StrikePainter(
          progress: value,
          text: TextSpan(
            text: text,
            // What Text itself resolves to, so the lines match.
            style: DefaultTextStyle.of(context).style.merge(style),
          ),
          scaler: MediaQuery.textScalerOf(context),
          direction: Directionality.of(context),
          color: lineColor,
        ),
        child: child,
      ),
      child: Text(text, style: style),
    );
  }
}

class _StrikePainter extends CustomPainter {
  _StrikePainter({
    required this.progress,
    required this.text,
    required this.scaler,
    required this.direction,
    required this.color,
  });

  final double progress;
  final TextSpan text;
  final TextScaler scaler;
  final TextDirection direction;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    if (progress == 0) return;
    final painter = TextPainter(
      text: text,
      textScaler: scaler,
      textDirection: direction,
    )..layout(maxWidth: size.width + 0.5);
    final lines = painter.computeLineMetrics();
    painter.dispose();

    var left =
        lines.fold<double>(0, (sum, line) => sum + line.width) * progress;
    final paint = Paint()
      ..color = color
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round;
    for (final line in lines) {
      if (left <= 0) return;
      final y = line.baseline - line.ascent * 0.32;
      final length = math.min(left, line.width);
      final start = direction == TextDirection.ltr
          ? line.left
          : line.left + line.width;
      final end = direction == TextDirection.ltr
          ? start + length
          : start - length;
      canvas.drawLine(Offset(start, y), Offset(end, y), paint);
      left -= line.width;
    }
  }

  @override
  bool shouldRepaint(_StrikePainter old) =>
      old.progress != progress ||
      old.text != text ||
      old.scaler != scaler ||
      old.color != color;
}
