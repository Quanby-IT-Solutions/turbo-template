import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:toastification/toastification.dart';

enum AppToastKind { success, info, failure }

/// The one way the app reports a result that has no place on screen.
///
/// Appears above the tab bar, reads itself out, and a failure stays longer
/// than a success because it has something to act on.
class AppToast {
  AppToast._();

  static void success(String title, [String? message]) =>
      _show(AppToastKind.success, title, message);

  static void info(String title, [String? message]) =>
      _show(AppToastKind.info, title, message);

  static void failure(String title, [String? message]) =>
      _show(AppToastKind.failure, title, message);

  static void _show(AppToastKind kind, String title, String? message) {
    toastification.dismissAll(delayForAnimation: false);
    if (kind == AppToastKind.failure) HapticFeedback.heavyImpact();
    toastification.showCustom(
      alignment: Alignment.bottomCenter,
      animationDuration: AppMotion.durationStandard,
      autoCloseDuration: Duration(
        seconds: kind == AppToastKind.failure ? 5 : 2,
      ),
      animationBuilder: (context, animation, alignment, child) {
        final fade = FadeTransition(opacity: animation, child: child);
        if (prefersReducedMotion(context)) return fade;
        return SlideTransition(
          position: Tween(begin: const Offset(0, 0.5), end: Offset.zero)
              .animate(
                CurvedAnimation(parent: animation, curve: AppMotion.enterCurve),
              ),
          child: fade,
        );
      },
      builder: (context, item) => _ToastBody(
        kind: kind,
        title: title,
        message: message,
        onDismiss: () => toastification.dismiss(item),
      ),
    );
  }
}

class _ToastBody extends StatelessWidget {
  const _ToastBody({
    required this.kind,
    required this.title,
    required this.message,
    required this.onDismiss,
  });

  final AppToastKind kind;
  final String title;
  final String? message;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final track = TrackColors.of(context);
    final (fill, ink, icon) = switch (kind) {
      AppToastKind.success => (track.done, track.onDone, Icons.check_rounded),
      AppToastKind.info => (
        colors.surfaceContainerHighest,
        colors.onSurface,
        Icons.check_rounded,
      ),
      AppToastKind.failure => (
        colors.error,
        colors.onError,
        Icons.priority_high_rounded,
      ),
    };

    return SafeArea(
      top: false,
      child: Padding(
        // Clears the tab bar and the add button above it.
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 156),
        child: Semantics(
          liveRegion: true,
          container: true,
          onDismiss: onDismiss,
          child: GestureDetector(
            onTap: onDismiss,
            child: DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: AppRadii.pillRadius,
                boxShadow: [AppShadows.floating(colors)],
              ),
              child: Material(
                color: colors.inverseSurface,
                borderRadius: AppRadii.pillRadius,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 12, 20, 12),
                  child: Row(
                    children: [
                      DecoratedBox(
                        decoration: ShapeDecoration(
                          color: fill,
                          shape: const StadiumBorder(),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 6,
                          ),
                          child: Icon(icon, size: 20, color: ink),
                        ),
                      ),
                      const SizedBox(width: AppSpacing.s12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              title,
                              style: theme.textTheme.titleMedium?.copyWith(
                                color: colors.onInverseSurface,
                              ),
                            ),
                            if (message case final message?)
                              Text(
                                message,
                                style: theme.textTheme.bodyMedium?.copyWith(
                                  color: colors.onInverseSurface,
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
        ),
      ),
    );
  }
}
