import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/widgets/onboarding_track.dart';
import 'package:mobile/shared/widgets/pressable.dart';

class _Scene {
  const _Scene(this.lines, this.body);

  /// The title, broken where it should break.
  final List<String> lines;
  final String body;
}

const _scenes = [
  _Scene(
    ['Welcome', 'to Turbo'],
    'Your all-in-one productivity companion. Manage tasks, stay organized, '
    'and get things done.',
  ),
  _Scene(
    ['Stay', 'Organized'],
    'Create, track, and complete todos across all your devices — seamlessly '
    'synced.',
  ),
  _Scene([
    'Secure &',
    'Personal',
  ], 'Sign in to keep your data safe and access it anywhere, anytime.'),
];

class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen>
    with TickerProviderStateMixin {
  final _pages = PageController();
  late final _entrance = AnimationController(
    vsync: this,
    duration: AppMotion.durationEntrance,
  );

  /// Drives the floating pieces. Runs once per scene and fades out, instead of
  /// looping for as long as somebody leaves the screen open.
  late final _drift = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 9),
  );
  late final _exit = AnimationController(
    vsync: this,
    duration: AppMotion.durationStandard,
  );

  OnboardingTrack? _track;
  int _current = 0;
  bool _leaving = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_entrance.isDismissed) {
      if (prefersReducedMotion(context)) {
        _entrance.value = 1;
      } else {
        _entrance.forward();
        _drift.forward();
      }
    }
  }

  @override
  void dispose() {
    _pages.dispose();
    _entrance.dispose();
    _drift.dispose();
    _exit.dispose();
    super.dispose();
  }

  double get _page => _pages.hasClients && _pages.position.hasContentDimensions
      ? _pages.page ?? 0
      : 0;

  void _onPageChanged(int index) {
    HapticFeedback.selectionClick();
    setState(() => _current = index);
    if (!prefersReducedMotion(context)) _drift.forward(from: 0);
  }

  void _goTo(int index) {
    if (prefersReducedMotion(context)) {
      _pages.jumpToPage(index);
      return;
    }
    unawaited(
      _pages.animateToPage(
        index,
        duration: AppMotion.durationTravel,
        curve: Curves.easeInOutCubic,
      ),
    );
  }

  Future<void> _finish() async {
    if (_leaving) return;
    _leaving = true;
    if (!prefersReducedMotion(context)) {
      await _exit.forward();
    }
    if (!mounted) return;
    unawaited(HapticFeedback.lightImpact());
    try {
      await ref.read(onboardingStateProvider.notifier).completeOnboarding();
    } catch (_) {
      // Not saved: bring the screen back, so it can be tried again.
      if (mounted) {
        _leaving = false;
        _exit.value = 0;
      }
      rethrow;
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = TrackColors.of(context);
    final reduced = prefersReducedMotion(context);
    final isLast = _current == _scenes.length - 1;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: colors.track,
        body: CustomPaint(
          painter: OnboardingGroundPainter(
            colors: colors,
            pageOf: () => _page,
            repaint: _pages,
          ),
          child: FadeTransition(
            opacity: Tween<double>(begin: 1, end: 0).animate(_exit),
            child: LayoutBuilder(
              builder: (context, constraints) {
                final size = constraints.biggest;
                final scale = MediaQuery.textScalerOf(context).scale(16) / 16;
                final sideBySide = OnboardingTrack.isBeside(size);
                final artSize = sideBySide
                    ? Size(size.width * 0.5, size.height)
                    // Words come first: large text takes room from the picture.
                    : Size(
                        size.width,
                        size.height * (scale > 1.3 ? 0.34 : 0.56),
                      );
                if (_track?.size != artSize) _track = OnboardingTrack(artSize);

                return Stack(
                  children: [
                    PositionedDirectional(
                      end: 0,
                      top: 0,
                      width: artSize.width,
                      height: artSize.height,
                      child: RepaintBoundary(
                        child: ExcludeSemantics(
                          child: CustomPaint(
                            painter: OnboardingTrackPainter(
                              track: _track!,
                              colors: colors,
                              pageOf: () => _page,
                              entrance: _entrance,
                              drift: _drift,
                              parallax: !reduced,
                              repaint: Listenable.merge([
                                _pages,
                                _entrance,
                                _drift,
                              ]),
                            ),
                          ),
                        ),
                      ),
                    ),
                    SafeArea(
                      child: Column(
                        children: [
                          Expanded(
                            child: PageView.builder(
                              controller: _pages,
                              onPageChanged: _onPageChanged,
                              itemCount: _scenes.length,
                              itemBuilder: (context, index) => Padding(
                                padding: sideBySide
                                    ? EdgeInsetsDirectional.only(
                                        end: artSize.width,
                                      )
                                    : EdgeInsets.only(
                                        top: math.max(
                                          0,
                                          artSize.height -
                                              MediaQuery.paddingOf(context).top,
                                        ),
                                      ),
                                child: _SceneText(
                                  scene: _scenes[index],
                                  index: index,
                                  pageOf: () => _page,
                                  pages: _pages,
                                  entrance: _entrance,
                                  reduced: reduced,
                                  textScale: scale,
                                ),
                              ),
                            ),
                          ),
                          _Controls(
                            pages: _pages,
                            pageOf: () => _page,
                            current: _current,
                            isLast: isLast,
                            onSelect: _goTo,
                            onNext: () =>
                                isLast ? _finish() : _goTo(_current + 1),
                            onSkip: _finish,
                          ),
                        ],
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}

class _SceneText extends StatelessWidget {
  const _SceneText({
    required this.scene,
    required this.index,
    required this.pageOf,
    required this.pages,
    required this.entrance,
    required this.reduced,
    required this.textScale,
  });

  final _Scene scene;
  final int index;
  final double Function() pageOf;
  final PageController pages;
  final Animation<double> entrance;
  final bool reduced;
  final double textScale;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ink = TrackColors.of(context).onTrack;

    return LayoutBuilder(
      builder: (context, constraints) {
        final widest = AppType.widthThatFits(
          theme.textTheme.displayMedium!,
          scene.lines.join(' '),
          maxWidth: constraints.maxWidth - AppSpacing.s48,
          scaler: MediaQuery.textScalerOf(context),
          width: 112,
          weight: 850,
        );
        return SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s24),
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: constraints.maxHeight),
            child: AnimatedBuilder(
              animation: Listenable.merge([pages, entrance]),
              builder: (context, _) {
                final delta = reduced ? 0.0 : index - pageOf();
                final away = delta.abs().clamp(0.0, 1.0);

                // Each part of the text enters a beat after the one before.
                double revealed(int order) {
                  if (reduced) return 1;
                  final own = index == 0
                      ? ((entrance.value - 0.3 - order * 0.12) / 0.4).clamp(
                          0.0,
                          1.0,
                        )
                      : 1.0;
                  final swipe = (1 - away * (1.5 + order * 0.35)).clamp(
                    0.0,
                    1.0,
                  );
                  return AppMotion.enterCurve.transform(math.min(own, swipe));
                }

                // Letters stretch from narrow to wide as the scene arrives.
                // Stepped, because every distinct width is a new set of glyphs.
                final narrowest = math.min(60.0, widest);
                final stretch = narrowest + (widest - narrowest) * (1 - away);
                final width = away == 0
                    ? widest
                    : math.min((stretch / 6).round() * 6.0, widest);

                return Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Semantics(
                      header: true,
                      label: scene.lines.join(' '),
                      excludeSemantics: true,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          for (final (order, line) in scene.lines.indexed)
                            ClipRect(
                              child: Transform.translate(
                                offset: Offset(
                                  delta * 70 * order,
                                  (1 - revealed(order)) * 54 * textScale,
                                ),
                                child: Text(
                                  line,
                                  style: theme.textTheme.displayMedium
                                      ?.copyWith(
                                        color: ink,
                                        height: 1.08,
                                        fontVariations: AppType.axes(
                                          width: width,
                                          weight: 850,
                                        ),
                                      ),
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.s16),
                    Opacity(
                      opacity: revealed(2),
                      child: Transform.translate(
                        offset: Offset(delta * 120, (1 - revealed(2)) * 16),
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 380),
                          child: Text(
                            scene.body,
                            style: theme.textTheme.bodyLarge?.copyWith(
                              color: ink,
                              fontSize: 17,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                );
              },
            ),
          ),
        );
      },
    );
  }
}

class _Controls extends StatelessWidget {
  const _Controls({
    required this.pages,
    required this.pageOf,
    required this.current,
    required this.isLast,
    required this.onSelect,
    required this.onNext,
    required this.onSkip,
  });

  final PageController pages;
  final double Function() pageOf;
  final int current;
  final bool isLast;
  final ValueChanged<int> onSelect;
  final VoidCallback onNext;
  final VoidCallback onSkip;

  @override
  Widget build(BuildContext context) {
    final colors = TrackColors.of(context);
    final text = Theme.of(context).textTheme;

    return Padding(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.s12,
        AppSpacing.s16,
        AppSpacing.s24,
        AppSpacing.s16,
      ),
      child: Row(
        children: [
          AnimatedSize(
            duration: AppMotion.durationStandard,
            curve: AppMotion.enterCurve,
            child: isLast
                ? const SizedBox(width: AppSpacing.s12, height: 48)
                : TextButton(
                    onPressed: onSkip,
                    style: TextButton.styleFrom(
                      foregroundColor: colors.onTrack,
                    ),
                    child: const Text('Skip'),
                  ),
          ),
          Expanded(
            child: Align(
              alignment: AlignmentDirectional.centerStart,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 220),
                child: Padding(
                  padding: const EdgeInsetsDirectional.only(
                    start: AppSpacing.s4,
                    end: AppSpacing.s16,
                  ),
                  child: OnboardingProgress(
                    controller: pages,
                    pageOf: pageOf,
                    count: _scenes.length,
                    current: current,
                    onSelect: onSelect,
                  ),
                ),
              ),
            ),
          ),
          Pressable(
            child: Semantics(
              button: true,
              label: isLast ? 'Start' : 'Next',
              onTap: onNext,
              excludeSemantics: true,
              child: FilledButton(
                onPressed: onNext,
                style: FilledButton.styleFrom(
                  backgroundColor: colors.onTrack,
                  foregroundColor: colors.onBaton,
                  minimumSize: const Size(84, 60),
                  padding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.s24,
                    vertical: AppSpacing.s12,
                  ),
                ),
                child: AnimatedSize(
                  duration: AppMotion.durationStandard,
                  curve: AppMotion.enterCurve,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (isLast) ...[
                        Text(
                          'Start',
                          style: text.labelLarge?.copyWith(
                            color: colors.onBaton,
                            fontSize: 17,
                          ),
                        ),
                        const SizedBox(width: AppSpacing.s8),
                      ],
                      const Icon(Icons.arrow_forward_rounded, size: 24),
                    ],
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
