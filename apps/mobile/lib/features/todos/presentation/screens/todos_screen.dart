import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/core/widgets/tour_item.dart';
import 'package:mobile/features/todos/data/models/todo_model.dart';
import 'package:mobile/features/todos/presentation/providers/todos_provider.dart';
import 'package:mobile/features/todos/presentation/utils/todo_actions.dart';
import 'package:mobile/features/todos/presentation/utils/todo_error_message.dart';
import 'package:mobile/features/todos/presentation/widgets/new_todo_sheet.dart';
import 'package:mobile/features/todos/presentation/widgets/reflow.dart';
import 'package:mobile/features/todos/presentation/widgets/todo_sheet.dart';
import 'package:mobile/shared/widgets/app_button.dart';
import 'package:mobile/shared/widgets/app_toast.dart';
import 'package:mobile/shared/widgets/pressable.dart';
import 'package:mobile/shared/widgets/section_header.dart';
import 'package:mobile/shared/widgets/skeleton_rows.dart';
import 'package:mobile/shared/widgets/status_view.dart';
import 'package:mobile/shared/widgets/task_tile.dart';
import 'package:mobile/shared/widgets/track_header.dart';

class TodosScreen extends ConsumerStatefulWidget {
  const TodosScreen({super.key});

  @override
  ConsumerState<TodosScreen> createState() => _TodosScreenState();
}

class _TodosScreenState extends ConsumerState<TodosScreen> {
  final _reflow = ReflowScope();

  bool _addExpanded = true;

  Future<void> _refresh() async {
    await ref.read(todosListProvider.notifier).refresh();
    if (!mounted) return;
    // The rows stay, so nothing else would say that they are old.
    final result = ref.read(todosListProvider);
    if (result.hasError && result.hasValue) {
      AppToast.failure('Todos not refreshed', todoErrorMessage(result.error));
    }
  }

  bool _onScroll(ScrollNotification notification) {
    if (notification.metrics.axis != Axis.vertical) return false;
    final expanded = switch (notification) {
      // At the top there is nothing to stay out of the way of.
      _ when notification.metrics.pixels <= 24 => true,
      ScrollUpdateNotification(:final scrollDelta?) when scrollDelta > 1 =>
        false,
      ScrollUpdateNotification(:final scrollDelta?) when scrollDelta < -1 =>
        true,
      _ => _addExpanded,
    };
    if (expanded != _addExpanded) setState(() => _addExpanded = expanded);
    return false;
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(todosListProvider, (_, _) => _reflow.capture());
    final todosAsync = ref.watch(todosListProvider);
    // Still there during a refresh, and after one that failed.
    final todos = todosAsync.value;

    // `hasError` first: a failed request is retried in the background, which
    // reports loading and error at the same time. Waiting for the retries to
    // run out would leave the person looking at a spinner for minutes.
    final failed = todosAsync.hasError && !todosAsync.hasValue;
    final showsList = todos != null && todos.isNotEmpty && !failed;

    return Scaffold(
      body: NotificationListener<ScrollNotification>(
        onNotification: _onScroll,
        child: RefreshIndicator(
          edgeOffset: MediaQuery.paddingOf(context).top + 56,
          color: TrackColors.of(context).onTrack,
          backgroundColor: TrackColors.of(context).track,
          onRefresh: _refresh,
          child: CustomScrollView(
            key: const PageStorageKey('todos'),
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              TrackHeader(
                title: 'Todos',
                subtitle: _summary(failed ? null : todos),
                progress: showsList
                    ? todos.where((todo) => todo.completed).length /
                          todos.length
                    : null,
                wrapTitle: (title) => TourItem(
                  tabIndex: 1,
                  order: 0,
                  title: 'Your Todo List',
                  description:
                      'View, complete, and swipe to delete your tasks here. '
                      'Pull down to refresh.',
                  child: title,
                ),
              ),
              if (showsList)
                _TodoSlivers(todos: todos, reflow: _reflow)
              else if (todos == null && !failed)
                const SliverToBoxAdapter(child: SkeletonRows())
              else
                SliverFillRemaining(
                  child: failed
                      ? StatusView(
                          art: StatusArt.broken,
                          title: 'Failed to load todos',
                          message: todoErrorMessage(todosAsync.error),
                          action: AppButton(
                            onPressed: () => ref.invalidate(todosListProvider),
                            child: const Text('Retry'),
                          ),
                        )
                      : const StatusView(
                          art: StatusArt.ready,
                          title: 'No todos yet',
                          message:
                              'Tap New Todo to add the first one and set off.',
                        ),
                ),
            ],
          ),
        ),
      ),
      floatingActionButton: TourItem(
        tabIndex: 1,
        order: 1,
        title: 'Add Todo',
        description: 'Tap here to create a new task.',
        targetShapeBorder: const StadiumBorder(),
        child: _AddButton(
          // Words only where they don't cover the list.
          expanded:
              _addExpanded &&
              MediaQuery.sizeOf(context).width >= 360 &&
              MediaQuery.textScalerOf(context).scale(1) <= 1.3,
          isQuiet: failed,
          onPressed: () => showNewTodoSheet(context),
        ),
      ),
    );
  }

  String _summary(List<TodoModel>? todos) {
    if (todos == null) return ' ';
    if (todos.isEmpty) return 'Nothing to do';
    final open = todos.where((todo) => !todo.completed).length;
    return open == 0 ? 'All ${todos.length} done' : '$open to go';
  }
}

/// Open tasks, then finished ones, each in the order the server gave.
///
/// One lazy list for both, so a task that is ticked keeps its widget and
/// visibly travels to its new place.
class _TodoSlivers extends ConsumerWidget {
  const _TodoSlivers({required this.todos, required this.reflow});

  final List<TodoModel> todos;
  final ReflowScope reflow;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final open = [...todos.where((todo) => !todo.completed)];
    final done = [...todos.where((todo) => todo.completed)];
    // A null is the "Done" heading.
    final rows = <TodoModel?>[...open, if (done.isNotEmpty) null, ...done];

    return SliverLayoutBuilder(
      builder: (context, constraints) => SliverPadding(
        padding: EdgeInsets.fromLTRB(
          // The check has its own inner space.
          AppLayout.gutter(constraints.crossAxisExtent) - TaskRow.inset,
          0,
          AppLayout.gutter(constraints.crossAxisExtent),
          // The last row can scroll clear of the add button.
          112,
        ),
        sliver: SliverList.builder(
          itemCount: rows.length,
          findChildIndexCallback: (key) {
            final id = (key as ValueKey<Object>).value;
            final index = rows.indexWhere((todo) => (todo?.id ?? 'done') == id);
            return index == -1 ? null : index;
          },
          itemBuilder: (context, index) {
            final todo = rows[index];
            return Reflow(
              key: ValueKey<Object>(todo?.id ?? 'done'),
              scope: reflow,
              child: todo == null
                  ? Padding(
                      padding: const EdgeInsetsDirectional.only(
                        start: TaskRow.inset,
                      ),
                      child: SectionHeader(
                        title: 'Done',
                        trailing: Text(
                          '${done.length}',
                          style: Theme.of(context).textTheme.titleLarge
                              ?.copyWith(color: TrackColors.of(context).done),
                        ),
                      ),
                    )
                  : TaskTile(
                      tileKey: ValueKey(todo.id),
                      title: todo.title,
                      isCompleted: todo.completed,
                      onToggle: (_) => toggleTodo(
                        ref.read(todosListProvider.notifier),
                        todo,
                      ),
                      onTap: () => showTodoSheet(context, todo),
                      confirmDismiss: () => confirmDeleteTodo(context, todo),
                      onDismissed: () => deleteTodo(
                        ref.read(todosListProvider.notifier),
                        todo,
                      ),
                    ),
            );
          },
        ),
      ),
    );
  }
}

/// Folds to its icon while the list scrolls down, to stay out of the way.
class _AddButton extends StatelessWidget {
  const _AddButton({
    required this.expanded,
    required this.isQuiet,
    required this.onPressed,
  });

  final bool expanded;

  /// Steps back while the page has something more urgent to offer.
  final bool isQuiet;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final colors = TrackColors.of(context);
    final scheme = Theme.of(context).colorScheme;
    final duration = prefersReducedMotion(context)
        ? Duration.zero
        : AppMotion.durationStandard;

    return Pressable(
      child: Semantics(
        button: true,
        label: 'New Todo',
        onTap: onPressed,
        excludeSemantics: true,
        child: DecoratedBox(
          decoration: ShapeDecoration(
            shape: const StadiumBorder(),
            shadows: [AppShadows.floating(Theme.of(context).colorScheme)],
          ),
          child: FilledButton(
            onPressed: onPressed,
            style: FilledButton.styleFrom(
              backgroundColor: isQuiet
                  ? scheme.surfaceContainerHighest
                  : colors.baton,
              foregroundColor: isQuiet ? scheme.onSurface : colors.onBaton,
              minimumSize: const Size(76, 58),
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.s20),
            ),
            child: AnimatedSize(
              duration: duration,
              curve: AppMotion.enterCurve,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.add_rounded, size: 26),
                  if (expanded) ...[
                    const SizedBox(width: AppSpacing.s8),
                    const Flexible(child: Text('New Todo')),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
