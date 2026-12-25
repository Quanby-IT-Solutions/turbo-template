import 'package:flutter/material.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:showcaseview/showcaseview.dart';

import '../../features/home/presentation/providers/tour_provider.dart';

/// A self-registering tour-step wrapper.
///
/// Wrap any widget with [TourItem] to include it in the feature tour.
/// It automatically registers a [TourEntry] with [TourRegistry] on mount
/// and unregisters on dispose — no manual key lists needed.
///
/// ```dart
/// TourItem(
///   tabIndex: 0,
///   order: 1,
///   title: 'Welcome!',
///   description: 'This is the greeting section',
///   child: MyWidget(),
/// )
/// ```
class TourItem extends StatefulWidget {
  const TourItem({
    super.key,
    required this.tabIndex,
    required this.order,
    required this.title,
    required this.description,
    required this.child,
    this.targetShapeBorder,
  });

  /// Which tab this tour step lives on. Use `null` for always-visible elements.
  final int? tabIndex;

  /// Sort order within the tab. Lower values appear first in the tour.
  final double order;

  /// Showcase title text.
  final String title;

  /// Showcase description text.
  final String description;

  /// The widget to highlight.
  final Widget child;

  /// Optional custom shape border for the showcase overlay.
  final ShapeBorder? targetShapeBorder;

  @override
  State<TourItem> createState() => _TourItemState();
}

class _TourItemState extends State<TourItem> {
  late final GlobalKey _showcaseKey;
  late final TourEntry _entry;

  @override
  void initState() {
    super.initState();
    _showcaseKey = GlobalKey(
      debugLabel: 'tour_${widget.tabIndex}_${widget.order}',
    );
    _entry = TourEntry(
      key: _showcaseKey,
      tabIndex: widget.tabIndex,
      order: widget.order,
      scrollPosition: () =>
          mounted ? Scrollable.maybeOf(context)?.position : null,
    );
    TourRegistry.instance.register(_entry);
  }

  @override
  void dispose() {
    TourRegistry.instance.unregister(_showcaseKey);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = TrackColors.of(context);

    TooltipActionButton action(
      TooltipDefaultActionType type, {
      required Color fill,
      required Color ink,
    }) => TooltipActionButton(
      type: type,
      backgroundColor: fill,
      textStyle: theme.textTheme.labelLarge?.copyWith(color: ink),
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.s20,
        vertical: AppSpacing.s16,
      ),
    );

    return Showcase(
      key: _showcaseKey,
      title: widget.title,
      description: widget.description,
      targetShapeBorder:
          widget.targetShapeBorder ?? const RoundedRectangleBorder(),
      targetBorderRadius: widget.targetShapeBorder == null
          ? AppRadii.mediumRadius
          : AppRadii.stadiumRadius,
      targetPadding: const EdgeInsets.all(AppSpacing.s8),
      overlayColor: Colors.black,
      overlayOpacity: 0.72,
      tooltipBackgroundColor: theme.colorScheme.surfaceContainerLow,
      tooltipBorderRadius: AppRadii.pillRadius,
      tooltipPadding: const EdgeInsets.all(AppSpacing.s20),
      titleAlignment: Alignment.centerLeft,
      descriptionAlignment: Alignment.centerLeft,
      titleTextStyle: theme.textTheme.titleLarge,
      descTextStyle: theme.textTheme.bodyLarge?.copyWith(
        color: theme.colorScheme.onSurfaceVariant,
      ),
      descriptionPadding: const EdgeInsets.only(top: AppSpacing.s4),
      disableMovingAnimation: true,
      disableScaleAnimation: prefersReducedMotion(context),
      tooltipActionConfig: const TooltipActionConfig(
        alignment: MainAxisAlignment.end,
        gapBetweenContentAndAction: AppSpacing.s16,
        actionGap: AppSpacing.s8,
      ),
      tooltipActions: [
        action(
          TooltipDefaultActionType.skip,
          fill: theme.colorScheme.surfaceContainerLow,
          ink: theme.colorScheme.primary,
        ),
        action(
          TooltipDefaultActionType.next,
          fill: colors.track,
          ink: colors.onTrack,
        ),
      ],
      child: widget.child,
    );
  }
}
