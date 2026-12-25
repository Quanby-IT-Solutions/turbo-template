import 'dart:async';

import 'package:awesome_notifications/awesome_notifications_method_channel.dart';
import 'package:awesome_notifications/awesome_notifications_platform_interface.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/navigation/navigation_provider.dart';
import 'package:mobile/core/theme/flex_theme_config.dart';
import 'package:mobile/core/theme/theme_provider.dart';
import 'package:mobile/features/auth/data/auth_repository.dart';
import 'package:mobile/features/auth/data/models/session_model.dart';
import 'package:mobile/features/auth/data/models/user_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/home/presentation/widgets/preview_features_tile.dart';
import 'package:mobile/features/home/presentation/widgets/settings_tab.dart';
import 'package:mobile/features/home/presentation/widgets/theme_mode_picker.dart';
import 'package:mobile/features/profile/presentation/screens/profile_screen.dart';
import 'package:mobile/services/analytics/feature_flags.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:showcaseview/showcaseview.dart';
import 'package:toastification/toastification.dart';

final _user = UserModel(
  id: 'usr_7f3a9c1e-52d8-4b60-9d17-0c4e8a2b6f35',
  name: 'Maximiliana Featherstonehaugh-Villanueva',
  email: 'maximiliana.featherstonehaugh@longdomain.example.com',
  createdAt: DateTime.utc(2025, 3, 14, 12),
  updatedAt: DateTime.utc(2026, 1, 9, 12),
);

/// Records the calls and fails on request, with no network behind it.
class _FakeAuth extends AuthState {
  _FakeAuth({this.signOutError, this.deleteError});

  final Exception? signOutError;
  final Exception? deleteError;
  int signOuts = 0;

  @override
  Future<SessionModel?> build() async => null;

  @override
  Future<void> signOut() async {
    signOuts++;
    if (signOutError case final error?) throw error;
  }

  @override
  Future<void> deleteAccount({required String password}) async {
    if (deleteError case final error?) throw error;
  }
}

void main() {
  const channel = MethodChannel('awesome_notifications');
  late SharedPreferences prefs;
  late _FakeAuth auth;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    prefs = await SharedPreferences.getInstance();
    auth = _FakeAuth();
    // Notifications are off, so the longest version of Settings is tested.
    AwesomeNotificationsPlatform.instance = MethodChannelAwesomeNotifications();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async => false);
  });

  tearDown(
    () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null),
  );

  Future<ProviderContainer> pump(
    WidgetTester tester,
    Widget screen, {
    Size size = const Size(390, 844),
    double textScale = 1,
    Brightness brightness = Brightness.light,
    UserModel? user,
  }) async {
    tester.view
      ..physicalSize = size
      ..devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    final showcase = ShowcaseView.register();
    addTearDown(showcase.unregister);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(prefs),
          currentUserProvider.overrideWithValue(user ?? _user),
          authStateProvider.overrideWith(() => auth),
          featureFlagProvider(
            kPreviewFeaturesFlag,
          ).overrideWith((ref) async => true),
        ],
        child: ToastificationWrapper(
          child: MaterialApp(
            theme: brightness == Brightness.light
                ? FlexThemeConfig.light(AppColorScheme.blue)
                : FlexThemeConfig.dark(AppColorScheme.blue),
            home: screen,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return ProviderScope.containerOf(tester.element(find.byWidget(screen)));
  }

  Future<void> scrollToEnd(WidgetTester tester) async {
    await tester.drag(find.byType(CustomScrollView), const Offset(0, -5000));
    await tester.pumpAndSettle();
  }

  Future<void> tapRow(WidgetTester tester, String text) async {
    await tester.ensureVisible(find.text(text, skipOffstage: false));
    await tester.pumpAndSettle();
    await tester.tap(find.text(text));
    await tester.pumpAndSettle();
  }

  for (final (name, screen) in [
    ('profile', const ProfileScreen()),
    ('settings', const SettingsTab()),
  ]) {
    for (final brightness in Brightness.values) {
      for (final (size, scale) in [
        (const Size(320, 568), 2.0),
        (const Size(320, 568), 1.0),
        (const Size(390, 844), 1.0),
        (const Size(1200, 840), 1.0),
        (const Size(1200, 840), 2.0),
      ]) {
        testWidgets('$name fits and meets the guidelines at '
            '${size.width.toInt()}x${size.height.toInt()}, ${scale}x text, '
            '${brightness.name}', (tester) async {
          final semantics = tester.ensureSemantics();
          await pump(
            tester,
            screen,
            size: size,
            textScale: scale,
            brightness: brightness,
          );

          // Once as it opens, and once at the far end.
          for (var i = 0; i < 2; i++) {
            expect(tester.takeException(), isNull);
            await expectLater(
              tester,
              meetsGuideline(androidTapTargetGuideline),
            );
            await expectLater(
              tester,
              meetsGuideline(labeledTapTargetGuideline),
            );
            await scrollToEnd(tester);
          }
          semantics.dispose();
        });
      }
    }
  }

  // Tall enough to show everything: the check misreads text that is partly
  // behind the collapsed header.
  for (final brightness in Brightness.values) {
    for (final (name, screen) in [
      ('profile', const ProfileScreen()),
      ('settings', const SettingsTab()),
    ]) {
      testWidgets('$name text has enough contrast, ${brightness.name}', (
        tester,
      ) async {
        final semantics = tester.ensureSemantics();
        await pump(
          tester,
          screen,
          size: const Size(390, 1600),
          brightness: brightness,
        );
        await expectLater(tester, meetsGuideline(textContrastGuideline));
        semantics.dispose();
      });
    }
  }

  group('profile', () {
    testWidgets('shows the whole user ID and the dates of the account', (
      tester,
    ) async {
      await pump(
        tester,
        const ProfileScreen(),
        size: const Size(320, 568),
        textScale: 2,
      );

      final id = tester.renderObject<RenderParagraph>(
        find.descendant(
          of: find.text(_user.id, skipOffstage: false),
          matching: find.byType(RichText, skipOffstage: false),
          skipOffstage: false,
        ),
      );
      expect(id.didExceedMaxLines, isFalse);
      expect(id.size.width, lessThanOrEqualTo(320));
      expect(find.text('Mar 14, 2025', skipOffstage: false), findsOneWidget);
      expect(find.text('Last Updated', skipOffstage: false), findsOneWidget);
    });

    testWidgets('leaves out Last Updated when there is none', (tester) async {
      await pump(
        tester,
        const ProfileScreen(),
        user: _user.copyWith(updatedAt: null),
      );
      expect(find.text('Last Updated'), findsNothing);
    });

    testWidgets('says in words whether the email is verified', (tester) async {
      await pump(tester, const ProfileScreen());
      final status = tester.widget<Text>(find.text('Unverified'));
      final colors = FlexThemeConfig.light(AppColorScheme.blue).colorScheme;
      expect(status.style?.color, isNot(colors.error));
      expect(find.byIcon(Icons.info_outline_rounded), findsOneWidget);
    });

    testWidgets('says Verified when it is', (tester) async {
      await pump(
        tester,
        const ProfileScreen(),
        user: _user.copyWith(emailVerified: true),
      );
      expect(find.text('Verified'), findsOneWidget);
      expect(find.byIcon(Icons.check_circle_rounded), findsOneWidget);
    });

    testWidgets('the delete dialog fits above the keyboard at 2x text, and '
        'shows why it was refused', (tester) async {
      auth = _FakeAuth(
        deleteError: const DeleteAccountException(
          DeleteAccountFailure.noPasswordSet,
        ),
      );
      await pump(
        tester,
        const ProfileScreen(),
        size: const Size(320, 568),
        textScale: 2,
      );
      await tapRow(tester, 'Delete Account');
      tester.view.viewInsets = const FakeViewPadding(bottom: 216);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);

      final button = find.widgetWithText(FilledButton, 'Delete Account');
      expect(tester.widget<FilledButton>(button).onPressed, isNull);
      await tester.enterText(find.byType(TextField), 'secret');
      await tester.pumpAndSettle();
      expect(tester.getBottomLeft(button).dy, lessThanOrEqualTo(568 - 216));

      await tester.tap(button);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.byType(AlertDialog), findsOneWidget);
      expect(find.textContaining('has no password'), findsOneWidget);
    });
  });

  group('settings', () {
    testWidgets('the identity row opens the Profile tab', (tester) async {
      final container = await pump(tester, const SettingsTab());
      final tab = container.listen(navigationControllerProvider, (_, _) {});
      await tester.tap(find.text(_user.email));
      await tester.pumpAndSettle();
      expect(tab.read(), 2);
    });

    testWidgets('the theme picker is a radio group that saves the choice', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      final haptics = <Object?>[];
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (call) async {
          if (call.method == 'HapticFeedback.vibrate') {
            haptics.add(call.arguments);
          }
          return null;
        },
      );
      final container = await pump(tester, const SettingsTab());

      Matcher radio({required bool checked}) => isSemantics(
        hasCheckedState: true,
        isChecked: checked,
        isInMutuallyExclusiveGroup: true,
        hasTapAction: true,
        isFocusable: true,
      );
      expect(tester.getSemantics(find.text('System')), radio(checked: true));
      expect(tester.getSemantics(find.text('Dark')), radio(checked: false));

      await tester.tap(find.text('Dark'));
      await tester.pumpAndSettle();

      expect(container.read(themeModeProvider), ThemeMode.dark);
      expect(prefs.getString('theme_mode'), 'dark');
      expect(tester.getSemantics(find.text('Dark')), radio(checked: true));
      expect(tester.getSemantics(find.text('System')), radio(checked: false));
      expect(haptics, ['HapticFeedbackType.selectionClick']);
      semantics.dispose();
    });

    testWidgets('the theme options stack when they do not fit side by side', (
      tester,
    ) async {
      await pump(tester, const SettingsTab());
      expect(
        tester.getTopLeft(find.text('System')).dy,
        tester.getTopLeft(find.text('Dark')).dy,
      );

      tester.platformDispatcher.textScaleFactorTestValue = 2;
      await tester.pumpAndSettle();
      expect(
        tester.getTopLeft(find.text('System')).dy,
        lessThan(tester.getTopLeft(find.text('Dark')).dy),
      );
    });

    testWidgets('selecting a theme does not animate with reduced motion', (
      tester,
    ) async {
      tester.platformDispatcher.accessibilityFeaturesTestValue =
          const FakeAccessibilityFeatures(reduceMotion: true);
      await pump(tester, const SettingsTab());
      final durations = tester
          .widgetList<AnimatedOpacity>(
            find.descendant(
              of: find.byType(ThemeModePicker),
              matching: find.byType(AnimatedOpacity),
            ),
          )
          .map((widget) => widget.duration);
      expect(durations, hasLength(3));
      expect(durations, everyElement(Duration.zero));
    });

    testWidgets('signing out asks first, and Cancel keeps the session', (
      tester,
    ) async {
      await pump(tester, const SettingsTab());
      await tapRow(tester, 'Sign Out');
      expect(auth.signOuts, 0);

      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(auth.signOuts, 0);
      expect(find.text('Signed out'), findsNothing);
    });

    Future<void> confirmSignOut(WidgetTester tester) async {
      await pump(tester, const SettingsTab());
      await tapRow(tester, 'Sign Out');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign Out'));
      await tester.pump();
      // The toast is added after one frame and slides in over the next ones.
      for (var i = 0; i < 6; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
    }

    Future<void> letToastExpire(WidgetTester tester) async {
      await tester.pump(const Duration(seconds: 3));
      await tester.pump(const Duration(seconds: 1));
      await tester.pumpAndSettle();
    }

    testWidgets('a confirmed sign-out says so', (tester) async {
      await confirmSignOut(tester);
      expect(auth.signOuts, 1);
      expect(find.text('Signed out'), findsOneWidget);
      await letToastExpire(tester);
    });

    testWidgets('a sign-out the server never heard of still says so', (
      tester,
    ) async {
      auth = _FakeAuth(
        signOutError: DioException.connectionError(
          requestOptions: RequestOptions(),
          reason: 'offline',
        ),
      );
      await confirmSignOut(tester);
      expect(tester.takeException(), isNull);
      expect(find.text('Signed out'), findsOneWidget);
      await letToastExpire(tester);
    });

    testWidgets('any other sign-out failure is not hidden', (tester) async {
      auth = _FakeAuth(signOutError: const FormatException('storage'));
      await pump(tester, const SettingsTab());
      final tile = tester.widget<ListTile>(
        find.widgetWithText(ListTile, 'Sign Out', skipOffstage: false),
      );
      final errors = <Object>[];
      runZonedGuarded(() => tile.onTap!(), (error, _) => errors.add(error));
      await tester.pumpAndSettle();
      await tester.tap(find.widgetWithText(FilledButton, 'Sign Out'));
      await tester.pumpAndSettle();
      expect(errors, [isFormatException]);
      expect(find.text('Signed out'), findsNothing);
    });
  });
}
