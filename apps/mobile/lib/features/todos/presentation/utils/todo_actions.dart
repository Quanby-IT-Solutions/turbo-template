import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:mobile/features/todos/data/models/todo_model.dart';
import 'package:mobile/features/todos/presentation/providers/todos_provider.dart';
import 'package:mobile/features/todos/presentation/utils/todo_error_message.dart';
import 'package:mobile/shared/widgets/app_toast.dart';
import 'package:mobile/shared/widgets/confirm_dialog.dart';

/// Completes or reopens [todo].
///
/// The list updates at once and rolls back by itself if the server refuses,
/// so success needs no message: the row shows it. A refusal does.
///
/// Takes the notifier and not a `ref`: the row or sheet that asked may be gone
/// by the time the server answers.
Future<void> toggleTodo(TodosList notifier, TodoModel todo) async {
  final completing = !todo.completed;
  if (completing) {
    unawaited(HapticFeedback.mediumImpact());
  } else {
    unawaited(HapticFeedback.selectionClick());
  }
  try {
    await notifier.toggleTodo(todo);
  } catch (error) {
    AppToast.failure('Todo not updated', todoErrorMessage(error));
  }
}

Future<bool> confirmDeleteTodo(BuildContext context, TodoModel todo) =>
    showConfirmDialog(
      context,
      title: 'Delete Todo',
      message: 'Delete "${todo.title}"?',
      confirmLabel: 'Delete',
      isDestructive: true,
    );

/// Deletes [todo]. Ask with [confirmDeleteTodo] first.
Future<void> deleteTodo(TodosList notifier, TodoModel todo) async {
  try {
    await notifier.deleteTodo(todo.id);
    AppToast.info('Todo deleted');
  } catch (error) {
    AppToast.failure('Todo not deleted', todoErrorMessage(error));
  }
}
