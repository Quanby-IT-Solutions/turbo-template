import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/theme/flex_theme_config.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/onboarding/presentation/screens/onboarding_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  late ProviderContainer container;

  Future<void> pump(
    WidgetTester tester, {
    Size size = const Size(390, 844),
    double textScale = 1,
    bool reducedMotion = false,
  }) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    container = ProviderContainer(
      overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
    );
    addTearDown(container.dispose);
    tester.view
      ..physicalSize = size
      ..devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    if (reducedMotion) {
      // What iOS sends for Reduce Motion. MediaQuery does not carry it.
      tester.platformDispatcher.accessibilityFeaturesTestValue =
          const FakeAccessibilityFeatures(reduceMotion: true);
    }
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          theme: FlexThemeConfig.light(AppColorScheme.blue),
          home: const OnboardingScreen(),
        ),
      ),
    );
  }

  testWidgets('Next walks through the scenes and Start finishes', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    await pump(tester);
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Welcome to Turbo'), findsOneWidget);
    expect(find.bySemanticsLabel('Page 1 of 3'), findsOneWidget);

    await tester.tap(find.bySemanticsLabel('Next'));
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Stay Organized'), findsOneWidget);

    await tester.tap(find.bySemanticsLabel('Next'));
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Secure & Personal'), findsOneWidget);
    expect(find.text('Skip'), findsNothing);
    expect(container.read(onboardingStateProvider), isFalse);

    await tester.tap(find.bySemanticsLabel('Start'));
    await tester.pumpAndSettle();
    expect(container.read(onboardingStateProvider), isTrue);
    semantics.dispose();
  });

  testWidgets('a swipe can be taken back halfway', (tester) async {
    final semantics = tester.ensureSemantics();
    await pump(tester);
    await tester.pumpAndSettle();
    final finger = await tester.startGesture(const Offset(300, 400));
    await finger.moveBy(const Offset(-150, 0));
    await tester.pump(const Duration(milliseconds: 50));
    await finger.moveBy(const Offset(150, 0));
    await finger.up();
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Page 1 of 3'), findsOneWidget);
    expect(tester.takeException(), isNull);
    semantics.dispose();
  });

  testWidgets('Skip finishes from the first scene', (tester) async {
    await pump(tester);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Skip'));
    await tester.pumpAndSettle();
    expect(container.read(onboardingStateProvider), isTrue);
  });

  testWidgets('with reduced motion nothing animates by itself', (tester) async {
    await pump(tester, reducedMotion: true);
    await tester.pump();
    expect(tester.hasRunningAnimations, isFalse);
    // The words are there at once, not after an entrance.
    expect(find.text('Welcome'), findsOneWidget);

    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    await tester.pump();
    expect(find.text('Organized'), findsOneWidget);
  });

  testWidgets('leaving mid-entrance is clean', (tester) async {
    await pump(tester);
    await tester.pump(const Duration(milliseconds: 200));
    await tester.pumpWidget(const SizedBox());
    expect(tester.takeException(), isNull);
  });

  for (final (size, scale) in const [
    (Size(320, 568), 1.0),
    (Size(320, 568), 2.0),
    (Size(844, 390), 1.0),
    (Size(1200, 840), 1.0),
  ]) {
    testWidgets('fits ${size.width}x${size.height} at ${scale}x text', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await pump(tester, size: size, textScale: scale);
      for (var i = 0; i < 3; i++) {
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
        if (i < 2) await tester.tap(find.byType(FilledButton));
      }
      semantics.dispose();
    });
  }
}
