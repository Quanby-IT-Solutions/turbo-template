import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/features/todos/data/models/todo_model.dart';
import 'package:mobile/features/todos/presentation/providers/todos_provider.dart';
import 'package:mobile/features/todos/presentation/utils/todo_actions.dart';
import 'package:mobile/shared/utils/format_date.dart';
import 'package:mobile/shared/widgets/app_button.dart';

/// Opens one task: its full title, and the same two actions the row offers
/// through a tap and a swipe, as buttons anyone can reach.
Future<void> showTodoSheet(BuildContext context, TodoModel todo) =>
    showModalBottomSheet<void>(
      context: context,
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _TodoSheet(todo: todo),
    );

/// Uses its own `ref`: the row it was opened from can disappear underneath it.
class _TodoSheet extends ConsumerWidget {
  const _TodoSheet({required this.todo});

  final TodoModel todo;

  void _toggle(BuildContext context, WidgetRef ref) {
    final notifier = ref.read(todosListProvider.notifier);
    Navigator.of(context).pop();
    unawaited(toggleTodo(notifier, todo));
  }

  Future<void> _delete(BuildContext context, WidgetRef ref) async {
    final notifier = ref.read(todosListProvider.notifier);
    if (!await confirmDeleteTodo(context, todo)) return;
    if (context.mounted) Navigator.of(context).pop();
    await deleteTodo(notifier, todo);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Keeps the list alive for as long as the sheet can act on it.
    ref.watch(todosListProvider.select((_) => null));
    final theme = Theme.of(context);
    return SafeArea(
      top: false,
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.s24,
          0,
          AppSpacing.s24,
          AppSpacing.s16,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              header: true,
              child: Text(todo.title, style: theme.textTheme.headlineSmall),
            ),
            if (todo.createdAt case final createdAt?)
              Padding(
                padding: const EdgeInsets.only(top: AppSpacing.s8),
                child: Text(
                  'Added ${formatDate(context, createdAt)}',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            const SizedBox(height: AppSpacing.s24),
            AppButton(
              onPressed: () => _toggle(context, ref),
              child: Text(todo.completed ? 'Mark as Not Done' : 'Mark as Done'),
            ),
            const SizedBox(height: AppSpacing.s8),
            TextButton(
              onPressed: () => _delete(context, ref),
              style: TextButton.styleFrom(
                foregroundColor: theme.colorScheme.error,
              ),
              child: const Text('Delete Todo'),
            ),
          ],
        ),
      ),
    );
  }
}
