import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/features/home/presentation/utils/open_tab.dart';
import 'package:mobile/features/todos/data/models/todo_model.dart';
import 'package:mobile/features/todos/presentation/providers/todos_provider.dart';
import 'package:mobile/features/todos/presentation/utils/todo_actions.dart';
import 'package:mobile/features/todos/presentation/utils/todo_error_message.dart';
import 'package:mobile/features/todos/presentation/widgets/new_todo_sheet.dart';
import 'package:mobile/features/todos/presentation/widgets/todo_sheet.dart';
import 'package:mobile/shared/widgets/app_button.dart';
import 'package:mobile/shared/widgets/section_header.dart';
import 'package:mobile/shared/widgets/skeleton_rows.dart';
import 'package:mobile/shared/widgets/task_tile.dart';

/// The next few open tasks, which can be ticked off right here.
class UpNext extends ConsumerStatefulWidget {
  const UpNext({super.key});

  static const count = 4;

  @override
  ConsumerState<UpNext> createState() => _UpNextState();
}

class _UpNextState extends ConsumerState<UpNext> {
  /// Just ticked. Kept in place for a moment, so the tick is seen before the
  /// next task takes the row.
  final _lingering = <int, Timer>{};

  @override
  void dispose() {
    for (final timer in _lingering.values) {
      timer.cancel();
    }
    super.dispose();
  }

  void _toggle(TodoModel todo) {
    if (!todo.completed) {
      _lingering[todo.id]?.cancel();
      _lingering[todo.id] = Timer(const Duration(milliseconds: 900), () {
        if (mounted) setState(() => _lingering.remove(todo.id));
      });
    }
    unawaited(toggleTodo(ref.read(todosListProvider.notifier), todo));
  }

  @override
  Widget build(BuildContext context) {
    final todosAsync = ref.watch(todosListProvider);
    final todos = todosAsync.value;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionHeader(
          title: 'Up Next',
          isFirst: true,
          trailing: todos == null || todos.isEmpty
              // Keeps the heading where it is once the button appears.
              ? const SizedBox(height: 48)
              : TextButton(
                  style: TextButton.styleFrom(
                    padding: const EdgeInsetsDirectional.only(
                      start: AppSpacing.s16,
                    ),
                  ),
                  onPressed: () => openTab(ref, 1),
                  child: const Text('All Todos'),
                ),
        ),
        AnimatedSize(
          duration: prefersReducedMotion(context)
              ? Duration.zero
              : AppMotion.durationStandard,
          curve: AppMotion.enterCurve,
          alignment: Alignment.topCenter,
          child: todos != null
              ? _tasks(context, todos)
              : todosAsync.hasError
              ? _Notice(
                  message: todoErrorMessage(todosAsync.error),
                  action: 'Retry',
                  onAction: () => ref.invalidate(todosListProvider),
                )
              : const SkeletonRows(count: UpNext.count, padded: false),
        ),
      ],
    );
  }

  Widget _tasks(BuildContext context, List<TodoModel> todos) {
    final next = [
      ...todos
          .where((todo) => !todo.completed || _lingering.containsKey(todo.id))
          .take(UpNext.count),
    ];
    if (next.isEmpty) {
      return _Notice(
        message: todos.isEmpty
            ? 'No todos yet. Add the first one and set off.'
            : 'Everything is done. Enjoy the lap of honor.',
        action: 'Add a Todo',
        onAction: () => showNewTodoSheet(context),
      );
    }
    return Column(
      children: [
        for (final todo in next)
          _Entering(
            key: ValueKey(todo.id),
            child: Transform.translate(
              // Lines the check up with the headings; it has inner space.
              offset: const Offset(-TaskRow.inset, 0),
              child: TaskRow(
                title: todo.title,
                isCompleted: todo.completed,
                onToggle: (_) => _toggle(todo),
                onTap: () => showTodoSheet(context, todo),
              ),
            ),
          ),
      ],
    );
  }
}

/// Fades a row in when it takes over a place.
class _Entering extends StatelessWidget {
  const _Entering({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    tween: Tween(begin: 0, end: 1),
    duration: AppMotion.durationStandard,
    curve: AppMotion.enterCurve,
    builder: (context, value, child) => Opacity(opacity: value, child: child),
    child: child,
  );
}

class _Notice extends StatelessWidget {
  const _Notice({
    required this.message,
    required this.action,
    required this.onAction,
  });

  final String message;
  final String action;
  final VoidCallback onAction;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          message,
          style: theme.textTheme.bodyLarge?.copyWith(
            color: theme.colorScheme.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: AppSpacing.s16),
        AppButton(onPressed: onAction, child: Text(action)),
      ],
    );
  }
}
