import 'package:flutter/widgets.dart';

/// Whether the person asked the system for less movement.
///
/// Android and iOS report this in two different places: `disableAnimations`
/// is in [MediaQuery], while iOS Reduce Motion is only in the platform's
/// accessibility features. Every decorative animation checks both here.
bool prefersReducedMotion(BuildContext context) =>
    MediaQuery.disableAnimationsOf(context) ||
    View.of(context).platformDispatcher.accessibilityFeatures.reduceMotion;
