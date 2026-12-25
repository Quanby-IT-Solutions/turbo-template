import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:persistent_bottom_nav_bar_v2/persistent_bottom_nav_bar_v2.dart';
import 'package:showcaseview/showcaseview.dart';
import 'package:mobile/core/navigation/navigation_provider.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/core/widgets/tour_item.dart';
import 'package:mobile/features/home/presentation/providers/tour_provider.dart';
import 'package:mobile/features/home/presentation/widgets/dashboard_tab.dart';
import 'package:mobile/features/profile/presentation/screens/profile_screen.dart';
import 'package:mobile/features/todos/presentation/screens/todos_screen.dart';
import 'package:mobile/features/home/presentation/widgets/settings_tab.dart';
import 'package:mobile/features/home/presentation/widgets/track_nav_bar.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/services/analytics/analytics_screens.dart';
import 'package:mobile/services/storage/tour_storage_service.dart';
import 'package:mobile/shared/widgets/turbo_mark.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  bool _checkedFirstRun = false;

  /// While the tour visits every tab to find its steps.
  bool _preparingTour = false;
  late final ShowcaseView _showcase;
  final _tabController = PersistentTabController(initialIndex: 0);

  /// The change between tabs. The tour waits for it before its first step.
  static const _tabTransition = ScreenTransitionAnimation(
    curve: Curves.ease,
    duration: Duration(milliseconds: 200),
  );

  @override
  void initState() {
    super.initState();
    // The feature tour's controller. Registered for this screen's lifetime,
    // which is what the deprecated ShowCaseWidget wrapper did internally.
    _showcase = ShowcaseView.register(
      // Steps below the fold scroll into view.
      enableAutoScroll: true,
      onStart: (index, key) {
        // Auto-navigate to the tab that owns the next showcase target.
        final tabIndex = TourRegistry.instance.tabForKey(key);
        if (tabIndex != null && _tabController.index != tabIndex) {
          _tabController.jumpToTab(tabIndex);
          ref.read(navigationControllerProvider.notifier).setTab(tabIndex);
        }
      },
      onFinish: _completeTour,
      // Skipping counts as done, or the tour would return at every launch.
      onDismiss: (_) => _completeTour(),
    );
  }

  void _completeTour() {
    // The steps scrolled the pages to their targets.
    TourRegistry.instance.scrollToTop();
    final userId = ref.read(currentUserProvider)?.id;
    if (userId != null) {
      ref.read(tourStorageServiceProvider).completeTour(userId);
    }
  }

  @override
  void dispose() {
    _showcase.unregister();
    _tabController.dispose();
    super.dispose();
  }

  /// Cycle through every tab so that each tab's [TourItem] widgets mount
  /// and register with [TourRegistry], then return to tab 0 and start
  /// the showcase.  Each jump is separated by a frame so the widget tree
  /// has time to build.
  Future<void> _ensureAllTabsMountedThenStart() async {
    setState(() => _preparingTour = true);
    for (var i = 0; i < AnalyticsScreens.tabs.length; i++) {
      if (!mounted) return;
      _tabController.jumpToTab(i);
      // Wait one frame so the tab's widget tree builds.
      await Future<void>.delayed(Duration.zero);
      await WidgetsBinding.instance.endOfFrame;
    }
    // Return to first tab before the tour begins.
    _tabController.jumpToTab(0);
    ref.read(navigationControllerProvider.notifier).setTab(0);
    // Wait out the tab change: the first step measures its target's position
    // when the tour starts, and mid-slide that position is still moving, so
    // the highlight landed clipped beside the Home title.
    await Future<void>.delayed(_tabTransition.duration);
    await WidgetsBinding.instance.endOfFrame;

    if (!mounted) return;
    setState(() => _preparingTour = false);
    _showcase.startShowCase(TourRegistry.instance.orderedKeys);
  }

  @override
  Widget build(BuildContext context) {
    // Listen for "Take a Tour" trigger from settings.
    ref.listen(tourTriggerProvider, (prev, next) {
      if (next) {
        ref.read(tourTriggerProvider.notifier).reset();
        _ensureAllTabsMountedThenStart();
      }
    });

    // Lets any part of the app switch tabs through the provider.
    ref.listen(navigationControllerProvider, (_, index) {
      if (_tabController.index != index) _tabController.jumpToTab(index);
    });

    return _buildBody();
  }

  Widget _buildBody() {
    // Auto-start the tour for first-time users, once.
    if (!_checkedFirstRun) {
      _checkedFirstRun = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final userId = ref.read(currentUserProvider)?.id;
        if (userId == null) return;
        final hasCompleted = ref
            .read(tourStorageServiceProvider)
            .hasCompletedTour(userId);
        if (!hasCompleted) {
          _ensureAllTabsMountedThenStart();
        }
      });
    }

    final wide = MediaQuery.sizeOf(context).width >= AppLayout.wide;
    final tabs = [
      _tab(
        'Home',
        Icons.home_rounded,
        Icons.home_outlined,
        const DashboardTab(),
      ),
      _tab(
        'Todos',
        Icons.checklist_rounded,
        Icons.checklist_outlined,
        const TodosScreen(),
      ),
      _tab(
        'Profile',
        Icons.person_rounded,
        Icons.person_outlined,
        const ProfileScreen(),
      ),
      _tab(
        'Settings',
        Icons.settings_rounded,
        Icons.settings_outlined,
        const SettingsTab(),
      ),
    ];

    Widget bar(NavBarConfig config, Axis axis) => TourItem(
      tabIndex: null,
      order: 999,
      title: 'Navigation',
      description: 'Switch between Home, Todos, Profile, and Settings tabs',
      child: TrackNavBar(
        config: AnalyticsScreens.recordTabTaps(config),
        axis: axis,
      ),
    );

    return Stack(
      children: [
        _withNavigation(wide: wide, tabs: tabs, bar: bar),
        // Covers the tabs flicking past, with the screen the app starts on.
        Positioned.fill(
          child: IgnorePointer(
            ignoring: !_preparingTour,
            child: AnimatedOpacity(
              opacity: _preparingTour ? 1 : 0,
              duration: _preparingTour
                  ? Duration.zero
                  : AppMotion.durationStandard,
              child: ExcludeSemantics(
                child: ColoredBox(
                  color: TrackColors.of(context).track,
                  child: const Center(child: TurboMark(size: 96)),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _withNavigation({
    required bool wide,
    required List<PersistentTabConfig> tabs,
    required Widget Function(NavBarConfig config, Axis axis) bar,
  }) {
    // Always a Row, so crossing the breakpoint keeps every tab's state.
    return Row(
      children: [
        if (wide)
          bar(
            NavBarConfig(
              selectedIndex: ref.watch(navigationControllerProvider),
              items: [for (final tab in tabs) tab.item],
              onItemSelected: _tabController.jumpToTab,
            ),
            Axis.vertical,
          ),
        Expanded(
          key: const ValueKey('tabs'),
          // Each tab is a navigator, and its routes hide whatever is painted
          // before them from screen readers. The container keeps that inside,
          // or the rail would be invisible to them.
          child: Semantics(
            container: true,
            // Android stretches the whole view on overscroll, and would drag the
            // pinned headers off the screen with it. iOS bounces as usual.
            child: ScrollConfiguration(
              behavior: ScrollConfiguration.of(
                context,
              ).copyWith(overscroll: false),
              child: PersistentTabView(
                tabs: tabs,
                navBarBuilder: (config) => wide
                    ? const SizedBox.shrink()
                    : bar(config, Axis.horizontal),
                controller: _tabController,
                onTabChanged: (index) {
                  ref.read(navigationControllerProvider.notifier).setTab(index);
                },
                backgroundColor: Theme.of(context).colorScheme.surface,
                handleAndroidBackButtonPress: true,
                stateManagement: true,
                screenTransitionAnimation: _tabTransition,
                animatedTabBuilder: _switchTabs,
              ),
            ),
          ),
        ),
      ],
    );
  }

  static PersistentTabConfig _tab(
    String title,
    IconData active,
    IconData inactive,
    Widget screen,
  ) => PersistentTabConfig(
    screen: screen,
    item: ItemConfig(
      icon: Icon(active),
      inactiveIcon: Icon(inactive),
      title: title,
    ),
  );

  /// The next tab fades in over a short nudge from the side it lies on.
  ///
  /// The headers share one color, so a full slide would drag a seam across the
  /// screen on something people do many times a day.
  static Widget _switchTabs(
    BuildContext context,
    int index,
    double value,
    int newIndex,
    int oldIndex,
    Widget child,
  ) {
    // Tabs are stacked in order, so of the two the higher index is on top. Only
    // that one changes opacity; the other shows through it, never the ground.
    final isNew = index == newIndex;
    final onTop = isNew ? newIndex > oldIndex : oldIndex > newIndex;
    final nudge = !isNew || prefersReducedMotion(context)
        ? 0.0
        : (newIndex > oldIndex ? 1 : -1) * 28 * (1 - value);
    return Opacity(
      opacity: onTop ? (isNew ? value : 1 - value).clamp(0.0, 1.0) : 1,
      child: Transform.translate(offset: Offset(nudge, 0), child: child),
    );
  }
}
