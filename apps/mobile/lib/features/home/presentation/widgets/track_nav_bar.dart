import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:persistent_bottom_nav_bar_v2/persistent_bottom_nav_bar_v2.dart';

/// Tab navigation with the baton as its indicator.
///
/// One lane runs along the edge that faces the page, and the baton travels it
/// to the chosen tab, stretching on the way. Horizontal at the bottom of a
/// phone, vertical at the side of a wide window.
class TrackNavBar extends StatelessWidget {
  const TrackNavBar({
    super.key,
    required this.config,
    this.axis = Axis.horizontal,
  });

  final NavBarConfig config;
  final Axis axis;

  static const double railWidth = 104;

  /// Height of one destination in the rail. Grows with the label.
  static double railExtent(BuildContext context) =>
      60 + MediaQuery.textScalerOf(context).scale(18);

  void _select(int index) {
    if (index != config.selectedIndex) HapticFeedback.selectionClick();
    config.onItemSelected(index);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context).colorScheme;
    final track = TrackColors.of(context);
    final vertical = axis == Axis.vertical;
    // At the side it continues the header down the edge of the window.
    final (ground, active, idle, line) = vertical
        ? (track.track, track.onTrack, track.onTrack, track.laneOn(track.track))
        : (
            theme.surfaceContainerLow,
            theme.onSurface,
            theme.onSurfaceVariant,
            theme.outlineVariant,
          );
    final items = [
      for (final (index, item) in config.items.indexed)
        _NavItem(
          item: item,
          selected: index == config.selectedIndex,
          color: index == config.selectedIndex ? active : idle,
          position: 'Tab ${index + 1} of ${config.items.length}',
          onTap: () => _select(index),
        ),
    ];

    return Material(
      color: ground,
      child: SafeArea(
        top: vertical,
        right: false,
        left: vertical,
        child: vertical
            ? LayoutBuilder(
                // Scrolls where a short window has no room for every tab.
                builder: (context, constraints) => SingleChildScrollView(
                  primary: false,
                  child: _BatonLane(
                    axis: axis,
                    count: items.length,
                    selected: config.selectedIndex,
                    extent: railExtent(context),
                    line: line,
                    child: ConstrainedBox(
                      constraints: BoxConstraints(
                        minHeight: constraints.maxHeight,
                      ),
                      child: SizedBox(
                        width: railWidth,
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            for (final item in items)
                              SizedBox(
                                height: railExtent(context),
                                width: railWidth,
                                child: item,
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              )
            : _BatonLane(
                axis: axis,
                count: items.length,
                selected: config.selectedIndex,
                line: line,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [for (final item in items) Expanded(child: item)],
                ),
              ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  const _NavItem({
    required this.item,
    required this.selected,
    required this.color,
    required this.position,
    required this.onTap,
  });

  final ItemConfig item;
  final bool selected;
  final Color color;
  final String position;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Semantics(
      button: true,
      selected: selected,
      label: item.title,
      hint: position,
      onTap: onTap,
      excludeSemantics: true,
      child: InkResponse(
        onTap: onTap,
        radius: 44,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 66, minWidth: 48),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(4, 14, 4, 8),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                IconTheme.merge(
                  data: IconThemeData(color: color, size: 25),
                  child: selected ? item.icon : item.inactiveIcon,
                ),
                const SizedBox(height: 3),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final scaler = MediaQuery.textScalerOf(context);
                    final style = theme.textTheme.labelMedium!.copyWith(
                      fontSize: 12,
                      fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                      color: color,
                    );
                    return Text(
                      item.title ?? '',
                      textAlign: TextAlign.center,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      // The display face can get narrow enough for large text.
                      style: scaler.scale(1) <= 1.6
                          ? style
                          : AppType.fit(
                              style.copyWith(fontFamily: AppType.display),
                              item.title ?? '',
                              maxWidth: constraints.maxWidth,
                              scaler: scaler,
                              width: 82,
                              weight: selected ? 750 : 550,
                            ),
                    );
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _BatonLane extends StatefulWidget {
  const _BatonLane({
    required this.axis,
    required this.count,
    required this.selected,
    required this.line,
    required this.child,
    this.extent,
  });

  final Axis axis;
  final int count;
  final int selected;

  /// Length of one item along [axis]. Null shares the length evenly.
  final double? extent;
  final Color line;
  final Widget child;

  @override
  State<_BatonLane> createState() => _BatonLaneState();
}

class _BatonLaneState extends State<_BatonLane>
    with SingleTickerProviderStateMixin {
  late final AnimationController _move = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 460),
    value: 1,
  );

  /// Both ends of the baton, in tabs, when the current move began.
  late double _startFrom = widget.selected.toDouble();
  late double _endFrom = widget.selected.toDouble();

  (double, double) get _ends {
    final target = widget.selected.toDouble();
    // The leading end arrives early and the trailing end follows.
    final lead = Curves.easeOutCubic.transform(_move.value);
    final trail = Curves.easeInOutCubic.transform(_move.value);
    final forward = target >= _startFrom;
    return (
      _startFrom + (target - _startFrom) * (forward ? trail : lead),
      _endFrom + (target - _endFrom) * (forward ? lead : trail),
    );
  }

  @override
  void didUpdateWidget(_BatonLane oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.selected == widget.selected) return;
    // Continue from where the baton is, even mid-move.
    final target = oldWidget.selected.toDouble();
    final lead = Curves.easeOutCubic.transform(_move.value);
    final trail = Curves.easeInOutCubic.transform(_move.value);
    final forward = target >= _startFrom;
    _startFrom += (target - _startFrom) * (forward ? trail : lead);
    _endFrom += (target - _endFrom) * (forward ? lead : trail);
    if (prefersReducedMotion(context)) {
      _move.value = 1;
    } else {
      _move.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _move.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      foregroundPainter: _BatonLanePainter(
        move: _move,
        ends: () => _ends,
        axis: widget.axis,
        count: widget.count,
        extent: widget.extent,
        line: widget.line,
        baton: TrackColors.of(context).baton,
      ),
      child: widget.child,
    );
  }
}

class _BatonLanePainter extends CustomPainter {
  _BatonLanePainter({
    required Listenable move,
    required this.ends,
    required this.axis,
    required this.count,
    required this.extent,
    required this.line,
    required this.baton,
  }) : super(repaint: move);

  final (double, double) Function() ends;
  final Axis axis;
  final int count;
  final double? extent;
  final Color line;
  final Color baton;

  @override
  void paint(Canvas canvas, Size size) {
    final horizontal = axis == Axis.horizontal;
    final length = horizontal ? size.width : size.height;
    final cell = extent ?? length / count;
    final edge = horizontal ? 0.0 : size.width;
    Offset at(double along, double across) =>
        horizontal ? Offset(along, across) : Offset(edge - across, along);

    final lane = Paint()
      ..color = line
      ..strokeWidth = 1;
    canvas
      ..drawLine(at(0, 0.5), at(length, 0.5), lane)
      ..drawLine(at(0, 8.5), at(length, 8.5), lane);

    final (start, end) = ends();
    final reach = math.min(cell * 0.24, 26.0);
    canvas.drawLine(
      at((start + 0.5) * cell - reach, 4.5),
      at((end + 0.5) * cell + reach, 4.5),
      Paint()
        ..color = baton
        ..strokeWidth = 5
        ..strokeCap = StrokeCap.round,
    );
  }

  @override
  bool shouldRepaint(_BatonLanePainter old) =>
      old.axis != axis ||
      old.extent != extent ||
      old.line != line ||
      old.baton != baton;
}
