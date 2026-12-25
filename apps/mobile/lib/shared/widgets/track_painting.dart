import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

/// How a track is drawn: total [width], split into an odd number of [lanes].
@immutable
class TrackStyle {
  const TrackStyle({
    required this.surface,
    required this.line,
    this.width = 90,
    this.lanes = 5,
    this.lineWidth = 2,
  }) : assert(lanes % 2 == 1, 'the baton runs in the middle lane');

  /// Fill between the lines. Must be opaque, see [paintTrack].
  final Color surface;
  final Color line;
  final double width;
  final int lanes;
  final double lineWidth;

  double get laneWidth => width / lanes;

  /// Thickness of a baton that fits the middle lane.
  double get batonWidth => laneWidth - lineWidth * 2 - 1;
}

/// Paints parallel lanes along [path].
///
/// Offsetting a curve is hard; nesting strokes is not. Each pass strokes the
/// same path a little thinner, line color then surface color, so the lanes
/// stay parallel through any bend and round every corner.
void paintTrack(Canvas canvas, Path path, TrackStyle style) {
  final paint = Paint()
    ..style = PaintingStyle.stroke
    ..strokeJoin = StrokeJoin.round
    ..strokeCap = StrokeCap.butt;
  for (
    var width = style.width;
    width > style.lineWidth * 2;
    width -= style.laneWidth * 2
  ) {
    canvas
      ..drawPath(
        path,
        paint
          ..color = style.line
          ..strokeWidth = width + style.lineWidth,
      )
      ..drawPath(
        path,
        paint
          ..color = style.surface
          ..strokeWidth = width - style.lineWidth,
      );
  }
}

/// Paints the stretch of [metric] between two distances as a round-ended bar
/// that bends with the lane. Used for the baton and for the trail behind it.
void paintLaneSegment(
  Canvas canvas,
  ui.PathMetric metric, {
  required double from,
  required double to,
  required double thickness,
  required Color color,
}) {
  final paint = Paint()
    ..style = PaintingStyle.stroke
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round
    ..strokeWidth = thickness
    ..color = color;
  final length = metric.length;
  if (metric.isClosed) {
    // A segment that crosses the start line is drawn as two.
    final start = from % length;
    final span = math.min(to - from, length);
    if (start + span <= length) {
      canvas.drawPath(metric.extractPath(start, start + span), paint);
    } else {
      canvas
        ..drawPath(metric.extractPath(start, length), paint)
        ..drawPath(metric.extractPath(0, start + span - length), paint);
    }
    return;
  }
  final a = from.clamp(0.0, length);
  final b = to.clamp(0.0, length);
  if (b > a) canvas.drawPath(metric.extractPath(a, b), paint);
}

/// Whether text is so large that a title needs the full width. The lanes then
/// run straight across above it instead of turning down beside it.
bool lanesRunStraight(BuildContext context) =>
    MediaQuery.textScalerOf(context).scale(1) > 1.6;

/// The running-track oval: straights joined by half circles, starting at the
/// middle of the bottom straight and running counter-clockwise, as races do.
Path stadiumPath(Rect rect) {
  final r = math.min(rect.width, rect.height) / 2;
  final horizontal = rect.width >= rect.height;
  if (!horizontal) {
    return Path()
      ..moveTo(rect.right, rect.center.dy)
      ..lineTo(rect.right, rect.top + r)
      ..arcTo(
        Rect.fromCircle(
          center: Offset(rect.center.dx, rect.top + r),
          radius: r,
        ),
        0,
        -math.pi,
        false,
      )
      ..lineTo(rect.left, rect.bottom - r)
      ..arcTo(
        Rect.fromCircle(
          center: Offset(rect.center.dx, rect.bottom - r),
          radius: r,
        ),
        math.pi,
        -math.pi,
        false,
      )
      ..close();
  }
  return Path()
    ..moveTo(rect.center.dx, rect.bottom)
    ..lineTo(rect.right - r, rect.bottom)
    ..arcTo(
      Rect.fromCircle(
        center: Offset(rect.right - r, rect.center.dy),
        radius: r,
      ),
      math.pi / 2,
      -math.pi,
      false,
    )
    ..lineTo(rect.left + r, rect.top)
    ..arcTo(
      Rect.fromCircle(center: Offset(rect.left + r, rect.center.dy), radius: r),
      -math.pi / 2,
      -math.pi,
      false,
    )
    ..close();
}

/// A path through [points] with each corner rounded to the matching radius.
///
/// `radii[i]` belongs to `points[i + 1]`; the ends have no corner. A radius
/// that does not fit between its neighbours is reduced to what does.
Path roundedPath(List<Offset> points, List<double> radii) {
  assert(radii.length == points.length - 2, 'one radius per inner point');
  final path = Path()..moveTo(points.first.dx, points.first.dy);
  for (var i = 1; i < points.length - 1; i++) {
    final toPrevious = points[i - 1] - points[i];
    final toNext = points[i + 1] - points[i];
    final a = toPrevious / toPrevious.distance;
    final b = toNext / toNext.distance;
    final half = math.acos((a.dx * b.dx + a.dy * b.dy).clamp(-1.0, 1.0)) / 2;
    if (half > math.pi / 2 - 0.01) {
      path.lineTo(points[i].dx, points[i].dy);
      continue;
    }
    final room = math.min(toPrevious.distance, toNext.distance) / 2;
    final tangent = math.min(radii[i - 1] / math.tan(half), room);
    final start = points[i] + a * tangent;
    final end = points[i] + b * tangent;
    path
      ..lineTo(start.dx, start.dy)
      ..arcToPoint(
        end,
        radius: Radius.circular(tangent * math.tan(half)),
        clockwise: a.dx * b.dy - a.dy * b.dx < 0,
      );
  }
  return path..lineTo(points.last.dx, points.last.dy);
}
