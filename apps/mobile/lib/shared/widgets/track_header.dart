import 'dart:math' as math;
import 'dart:ui' show lerpDouble;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/track_painting.dart';

/// The header every tab opens with: lanes on the track color, a large title,
/// and the page rising over it like a sheet.
///
/// It scrolls away under a plain bar, which takes over the title once the large
/// one has passed beneath it. A page can stop at any point in between, so there
/// is always exactly one title and it is never left half faded. When
/// [progress] is given, the baton shows it on the lanes and, once collapsed,
/// along the bottom edge.
class TrackHeader extends StatelessWidget {
  const TrackHeader({
    super.key,
    required this.title,
    this.collapsedTitle,
    this.subtitle,
    this.progress,
    this.wrapTitle,
    this.child,
    this.childHeight = 0,
    this.childWidth,
    this.showLanes = true,
    this.laneBadge,
    this.gutter,
  });

  final String title;

  /// Shown in the collapsed bar when [title] is too long for it.
  final String? collapsedTitle;
  final String? subtitle;

  /// 0 to 1, or null when the page has no progress to show.
  final double? progress;

  /// Lets a page put a tour step around the title.
  final Widget Function(Widget title)? wrapTitle;

  /// Sits under the title and leaves with it. Must fit [childHeight], which
  /// the caller scales with the text size if it holds text.
  final Widget? child;
  final double childHeight;

  /// Puts [child] beside the title, this wide, instead of under it.
  final double? childWidth;

  /// Off when [child] draws its own track.
  final bool showLanes;

  /// Rides on the lane beside the title, in place of the baton. At most
  /// [laneBadgeWidth] wide.
  final Widget? laneBadge;
  static const double laneBadgeWidth = 84;

  /// Side padding, when the page below uses another than the default.
  final double? gutter;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final ink = TrackColors.of(context).onTrack;
    final scaler = MediaQuery.textScalerOf(context);
    final top = MediaQuery.paddingOf(context).top;

    return SliverLayoutBuilder(
      builder: (context, constraints) {
        final gutter =
            this.gutter ?? AppLayout.gutter(constraints.crossAxisExtent);
        // The lane that runs down the end side stays clear of text.
        final straight = lanesRunStraight(context);
        final laneRoom = showLanes && !straight ? 92.0 : 0.0;
        final beside = childWidth ?? 0;
        final width =
            constraints.crossAxisExtent - gutter * 2 - laneRoom - beside;
        final titleStyle = AppType.fit(
          // One step down where the window is narrow.
          (constraints.crossAxisExtent < 340
                  ? text.headlineLarge!
                  : text.displaySmall!)
              .copyWith(color: ink),
          title,
          maxWidth: width,
          scaler: scaler,
          weight: 850,
        );
        final subtitleStyle = text.bodyLarge!.copyWith(color: ink);

        double heightOf(String value, TextStyle style, int lines) {
          final painter = TextPainter(
            text: TextSpan(text: value, style: style),
            textDirection: Directionality.of(context),
            textScaler: scaler,
            maxLines: lines,
            ellipsis: '…',
          )..layout(maxWidth: math.max(width, 0));
          final height = painter.height;
          painter.dispose();
          return height;
        }

        final titleHeight = heightOf(title, titleStyle, 3);
        final subtitleHeight = subtitle == null
            ? 0.0
            : heightOf(subtitle!, subtitleStyle, 3) + AppSpacing.s8;
        final bar = math.max(56.0, scaler.scale(20) * 1.2 + AppSpacing.s16);
        final contentTop = top + (showLanes ? 76 : AppSpacing.s16);

        return SliverPersistentHeader(
          pinned: true,
          delegate: _TrackHeaderDelegate(
            minExtent: top + bar,
            maxExtent:
                contentTop +
                (childWidth == null
                    ? titleHeight + subtitleHeight + childHeight
                    : math.max(titleHeight + subtitleHeight, childHeight)) +
                AppSpacing.s24 +
                AppRadii.sheet,
            builder: (context, t, shrink) => _TrackHeaderBody(
              header: this,
              t: t,
              shrink: shrink,
              gutter: gutter,
              laneRoom: laneRoom,
              straight: straight,
              top: top,
              bar: bar,
              contentTop: contentTop,
              isUnderBar: shrink > contentTop + titleHeight - (top + bar),
              titleStyle: titleStyle,
              subtitleStyle: subtitleStyle,
            ),
          ),
        );
      },
    );
  }
}

/// From the end side of the header to the middle of the lane that runs down.
const double _laneInset = 62;

class _TrackHeaderDelegate extends SliverPersistentHeaderDelegate {
  _TrackHeaderDelegate({
    required this.minExtent,
    required this.maxExtent,
    required this.builder,
  });

  @override
  final double minExtent;
  @override
  final double maxExtent;
  final Widget Function(BuildContext context, double t, double shrink) builder;

  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlaps) =>
      builder(
        context,
        (shrinkOffset / (maxExtent - minExtent)).clamp(0.0, 1.0),
        shrinkOffset,
      );

  @override
  bool shouldRebuild(_TrackHeaderDelegate oldDelegate) => true;
}

class _TrackHeaderBody extends StatelessWidget {
  const _TrackHeaderBody({
    required this.header,
    required this.t,
    required this.shrink,
    required this.gutter,
    required this.laneRoom,
    required this.straight,
    required this.top,
    required this.bar,
    required this.contentTop,
    required this.isUnderBar,
    required this.titleStyle,
    required this.subtitleStyle,
  });

  final TrackHeader header;

  /// 0 expanded, 1 collapsed.
  final double t;
  final double shrink;
  final double gutter;
  final double laneRoom;
  final bool straight;
  final double top;
  final double bar;
  final double contentTop;

  /// Whether the large title has scrolled away.
  final bool isUnderBar;
  final TextStyle titleStyle;
  final TextStyle subtitleStyle;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = TrackColors.of(context);
    final reduced = prefersReducedMotion(context);
    final sheet = lerpDouble(AppRadii.sheet, 0, t)!;

    Widget title = Semantics(
      header: true,
      child: Text(
        header.title,
        style: titleStyle,
        // As wide as its longest line, for the tour's highlight.
        textWidthBasis: TextWidthBasis.longestLine,
        maxLines: 3,
        overflow: TextOverflow.ellipsis,
      ),
    );
    if (header.wrapTitle case final wrap?) title = wrap(title);

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: header.progress ?? 0),
        duration: reduced ? Duration.zero : AppMotion.durationTravel,
        curve: Curves.easeInOutCubic,
        builder: (context, progress, content) => CustomPaint(
          painter: _TrackHeaderPainter(
            colors: colors,
            page: theme.colorScheme.surface,
            t: t,
            // The lanes trail behind the title a little on the way out.
            lift: reduced ? shrink : shrink * 0.72,
            sheet: sheet,
            progress: header.progress == null ? null : progress,
            lanes: header.showLanes,
            straight: straight,
            top: top,
          ),
          child: content,
        ),
        child: Stack(
          children: [
            // Everything that scrolls, cut off below the system's status bar.
            Positioned.fill(
              top: top,
              child: ClipRect(
                child: Stack(
                  children: [
                    Positioned(
                      top: contentTop - top - shrink,
                      left: gutter,
                      right: gutter,
                      child: _content(context, title),
                    ),
                    if ((header.child, header.childWidth) case (
                      final child?,
                      final width?,
                    ))
                      Positioned(
                        top: contentTop - top - shrink,
                        right: gutter,
                        width: width,
                        height: header.childHeight,
                        child: child,
                      ),
                    if (header.laneBadge case final badge?)
                      Positioned(
                        right: _laneInset - TrackHeader.laneBadgeWidth / 2,
                        top: straight ? 2 - shrink : null,
                        bottom: straight
                            ? null
                            : AppRadii.sheet + AppSpacing.s20,
                        width: TrackHeader.laneBadgeWidth,
                        child: Center(child: badge),
                      ),
                  ],
                ),
              ),
            ),
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: top + bar,
              child: IgnorePointer(
                child: ExcludeSemantics(
                  excluding: !isUnderBar,
                  child: AnimatedOpacity(
                    opacity: isUnderBar ? 1 : 0,
                    duration: AppMotion.durationFast,
                    child: ColoredBox(
                      color: colors.track,
                      child: Padding(
                        padding: EdgeInsets.fromLTRB(gutter, top, gutter, 0),
                        child: Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: Text(
                            header.collapsedTitle ?? header.title,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleLarge?.copyWith(
                              color: colors.onTrack,
                              fontSize: 20,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
            // Collapsed: the lap becomes a line along the bottom edge.
            if (header.progress case final progress?)
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                height: 4,
                child: AnimatedOpacity(
                  opacity: t > 0.98 ? 1 : 0,
                  duration: AppMotion.durationFast,
                  child: AnimatedFractionallySizedBox(
                    alignment: AlignmentDirectional.centerStart,
                    widthFactor: progress,
                    duration: reduced
                        ? Duration.zero
                        : AppMotion.durationTravel,
                    child: ColoredBox(color: colors.baton),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _content(BuildContext context, Widget title) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Padding(
        padding: EdgeInsetsDirectional.only(
          end: laneRoom + (header.childWidth ?? 0),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            title,
            if (header.subtitle case final subtitle?)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.s8),
                child: Text(
                  subtitle,
                  style: subtitleStyle,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
          ],
        ),
      ),
      if (header.child case final child? when header.childWidth == null)
        SizedBox(
          height: header.childHeight,
          width: double.infinity,
          child: child,
        ),
    ],
  );
}

class _TrackHeaderPainter extends CustomPainter {
  _TrackHeaderPainter({
    required this.colors,
    required this.page,
    required this.t,
    required this.lift,
    required this.sheet,
    required this.progress,
    required this.lanes,
    required this.straight,
    required this.top,
  });

  final TrackColors colors;
  final Color page;
  final double t;
  final double lift;
  final double sheet;
  final double? progress;
  final bool lanes;
  final bool straight;
  final double top;

  @override
  void paint(Canvas canvas, Size size) {
    canvas
      ..save()
      ..clipRect(Offset.zero & size)
      ..drawRect(Offset.zero & size, Paint()..color = colors.track);

    if (lanes && t < 1) {
      // Never behind the clock, however far the page has scrolled.
      canvas
        ..save()
        ..clipRect(Rect.fromLTRB(0, top, size.width, size.height));
      final x = size.width - _laneInset;
      final y = top + 32 - lift;
      final path = straight
          ? (Path()
              ..moveTo(-60, y)
              ..lineTo(size.width + 60, y))
          : roundedPath(
              [Offset(-60, y), Offset(x, y), Offset(x, size.height + 160)],
              const [84],
            );
      final style = TrackStyle(
        surface: colors.track,
        line: colors.laneOn(colors.track, strength: 0.8),
        width: 62,
        lineWidth: 1.6,
      );
      paintTrack(canvas, path, style);
      if (progress case final progress?) {
        final metric = path.computeMetrics().single;
        // The visible part of the lane, from the edge down to the page.
        final end = straight
            ? metric.length - 60
            : metric.length - 160 - sheet * 1.5;
        paintLaneSegment(
          canvas,
          metric,
          from: 0,
          // Nothing done yet shows as the baton waiting at the edge.
          to: 14 + (end - 14) * progress,
          thickness: style.batonWidth,
          color: colors.baton,
        );
      }
      canvas.restore();
    }

    if (sheet > 0.5) {
      canvas.drawRRect(
        RRect.fromRectAndCorners(
          Rect.fromLTRB(0, size.height - sheet, size.width, size.height + 40),
          topLeft: Radius.circular(sheet),
          topRight: Radius.circular(sheet),
        ),
        Paint()..color = page,
      );
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_TrackHeaderPainter old) =>
      old.t != t ||
      old.lift != lift ||
      old.progress != progress ||
      old.straight != straight ||
      old.colors != colors ||
      old.page != page ||
      old.sheet != sheet;
}
