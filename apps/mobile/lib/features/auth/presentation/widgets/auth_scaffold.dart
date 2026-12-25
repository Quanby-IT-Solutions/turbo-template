import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/track_painting.dart';

/// The shared frame of sign-in and registration.
///
/// The baton on the track behind the title follows the form: [progress] is the
/// share of fields that are filled in acceptably, and while [isBusy] it runs
/// the rest of the way. The title carries the same information in words, so
/// the picture is decorative and hidden from screen readers.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({
    super.key,
    required this.title,
    required this.subtitle,
    required this.progress,
    required this.isBusy,
    required this.child,
    this.showBack = false,
  });

  final String title;
  final String subtitle;
  final double progress;
  final bool isBusy;
  final bool showBack;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final track = TrackColors.of(context);
    final colors = Theme.of(context).colorScheme;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        // What a closing keyboard uncovers for a moment.
        backgroundColor: colors.surface,
        body: ColoredBox(
          // Shows through the rounded corners and on overscroll at the top.
          color: track.track,
          child: LayoutBuilder(
            builder: (context, constraints) {
              // Judged by the window, not by what a keyboard leaves of it: the
              // layout must not change while somebody types.
              final window = MediaQuery.sizeOf(context);
              final sideBySide =
                  window.width >= AppLayout.wide && window.height >= 560;
              final header = _AuthHeader(
                title: title,
                subtitle: subtitle,
                progress: isBusy ? 1 : progress * 0.82,
                showBack: showBack,
                fill: sideBySide,
              );

              if (sideBySide) {
                return Row(
                  children: [
                    Expanded(
                      child: SingleChildScrollView(
                        primary: false,
                        child: ConstrainedBox(
                          constraints: BoxConstraints(
                            minHeight: constraints.maxHeight,
                          ),
                          child: header,
                        ),
                      ),
                    ),
                    Expanded(
                      child: Material(
                        color: colors.surface,
                        borderRadius: const BorderRadiusDirectional.horizontal(
                          start: Radius.circular(AppRadii.sheet),
                        ).resolve(Directionality.of(context)),
                        child: Center(
                          child: SingleChildScrollView(child: _body(context)),
                        ),
                      ),
                    ),
                  ],
                );
              }

              return Stack(
                children: [
                  CustomScrollView(
                    keyboardDismissBehavior:
                        ScrollViewKeyboardDismissBehavior.onDrag,
                    slivers: [
                      SliverToBoxAdapter(child: header),
                      SliverToBoxAdapter(
                        child: Material(
                          color: colors.surface,
                          borderRadius: AppRadii.sheetRadius,
                          child: Center(child: _body(context)),
                        ),
                      ),
                      // The page color down to the bottom of the screen.
                      SliverFillRemaining(
                        hasScrollBody: false,
                        child: ColoredBox(color: colors.surface),
                      ),
                    ],
                  ),
                  // The form scrolls away under this, not behind the clock.
                  Positioned(
                    top: 0,
                    left: 0,
                    right: 0,
                    height: MediaQuery.paddingOf(context).top,
                    child: ColoredBox(color: track.track),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  Widget _body(BuildContext context) => SafeArea(
    top: false,
    child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: AppLayout.formMaxWidth),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.s24,
          AppSpacing.s32,
          AppSpacing.s24,
          AppSpacing.s16,
        ),
        child: child,
      ),
    ),
  );
}

/// Why the last attempt failed, right above the button that tries again.
class AuthError extends StatelessWidget {
  const AuthError({super.key, required this.title, required this.message});

  final String title;

  /// Null shows nothing.
  final String? message;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    return AnimatedSize(
      duration: prefersReducedMotion(context)
          ? Duration.zero
          : AppMotion.durationFast,
      curve: AppMotion.enterCurve,
      alignment: Alignment.topCenter,
      child: message == null
          ? const SizedBox(width: double.infinity)
          : Padding(
              padding: const EdgeInsets.only(top: AppSpacing.s16),
              child: Semantics(
                liveRegion: true,
                container: true,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: colors.errorContainer,
                    borderRadius: AppRadii.mediumRadius,
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.s16),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.error_outline_rounded,
                          color: colors.onErrorContainer,
                        ),
                        const SizedBox(width: AppSpacing.s12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                title,
                                style: theme.textTheme.titleMedium?.copyWith(
                                  color: colors.onErrorContainer,
                                ),
                              ),
                              Text(
                                message!,
                                style: theme.textTheme.bodyMedium?.copyWith(
                                  color: colors.onErrorContainer,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
    );
  }
}

class _AuthHeader extends StatelessWidget {
  const _AuthHeader({
    required this.title,
    required this.subtitle,
    required this.progress,
    required this.showBack,
    required this.fill,
  });

  final String title;
  final String subtitle;
  final double progress;
  final bool showBack;

  /// Takes the whole height, beside the form instead of above it.
  final bool fill;

  @override
  Widget build(BuildContext context) {
    final track = TrackColors.of(context);
    final text = Theme.of(context).textTheme;
    final top = MediaQuery.paddingOf(context).top;

    return Stack(
      children: [
        Positioned.fill(
          child: Hero(
            // The track stays put while the form underneath changes.
            tag: 'auth-track',
            child: _HeaderTrack(progress: progress, isPane: fill),
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(
            AppSpacing.s24,
            top + (fill ? AppSpacing.s48 : 148),
            // Leaves the lane that runs down the right side clear.
            fill
                ? AppSpacing.s48
                : lanesRunStraight(context)
                ? AppSpacing.s24
                : 116,
            fill ? AppSpacing.s48 : AppSpacing.s32,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.end,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(
                header: true,
                child: LayoutBuilder(
                  builder: (context, constraints) => Text(
                    title,
                    style: AppType.fit(
                      text.displaySmall!.copyWith(color: track.onTrack),
                      title,
                      maxWidth: constraints.maxWidth,
                      scaler: MediaQuery.textScalerOf(context),
                      weight: 850,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: AppSpacing.s8),
              Text(
                subtitle,
                style: text.bodyLarge?.copyWith(color: track.onTrack),
              ),
            ],
          ),
        ),
        if (showBack)
          PositionedDirectional(
            top: top + AppSpacing.s4,
            start: AppSpacing.s8,
            child: IconButton.filled(
              tooltip: MaterialLocalizations.of(context).backButtonTooltip,
              style: IconButton.styleFrom(
                backgroundColor: track.onTrack,
                foregroundColor: track.track,
                minimumSize: const Size(48, 48),
              ),
              onPressed: () => Navigator.of(context).maybePop(),
              icon: const BackButtonIcon(),
            ),
          ),
      ],
    );
  }
}

/// Animates the baton to wherever [progress] says, from wherever it is.
class _HeaderTrack extends StatelessWidget {
  const _HeaderTrack({required this.progress, required this.isPane});

  final double progress;

  /// Fills a pane beside the form, instead of a band above it.
  final bool isPane;

  @override
  Widget build(BuildContext context) {
    final track = TrackColors.of(context);
    return ExcludeSemantics(
      child: ClipRect(
        child: TweenAnimationBuilder<double>(
          tween: Tween(begin: 0, end: progress),
          duration: prefersReducedMotion(context)
              ? Duration.zero
              : AppMotion.durationTravel,
          curve: Curves.easeInOutCubic,
          builder: (context, value, _) => CustomPaint(
            size: Size.infinite,
            painter: _HeaderTrackPainter(
              progress: value,
              colors: track,
              isPane: isPane,
              straight: lanesRunStraight(context),
            ),
          ),
        ),
      ),
    );
  }
}

class _HeaderTrackPainter extends CustomPainter {
  _HeaderTrackPainter({
    required this.progress,
    required this.colors,
    required this.isPane,
    required this.straight,
  });

  final double progress;
  final TrackColors colors;
  final bool isPane;
  final bool straight;

  @override
  void paint(Canvas canvas, Size size) {
    final band = isPane ? size.width * 0.24 : 78.0;
    // In a pane the bend sits mid-panel; above it, along the edge.
    final x = isPane ? size.width * 0.7 : size.width - 58;
    final y = isPane ? size.height * 0.24 : size.height * 0.34;
    final path = straight && !isPane
        ? (Path()
            ..moveTo(-60, 104)
            ..lineTo(size.width + 80, 104))
        : roundedPath(
            [Offset(-60, y), Offset(x, y), Offset(x, size.height + 80)],
            [isPane ? size.width * 0.3 : 92],
          );
    final style = TrackStyle(
      surface: colors.track,
      line: colors.laneOn(colors.track, strength: 0.8),
      width: band,
      lineWidth: 1.8,
    );
    paintTrack(canvas, path, style);

    final metric = path.computeMetrics().single;
    // Waits at the edge of the screen, and ends out of sight behind the form.
    final start = 60 + style.batonWidth;
    paintLaneSegment(
      canvas,
      metric,
      from: 0,
      to: start + (metric.length - start) * progress,
      thickness: style.batonWidth,
      color: colors.baton,
    );
  }

  @override
  bool shouldRepaint(_HeaderTrackPainter old) =>
      old.progress != progress ||
      old.colors != colors ||
      old.isPane != isPane ||
      old.straight != straight;
}
