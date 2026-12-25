import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/navigation/navigation_provider.dart';
import 'package:mobile/core/theme/flex_theme_config.dart';
import 'package:mobile/features/auth/data/models/user_model.dart';
import 'package:mobile/features/auth/presentation/providers/auth_provider.dart';
import 'package:mobile/features/home/presentation/screens/home_screen.dart';
import 'package:mobile/features/home/presentation/widgets/dashboard_tab.dart';
import 'package:mobile/features/home/presentation/widgets/track_nav_bar.dart';
import 'package:mobile/features/todos/data/models/todo_model.dart';
import 'package:mobile/features/todos/data/todos_repository.dart';
import 'package:mobile/features/todos/presentation/providers/todos_provider.dart';
import 'package:mobile/features/todos/presentation/screens/todos_screen.dart';
import 'package:mobile/features/todos/presentation/utils/todo_error_message.dart';
import 'package:mobile/services/analytics/analytics_screens.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/skeleton_rows.dart';
import 'package:mobile/shared/widgets/task_tile.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:showcaseview/showcaseview.dart';
import 'package:toastification/toastification.dart';

final _user = UserModel(
  id: 'usr_1',
  name: 'Mara Ellison',
  email: 'mara@example.test',
  createdAt: DateTime.utc(2025, 3, 14, 12),
);

DioException _refused(int status) {
  final request = RequestOptions(path: 'http://internal.corp:8443/todos');
  return DioException(
    requestOptions: request,
    type: DioExceptionType.badResponse,
    message: 'refused by http://internal.corp:8443',
    response: Response(requestOptions: request, statusCode: status),
  );
}

class _FakeRepository implements TodosRepository {
  List<TodoModel> todos = const [
    TodoModel(id: 1, title: 'Send the quote'),
    TodoModel(id: 2, title: 'Water the plants', completed: true),
    TodoModel(id: 3, title: 'Call the dentist'),
  ];
  Object? readError;
  Object? writeError;
  Completer<void>? hold;
  int? updated;

  @override
  Future<List<TodoModel>> fetchAll() async {
    await hold?.future;
    if (readError case final error?) throw error;
    return todos;
  }

  void _write() {
    if (writeError case final error?) throw error;
  }

  @override
  Future<TodoModel> create({
    required String title,
    bool completed = false,
  }) async {
    await hold?.future;
    _write();
    return TodoModel(id: 99, title: title);
  }

  @override
  Future<TodoModel> update(int id, {String? title, bool? completed}) async {
    _write();
    updated = id;
    return TodoModel(id: id, title: title ?? '', completed: completed ?? false);
  }

  @override
  Future<void> delete(int id) async => _write();
}

void main() {
  late _FakeRepository repository;
  setUp(() => repository = _FakeRepository());
  // Toasts are timers and overlays that outlive the widget tree.
  tearDown(() => toastification.dismissAll(delayForAnimation: false));

  Future<void> pump(
    WidgetTester tester,
    Widget screen, {
    Size size = const Size(390, 844),
    double textScale = 1,
    Brightness brightness = Brightness.light,
    List<Override> overrides = const [],
    bool showcase = true,
    bool settle = true,
  }) async {
    tester.view
      ..physicalSize = size
      ..devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearAllTestValues);
    if (showcase) {
      final view = ShowcaseView.register();
      addTearDown(view.unregister);
    }
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          currentUserProvider.overrideWithValue(_user),
          todosRepositoryProvider.overrideWithValue(repository),
          ...overrides,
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
    if (settle) await tester.pumpAndSettle();
  }

  double top(WidgetTester tester, String title) =>
      tester.getTopLeft(find.text(title).first).dy;

  /// The toast package inserts its overlay a beat after the call.
  Future<void> openToast(WidgetTester tester) async {
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 400));
  }

  /// Lets a toast close, so no timer is left at the end of a test.
  Future<void> closeToasts(WidgetTester tester) async {
    for (var i = 0; i < 8; i++) {
      await tester.pump(const Duration(seconds: 1));
    }
    await tester.pumpAndSettle();
  }

  group('todos', () {
    testWidgets('show their outline while loading', (tester) async {
      repository.hold = Completer();
      await pump(tester, const TodosScreen(), settle: false);
      await tester.pump(const Duration(milliseconds: 100));
      expect(tester.takeException(), isNull);
      expect(find.byType(SkeletonRows), findsOneWidget);
      expect(find.text('Todos'), findsWidgets);

      repository.hold!.complete();
      await tester.pumpAndSettle();
      expect(find.text('Send the quote'), findsOneWidget);
      expect(find.text('2 to go'), findsOneWidget);
    });

    testWidgets('a failure shows at once, while retries still run', (
      tester,
    ) async {
      repository.readError = _refused(500);
      await pump(tester, const TodosScreen(), settle: false);
      await tester.pump(const Duration(milliseconds: 50));
      await tester.pump(const Duration(seconds: 1));
      expect(find.text('Failed to load todos'), findsOneWidget);
      expect(find.textContaining('internal.corp'), findsNothing);

      repository.readError = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('Send the quote'), findsOneWidget);
    });

    testWidgets('an empty list says how to start', (tester) async {
      repository.todos = const [];
      await pump(tester, const TodosScreen());
      expect(find.text('No todos yet'), findsOneWidget);
      expect(find.text('New Todo'), findsOneWidget);
    });

    testWidgets('a ticked todo travels to Done', (tester) async {
      await pump(tester, const TodosScreen());
      final before = top(tester, 'Send the quote');
      expect(before, lessThan(top(tester, 'Done')));

      await tester.tap(find.byType(TaskCheck).first);
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 60));
      // On its way: neither where it was nor where it will be.
      final during = top(tester, 'Send the quote');
      await tester.pumpAndSettle();
      final after = top(tester, 'Send the quote');
      expect(during, greaterThanOrEqualTo(before));
      expect(during, lessThan(after));
      expect(after, greaterThan(top(tester, 'Done')));
      expect(find.text('1 to go'), findsOneWidget);
    });

    testWidgets('the add button folds while reading and unfolds at the top', (
      tester,
    ) async {
      repository.todos = [
        for (var i = 0; i < 30; i++) TodoModel(id: i, title: 'Todo $i'),
      ];
      await pump(tester, const TodosScreen());
      expect(find.text('New Todo'), findsOneWidget);
      await tester.drag(find.text('Todo 5'), const Offset(0, -400));
      await tester.pumpAndSettle();
      expect(find.text('New Todo'), findsNothing);
      await tester.drag(find.text('Todo 12'), const Offset(0, 900));
      await tester.pumpAndSettle();
      expect(find.text('New Todo'), findsOneWidget);
    });

    testWidgets('a refused tick goes back and says why', (tester) async {
      repository.writeError = _refused(403);
      await pump(tester, const TodosScreen());
      await tester.tap(find.byType(TaskCheck).first);
      await tester.pump();
      await openToast(tester);
      expect(find.text('Todo not updated'), findsOneWidget);
      expect(find.text('2 to go'), findsOneWidget);
      await closeToasts(tester);
    });

    testWidgets('a refused new todo keeps what was typed', (tester) async {
      repository.writeError = _refused(403);
      await pump(tester, const TodosScreen());
      await tester.tap(find.text('New Todo'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'Order paper');
      await tester.pump();
      await tester.tap(find.text('Add'));
      await tester.pumpAndSettle();
      expect(find.text('Order paper'), findsOneWidget);
      expect(find.textContaining('permission'), findsOneWidget);

      repository.writeError = null;
      await tester.tap(find.text('Add'));
      await tester.pump();
      await openToast(tester);
      expect(find.text('Todo created'), findsOneWidget);
      expect(find.byType(TextField), findsNothing);
      expect(find.text('Order paper'), findsOneWidget);
      await closeToasts(tester);
    });

    testWidgets('can be deleted without swiping, after asking', (tester) async {
      await pump(tester, const TodosScreen());
      await tester.tap(find.text('Send the quote'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete Todo'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(find.text('Send the quote'), findsWidgets);

      await tester.tap(find.text('Delete Todo'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete'));
      await tester.pump();
      await openToast(tester);
      expect(find.text('Todo deleted'), findsOneWidget);
      expect(find.text('Send the quote'), findsNothing);
      await closeToasts(tester);
    });
  });

  group('todos, when things change underneath', () {
    testWidgets('a failed refresh keeps the rows and says so', (tester) async {
      await pump(tester, const TodosScreen());
      repository.readError = _refused(500);
      await tester.fling(
        find.text('Send the quote'),
        const Offset(0, 300),
        1000,
      );
      for (var i = 0; i < 6; i++) {
        await tester.pump(const Duration(milliseconds: 300));
      }
      expect(find.text('Send the quote'), findsOneWidget);
      expect(find.text('Todos not refreshed'), findsOneWidget);
      repository.readError = null;
      await closeToasts(tester);
    });

    testWidgets('the sheet still works after its row is gone', (tester) async {
      await pump(tester, const TodosScreen());
      await tester.tap(find.text('Send the quote'));
      await tester.pumpAndSettle();
      repository
        ..todos = const []
        ..updated = null;
      final container = ProviderScope.containerOf(
        tester.element(find.byType(TodosScreen)),
      );
      await container.read(todosListProvider.notifier).refresh();
      await tester.pump();
      await tester.tap(find.text('Mark as Done'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await closeToasts(tester);
    });

    testWidgets('a create refused after closing the sheet is reported', (
      tester,
    ) async {
      await pump(tester, const TodosScreen());
      await tester.tap(find.text('New Todo'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'Order paper');
      await tester.pump();
      repository
        ..hold = Completer()
        ..writeError = _refused(403);
      await tester.tap(find.text('Add'));
      await tester.pump();
      await tester.tapAt(const Offset(10, 10));
      await tester.pump(const Duration(milliseconds: 500));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.byType(TextField), findsNothing);
      repository.hold!.complete();
      await tester.pump();
      await openToast(tester);
      expect(find.text('Todo not created'), findsOneWidget);
      await closeToasts(tester);
    });
  });

  group('home', () {
    testWidgets('counts the lap and ticks todos off in place', (tester) async {
      final semantics = tester.ensureSemantics();
      await pump(tester, const DashboardTab());
      expect(find.bySemanticsLabel('1 of 3 done'), findsOneWidget);

      await tester.tap(find.byType(TaskCheck).first);
      await tester.pump(const Duration(milliseconds: 300));
      // Lingers, so the tick is seen.
      expect(find.text('Send the quote'), findsOneWidget);
      await tester.pump(const Duration(seconds: 1));
      await tester.pumpAndSettle();
      expect(find.text('Send the quote'), findsNothing);
      expect(find.bySemanticsLabel('2 of 3 done'), findsOneWidget);
      semantics.dispose();
    });

    testWidgets('leaving right after a tick is clean', (tester) async {
      await pump(tester, const DashboardTab());
      await tester.tap(find.byType(TaskCheck).first);
      await tester.pump();
      await tester.pumpWidget(const SizedBox());
      await tester.pump(const Duration(seconds: 2));
      expect(tester.takeException(), isNull);
    });
  });

  for (final (size, scale) in const [
    (Size(320, 568), 1.0),
    (Size(320, 568), 2.0),
    (Size(390, 844), 2.0),
    (Size(844, 390), 1.0),
    (Size(1200, 840), 1.0),
  ]) {
    for (final brightness in Brightness.values) {
      for (final (name, screen) in const [
        ('home', DashboardTab()),
        ('todos', TodosScreen()),
      ]) {
        testWidgets('$name fits ${size.width}x${size.height} at ${scale}x, '
            '${brightness.name}', (tester) async {
          final semantics = tester.ensureSemantics();
          await pump(
            tester,
            screen,
            size: size,
            textScale: scale,
            brightness: brightness,
          );
          expect(tester.takeException(), isNull);
          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
          semantics.dispose();
        });
      }
    }
  }

  group('header', () {
    /// How visible a title is, through every opacity around it.
    double opacityOf(WidgetTester tester, Finder title) => tester
        .widgetList<FadeTransition>(
          find.ancestor(of: title, matching: find.byType(FadeTransition)),
        )
        .fold(1, (value, fade) => value * fade.opacity.value);

    testWidgets('never rests with a half-faded title', (tester) async {
      repository.todos = [
        for (var i = 0; i < 30; i++) TodoModel(id: i, title: 'Todo $i'),
      ];
      await pump(tester, const TodosScreen());
      final titles = find.text('Todos');
      expect(titles, findsNWidgets(2));
      final position = tester
          .state<ScrollableState>(find.byType(Scrollable).first)
          .position;
      for (var offset = 0.0; offset <= 200; offset += 10) {
        position.jumpTo(offset);
        await tester.pumpAndSettle();
        final bar = opacityOf(tester, titles.last);
        expect(bar, anyOf(0, 1), reason: 'at $offset');
        expect(opacityOf(tester, titles.first), 1, reason: 'at $offset');
        // The bar takes over exactly when the large title is behind it.
        final large = tester.getBottomLeft(titles.first).dy;
        expect(bar == 1, large < 56, reason: 'at $offset');
      }
    });
  });

  group('navigation', () {
    Future<void> pumpHome(
      WidgetTester tester,
      Size size, {
      double textScale = 1,
    }) async {
      SharedPreferences.setMockInitialValues({
        'feature_tour_completed_usr_1': true,
      });
      final prefs = await SharedPreferences.getInstance();
      await pump(
        tester,
        const HomeScreen(),
        size: size,
        textScale: textScale,
        showcase: false,
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
      );
    }

    testWidgets('a tap and the provider both change the tab', (tester) async {
      final semantics = tester.ensureSemantics();
      await pumpHome(tester, const Size(390, 844));
      await tester.tap(find.bySemanticsLabel('Todos'));
      await tester.pumpAndSettle();
      expect(find.byType(TodosScreen).hitTestable(), findsOneWidget);

      ProviderScope.containerOf(
        tester.element(find.byType(HomeScreen)),
      ).read(navigationControllerProvider.notifier).setTab(0);
      await tester.pumpAndSettle();
      expect(find.byType(DashboardTab).hitTestable(), findsOneWidget);
      semantics.dispose();
    });

    testWidgets('the tour starts for a new user, and skipping is final', (
      tester,
    ) async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      await pump(
        tester,
        const HomeScreen(),
        showcase: false,
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
      );
      expect(find.text('Welcome!'), findsOneWidget);
      // The first steps are on Home, the last of them below the fold.
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();
      expect(find.text('Member Since'), findsWidgets);
      expect(
        ProviderScope.containerOf(
          tester.element(find.byType(HomeScreen)),
        ).read(navigationControllerProvider),
        0,
      );
      await tester.tap(find.text('Skip'));
      await tester.pumpAndSettle();
      expect(find.text('Welcome!'), findsNothing);
      expect(prefs.getBool('feature_tour_completed_usr_1'), isTrue);
      // Skipping hands the page back at the top.
      final home = find.descendant(
        of: find.byType(DashboardTab),
        matching: find.byType(Scrollable),
      );
      expect(tester.state<ScrollableState>(home.first).position.pixels, 0);
    });

    testWidgets('a link to a tab is recorded like a tap on the bar', (
      tester,
    ) async {
      final screens = <String>[];
      AnalyticsScreens.apply = screens.add;
      addTearDown(AnalyticsScreens.reset);
      await pumpHome(tester, const Size(390, 844));
      await tester.tap(find.text('All Todos'));
      await tester.pumpAndSettle();
      expect(find.byType(TodosScreen).hitTestable(), findsOneWidget);
      expect(screens, ['/todos']);
    });

    testWidgets('the rail fits a short window at 2x text', (tester) async {
      await pumpHome(tester, const Size(844, 390), textScale: 2);
      expect(tester.takeException(), isNull);
      await tester.scrollUntilVisible(
        find.descendant(
          of: find.byType(TrackNavBar),
          matching: find.text('Settings'),
        ),
        40,
        scrollable: find.descendant(
          of: find.byType(TrackNavBar),
          matching: find.byType(Scrollable),
        ),
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets('moves to the side on a wide window and keeps the tab', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      await pumpHome(tester, const Size(390, 844));
      await tester.tap(find.bySemanticsLabel('Todos'));
      await tester.pumpAndSettle();
      final state = tester.state(find.byType(TodosScreen));

      tester.view.physicalSize = const Size(1200, 840);
      await tester.pumpAndSettle();
      expect(
        tester.widget<TrackNavBar>(find.byType(TrackNavBar)).axis,
        Axis.vertical,
      );
      expect(tester.state(find.byType(TodosScreen)), same(state));
      expect(tester.takeException(), isNull);

      await tester.tap(find.bySemanticsLabel('Home'));
      await tester.pumpAndSettle();
      expect(find.byType(DashboardTab).hitTestable(), findsOneWidget);
      semantics.dispose();
    });
  });

  test('todo errors are fixed sentences without the host', () {
    for (final error in [
      _refused(401),
      _refused(403),
      _refused(429),
      _refused(500),
      StateError('secret'),
    ]) {
      final message = todoErrorMessage(error);
      expect(message, endsWith('.'));
      expect(message, isNot(contains('internal.corp')));
      expect(message, isNot(contains('secret')));
    }
  });
}
