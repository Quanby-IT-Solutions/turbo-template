import 'package:flutter/material.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';

/// The outline of a task list that is on its way.
class SkeletonRows extends StatefulWidget {
  const SkeletonRows({super.key, this.count = 5, this.padded = true});

  final int count;
  final bool padded;

  @override
  State<SkeletonRows> createState() => _SkeletonRowsState();
}

class _SkeletonRowsState extends State<SkeletonRows>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulse = AnimationController(
    vsync: this,
    duration: AppMotion.durationLap,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (prefersReducedMotion(context)) {
      _pulse.stop();
    } else if (!_pulse.isAnimating) {
      _pulse.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = Theme.of(context).colorScheme.outlineVariant;
    Widget bar(double width, double height) => DecoratedBox(
      decoration: ShapeDecoration(color: color, shape: const StadiumBorder()),
      child: SizedBox(width: width, height: height),
    );

    return Semantics(
      label: 'Loading',
      child: FadeTransition(
        opacity: Tween<double>(
          begin: 1,
          end: 0.45,
        ).animate(CurvedAnimation(parent: _pulse, curve: Curves.easeInOut)),
        child: LayoutBuilder(
          builder: (context, constraints) => Padding(
            padding: EdgeInsets.symmetric(
              horizontal: widget.padded
                  ? AppLayout.gutter(constraints.maxWidth)
                  : 0,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (var i = 0; i < widget.count; i++)
                  SizedBox(
                    height: 60,
                    child: Row(
                      children: [
                        bar(35, 26),
                        const SizedBox(width: AppSpacing.s16),
                        Flexible(
                          child: bar(
                            const <double>[210, 160, 240, 130, 190][i % 5],
                            14,
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
