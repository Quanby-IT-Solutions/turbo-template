import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';

/// A person's picture, or their initial, in the shape of the track.
///
/// Decorative: the name is always written next to it.
class UserAvatar extends StatelessWidget {
  const UserAvatar({super.key, this.name, this.imageUrl, this.size = 56});

  final String? name;
  final String? imageUrl;

  /// Height. The width follows from the oval.
  final double size;

  @override
  Widget build(BuildContext context) {
    final colors = TrackColors.of(context);
    final initial = switch (name?.trim()) {
      final name? when name.isNotEmpty => name.characters.first.toUpperCase(),
      _ => '?',
    };
    final monogram = ColoredBox(
      color: colors.baton,
      child: Center(
        child: Text(
          initial,
          // Part of a fixed-size picture, not text to read, so it does not
          // follow the reader's text size.
          textScaler: TextScaler.noScaling,
          style: TextStyle(
            fontFamily: AppType.display,
            fontVariations: AppType.axes(width: 130, weight: 850),
            fontSize: size * 0.48,
            height: 1,
            color: colors.onBaton,
          ),
        ),
      ),
    );

    return ExcludeSemantics(
      child: ClipRRect(
        borderRadius: BorderRadius.circular(size),
        child: SizedBox(
          height: size,
          width: size * 1.36,
          child: imageUrl == null
              ? monogram
              : Image.network(
                  imageUrl!,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => monogram,
                ),
        ),
      ),
    );
  }
}
