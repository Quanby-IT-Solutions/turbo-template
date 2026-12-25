import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/navigation/navigation_provider.dart';
import 'package:mobile/services/analytics/analytics_screens.dart';

/// Switches to a tab because somebody tapped a link to it.
///
/// Recorded like a tap on the bar. The feature tour also switches tabs through
/// the provider and must not count, so the provider itself records nothing.
void openTab(WidgetRef ref, int index) {
  AnalyticsScreens.apply(AnalyticsScreens.tabs[index]);
  ref.read(navigationControllerProvider.notifier).setTab(index);
}
