import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/pressable.dart';
import 'package:mobile/shared/widgets/track_loader.dart';

class AppButton extends StatelessWidget {
  final VoidCallback? onPressed;
  final Widget child;
  final bool isSecondary;
  final bool isDestructive;
  final bool isLoading;

  const AppButton({
    super.key,
    required this.onPressed,
    required this.child,
    this.isSecondary = false,
    this.isDestructive = false,
    this.isLoading = false,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final (fill, ink) = switch ((isDestructive, isSecondary)) {
      (true, _) => (colors.error, colors.onError),
      (_, true) => (colors.surfaceContainerHigh, colors.onSurface),
      _ => (colors.primary, colors.onPrimary),
    };

    return Pressable(
      enabled: onPressed != null && !isLoading,
      child: FilledButton(
        onPressed: isLoading ? null : onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: fill,
          foregroundColor: ink,
          // While loading the button keeps its color: it is busy, not off.
          disabledBackgroundColor: isLoading
              ? fill
              : colors.surfaceContainerHighest,
          disabledForegroundColor: isLoading ? ink : colors.onSurfaceVariant,
          // A minimum, not a fixed height, so large text can grow it.
          minimumSize: const Size(64, 58),
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.s24,
            vertical: AppSpacing.s12,
          ),
        ),
        child: AnimatedSwitcher(
          duration: AppMotion.durationFast,
          child: isLoading
              ? TrackLoader(
                  key: const ValueKey('loading'),
                  color: ink,
                  batonColor: isDestructive || isSecondary
                      ? ink
                      : TrackColors.of(context).baton,
                )
              : KeyedSubtree(key: const ValueKey('label'), child: child),
        ),
      ),
    );
  }
}

class AppTextButton extends StatelessWidget {
  final VoidCallback? onPressed;
  final Widget child;

  const AppTextButton({
    super.key,
    required this.onPressed,
    required this.child,
  });

  @override
  Widget build(BuildContext context) =>
      TextButton(onPressed: onPressed, child: child);
}
