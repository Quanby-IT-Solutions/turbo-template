import 'package:flex_color_scheme/flex_color_scheme.dart';
import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';

/// Available color scheme choices for the app theme.
enum AppColorScheme { blue, green, purple, red, orange, indigo }

/// Helper that maps [AppColorScheme] to a track surface and builds
/// [ThemeData] instances via `flex_color_scheme`.
class FlexThemeConfig {
  FlexThemeConfig._();

  static const ThemeMode defaultThemeMode = ThemeMode.system;
  static const AppColorScheme defaultColorScheme = AppColorScheme.blue;

  /// Each scheme is a different track surface with a baton that stands out on
  /// it. Every surface keeps white text above 4.5:1 and the baton above 3:1.
  static TrackColors _track(AppColorScheme scheme) {
    const blue = TrackColors.fallback;
    return switch (scheme) {
      AppColorScheme.blue => blue,
      AppColorScheme.green => blue.copyWith(
        track: const Color(0xFF0B5C45),
        infield: const Color(0xFF1733C8),
        baton: const Color(0xFFFFB02E),
      ),
      AppColorScheme.purple => blue.copyWith(
        track: const Color(0xFF5B21A6),
        baton: const Color(0xFFFFB02E),
      ),
      AppColorScheme.red => blue.copyWith(
        track: const Color(0xFFA81C2E),
        clay: const Color(0xFF1733C8),
        baton: const Color(0xFFFFB02E),
      ),
      AppColorScheme.orange => blue.copyWith(
        track: const Color(0xFFB23A0E),
        clay: const Color(0xFF1733C8),
        baton: const Color(0xFFFFC44D),
      ),
      AppColorScheme.indigo => blue.copyWith(track: const Color(0xFF2B2A7A)),
    };
  }

  /// Builds a light [ThemeData] for the given colour scheme.
  static ThemeData light(AppColorScheme scheme) {
    final track = _track(scheme);
    return _build(
      Brightness.light,
      track,
      ColorScheme.fromSeed(seedColor: track.track).copyWith(
        primary: track.track,
        onPrimary: track.onTrack,
        secondary: track.done,
        onSecondary: track.onDone,
        surface: const Color(0xFFF4F6FA),
        surfaceContainerLowest: const Color(0xFFFFFFFF),
        surfaceContainerLow: const Color(0xFFFFFFFF),
        surfaceContainer: const Color(0xFFECEFF6),
        surfaceContainerHigh: const Color(0xFFE4E8F1),
        surfaceContainerHighest: const Color(0xFFDBE0EC),
        onSurface: const Color(0xFF12141F),
        onSurfaceVariant: const Color(0xFF4B5165),
        outline: const Color(0xFF747B91),
        outlineVariant: const Color(0xFFD3D8E5),
        surfaceTint: Colors.transparent,
      ),
    );
  }

  /// Builds a dark [ThemeData] for the given colour scheme.
  static ThemeData dark(AppColorScheme scheme) {
    final track = _track(scheme);
    final seeded = ColorScheme.fromSeed(
      seedColor: track.track,
      brightness: Brightness.dark,
    );
    return _build(
      Brightness.dark,
      track.dimmed().copyWith(
        done: const Color(0xFF6FD9B1),
        onDone: const Color(0xFF00382A),
      ),
      seeded.copyWith(
        secondary: const Color(0xFF6FD9B1),
        onSecondary: const Color(0xFF00382A),
        surface: const Color(0xFF0D0F18),
        surfaceContainerLowest: const Color(0xFF090B12),
        surfaceContainerLow: const Color(0xFF161926),
        surfaceContainer: const Color(0xFF1B1F2E),
        surfaceContainerHigh: const Color(0xFF242939),
        surfaceContainerHighest: const Color(0xFF2E3447),
        onSurface: const Color(0xFFECEEF6),
        onSurfaceVariant: const Color(0xFFABB1C6),
        outline: const Color(0xFF7F869C),
        outlineVariant: const Color(0xFF2C3143),
        surfaceTint: Colors.transparent,
      ),
    );
  }

  static ThemeData _build(
    Brightness brightness,
    TrackColors track,
    ColorScheme colors,
  ) {
    final styles = _textTheme(colors);
    final base = brightness == Brightness.light
        ? FlexThemeData.light(
            colorScheme: colors,
            useMaterial3: true,
            appBarStyle: FlexAppBarStyle.scaffoldBackground,
            textTheme: styles,
          )
        : FlexThemeData.dark(
            colorScheme: colors,
            useMaterial3: true,
            appBarStyle: FlexAppBarStyle.scaffoldBackground,
            textTheme: styles,
          );

    // With the platform's font filled in, which `styles` leaves open.
    final text = base.textTheme;

    return base.copyWith(
      extensions: [track],
      scaffoldBackgroundColor: colors.surface,
      dialogTheme: DialogThemeData(
        backgroundColor: colors.surfaceContainerLow,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: AppRadii.pillRadius),
        titleTextStyle: text.titleLarge,
        contentTextStyle: text.bodyLarge?.copyWith(
          color: colors.onSurfaceVariant,
        ),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: colors.surfaceContainerLow,
        modalBackgroundColor: colors.surfaceContainerLow,
        surfaceTintColor: Colors.transparent,
        showDragHandle: true,
        dragHandleColor: colors.outline,
        constraints: const BoxConstraints(maxWidth: AppLayout.contentMaxWidth),
        shape: const RoundedRectangleBorder(borderRadius: AppRadii.sheetRadius),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: colors.primary,
          minimumSize: const Size(48, 48),
          shape: const StadiumBorder(),
          textStyle: text.labelLarge,
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(48, 48),
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s24),
          shape: const StadiumBorder(),
          textStyle: text.labelLarge,
        ),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(color: colors.primary),
      dividerTheme: DividerThemeData(
        color: colors.outlineVariant,
        thickness: 1,
        space: 1,
      ),
      listTileTheme: ListTileThemeData(
        contentPadding: const EdgeInsets.symmetric(horizontal: AppSpacing.s20),
        iconColor: colors.onSurfaceVariant,
        titleTextStyle: text.titleMedium,
        subtitleTextStyle: text.bodyMedium?.copyWith(
          color: colors.onSurfaceVariant,
        ),
      ),
      textSelectionTheme: TextSelectionThemeData(
        cursorColor: colors.primary,
        selectionColor: colors.primary.withValues(alpha: 0.24),
        selectionHandleColor: colors.primary,
      ),
    );
  }

  /// Anybody for headings and buttons; the platform's own font for the rest.
  static TextTheme _textTheme(ColorScheme colors) {
    TextStyle display(
      double size, {
      double height = 1.06,
      double width = 108,
      double weight = 800,
      double spacing = -0.4,
    }) => TextStyle(
      fontFamily: AppType.display,
      fontVariations: AppType.axes(width: width, weight: weight),
      fontSize: size,
      height: height,
      letterSpacing: spacing,
      color: colors.onSurface,
    );

    return TextTheme(
      displayLarge: display(64, height: 0.98, spacing: -1.2),
      displayMedium: display(50, height: 1, spacing: -1),
      displaySmall: display(42, height: 1.02, spacing: -0.8),
      headlineLarge: display(34, spacing: -0.6),
      headlineMedium: display(28),
      headlineSmall: display(24),
      titleLarge: display(21, height: 1.15, weight: 750, spacing: -0.2),
      titleMedium: TextStyle(
        fontSize: 16,
        height: 1.35,
        letterSpacing: 0,
        fontWeight: FontWeight.w600,
        color: colors.onSurface,
      ),
      bodyLarge: TextStyle(
        fontSize: 16,
        height: 1.45,
        letterSpacing: 0,
        color: colors.onSurface,
      ),
      bodyMedium: TextStyle(
        fontSize: 14,
        height: 1.45,
        letterSpacing: 0,
        color: colors.onSurface,
      ),
      bodySmall: TextStyle(
        fontSize: 12.5,
        height: 1.4,
        letterSpacing: 0,
        color: colors.onSurface,
      ),
      labelLarge: display(15.5, height: 1.2, weight: 700, spacing: 0),
      labelMedium: TextStyle(
        fontSize: 13,
        height: 1.35,
        letterSpacing: 0,
        fontWeight: FontWeight.w600,
        color: colors.onSurface,
      ),
    );
  }
}
