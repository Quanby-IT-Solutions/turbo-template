import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';

/// Shrinks its child slightly while a finger is on it, and springs back.
///
/// Feedback only: the child keeps its own tap handling, role and ink, so this
/// never appears in the accessibility tree or competes in the gesture arena.
class Pressable extends StatefulWidget {
  const Pressable({super.key, required this.child, this.enabled = true});

  final Widget child;
  final bool enabled;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable>
    with SingleTickerProviderStateMixin {
  late final AnimationController _press = AnimationController.unbounded(
    vsync: this,
    value: 0,
  );

  void _to(double target) {
    if (!widget.enabled && target != 0) return;
    if (prefersReducedMotion(context)) return;
    _press.animateWith(
      SpringSimulation(
        AppMotion.pressSpring,
        _press.value,
        target,
        _press.velocity,
        tolerance: const Tolerance(distance: 0.005, velocity: 0.05),
      ),
    );
  }

  @override
  void dispose() {
    _press.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Listener(
      onPointerDown: (_) => _to(1),
      onPointerUp: (_) => _to(0),
      onPointerCancel: (_) => _to(0),
      child: AnimatedBuilder(
        animation: _press,
        builder: (context, child) =>
            Transform.scale(scale: 1 - 0.035 * _press.value, child: child),
        child: widget.child,
      ),
    );
  }
}
