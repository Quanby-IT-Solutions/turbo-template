---
description: Flutter mobile app conventions for apps/mobile
globs: ["apps/mobile/**/*.dart"]
alwaysApply: false
---

# Flutter Mobile Rules (`apps/mobile/`)

## What is enforced

- **Analyzer** (`apps/mobile/analysis_options.yaml`, CI: `flutter analyze --fatal-infos lib test`): `strict-casts`, `strict-inference`, `strict-raw-types`; `avoid_print`, `unawaited_futures`, `prefer_final_locals`, `always_declare_return_types`; const constructors (`prefer_const_*`); snake_case file names and PascalCase types (`file_names`, `camel_case_types`, from `flutter_lints`). Generated `*.g.dart` / `*.freezed.dart` are excluded.
- **Riverpod lints: not yet.** `riverpod_lint` 3.1+ no longer runs through `custom_lint`; it is an analyzer plugin enabled with a top-level `plugins: riverpod_lint: <version>` entry in `analysis_options.yaml`. The app still pins the old `custom_lint` setup, so `dart run custom_lint` cannot load it. Until that dependency change lands (drop `custom_lint`, move `riverpod_lint` to ^3.1, add the `plugins:` entry), Riverpod conventions stay prose.
- **Structure** (`test/architecture_rules_test.dart`, runs in `flutter test`): no `http` (use the Dio client) and no `provider` / `bloc` / `get` (use Riverpod), whether imported (conditional imports included) or added as a direct dependency in `pubspec.yaml`; files under `screens/` named `*_screen.dart`.
- **Prose only:** the folder layout below, widget composition and nesting depth, and test placement. They need judgement, not a lint.

## Directory Organization

```
apps/mobile/lib/
├── main.dart              # App entry point
├── app.dart               # MaterialApp/CupertinoApp configuration
├── core/                  # Shared utilities and base classes
│   ├── constants/         # App-wide constants
│   ├── extensions/        # Dart extension methods
│   ├── theme/             # Theme data and styling
│   └── utils/             # Utility functions
├── features/              # Feature-based organization
│   └── [feature]/
│       ├── data/          # Data layer (repositories, data sources)
│       │   ├── models/    # Data models, DTOs
│       │   └── repositories/
│       ├── domain/        # Business logic (optional clean architecture)
│       └── presentation/  # UI layer
│           ├── screens/   # Full-page widgets
│           ├── widgets/   # Feature-specific widgets
│           └── providers/ # State management (Riverpod/Provider)
├── services/              # External service integrations
│   ├── api/               # HTTP client, API service
│   ├── auth/              # Authentication service
│   └── storage/           # Local storage service
└── shared/                # Shared widgets and components
    ├── widgets/           # Reusable UI components
    └── dialogs/           # Common dialogs
```

## File Naming Conventions

Use **snake_case** for all file names (required by Dart linter):

| Type         | Pattern                               | Example                                     |
| ------------ | ------------------------------------- | ------------------------------------------- |
| Screens      | `[name]_screen.dart`                  | `home_screen.dart`, `login_screen.dart`     |
| Widgets      | `[name]_widget.dart` or `[name].dart` | `user_avatar.dart`, `todo_card.dart`        |
| Services     | `[name]_service.dart`                 | `auth_service.dart`, `api_service.dart`     |
| Models       | `[name]_model.dart` or `[name].dart`  | `user_model.dart`, `todo.dart`              |
| Providers    | `[name]_provider.dart`                | `auth_provider.dart`, `todos_provider.dart` |
| Repositories | `[name]_repository.dart`              | `user_repository.dart`                      |
| Extensions   | `[type]_extensions.dart`              | `string_extensions.dart`                    |

## Class Naming Conventions

Dart uses **PascalCase** for class names:

```dart
// Screens
class HomeScreen extends StatelessWidget {}
class LoginScreen extends StatefulWidget {}

// Widgets
class UserAvatar extends StatelessWidget {}
class TodoCard extends StatelessWidget {}

// Services
class AuthService {}
class ApiService {}

// Models
class User {}
class Todo {}

// Providers (Riverpod)
final todosProvider = StateNotifierProvider<TodosNotifier, List<Todo>>((ref) {
  return TodosNotifier();
});
```

## State Management

Recommended: **Riverpod** for state management

```dart
// providers/todos_provider.dart
final todosProvider = FutureProvider<List<Todo>>((ref) async {
  final apiService = ref.watch(apiServiceProvider);
  return apiService.getTodos();
});

// screens/todos_screen.dart
class TodosScreen extends ConsumerWidget {
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final todosAsync = ref.watch(todosProvider);
    return todosAsync.when(
      data: (todos) => ListView.builder(...),
      loading: () => CircularProgressIndicator(),
      error: (err, stack) => Text('Error: $err'),
    );
  }
}
```

## Backend API Integration

### API Service Pattern

```dart
// services/api/api_service.dart
class ApiService {
  final Dio _dio;

  ApiService() : _dio = Dio(BaseOptions(
    baseUrl: Environment.apiBaseUrl,
  ));

  Future<List<Todo>> getTodos() async {
    // Explicit type argument: strict-inference rejects an untyped Dio call.
    final response = await _dio.get<Object?>('/api/v1/examples/todos');
    final list = response.data as List<dynamic>;
    return list
        .map((json) => Todo.fromJson(json as Map<String, dynamic>))
        .toList();
  }
}
```

### Authentication

```dart
// services/auth/auth_service.dart
class AuthService {
  final FlutterSecureStorage _storage;

  Future<void> signIn(String email, String password) async {
    // Call backend auth endpoint
    final response = await _dio.post<Object?>('/api/auth/sign-in', data: {
      'email': email,
      'password': password,
    });
    final body = response.data as Map<String, dynamic>;
    await _storage.write(key: 'token', value: body['token'] as String?);
  }
}
```

## Feature Module Pattern

Each feature should be self-contained:

```
features/todos/
├── data/
│   ├── models/
│   │   └── todo.dart
│   └── repositories/
│       └── todos_repository.dart
├── presentation/
│   ├── screens/
│   │   ├── todos_screen.dart
│   │   └── todo_detail_screen.dart
│   ├── widgets/
│   │   └── todo_card.dart
│   └── providers/
│       └── todos_provider.dart
```

## Best Practices

### Widget Composition

- Prefer composition over inheritance
- Extract widgets when they become complex (50+ lines)
- Use `const` constructors where possible

```dart
// Good: const constructor
class TodoCard extends StatelessWidget {
  const TodoCard({super.key, required this.todo});
  final Todo todo;
}
```

### Avoid Deep Nesting

```dart
// Bad: deeply nested
Scaffold(
  body: Container(
    child: Column(
      children: [
        Container(
          child: Row(
            children: [...]
          )
        )
      ]
    )
  )
)

// Good: extract widgets
Scaffold(
  body: TodoList(),
)
```

## Testing

- Widget tests: `test/` directory
- Integration tests: `integration_test/` directory
- Use `flutter_test` package

```dart
// test/features/todos/presentation/widgets/todo_card_test.dart
testWidgets('TodoCard displays title', (tester) async {
  await tester.pumpWidget(MaterialApp(
    home: TodoCard(todo: Todo(title: 'Test')),
  ));
  expect(find.text('Test'), findsOneWidget);
});
```
