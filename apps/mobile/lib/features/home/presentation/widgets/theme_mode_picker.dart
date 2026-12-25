import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/theme_provider.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/pressable.dart';
import 'package:mobile/shared/widgets/track_painting.dart';

/// Chooses the theme from three small pictures of the app.
///
/// The pictures are painted with the app's real light and dark themes, so they
/// follow the color scheme. The chosen one has a ring, a check mark and the
/// baton on its track.
class ThemeModePicker extends ConsumerWidget {
  const ThemeModePicker({super.key});

  static const _options = [
    (ThemeMode.system, 'System', 'Follows your device'),
    (ThemeMode.light, 'Light', 'Always light'),
    (ThemeMode.dark, 'Dark', 'Always dark'),
  ];

  /// Narrowest option, at normal text size, whose label fits on one line.
  static const double _minOptionWidth = 96;
  static const double _maxRowWidth = 440;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final light = ref.watch(lightThemeProvider);
    final dark = ref.watch(darkThemeProvider);

    return RadioGroup<ThemeMode>(
      groupValue: ref.watch(themeModeProvider),
      onChanged: (mode) {
        if (mode == null) return;
        HapticFeedback.selectionClick();
        ref.read(themeControllerProvider.notifier).setThemeMode(mode);
      },
      child: LayoutBuilder(
        builder: (context, constraints) {
          final needed = MediaQuery.textScalerOf(
            context,
          ).scale(_minOptionWidth);
          final sideBySide =
              constraints.maxWidth >= needed * 3 + AppSpacing.s12 * 2;
          final options = [
            for (final (mode, label, detail) in _options)
              _ThemeOption(
                key: ValueKey(mode),
                mode: mode,
                label: label,
                detail: detail,
                light: light,
                dark: dark,
                sideBySide: sideBySide,
              ),
          ];

          if (!sideBySide) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: AppSpacing.s8,
              children: options,
            );
          }
          return Align(
            alignment: AlignmentDirectional.centerStart,
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: needed * 3 > _maxRowWidth
                    ? constraints.maxWidth
                    : _maxRowWidth,
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: AppSpacing.s12,
                children: [
                  for (final option in options) Expanded(child: option),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _ThemeOption extends StatefulWidget {
  const _ThemeOption({
    super.key,
    required this.mode,
    required this.label,
    required this.detail,
    required this.light,
    required this.dark,
    required this.sideBySide,
  });

  final ThemeMode mode;
  final String label;
  final String detail;
  final ThemeData light;
  final ThemeData dark;

  /// Picture above the label, or in front of it when the options are stacked.
  final bool sideBySide;

  @override
  State<_ThemeOption> createState() => _ThemeOptionState();
}

class _ThemeOptionState extends State<_ThemeOption> {
  final _focusNode = FocusNode();

  @override
  void dispose() {
    _focusNode.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    // RawRadio brings the tap handling, the arrow keys and the radio role of
    // each platform; only the looks are ours.
    return MergeSemantics(
      child: RawRadio<ThemeMode>(
        value: widget.mode,
        groupRegistry: RadioGroup.maybeOf<ThemeMode>(context),
        enabled: true,
        toggleable: false,
        autofocus: false,
        focusNode: _focusNode,
        mouseCursor: WidgetStateMouseCursor.clickable,
        builder: (context, state) {
          final selected = state.value ?? false;
          final picture = _Picture(
            mode: widget.mode,
            light: widget.light,
            dark: widget.dark,
            selected: selected,
            focused: state.states.contains(WidgetState.focused),
          );
          final label = Text(widget.label, style: theme.textTheme.titleMedium);

          return Pressable(
            child: widget.sideBySide
                ? Semantics(
                    // Written out only where there is room for it.
                    hint: widget.detail,
                    child: Column(
                      children: [
                        SizedBox(
                          height: 136,
                          width: double.infinity,
                          child: picture,
                        ),
                        const SizedBox(height: AppSpacing.s8),
                        label,
                      ],
                    ),
                  )
                : Row(
                    children: [
                      SizedBox(height: 104, width: 80, child: picture),
                      const SizedBox(width: AppSpacing.s16),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            label,
                            Text(
                              widget.detail,
                              style: theme.textTheme.bodyMedium?.copyWith(
                                color: colors.onSurfaceVariant,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
          );
        },
      ),
    );
  }
}

/// The miniature screen with its ring and check mark.
class _Picture extends StatelessWidget {
  const _Picture({
    required this.mode,
    required this.light,
    required this.dark,
    required this.selected,
    required this.focused,
  });

  final ThemeMode mode;
  final ThemeData light;
  final ThemeData dark;
  final bool selected;

  /// Reached with a keyboard or switch. Shown on the ring; the check mark still
  /// says which one is chosen.
  final bool focused;

  static const double _ringRoom = 6;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final duration = prefersReducedMotion(context)
        ? Duration.zero
        : AppMotion.durationStandard;

    return AnimatedContainer(
      duration: duration,
      curve: AppMotion.enterCurve,
      padding: const EdgeInsets.all(_ringRoom),
      // In front, so a thicker ring doesn't move the picture inside it.
      foregroundDecoration: BoxDecoration(
        borderRadius: AppRadii.pillRadius,
        border: Border.all(
          color: focused
              ? colors.onSurface
              : selected
              ? colors.primary
              : colors.outline,
          width: selected || focused ? 3 : 1,
        ),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(AppRadii.pill - _ringRoom),
            child: TweenAnimationBuilder<double>(
              // No `begin`: on first build it is simply where it belongs.
              tween: Tween(end: selected ? 1 : 0),
              duration: duration,
              curve: AppMotion.enterCurve,
              builder: (context, baton, _) => CustomPaint(
                painter: _MiniScreenPainter(
                  mode: mode,
                  light: light,
                  dark: dark,
                  baton: baton,
                ),
              ),
            ),
          ),
          PositionedDirectional(
            end: AppSpacing.s8,
            bottom: AppSpacing.s8,
            child: AnimatedOpacity(
              opacity: selected ? 1 : 0,
              duration: duration,
              child: DecoratedBox(
                decoration: ShapeDecoration(
                  color: colors.primary,
                  shape: CircleBorder(
                    side: BorderSide(color: colors.onPrimary, width: 2),
                  ),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.s4),
                  child: Icon(
                    Icons.check_rounded,
                    size: 18,
                    color: colors.onPrimary,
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

/// The app in small: lanes on the header, a page over it, two cards.
class _MiniScreenPainter extends CustomPainter {
  const _MiniScreenPainter({
    required this.mode,
    required this.light,
    required this.dark,
    required this.baton,
  });

  final ThemeMode mode;
  final ThemeData light;
  final ThemeData dark;

  /// How far the baton has run, 0 to 1.
  final double baton;

  @override
  void paint(Canvas canvas, Size size) {
    _paintScreen(canvas, size, mode == ThemeMode.dark ? dark : light);
    if (mode == ThemeMode.system) {
      canvas
        ..save()
        ..clipPath(
          Path()
            ..moveTo(size.width * 0.64, 0)
            ..lineTo(size.width, 0)
            ..lineTo(size.width, size.height)
            ..lineTo(size.width * 0.36, size.height)
            ..close(),
        );
      _paintScreen(canvas, size, dark);
      canvas.restore();
    }
  }

  void _paintScreen(Canvas canvas, Size size, ThemeData theme) {
    final colors = theme.colorScheme;
    final track = theme.extension<TrackColors>() ?? TrackColors.fallback;
    final Size(width: w, height: h) = size;
    final fill = Paint();

    canvas.drawRect(Offset.zero & size, fill..color = track.track);

    final x = w * 0.76;
    final y = h * 0.14;
    final path = roundedPath(
      [Offset(-8, y), Offset(x, y), Offset(x, h * 0.6)],
      [h * 0.14],
    );
    final style = TrackStyle(
      surface: track.track,
      line: track.laneOn(track.track, strength: 0.8),
      width: h * 0.15,
      lanes: 3,
      lineWidth: 1,
    );
    paintTrack(canvas, path, style);
    if (baton > 0) {
      final metric = path.computeMetrics().single;
      paintLaneSegment(
        canvas,
        metric,
        from: 0,
        to: metric.length * 0.72 * baton,
        thickness: style.batonWidth,
        color: track.baton,
      );
    }

    void bar(double left, double top, double width, double height, Color c) =>
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(left, top, width, height),
            Radius.circular(height / 2),
          ),
          fill..color = c,
        );

    // The title.
    bar(w * 0.1, h * 0.3, w * 0.36, h * 0.055, track.onTrack);

    // The page, and two cards on it.
    canvas.drawRRect(
      RRect.fromRectAndCorners(
        Rect.fromLTRB(0, h * 0.44, w, h),
        topLeft: Radius.circular(w * 0.14),
        topRight: Radius.circular(w * 0.14),
      ),
      fill..color = colors.surface,
    );
    for (final top in [h * 0.54, h * 0.76]) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTWH(w * 0.1, top, w * 0.8, h * 0.17),
          Radius.circular(h * 0.045),
        ),
        fill..color = colors.surfaceContainerHigh,
      );
      bar(
        w * 0.18,
        top + h * 0.065,
        w * 0.34,
        h * 0.04,
        colors.onSurfaceVariant,
      );
    }
  }

  @override
  bool shouldRepaint(_MiniScreenPainter old) =>
      old.baton != baton ||
      old.mode != mode ||
      old.light != light ||
      old.dark != dark;
}
