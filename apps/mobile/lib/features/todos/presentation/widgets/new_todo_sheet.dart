import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/features/todos/presentation/providers/todos_provider.dart';
import 'package:mobile/features/todos/presentation/utils/todo_error_message.dart';
import 'package:mobile/shared/widgets/app_button.dart';
import 'package:mobile/shared/widgets/app_text_field.dart';
import 'package:mobile/shared/widgets/app_toast.dart';

/// Opens the sheet that adds a task.
Future<void> showNewTodoSheet(BuildContext context) =>
    showModalBottomSheet<void>(
      context: context,
      // Over the tab bar, and tall enough to sit on top of the keyboard.
      useRootNavigator: true,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const _NewTodoSheet(),
    );

class _NewTodoSheet extends ConsumerStatefulWidget {
  const _NewTodoSheet();

  @override
  ConsumerState<_NewTodoSheet> createState() => _NewTodoSheetState();
}

class _NewTodoSheetState extends ConsumerState<_NewTodoSheet> {
  final _title = TextEditingController();
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final title = _title.text.trim();
    if (title.isEmpty || _saving) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    final notifier = ref.read(todosListProvider.notifier);
    try {
      await notifier.createTodo(title: title);
      if (!mounted) return;
      unawaited(HapticFeedback.lightImpact());
      Navigator.of(context).pop();
      AppToast.success('Todo created');
    } catch (error) {
      // The sheet stays open, so what was typed is not lost. If the person
      // closed it meanwhile, they still have to hear about it.
      if (!mounted) {
        AppToast.failure('Todo not created', todoErrorMessage(error));
        return;
      }
      setState(() {
        _saving = false;
        _error = todoErrorMessage(error);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        AppSpacing.s24,
        0,
        AppSpacing.s24,
        AppSpacing.s24 +
            MediaQuery.viewInsetsOf(context).bottom +
            MediaQuery.paddingOf(context).bottom,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Semantics(
            header: true,
            child: Text('New Todo', style: theme.textTheme.headlineMedium),
          ),
          const SizedBox(height: AppSpacing.s16),
          AppTextField(
            controller: _title,
            autofocus: true,
            labelText: 'What needs to be done?',
            textCapitalization: TextCapitalization.sentences,
            textInputAction: TextInputAction.done,
            onFieldSubmitted: (_) => _submit(),
          ),
          if (_error case final error?)
            Padding(
              padding: const EdgeInsets.only(top: AppSpacing.s12),
              child: Semantics(
                liveRegion: true,
                child: Text(
                  error,
                  style: theme.textTheme.labelMedium?.copyWith(
                    color: theme.colorScheme.error,
                  ),
                ),
              ),
            ),
          const SizedBox(height: AppSpacing.s16),
          ListenableBuilder(
            listenable: _title,
            builder: (context, _) => AppButton(
              onPressed: _title.text.trim().isEmpty ? null : _submit,
              isLoading: _saving,
              child: const Text('Add'),
            ),
          ),
        ],
      ),
    );
  }
}
